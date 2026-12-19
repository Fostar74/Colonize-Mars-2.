const {fight} = require("../shared/combatEngine");
const {equipmentCombatBonuses} = require("../src/shared/cyberKnightEquipment");
const {balancedArmy,formation} = require("./orangeEmpireTactics");
const allianceDefense = require("./allianceDefense");
const {armyPopulation} = require("../src/shared/unitProfiles");
const stations = require("../src/shared/spaceStations");
const {stationPopulationCap} = require("./stationReinforcements");
const {createHash} = require("node:crypto");

const emperorId = 10;
const commanderCount = 10;
const marchCap = 50000;
const slotInterval = 8 * 60 * 60 * 1000;
const dispatchWindow = 30000;
const testingAlliance = "NOVA LEGION";
const firstFutureSlot = now => (Math.floor(now / slotInterval) + 1) * slotInterval;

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
  );
  CREATE TABLE IF NOT EXISTS orange_empire_rally_slots (
    slot_at INTEGER PRIMARY KEY,
    rally_id INTEGER
  )`);
}

function targetStation(db) {
  return db.prepare(`SELECT s.station_id FROM alliance_space_stations s
    JOIN alliances a ON a.id=s.alliance_id WHERE a.name=? COLLATE NOCASE`).pluck().get(testingAlliance) ?? null;
}

function schedule(db,firstSlot,now) {
  const slot = Math.floor(now/slotInterval)*slotInterval;
  if (slot<firstSlot || now-slot>=dispatchWindow) return null;
  return db.transaction(() => {
    const claimed = db.prepare("INSERT OR IGNORE INTO orange_empire_rally_slots(slot_at) VALUES (?)").run(slot);
    if (!claimed.changes) return null;
    const stationId = targetStation(db);
    const rallyId = stationId ? reserve(db,{
      dispatchKey:String(slot),stationId
    },now) : null;
    if (rallyId) db.prepare("UPDATE orange_empire_rally_slots SET rally_id=? WHERE slot_at=?").run(rallyId,slot);
    return {slot,rallyId};
  }).immediate();
}

function reserve(db,{dispatchKey,stationId,arrivesAt,returnMs,populationCap=marchCap},now) {
  if (typeof dispatchKey !== "string" || !dispatchKey || !Number.isSafeInteger(populationCap) ||
      populationCap < 1 || populationCap > marchCap) return null;
  return db.transaction(() => {
    if (db.prepare("SELECT 1 FROM orange_empire_rallies WHERE returned_at IS NULL OR dispatch_key=?").get(dispatchKey)) return null;
    const station = db.prepare(`SELECT s.alliance_id,s.protection_until,a.name FROM alliance_space_stations s
      JOIN alliances a ON a.id=s.alliance_id WHERE s.station_id=?`).get(stationId);
    const target = stations.find(item=>item.id===stationId);
    if (!station || !target || station.name.toUpperCase()!==testingAlliance) return null;
    const commanders = db.prepare(`SELECT c.id,c.x,c.y,c.state,p.plan FROM orange_empire_commanders c
      LEFT JOIN orange_empire_practice p ON p.commander_id=c.id ORDER BY c.id DESC`).all();
    if (commanders.length !== commanderCount || commanders[0].id !== emperorId) return null;
    const candidates = commanders.map(({id,x,y,state:raw,plan}) => {
      const state = JSON.parse(raw);
      const army = balancedArmy(state.army,populationCap,true,populationCap);
      return {state,distance:Math.max(1,Math.abs(x-target.x),Math.abs(y-target.y)),force:{id,army,formation:formation(army,plan || "balanced"),upgrades:state.upgrades,
        knight:state.knight,protocols:state.protocols}};
    }).filter(({force})=>Object.keys(force.army).length);
    if (!candidates.length) return null;
    const travelMs = Math.max(...candidates.map(row=>row.distance))*60000;
    const arrival = arrivesAt ?? now+travelMs, returnDuration = returnMs ?? travelMs;
    if (!Number.isSafeInteger(arrival) || arrival<=now || !Number.isSafeInteger(returnDuration) ||
        returnDuration<1 || !Number.isSafeInteger(arrival+returnDuration) || station.protection_until>arrival) return null;
    const save = db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?");
    for (const {state,force} of candidates) {
      for (const [unit,count] of Object.entries(force.army)) state.army[unit] -= count;
      save.run(JSON.stringify(state),force.id);
    }
    return Number(db.prepare(`INSERT INTO orange_empire_rallies(dispatch_key,station_id,alliance_id,arrives_at,return_ms,forces)
      VALUES (?,?,?,?,?,?)`).run(dispatchKey,stationId,station.alliance_id,arrival,returnDuration,JSON.stringify(candidates.map(row=>row.force))).lastInsertRowid);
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
  const garrison = db.prepare(`SELECT d.*,u.username,COALESCE(ar.knight_level,1) AS current_level
    FROM alliance_station_defenders d JOIN alliance_members m ON m.user_id=d.user_id AND m.alliance_id=d.alliance_id
    JOIN users u ON u.id=d.user_id LEFT JOIN alien_rewards ar ON ar.user_id=d.user_id
    WHERE d.station_id=? AND d.alliance_id=? AND d.arrives_at<=?
      AND EXISTS (SELECT 1 FROM json_each(d.army) WHERE value>0)
    ORDER BY current_level DESC,COALESCE(ar.prestige,0) DESC,u.username COLLATE NOCASE,u.id,d.id`)
    .all(rally.station_id,rally.alliance_id,at);
  let space = stationPopulationCap;
  const selected = [];
  for (const row of garrison) {
    if (!space) break;
    const original = JSON.parse(row.army);
    const army = armyPopulation(original)<=space ? original : balancedArmy(original,space,false,space);
    const population = armyPopulation(army);
    if (!population) continue;
    selected.push({row,original,army});
    space -= population;
  }
  const commander = selected.find(({row})=>row.knight_level>0)?.row;
  const commanderGear = equipmentCombatBonuses(commander ? game.getUserEquipment(commander.user_id)?.equippedItems || {} : {});
  // Each owner keeps their troops, formation and commander protocols on one defending side.
  const defenders = selected.map(({row,original,army})=>({id:row.id,original,
    ...allianceDefense.supportDefense(game,row.user_id,army,at,enemyGear,null,row.id===commander?.id?commander.current_level:0,commanderGear)}));
  for(const force of defenders){
    const bonus=game.vipBonus?.(force.ownerId,at)||0;
    force.bonuses.allAttack+=bonus;
    force.bonuses.allHealth+=bonus;
  }
  const opposingGear = allianceDefense.opponentProtocolGear({},defenders);
  const attacking = forces.map((force,index)=>({...force,
    bonuses:attackingBonuses(game,force,attackingGear[index],opposingGear)}));
  const leader = attacking.find(force=>force.id===emperorId) || {army:{},bonuses:{}};
  const participants = attacking.filter(force=>force.id!==emperorId);
  let seed = createHash("sha256").update("imperial-rally:"+rally.id).digest().readUInt32LE(0);
  const result = fight(leader.army,{},leader.formation,leader.bonuses,{
    playerDefense:true,trace:true,trackCasualties:true,recordEffectiveDamage:true,attackerContingents:participants,defenderContingents:defenders,
    random:()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  });
  const save = db.prepare("UPDATE alliance_station_defenders SET army=? WHERE id=?");
  const remove = db.prepare("DELETE FROM alliance_station_defenders WHERE id=?");
  for (const force of defenders) {
    const survivors = result.contingentSurvivors[force.id];
    const army = Object.fromEntries(Object.entries(force.original).map(([unit,count])=>
      [unit,count-(force.army[unit]||0)+(survivors[unit]||0)]));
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
    if (Object.values(army).some(count=>count>0)) save.run(JSON.stringify(army),force.id);
    else remove.run(force.id);
  }
  return {...result,commander:commander?{userId:commander.user_id,name:commander.username,level:commander.current_level}:null,
    defendingArmies:allianceDefense.summarize(game,result,defenders)};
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

function reports(db,allianceId) {
  return db.prepare(`SELECT id,arrives_at,forces,
    json_extract(result,'$.victory') AS victory,json_extract(result,'$.cancelled') AS cancelled,
    json_extract(result,'$.commander.name') AS commander,result IS NOT NULL AS resolved
    FROM orange_empire_rallies WHERE alliance_id=? ORDER BY id DESC LIMIT 5`).all(allianceId)
    .map(({forces,...row})=>({...row,participants:JSON.parse(forces).map(force=>({id:force.id,population:armyPopulation(force.army)}))}));
}

module.exports = {migrate,reserve,settle,schedule,firstFutureSlot,reports,targetStation};
