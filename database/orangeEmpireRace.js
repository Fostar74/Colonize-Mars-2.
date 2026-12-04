const {dayMs,periodAt}=require("../src/shared/hiddenFortress");
const {marchLimit,defaultFormation}=require("../src/shared/formations");
const spaceStations=require("../src/shared/spaceStations");
const tactics=require("./orangeEmpireTactics");
const rules=require("./earthStationRules");
const earth=require("./earthChapter");
const missions=require("./alienMissionRules");
const {xpForKills}=require("./combatXp");

function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS orange_empire_crystal_wallets (
    commander_id INTEGER PRIMARY KEY REFERENCES orange_empire_commanders(id),
    green INTEGER NOT NULL DEFAULT 0,red INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS orange_empire_crystal_bank (
    alliance_id TEXT PRIMARY KEY REFERENCES orange_empire_alliance(id),
    green_balance INTEGER NOT NULL DEFAULT 0,red_balance INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS orange_empire_station (
    alliance_id TEXT PRIMARY KEY REFERENCES orange_empire_alliance(id),
    station_id INTEGER NOT NULL UNIQUE,unlocked_at INTEGER NOT NULL,protection_until INTEGER NOT NULL,
    plasma_wall_level INTEGER NOT NULL DEFAULT 0,plasma_wall_status TEXT NOT NULL DEFAULT 'not_started',
    plasma_wall_started_at INTEGER,spaceport_status TEXT NOT NULL DEFAULT 'not_started',spaceport_started_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS orange_empire_alien_missions (
    id INTEGER PRIMARY KEY,commander_id INTEGER NOT NULL REFERENCES orange_empire_commanders(id),
    day INTEGER NOT NULL,slot INTEGER NOT NULL,level INTEGER NOT NULL,started_at INTEGER NOT NULL,
    result TEXT NOT NULL, UNIQUE(commander_id,day,slot)
  );
  CREATE TABLE IF NOT EXISTS orange_empire_race_activation (
    id INTEGER PRIMARY KEY CHECK(id=1),first_week INTEGER NOT NULL
  )`);
  if(process.env.ORANGE_EMPIRE_ENABLED==="true")db.prepare("INSERT OR IGNORE INTO orange_empire_race_activation VALUES (1,?)").run(periodAt(Date.now()).week);
}

function earn(db,id,{green,red}) {
  if(!green&&!red)return;
  db.prepare(`INSERT INTO orange_empire_crystal_wallets VALUES (?,?,?) ON CONFLICT(commander_id)
    DO UPDATE SET green=green+excluded.green,red=red+excluded.red`).run(id,green,red);
}

function settleHospital(state,now) {
  const queue=state.alienHospital||[];
  let changed=false;
  for(const entry of queue){
    const pending=Math.min(entry.count,Math.max(0,Math.ceil((entry.end-now)/missions.trainingMs(entry.unit))));
    if(pending===entry.count)continue;
    state.army[entry.unit]=(state.army[entry.unit]||0)+entry.count-pending;
    entry.count=pending;
    changed=true;
  }
  if(changed)state.alienHospital=queue.filter(entry=>entry.count);
  return changed;
}

function admit(state,wounds,now) {
  if(!Object.keys(wounds).length)return;
  state.alienHospital ||= [];
  let end=Math.max(now,state.alienHospital.at(-1)?.end||0);
  for(const [unit,count] of Object.entries(wounds)){
    end+=count*missions.trainingMs(unit);
    state.alienHospital.push({unit,count,end});
  }
}

function runMissions(db,game,now) {
  const {day}=periodAt(now);
  const slot=Math.floor((now-day)/(dayMs/missions.dailyLimit));
  const used=db.prepare("SELECT slot FROM orange_empire_alien_missions WHERE commander_id=? AND day=?");
  const busy=db.prepare(`SELECT 1 FROM orange_empire_attacks WHERE commander_id=? AND returned_at IS NULL
    AND (returns_at IS NULL OR returns_at>?) LIMIT 1`);
  const insert=db.prepare("INSERT INTO orange_empire_alien_missions(commander_id,day,slot,level,started_at,result) VALUES (?,?,?,?,?,'{}')");
  const saveReport=db.prepare("UPDATE orange_empire_alien_missions SET result=? WHERE id=?");
  const saveState=db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?");
  const bank=db.prepare("SELECT red_balance FROM orange_empire_crystal_bank WHERE alliance_id=?").get(rules.orangeId);
  const formation=defaultFormation();
  for(const row of db.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all()){
    const state=JSON.parse(row.state);
    const recovered=settleHospital(state,now);
    const slots=used.all(row.id,day);
    if(!state.knight?.level||busy.get(row.id,now)||slots.some(played=>played.slot===slot)||slots.length>=missions.dailyLimit){
      if(recovered)saveState.run(JSON.stringify(state),row.id);
      continue;
    }
    const army=tactics.balancedArmy(state.army,marchLimit,true);
    if(!Object.keys(army).length){
      if(recovered)saveState.run(JSON.stringify(state),row.id);
      continue;
    }
    const highest=state.alienHighestDefeated||0;
    const level=highest>=19&&Number(bank?.red_balance||0)>=100?19:Math.min(20,highest+1);
    const missionId=Number(insert.run(row.id,day,slot,level,now).lastInsertRowid);
    const groups=Object.entries(army).map(([unit,count])=>({unit,count,row:formation[unit]}));
    const result=game.fightOrangeAlienBase(state,level,army,groups);
    const wounded=missions.woundedTroops(army,result.survivors);
    for(const [unit,count] of Object.entries(army)){
      state.army[unit]-=count-Number(result.survivors?.[unit]||0);
    }
    admit(state,wounded,now);
    state.alienPrestige=(state.alienPrestige||0)+1;
    let crystals={green:0,red:0},reward=null;
    if(result.victory){
      state.alienHighestDefeated=Math.max(highest,level);
      state.alienVictories=(state.alienVictories||0)+1;
      state.xp=Math.min(Number.MAX_SAFE_INTEGER,Number(state.xp||0)+level*1000);
      crystals=missions.crystalReward(level);
      earn(db,row.id,crystals);
      (state.alienGearInventory ||= []).push(missions.equipmentReward(level,"orange-alien-"+missionId));
      reward=missions.secondaryReward(level,missionId);
      if(reward.type==="crafting")state.alienCraftingPoints=(state.alienCraftingPoints||0)+reward.amount;
      if(reward.type==="resources")for(const resource of ["Gold","Iron","Water","Solar"])state.resources[resource]=(state.resources[resource]||0)+reward.amount;
      if(reward.type==="army")state.army[reward.unit]=(state.army[reward.unit]||0)+reward.amount;
    }else{
      state.xp=Math.min(Number.MAX_SAFE_INTEGER,Number(state.xp||0)+xpForKills(result.creditedKills?.attacker));
    }
    saveState.run(JSON.stringify(state),row.id);
    saveReport.run(JSON.stringify({victory:result.victory,army,survivors:result.survivors,wounded,crystals,reward}),missionId);
  }
}

function progress(db) {
  const row=db.prepare("SELECT * FROM orange_empire_station WHERE alliance_id=?").get(rules.orangeId);
  const bank=db.prepare("SELECT * FROM orange_empire_crystal_bank WHERE alliance_id=?").get(rules.orangeId);
  const rank=rules.eligibleAlliances(db,true).find(alliance=>alliance.id===rules.orangeId)?.rank||null;
  return {
    rank, stationId:row?.station_id||null,green:Number(bank?.green_balance||0),red:Number(bank?.red_balance||0),
    plasmaWallLevel:row?.plasma_wall_level||0,
    wallCompletesAt:row?.plasma_wall_status==="building"?row.plasma_wall_started_at+rules.wallDuration:null,
    spaceportStatus:row?.spaceport_status||"not_started",
    spaceportCompletesAt:row?.spaceport_status==="building"?row.spaceport_started_at+rules.spaceshipDuration:null,
  };
}

function build(db,now) {
  if(!db.prepare("SELECT 1 FROM orange_empire_commanders WHERE id=10 AND alliance_id=?").get(rules.orangeId))return;
  const bank=db.prepare("SELECT * FROM orange_empire_crystal_bank WHERE alliance_id=?").get(rules.orangeId);
  const station=db.prepare("SELECT * FROM orange_empire_station WHERE alliance_id=?").get(rules.orangeId);
  if(!station){
    if(Number(bank?.green_balance||0)<rules.stationGreen||!rules.eligibleAlliances(db,true).some(row=>row.id===rules.orangeId))return;
    const free=spaceStations.find(({id})=>!rules.stationClaimed(db,id));
    if(!free)return;
    db.prepare("UPDATE orange_empire_crystal_bank SET green_balance=green_balance-? WHERE alliance_id=?").run(rules.stationGreen,rules.orangeId);
    db.prepare("INSERT INTO orange_empire_station(alliance_id,station_id,unlocked_at,protection_until) VALUES (?,?,?,?)")
      .run(rules.orangeId,free.id,now,now+rules.wallDuration);
    return;
  }
  const kind=station.plasma_wall_level<rules.maxWallLevel?"plasma-wall":"spaceport";
  const project=rules.quote(station,kind,bank);
  if(project.error)return;
  db.prepare("UPDATE orange_empire_crystal_bank SET green_balance=green_balance-?,red_balance=red_balance-? WHERE alliance_id=?")
    .run(project.cost.green,project.cost.red,rules.orangeId);
  db.prepare(`UPDATE orange_empire_station SET ${project.statusColumn}='building',${project.startColumn}=? WHERE alliance_id=?`)
    .run(now,rules.orangeId);
}

function tick(db,game,now) {
  if(process.env.ORANGE_EMPIRE_ENABLED!=="true")return;
  db.transaction(()=>{
    rules.finishWall(db,"orange_empire_station",now);
    earth.completeSpaceships(db,now);
    if(!db.prepare("SELECT 1 FROM orange_empire_alliance WHERE id=?").get(rules.orangeId))return;
    runMissions(db,game,now);
    db.prepare(`INSERT INTO orange_empire_crystal_bank
      SELECT ?,COALESCE(SUM(green),0),COALESCE(SUM(red),0) FROM orange_empire_crystal_wallets HAVING SUM(green)>0 OR SUM(red)>0
      ON CONFLICT(alliance_id) DO UPDATE SET green_balance=green_balance+excluded.green_balance,red_balance=red_balance+excluded.red_balance`)
      .run(rules.orangeId);
    db.prepare("UPDATE orange_empire_crystal_wallets SET green=0,red=0 WHERE green<>0 OR red<>0").run();
    build(db,now);
  }).immediate();
}

module.exports={migrate,earn,tick,progress};
