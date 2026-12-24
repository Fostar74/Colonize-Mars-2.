const assert=require("node:assert/strict");
const {test}=require("node:test");
const genesis=require("../database/genesisPlanning");
const {trainingMs}=require("../src/shared/genesis");
const {holidayStatus,restrictHolidayAccess}=require("../src/shared/holidayAccess");

test("GENESIS plans, training, reserves and placed-base slots have distinct lifecycles",()=>{
  const SQLite=require("better-sqlite3");
  const db=new SQLite(":memory:");
  try{
    db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY);
      CREATE TABLE alliances(id INTEGER PRIMARY KEY);
      CREATE TABLE alliance_members(user_id INTEGER PRIMARY KEY,alliance_id INTEGER);
      CREATE TABLE alien_campaign(user_id INTEGER PRIMARY KEY,highest_defeated INTEGER);
      CREATE TABLE player_red_crystals(user_id INTEGER PRIMARY KEY,balance INTEGER);
      CREATE TABLE game_progress(user_id INTEGER PRIMARY KEY,resources TEXT,last_saved TEXT);
      INSERT INTO alliances VALUES (1);`);
    genesis.migrate(db);
    const initial={Gold:105000,Iron:105000,Water:105000,Solar:105000};
    for(let id=1;id<=6;id++){
      db.prepare("INSERT INTO users VALUES (?)").run(id);
      db.prepare("INSERT INTO alliance_members VALUES (?,1)").run(id);
      db.prepare("INSERT INTO alien_campaign VALUES (?,?)").run(id,id===6?19:20);
      db.prepare("INSERT INTO player_red_crystals VALUES (?,?)").run(id,id===5?0:1);
      db.prepare("INSERT INTO game_progress VALUES (?, ?, NULL)").run(id,JSON.stringify(initial));
    }
    const progress=id=>JSON.parse(db.prepare("SELECT resources FROM game_progress WHERE user_id=?").pluck().get(id));
    const crystal=id=>db.prepare("SELECT balance FROM player_red_crystals WHERE user_id=?").pluck().get(id);
    const game={syncGame:id=>({resources:progress(id)})};
    const start=Date.parse("2026-12-24T20:00:00Z");
    assert.equal(trainingMs,72*3600000);
    genesis.savePlan(db,1,"predator");
    assert.deepEqual(progress(1),initial);
    assert.equal(genesis.preview(db,1,start).owned,null);
    assert.equal(genesis.forPlacedBase(db,{kind:"station",id:1,allianceId:1}),null);
    assert.match(genesis.train(db,game,6,"predator",start).error,/level 20/);
    assert.match(genesis.train(db,game,5,"predator",start).error,/red crystal/);
    assert.equal(crystal(6),1);
    assert.deepEqual(progress(5),initial);
    for(const [index,type] of ["predator","behemoth","phantom","sentinel","predator"].entries()){
      const id=index+1;
      db.prepare("UPDATE player_red_crystals SET balance=1 WHERE user_id=?").run(id);
      const result=genesis.train(db,game,id,type,start);
      assert.equal(result.deploymentAvailable,false);
      assert.deepEqual(result.owned,{defender:type,startedAt:start,completesAt:start+trainingMs,status:"training"});
      assert.equal(crystal(id),0);
      assert.deepEqual(progress(id),{Gold:5000,Iron:5000,Water:5000,Solar:5000});
    }
    assert.match(genesis.train(db,game,1,"phantom",start).error,/already own/);
    genesis.migrate(db);
    assert.equal(genesis.preview(db,1,start+trainingMs-1).owned.status,"training");
    assert.equal(genesis.preview(db,1,start+trainingMs).owned.status,"reserve");
    const base=genesis.forPlacedBase(db,{kind:"alliance-base",id:7,allianceId:1});
    assert.deepEqual(base.healthBonuses(),{});
    assert.equal(base.deploy(1,start+trainingMs-1),false);
    for(let id=1;id<=4;id++)assert.equal(base.deploy(id,start+trainingMs),true);
    assert.equal(base.deploy(5,start+trainingMs),false);
    assert.deepEqual(base.healthBonuses(),{infantry:5,artillery:5,ranged:5,mobile:5});
    assert.equal(base.removeFallen(1),true);
    assert.equal(base.healthBonuses().infantry,undefined);
    assert.equal(base.deploy(5,start+trainingMs),true);
    assert.equal(crystal(5),0);
    db.exec("DELETE FROM alliance_members WHERE user_id=5");
    assert.equal(base.healthBonuses().infantry,undefined);
  }finally{db.close();}
});

test("holiday API restriction uses inclusive start and exclusive end even for existing sessions",t=>{
  const {closesAt,opensAt}=holidayStatus();
  for(const [now,closed] of [[closesAt-1,false],[closesAt,true],[opensAt-1,true],[opensAt,false]]){
    const clock=t.mock.method(Date,"now",()=>now);
    let next=false,code,body;
    const response={set(){return this;},status(value){code=value;return this;},json(value){body=value;}};
    restrictHolidayAccess({headers:{authorization:"Bearer existing-session"}},response,()=>{next=true;});
    assert.equal(next,!closed);
    assert.equal(holidayStatus().closed,closed);
    if(closed){assert.equal(code,503);assert.equal(body.code,"HOLIDAY_CLOSURE");}
    clock.mock.restore();
  }
});
