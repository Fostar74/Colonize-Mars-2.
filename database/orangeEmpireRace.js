const {periodAt}=require("../src/shared/hiddenFortress");
const spaceStations=require("../src/shared/spaceStations");
const rules=require("./earthStationRules");
const earth=require("./earthChapter");
const {trainingMs}=require("./alienMissionRules");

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
    const pending=Math.min(entry.count,Math.max(0,Math.ceil((entry.end-now)/trainingMs(entry.unit))));
    if(pending===entry.count)continue;
    state.army[entry.unit]=(state.army[entry.unit]||0)+entry.count-pending;
    entry.count=pending;
    changed=true;
  }
  if(changed)state.alienHospital=queue.filter(entry=>entry.count);
  return changed;
}

function settleHospitals(db,now) {
  const saveState=db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?");
  for(const row of db.prepare(`SELECT id,state FROM orange_empire_commanders
    WHERE json_array_length(state,'$.alienHospital')>0`).all()){
    const state=JSON.parse(row.state);
    if(settleHospital(state,now))saveState.run(JSON.stringify(state),row.id);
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

function tick(db,now) {
  if(process.env.ORANGE_EMPIRE_ENABLED!=="true")return;
  db.transaction(()=>{
    rules.finishWall(db,"orange_empire_station",now);
    earth.completeSpaceships(db,now);
    if(!db.prepare("SELECT 1 FROM orange_empire_alliance WHERE id=?").get(rules.orangeId))return;
    settleHospitals(db,now);
    db.prepare(`INSERT INTO orange_empire_crystal_bank
      SELECT ?,COALESCE(SUM(green),0),COALESCE(SUM(red),0) FROM orange_empire_crystal_wallets HAVING SUM(green)>0 OR SUM(red)>0
      ON CONFLICT(alliance_id) DO UPDATE SET green_balance=green_balance+excluded.green_balance,red_balance=red_balance+excluded.red_balance`)
      .run(rules.orangeId);
    db.prepare("UPDATE orange_empire_crystal_wallets SET green=0,red=0 WHERE green<>0 OR red<>0").run();
    build(db,now);
  }).immediate();
}

module.exports={migrate,earn,tick,progress};
