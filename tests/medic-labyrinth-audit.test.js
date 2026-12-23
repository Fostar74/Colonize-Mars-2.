const {test}=require("node:test");
const assert=require("node:assert/strict");
const SQLite=require("better-sqlite3");
const {audit}=require("../scripts/audit-medic-and-labyrinth");
const {battleWounds}=require("../database/alienMissionRules");
test("read-only audit identifies the specified report and actual compensation balance",()=>{
  const db=new SQLite(":memory:");
  try{
    db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT);
      CREATE TABLE labyrinth_players(user_id INTEGER,mission_day TEXT,missions_today INTEGER,bonus_battles INTEGER,combat_room INTEGER);
      CREATE TABLE labyrinth_attempt_compensation(grant_id TEXT,user_id INTEGER,amount INTEGER,granted_at INTEGER);
      CREATE TABLE alien_missions(id INTEGER PRIMARY KEY,user_id INTEGER,level INTEGER,army TEXT,result TEXT,resolved_at INTEGER,returned_at INTEGER);
      INSERT INTO users VALUES(1,'MazeRunner'),(2,'KakaMarianka');
      INSERT INTO labyrinth_players VALUES(1,'2026-12-23',10,6,295);
      INSERT INTO labyrinth_attempt_compensation VALUES('maze-runner-floor-30-5-compensation-2026-12-23',1,6,1);`);
    const units={Railgunner:5103,"Hoverbike Rider":1858,"Hover Drone Rider":1500},time=Date.UTC(2026,11,23,14);
    const result={...battleWounds(units,{}, {alien_medic:true}),combatProfileVersion:2,survivors:{}};
    db.prepare("INSERT INTO alien_missions VALUES(7,2,20,?,?,?,?)").run(JSON.stringify({units}),JSON.stringify(result),time,time);
    const before=db.totalChanges;
    const output=audit(db);
    assert.equal(output.exactMatch,true);
    assert.deepEqual(output.medic,{id:7,level:20,lostPopulation:21535,revivedUnits:4230,losses:21535,revived:10767,hospital:6458,permanent:4310,returned:true});
    assert.equal(output.labyrinth.extra,6);
    assert.equal(output.labyrinth.granted,6);
    assert.equal(db.totalChanges,before);
  }finally{db.close();}
});
