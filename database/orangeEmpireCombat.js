const {staffTestIdentity}=require("./staffTesting");
const allianceDefense = require("./allianceDefense");
const {combatEnabled, eligibleHumanTarget, validAttackArmy} = require("./orangeEmpire");
const tactics = require("./orangeEmpireTactics");
const {calculateCargoCapacity,calculateLoot} = require("./pvpLoot");
const {xpForKills,awardHuman} = require("./combatXp");
const {commanderXpThresholds, maxPlayerLevel} = require("../src/shared/playerTargeting");
const {defaultFormation} = require("../src/shared/formations");
const {armyPopulation,combatProfileVersion,legacyCombatProfileVersion} = require("../src/shared/unitProfiles");
const {equipmentCombatBonuses,rarityForEquipmentLevel,normalizeEquipmentItem,rollEquipmentBonuses} = require("../src/shared/cyberKnightEquipment");
const stations = require("../src/shared/spaceStations");
const {fight, playerTypes} = require("../shared/combatEngine");
const {createHash,randomInt} = require("node:crypto");

const day = 86400000;
const attackScheduleStartsAt = Date.UTC(2026, 11, 1, 10);
const dispatchInterval = 30 * 60000;
const {maxSupport,humanDefense} = allianceDefense;
const fasterAttacksAt = Date.UTC(2026, 11, 3, 10);
const resources = ["Gold","Iron","Water","Solar"];
const equipmentSlots = ["HELMET","SHIELD","BOOTS","WEAPON","ARMOR","GLOVES"];

function distribute(total,players,weight) {
  const sum=players.reduce((n,player)=>n+weight(player),0);
  const divisor=sum||players.length;
  const shares=players.map(player=>{
    const numerator=total*(sum?weight(player):1);
    return {id:player.userId,amount:Math.floor(numerator/divisor),remainder:numerator%divisor};
  }).sort((a,b)=>b.remainder-a.remainder||a.id-b.id);
  const remaining=total-shares.reduce((n,share)=>n+share.amount,0);
  return new Map(shares.map((share,index)=>[share.id,share.amount+Number(index<remaining)]));
}

function awardVictory(db,game,attack,result,defender,contingents) {
  const players=new Map();
  const homeParticipated=Object.keys(defender.army).length>0||result.report.some(round=>round.grid?.startHealth>0);
  const forces=[...(homeParticipated?[{force:defender,key:"defender"}]:[]),
    ...contingents.filter(force=>Object.values(force.army).some(count=>count>0)).map(force=>({force,key:"support:"+force.id}))];
  for(const {force,key} of forces){
    const player=players.get(force.ownerId)||{userId:force.ownerId,creditedPopulation:0,damage:0,xp:0};
    player.creditedPopulation+=armyPopulation(result.creditedKills[key]||{},result.combatProfileVersion??legacyCombatProfileVersion);
    player.damage+=result.effectiveDamage[key]||0;
    player.xp+=result.combatXp[key]||0;
    players.set(force.ownerId,player);
  }
  const participants=[...players.values()].sort((a,b)=>b.damage-a.damage||a.userId-b.userId);
  if(!participants.length)return [];
  const totalKilled=participants.reduce((n,player)=>n+player.creditedPopulation,0);
  const weight=player=>player.creditedPopulation;
  const resourceShares=distribute(100000,participants,weight);
  const pointShares=distribute(Math.min(50000,totalKilled),participants,weight);
  const credit=db.prepare(`INSERT INTO alliance_wallets(user_id,points) VALUES (?,?)
    ON CONFLICT(user_id) DO UPDATE SET points=points+excluded.points`);
  for(const [index,player] of participants.entries()){
    const {userId}=player;
    const amount=resourceShares.get(userId);
    for(const resource of resources)if(amount)game.addInventoryReward(userId,"resources",resource,amount);
    player.resources=Object.fromEntries(resources.map(resource=>[resource,amount]));
    player.alliancePoints=pointShares.get(userId);
    if(player.alliancePoints)credit.run(userId,player.alliancePoints);
    const level=game.knightLevelForReport(userId);
    const rarity=rarityForEquipmentLevel(level),stars=index===0?5:4;
    const slot=equipmentSlots[randomInt(equipmentSlots.length)];
    const item=normalizeEquipmentItem({id:`orange-${attack.id}-${userId}`,name:"Plasma "+slot[0]+slot.slice(1).toLowerCase(),
      slot,rarity,stars,level,obtainedFrom:"Orange Empire",...rollEquipmentBonuses(slot,rarity,stars,level)});
    const gear=game.getUserEquipment(userId);
    game.saveUserEquipment(userId,gear?.equippedItems||{},[...(gear?.gearInventory||[]),item],gear?.craftingPoints||{});
    player.equipment=item;
    player.name=game.battleParticipant(userId)?.name;
  }
  return participants;
}

function stationForLeader(db, userId) {
  return db.prepare(`SELECT s.* FROM alliance_space_stations s JOIN alliances a ON a.id=s.alliance_id
    JOIN alliance_members m ON m.alliance_id=a.id AND m.user_id=a.leader_id WHERE a.leader_id=?`).get(userId);
}

function schedule(db, game, now) {
  if (!combatEnabled() || now < attackScheduleStartsAt) return;
  const weekday = new Date(now).getUTCDay();
  if (weekday !== 2 && weekday !== 4) return;
  const launchDay = Math.floor(now / day) * day;
  const firstDispatch = launchDay + 10 * 60 * 60000;
  if (now < firstDispatch) return;
  const weekStart = launchDay - (weekday - 1) * day;
  const slot = weekday === 2 ? 1 : 2;
  db.transaction(() => {
    const commanders = db.prepare("SELECT id,x,y,state FROM orange_empire_commanders ORDER BY id").all();
    if (commanders.length !== 10) return;
    const existing = db.prepare("SELECT MAX(launched_at) FROM orange_empire_attacks WHERE week_start=? AND slot=?").pluck().get(weekStart,slot);
    const scheduleDay = db.prepare(`INSERT OR IGNORE INTO orange_empire_dispatch_days(day_start,next_dispatch_at)
      VALUES (?,?)`).run(launchDay,Math.max(firstDispatch,(existing??0)+dispatchInterval));
    if (scheduleDay.changes) {
      const eligible = db.prepare(`SELECT t.user_id AS id,t.xp FROM player_talents t
        JOIN base_positions b ON b.user_id=t.user_id WHERE t.xp>=? AND NOT EXISTS (
          SELECT 1 FROM orange_empire_attacks a WHERE a.player_id=t.user_id
            AND (a.result IS NULL OR (a.week_start=? AND a.slot=?)))
        ORDER BY t.xp DESC,t.user_id`).all(commanderXpThresholds[maxPlayerLevel - 1],weekStart,slot)
        .filter(player=>!staffTestIdentity(player.id)&&eligibleHumanTarget({isHuman:true,xp:player.xp,protectedUntil:game.beginnerProtectionUntil(player.id,now)},now));
      const queue = db.prepare("INSERT INTO orange_empire_dispatch_queue(day_start,position,player_id) VALUES (?,?,?)");
      eligible.forEach((player,index)=>queue.run(launchDay,index,player.id));
    }
    const nextAt = db.prepare("SELECT next_dispatch_at FROM orange_empire_dispatch_days WHERE day_start=?").pluck().get(launchDay);
    if (now < Math.max(nextAt,(existing??0)+dispatchInterval)) return;
    const pending = db.prepare(`SELECT q.position,q.player_id AS id,b.x,b.y,t.xp FROM orange_empire_dispatch_queue q
      LEFT JOIN base_positions b ON b.user_id=q.player_id LEFT JOIN player_talents t ON t.user_id=q.player_id
      WHERE q.day_start=? AND q.processed_at IS NULL ORDER BY q.position`).all(launchDay);
    const player = pending[0];
    if (!player || now < firstDispatch+player.position*dispatchInterval) return;

    // Advance from the actual attempt time, so restarts cannot compress missed slots.
    db.prepare("UPDATE orange_empire_dispatch_queue SET processed_at=? WHERE day_start=? AND position=?")
      .run(now,launchDay,player.position);
    db.prepare("UPDATE orange_empire_dispatch_days SET next_dispatch_at=? WHERE day_start=?").run(now+dispatchInterval,launchDay);

    if(player.x===null||staffTestIdentity(player.id)||!eligibleHumanTarget({
      isHuman:true,xp:player.xp,protectedUntil:game.beginnerProtectionUntil(player.id,now)
    },now))return;
    if(db.prepare(`SELECT 1 FROM orange_empire_attacks WHERE player_id=?
      AND (result IS NULL OR (week_start=? AND slot=?))`).get(player.id,weekStart,slot))return;

    const regular=commanders.filter(commander=>commander.id!==10);
    const last=db.prepare("SELECT commander_id FROM orange_empire_attacks WHERE commander_id<>10 ORDER BY launched_at DESC,id DESC LIMIT 1").pluck().get();
    const next=(regular.findIndex(commander=>commander.id===last)+1)%regular.length;
    const rotation=[...regular.slice(next),...regular.slice(0,next)];
    let selected;
    for(const commander of rotation){
      const state=JSON.parse(commander.state);
      const army=tactics.fullAttackArmy(state.army);
      if(army){selected={commander,state,army};break;}
    }
    const emperorFallback=!selected;
    if(emperorFallback){
      const commander=commanders.find(row=>row.id===10);
      const state=JSON.parse(commander.state);
      const army=tactics.fullAttackArmy(state.army);
      if(!army)return;
      selected={commander,state,army};
    }
    const {commander,state,army}=selected;
    if (!validAttackArmy(army)) return;
    const station = stationForLeader(db, player.id);
    const stationTarget = station && station.protection_until <= now &&
      ["building","built"].includes(station.spaceport_status) ? station : null;
    const target = stationTarget ? stations.find(s => s.id === stationTarget.station_id) : player;
    const distance = Math.max(1, Math.abs(commander.x - target.x), Math.abs(commander.y - target.y));
    const plan = db.prepare("SELECT plan FROM orange_empire_practice WHERE commander_id=?").get(commander.id)?.plan || "balanced";
    const combat = {combatProfileVersion,emperorFallback,upgrades:state.upgrades, knight:state.knight, protocols:state.protocols, plan, formation:tactics.formation(army,plan)};
    db.prepare(`INSERT INTO orange_empire_attacks
      (commander_id,player_id,week_start,slot,station_id,station_alliance_id,origin_x,origin_y,x,y,launched_at,arrives_at,army,combat)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(commander.id,player.id,weekStart,slot,
      stationTarget?.station_id ?? null,stationTarget?.alliance_id ?? null,commander.x,commander.y,target.x,target.y,now,
      now + distance * (now>=fasterAttacksAt?60000:300000),JSON.stringify(army),JSON.stringify(combat));
    for (const [unit, count] of Object.entries(army)) state.army[unit] -= count;
    db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state), commander.id);
  }).immediate();
}

function sameAlliance(db, first, second) {
  return !!db.prepare(`SELECT 1 FROM alliance_members a JOIN alliance_members b ON a.alliance_id=b.alliance_id
    WHERE a.user_id=? AND b.user_id=?`).get(first, second);
}

function sendSupport(db, game, userId, attackId, units, now, formationSlot, includeCyberKnight=false) {
  if (!combatEnabled()) return {error:"Orange Empire combat is disabled."};
  return db.transaction(() => {
    const attack = db.prepare("SELECT * FROM orange_empire_attacks WHERE id=? AND result IS NULL AND station_id IS NULL AND arrives_at>?").get(attackId, now);
    if (!attack || attack.player_id === userId || !sameAlliance(db, userId, attack.player_id)) {
      return {error:"Choose an incoming attack against an ally."};
    }
    const existing = db.prepare("SELECT sender_id FROM orange_empire_support WHERE attack_id=?").all(attackId);
    if (allianceDefense.reservedForAttack(db,attack.player_id) + allianceDefense.reserved(db,attack.player_id) >= maxSupport || existing.some(row => row.sender_id === userId)) return {error:"No reinforcement slot available."};
    const current = game.syncGame(userId, now);
    if (!current || !validAttackArmy(units) || Object.entries(units).some(([unit,count])=>count > (current.army[unit] || 0))) {
      return {error:"Choose available troops within the march population limit."};
    }
    const travel = 60000;
    if (now + travel > attack.arrives_at) return {error:"Reinforcements would arrive too late."};
    if(includeCyberKnight&&game.knightMissionBusy(userId))return {error:"Cyber Knight is already on a mission."};
    const snapshot=game.reinforcementFormation(userId,units,formationSlot);
    if(snapshot?.error)return snapshot;
    for (const [unit,count] of Object.entries(units)) current.army[unit] -= count;
    writeArmy(db,userId,current.army);
    const {lastInsertRowid} = db.prepare(`INSERT INTO orange_empire_support(attack_id,sender_id,army,arrives_at,travel_ms,formation_snapshot,knight_level,combat_profile_version)
      VALUES (?,?,?,?,?,?,?,?)`).run(attackId,userId,JSON.stringify(units),now+travel,travel,snapshot?JSON.stringify(snapshot):null,includeCyberKnight?game.knightLevelForReport(userId):0,combatProfileVersion);
    return {missionId:Number(lastInsertRowid), arrivesAt:now+travel};
  }).immediate();
}

function writeArmy(db,id,army) {
  db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(army),id);
}

function formation(army, rows) {
  return Object.entries(army).filter(([,count])=>count>0).map(([unit,count])=>({unit,count,row:rows[unit] || 1,column:rows.columns?.[unit]}));
}

function settleAttack(db, game, attack, now) {
  const attackerArmy = JSON.parse(attack.army);
  const support = db.prepare("SELECT * FROM orange_empire_support WHERE attack_id=? ORDER BY id").all(attack.id);
  const targetXp = db.prepare("SELECT xp FROM player_talents WHERE user_id=?").get(attack.player_id)?.xp;
  const station = attack.station_id && stationForLeader(db, attack.player_id);
  const snapshot = JSON.parse(attack.combat);
  const empireGate = attack.commander_id !== 10 || snapshot.emperorFallback===true || db.prepare(`SELECT 1 FROM alliance_space_stations s
    JOIN alliance_members m ON m.alliance_id=s.alliance_id WHERE m.user_id=?`).get(attack.player_id);
  const stationGate = !attack.station_id || (station?.station_id === attack.station_id &&
    station.alliance_id === attack.station_alliance_id && station.protection_until <= now &&
    ["building","built"].includes(station.spaceport_status));
  let result = {cancelled:true};
  if (combatEnabled() && !staffTestIdentity(attack.player_id) && empireGate && stationGate && eligibleHumanTarget({
    isHuman:true,xp:targetXp,protectedUntil:game.beginnerProtectionUntil(attack.player_id,now)
  },now)) {
    const stationTroops = attack.station_id ? db.prepare(`SELECT d.* FROM alliance_station_defenders d
      JOIN alliance_members m ON m.user_id=d.user_id AND m.alliance_id=d.alliance_id
      WHERE d.station_id=? AND d.alliance_id=? AND d.arrives_at<=? AND EXISTS(SELECT 1 FROM json_each(d.army) WHERE value>0) ORDER BY d.arrives_at,d.user_id`).all(attack.station_id,station.alliance_id,now) : [];
    const owner = stationTroops.find(row=>row.user_id===attack.player_id);
    const current = game.syncGame(attack.player_id,now);
    const homeArmy = attack.station_id ? JSON.parse(owner?.army || "{}") : current.army;
    const deployed = Object.fromEntries(Object.entries(homeArmy).filter(([unit,count])=>Object.hasOwn(playerTypes,unit)&&count>0));
    const npcGear = equipmentCombatBonuses(snapshot.knight?.equippedItems||{});
    const defender = humanDefense(game,attack.player_id,deployed,now,npcGear,undefined,owner?.knight_level,!attack.station_id);
    const stationed = attack.station_id ? [] : allianceDefense.stationed(db,game,attack.player_id,now,npcGear);
    const eligibleSupport = attack.station_id ? stationTroops.filter(row=>row!==owner).slice(0,maxSupport) :
      support.filter(row=>row.arrives_at<=now && row.recall_started_at==null && sameAlliance(db,row.sender_id,attack.player_id)).slice(0,maxSupport-stationed.length);
    const contingents = eligibleSupport.map(row=>({
      id:row.id ?? row.user_id,
      ...allianceDefense.supportDefense(game,row.sender_id ?? row.user_id,JSON.parse(row.army),now,npcGear,row.formation_snapshot,row.knight_level)
    }));
    const opposingGear = allianceDefense.opponentProtocolGear(defender.gear,[...stationed,...contingents]);
    const catalog = game.talentCatalog();
    const value = name => Math.max(0,(catalog.find(item=>item.name===name)?.values[(snapshot.protocols?.[name]||0)-1]||0)
      +(Number(npcGear.protocolBoosts?.[name]?.value)||0)-(Number(opposingGear.enemyProtocolDebuffs?.[name]?.value)||0));
    const seed = createHash("sha256").update("orange-empire:"+attack.id).digest().readUInt32LE(0);
    let rng = seed;
    result = fight(attackerArmy,deployed,snapshot.formation||formation(attackerArmy,defaultFormation()),{
      unitUpgrades:snapshot.upgrades, unitEffects:npcGear.unitEffects, enemyDebuffs:npcGear.enemyDebuffs,
      desertion:value("Battle Command"), allHealth:value("Reinforced Armor"), rangedAttack:value("Precision Fire"),
      infantryAttack:value("Infantry Command"), infantryHealth:value("Infantry Command"), mobileAttack:value("Mobile Warfare"),
      artilleryAttack:value("Heavy Artillery"), dodge:value("Evasion Protocol"), revive:value("Combat Recovery")
    },{
      combatProfileVersion:snapshot.combatProfileVersion??legacyCombatProfileVersion,
      playerDefense:true, trackCasualties:true, recordEffectiveDamage:true, trace:true,
      defenseGridLevel:attack.station_id?0:current.structures["Defense Grid"], hospitalSides:[1], defenderFormation:defender.formation, defenderBonuses:defender.bonuses,
      defenderContingents:[...stationed,...contingents], random:()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;}
    });
    if(stationed.length||contingents.length)result.defendingArmies=allianceDefense.summarize(game,result,[defender,...stationed,...contingents]);
    const wounds = (id, initial, survivors) => game.recordHospitalWounds(id,"orange-empire-defense",attack.id,
      Object.fromEntries(Object.entries(initial).map(([unit,count])=>[unit,Math.floor((count-(survivors[unit]||0))*0.3)])),
      "waiting",null,now);
    result.combatXp = Object.fromEntries(Object.entries(result.creditedKills)
      .map(([owner,kills])=>[owner,xpForKills(kills)]));
    result.combatXp.defender=awardHuman(db,attack.player_id,result.combatXp.defender);
    const commander = db.prepare("SELECT state FROM orange_empire_commanders WHERE id=?").get(attack.commander_id);
    const state = JSON.parse(commander.state);
    const beforeXp=state.xp;
    state.xp = Math.min(Number.MAX_SAFE_INTEGER,state.xp+(result.combatXp.attacker||0));
    result.combatXp.attacker=state.xp-beforeXp;
    db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state),attack.commander_id);
    tactics.recordBattle(db,snapshot.plan||"balanced",result,attackerArmy);
    wounds(attack.player_id,deployed,result.defenderSurvivors);
    if (!attack.station_id) {
      writeArmy(db,attack.player_id,{...homeArmy,...result.defenderSurvivors});
      if (result.victory) {
        result.cargoCapacity = calculateCargoCapacity(result.activeSurvivors);
        result.loot = calculateLoot(current.resources,result.cargoCapacity);
        result.totalLoot = Object.values(result.loot).reduce((sum,amount)=>sum+amount,0);
        if (result.totalLoot) {
          for (const [resource,amount] of Object.entries(result.loot)) {
            current.resources[resource]=(Number(current.resources[resource])||0)-amount;
          }
          db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
            .run(JSON.stringify(current.resources),attack.player_id);
        }
      }
    }
    const setStationArmy = db.prepare("UPDATE alliance_station_defenders SET army=? WHERE station_id=? AND user_id=?");
    const settleStationArmy = (id, contingentId, survivors) => {
      const stationed = {...survivors};
      const home = JSON.parse(game.runtime(id).army);
      let returned = false;
      for (const round of result.report) for (const event of round.events) {
        if (!event.deserted || event.side !== "defender" || event.contingentId !== contingentId) continue;
        stationed[event.unit] -= event.deserted;
        home[event.unit] = (home[event.unit] || 0) + event.deserted;
        returned = true;
      }
      if (returned) writeArmy(db,id,home);
      setStationArmy.run(JSON.stringify(stationed),attack.station_id,id);
    };
    for (const force of stationed) {
      const survivors=result.contingentSurvivors[force.id],key="support:"+force.id;
      result.combatXp[key]=awardHuman(db,force.ownerId,result.combatXp[key]);
      wounds(force.ownerId,force.army,survivors);
      allianceDefense.saveStationed(db,force,survivors,now);
    }
    if (owner) settleStationArmy(owner.user_id,undefined,result.defenderSurvivors);
    for (const row of eligibleSupport) {
      const id = row.sender_id ?? row.user_id;
      const survivors = result.contingentSurvivors[row.id ?? row.user_id];
      const ownerKey="support:"+(row.id ?? row.user_id);
      result.combatXp[ownerKey]=awardHuman(db,id,result.combatXp[ownerKey]);
      wounds(id,JSON.parse(row.army),survivors);
      if (attack.station_id) settleStationArmy(id,row.id ?? row.user_id,survivors);
      else db.prepare("UPDATE orange_empire_support SET army=? WHERE id=?").run(JSON.stringify(survivors),row.id);
    }
    if(!result.victory)result.defenseRewards=awardVictory(db,game,attack,result,defender,[...stationed,...contingents]);
    result.commanderKnightLevel = snapshot.knight?.level || 1;
    result.participants = {
      attacker:{kind:"orange",commanderId:attack.commander_id,level:maxPlayerLevel+5,protocolTiers:snapshot.protocols||{},
        coordinates:{x:attack.origin_x,y:attack.origin_y}},
      defender:game.battleParticipant(attack.player_id,{x:attack.x,y:attack.y}),
    };
    result.knights = {
      attacker:{kind:attack.commander_id===10?"emperor":"inferno",commanderId:attack.commander_id,level:result.commanderKnightLevel,equipped:snapshot.knight?.equippedItems||{}},
      defender:defender.knight
    };
  }
  const travel = attack.arrives_at - attack.launched_at;
  db.prepare("UPDATE orange_empire_attacks SET result=?,returns_at=? WHERE id=?").run(JSON.stringify(result),now+travel,attack.id);
  db.prepare("UPDATE orange_empire_support SET returns_at=?+travel_ms WHERE attack_id=? AND returns_at IS NULL").run(now,attack.id);
}

function settle(db, game, now) {
  for (const attack of db.prepare("SELECT * FROM orange_empire_attacks WHERE returned_at IS NULL AND returns_at<=? ORDER BY returns_at,id").all(now)) {
    const {state:raw} = db.prepare("SELECT state FROM orange_empire_commanders WHERE id=?").get(attack.commander_id);
    const state = JSON.parse(raw);
    const result = JSON.parse(attack.result);
    for (const [unit,count] of Object.entries(result.cancelled ? JSON.parse(attack.army) : result.survivors)) {
      state.army[unit] = (state.army[unit] || 0) + count;
    }
    if (result.victory && !attack.station_id) {
      for (const [resource,amount] of Object.entries(result.loot||{})) {
        if (amount>0) state.resources[resource]=(state.resources[resource]||0)+amount;
      }
    }
    db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state),attack.commander_id);
    db.prepare("UPDATE orange_empire_attacks SET returned_at=returns_at WHERE id=?").run(attack.id);
  }
  for (const row of db.prepare("SELECT * FROM orange_empire_support WHERE returned_at IS NULL AND returns_at<=? ORDER BY returns_at,id").all(now)) {
    const current = game.syncGame(row.sender_id,row.returns_at);
    for (const [unit,count] of Object.entries(JSON.parse(row.army))) current.army[unit] = (current.army[unit] || 0) + count;
    writeArmy(db,row.sender_id,current.army);
    db.prepare("UPDATE orange_empire_support SET returned_at=returns_at WHERE id=?").run(row.id);
  }
  db.transaction(()=>{
    for (const attack of db.prepare("SELECT * FROM orange_empire_attacks WHERE result IS NULL AND arrives_at<=? ORDER BY arrives_at,id").all(now)) {
      settleAttack(db,game,attack,attack.arrives_at);
    }
  }).immediate();
}

function mapAttacks(db, userId) {
  if (!combatEnabled()) return [];
  return db.prepare(`SELECT a.army AS dispatched_army,a.combat AS combat_snapshot,a.id,a.commander_id,a.player_id,a.station_id,a.origin_x,a.origin_y,a.x,a.y,a.launched_at,a.arrives_at,u.username,
      (SELECT COUNT(*) FROM orange_empire_support s WHERE s.attack_id=a.id AND s.returns_at IS NULL) AS support_count,
      EXISTS(SELECT 1 FROM orange_empire_support s WHERE s.attack_id=a.id AND s.sender_id=?) AS joined
    FROM orange_empire_attacks a JOIN users u ON u.id=a.player_id
    WHERE a.result IS NULL AND (a.player_id=? OR a.player_id IN (
      SELECT ally.user_id FROM alliance_members me JOIN alliance_members ally ON ally.alliance_id=me.alliance_id WHERE me.user_id=?))
    ORDER BY a.arrives_at,a.id`).all(userId,userId,userId)
    .map(({dispatched_army,combat_snapshot,...row})=>({...row,
      population:armyPopulation(JSON.parse(dispatched_army||"{}"),JSON.parse(combat_snapshot||"{}").combatProfileVersion??legacyCombatProfileVersion)}));
}

function reports(db,userId,limit=20,includeReplay=false) {
  return db.prepare(`SELECT a.id,a.commander_id,a.player_id,a.station_id,a.arrives_at,
      a.x,a.y,a.origin_x,a.origin_y,a.army AS dispatched_army,json_extract(a.result,'$.cancelled') AS cancelled, json_extract(a.result,'$.victory') AS victory,
      json_extract(a.result,'$.loot') AS loot,json_extract(a.result,'$.totalLoot') AS totalLoot,
      json_extract(a.result,'$.combatProfileVersion') AS combatProfileVersion, json_extract(a.result,'$.cargoCapacity') AS cargoCapacity, json_extract(a.result,'$.report') AS report, json_extract(a.result,'$.knights') AS knights, json_extract(a.result,'$.traceVersion') AS traceVersion,
      json_extract(a.result,'$.participants') AS participants,json_extract(a.result,'$.combatXp') AS combatXp,
      json_extract(a.result,'$.defenseRewards') AS defenseRewards,
      json_extract(a.result,'$.survivors') AS survivors,json_extract(a.result,'$.defenderSurvivors') AS defenderSurvivors,
      json_extract(a.result,'$.defendingArmies') AS defendingArmies
    FROM orange_empire_attacks a WHERE a.result IS NOT NULL AND (a.player_id=? OR EXISTS
      (SELECT 1 FROM orange_empire_support s WHERE s.attack_id=a.id AND s.sender_id=?) OR
      EXISTS (SELECT 1 FROM json_each(a.result,'$.defenseRewards') WHERE json_extract(value,'$.userId')=?) OR
      (a.station_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM json_each(a.result,'$.contingentSurvivors') WHERE CAST(key AS INTEGER)=?
      )))
    ORDER BY a.arrives_at DESC,a.id DESC LIMIT ?`).all(userId,userId,userId,userId,limit)
    .map(({cancelled,victory,loot,totalLoot,cargoCapacity,report,knights,traceVersion,combatProfileVersion,participants,combatXp,defenseRewards,survivors,defenderSurvivors,defendingArmies,dispatched_army,...row})=>{
      const rounds=JSON.parse(report||"[]");
      return {...row,units:JSON.parse(dispatched_army||"{}"),result:{
        combatProfileVersion,cancelled:!!cancelled,victory:!!victory,...(loot?{loot:JSON.parse(loot),totalLoot,cargoCapacity}:{}),
        report:rounds.map(round=>({
          round:round.round,events:(round.events||[]).filter(event=>event.deserted>0)
        })).filter(round=>round.events.length),
        ...(includeReplay?{survivors:JSON.parse(survivors||"null"),defenderSurvivors:JSON.parse(defenderSurvivors||"null"),defendingArmies:JSON.parse(defendingArmies||"null"),defenseRewards:defenseRewards?JSON.parse(defenseRewards):null,participants:participants?JSON.parse(participants):null,combatXp:combatXp?JSON.parse(combatXp):null,knights:knights?JSON.parse(knights):null,replay:traceVersion?{traceVersion,report:rounds}:null}:{})
      }};
    });
}

module.exports = {attackScheduleStartsAt, schedule, sendSupport, settle, mapAttacks, reports};
