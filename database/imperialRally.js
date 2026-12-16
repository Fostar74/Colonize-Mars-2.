const {fight} = require("../shared/combatEngine");
const {equipmentCombatBonuses} = require("../src/shared/cyberKnightEquipment");
const {balancedArmy,formation} = require("./orangeEmpireTactics");
const allianceDefense = require("./allianceDefense");
const {createHash} = require("node:crypto");

const emperorId = 10;
const commanderCount = 10;

function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS orange_empire_rallies (
    id INTEGER PRIMARY KEY,
    dispatch_key TEXT NOT NULL UNIQUE,
    station_id INTEGER NOT NULL,
    alliance_id INTEGER NOT NULL,
    arrives_at INTEGER NOT NULL,
    return_ms INTEGER NOT NULL,
    forces TEXT NOT NULL,
    result TEXT,
    returns_at INTEGER,
    returned_at INTEGER
  )`);
}

// No production scheduler calls this operation. A later approved policy must
// supply the dispatch key, owned station, timing and participant population cap.
function reserve(db,{dispatchKey,stationId,arrivesAt,returnMs,populationCap},now) {
  if (typeof dispatchKey !== "string" || !dispatchKey || !Number.isSafeInteger(populationCap) || populationCap < 1 ||
      !Number.isSafeInteger(arrivesAt) || arrivesAt <= now || !Number.isSafeInteger(returnMs) || returnMs < 1 ||
      !Number.isSafeInteger(arrivesAt+returnMs)) return null;
  return db.transaction(() => {
    if (db.prepare("SELECT 1 FROM orange_empire_rallies WHERE returned_at IS NULL OR dispatch_key=?").get(dispatchKey)) return null;
    const station = db.prepare("SELECT alliance_id,protection_until FROM alliance_space_stations WHERE station_id=?").get(stationId);
    if (!station || station.protection_until > arrivesAt) return null;
    const commanders = db.prepare(`SELECT c.id,c.state,p.plan FROM orange_empire_commanders c
      LEFT JOIN orange_empire_practice p ON p.commander_id=c.id ORDER BY c.id DESC`).all();
    if (commanders.length !== commanderCount || commanders[0].id !== emperorId) return null;
    const candidates = commanders.map(({id,state:raw,plan}) => {
      const state = JSON.parse(raw);
      const army = balancedArmy(state.army,populationCap,true,populationCap);
      return {state,force:{id,army,formation:formation(army,plan || "balanced"),upgrades:state.upgrades,
        knight:state.knight,protocols:state.protocols}};
    });
    if (candidates.some(({force}) => !Object.keys(force.army).length)) return null;
    const save = db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?");
    for (const {state,force} of candidates) {
      for (const [unit,count] of Object.entries(force.army)) state.army[unit] -= count;
      save.run(JSON.stringify(state),force.id);
    }
    return Number(db.prepare(`INSERT INTO orange_empire_rallies(dispatch_key,station_id,alliance_id,arrives_at,return_ms,forces)
      VALUES (?,?,?,?,?,?)`).run(dispatchKey,stationId,station.alliance_id,arrivesAt,returnMs,JSON.stringify(candidates.map(row=>row.force))).lastInsertRowid);
  }).immediate();
}

function attackingBonuses(game,force,gear,opposingGear) {
  const catalog = game.talentCatalog();
  const protocol = name => Math.max(0,(catalog.find(entry=>entry.name===name)?.values[(force.protocols?.[name]||0)-1] || 0)
    +(Number(gear.protocolBoosts?.[name]?.value)||0)-(Number(opposingGear.enemyProtocolDebuffs?.[name]?.value)||0));
  return {unitUpgrades:force.upgrades,unitEffects:gear.unitEffects,enemyDebuffs:gear.enemyDebuffs,
    desertion:protocol("Battle Command"),allHealth:protocol("Reinforced Armor"),rangedAttack:protocol("Precision Fire"),
    infantryAttack:protocol("Infantry Command"),infantryHealth:protocol("Infantry Command"),
    mobileAttack:protocol("Mobile Warfare"),artilleryAttack:protocol("Heavy Artillery"),
    dodge:protocol("Evasion Protocol"),revive:protocol("Combat Recovery")};
}

function resolveBattle(db,game,rally,forces) {
  const at = rally.arrives_at;
  const owner = db.prepare("SELECT alliance_id,protection_until FROM alliance_space_stations WHERE station_id=?").get(rally.station_id);
  if (owner?.alliance_id !== rally.alliance_id || owner.protection_until > at) return {cancelled:true};

  const attackingGear = forces.map(force=>equipmentCombatBonuses(force.knight?.equippedItems || {}));
  const enemyGear = allianceDefense.opponentProtocolGear(attackingGear[0],attackingGear.slice(1).map(gear=>({gear})));
  const garrison = db.prepare(`SELECT d.* FROM alliance_station_defenders d
    JOIN alliance_members m ON m.user_id=d.user_id AND m.alliance_id=d.alliance_id
    WHERE d.station_id=? AND d.alliance_id=? AND d.arrives_at<=?
      AND EXISTS (SELECT 1 FROM json_each(d.army) WHERE value>0) ORDER BY d.arrives_at,d.id`).all(rally.station_id,rally.alliance_id,at);
  const defenders = garrison.map(row=>({id:row.id,
    ...allianceDefense.supportDefense(game,row.user_id,JSON.parse(row.army),at,enemyGear,null,row.knight_level || 0)}));
  const opposingGear = allianceDefense.opponentProtocolGear({},defenders);
  const [leader,...participants] = forces.map((force,index)=>({...force,
    bonuses:attackingBonuses(game,force,attackingGear[index],opposingGear)}));
  let seed = createHash("sha256").update("imperial-rally:"+rally.id).digest().readUInt32LE(0);
  const result = fight(leader.army,{},leader.formation,leader.bonuses,{
    playerDefense:true,trace:true,trackCasualties:true,recordEffectiveDamage:true,hospitalSides:[1],attackerContingents:participants,defenderContingents:defenders,
    random:()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  });
  const save = db.prepare("UPDATE alliance_station_defenders SET army=? WHERE id=?");
  const remove = db.prepare("DELETE FROM alliance_station_defenders WHERE id=?");
  for (const force of defenders) {
    const survivors = result.contingentSurvivors[force.id];
    const army = {...survivors};
    const deserters = {};
    for (const round of result.report) for (const event of round.events) {
      if (event.side !== "defender" || event.contingentId !== force.id || !event.deserted) continue;
      army[event.unit] -= event.deserted;
      deserters[event.unit] = (deserters[event.unit] || 0) + event.deserted;
    }
    if (Object.keys(deserters).length) {
      const home = game.syncGame(force.ownerId,at);
      for (const [unit,count] of Object.entries(deserters)) home.army[unit] = (home.army[unit] || 0) + count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(home.army),force.ownerId);
    }
    game.recordHospitalWounds(force.ownerId,"imperial-rally",rally.id,allianceDefense.wounds(force.army,survivors,.3),"waiting",null,at);
    if (Object.values(army).some(count=>count>0)) save.run(JSON.stringify(army),force.id);
    else remove.run(force.id);
  }
  return {...result,defendingArmies:allianceDefense.summarize(game,result,defenders)};
}

function settle(db,game,at) {
  db.transaction(() => {
    const due = db.prepare("SELECT * FROM orange_empire_rallies WHERE result IS NULL AND arrives_at<=? ORDER BY arrives_at,id").all(at);
    for (const rally of due) {
      const result = resolveBattle(db,game,rally,JSON.parse(rally.forces));
      db.prepare("UPDATE orange_empire_rallies SET result=?,returns_at=? WHERE id=?")
        .run(JSON.stringify(result),rally.arrives_at+rally.return_ms,rally.id);
    }
    const returns = db.prepare("SELECT * FROM orange_empire_rallies WHERE returned_at IS NULL AND returns_at<=? ORDER BY returns_at,id").all(at);
    for (const rally of returns) {
      const result = JSON.parse(rally.result);
      for (const force of JSON.parse(rally.forces)) {
        const troops = result.cancelled ? force.army : force.id===emperorId ? result.survivors : result.attackingSurvivors[force.id];
        const raw = db.prepare("SELECT state FROM orange_empire_commanders WHERE id=?").pluck().get(force.id);
        const state = JSON.parse(raw);
        for (const [unit,count] of Object.entries(troops)) state.army[unit] = (state.army[unit] || 0) + count;
        db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state),force.id);
      }
      db.prepare("UPDATE orange_empire_rallies SET returned_at=returns_at WHERE id=?").run(rally.id);
    }
  }).immediate();
}

module.exports = {migrate,reserve,settle};
