const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {execFileSync}=require("node:child_process");
const SQLite=require("better-sqlite3");
const {armyPopulation}=require("../src/shared/unitProfiles");

test("legacy dispatch flags and queued attacks cannot launch after restarting",()=>{
  const dir=mkdtempSync(join(tmpdir(),"orange-empire-schedule-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED="true";
  process.env.ORANGE_EMPIRE_ATTACKS_ENABLED="true";
  const Game=require("../database/database"),game=new Game(),sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const start=Date.UTC(2026,11,1,10);
    const {userId}=game.createUser("queued@example.test","Queued","fixture");
    game.advanceOrangeEmpire(start);
    sql.prepare("DELETE FROM orange_empire_migrations WHERE version=342").run();
    const getCommander = sql.prepare("SELECT state FROM orange_empire_commanders WHERE id=10").pluck();
    const original = JSON.parse(getCommander.get());
    const mine = "Gold Synthesizer";
    sql.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=10")
      .run(JSON.stringify({...original,structures:{...original.structures,[mine]:30}}));
    sql.prepare("INSERT INTO orange_empire_dispatch_days VALUES (?,?)").run(start,start);
    sql.prepare("INSERT INTO orange_empire_dispatch_queue(day_start,position,player_id) VALUES (?,0,?)").run(start,userId);
    execFileSync(process.execPath,["-e",`
      const game=new (require("./database/database"))();
      game.advanceOrangeEmpire(${start});
      game.advanceCampaignTimeline(${start+7200000});
      game.close();
    `],{env:process.env});
    assert.equal(sql.prepare("SELECT COUNT(*) FROM orange_empire_attacks").pluck().get(),0);
    assert.equal(sql.prepare("SELECT COUNT(*) FROM orange_empire_rallies").pluck().get(),0);
    assert.ok(sql.prepare("SELECT processed_at FROM orange_empire_dispatch_queue").pluck().get());
    assert.deepEqual(JSON.parse(getCommander.get()),original);
  }finally{sql.close();game.close();rmSync(dir,{recursive:true,force:true});}
});

test("a full march rearranges weighted units when the balanced mix falls short",()=>{
  const {fullAttackArmy}=require("../database/orangeEmpireTactics");
  const army={"Hover Drone Rider":20000,"Particle Blaster":20000};
  const selected=fullAttackArmy(army);
  assert.equal(armyPopulation(selected),50000);
  assert.ok(Object.entries(selected).every(([unit,count])=>count<=army[unit]));
  assert.equal(fullAttackArmy({"Hover Drone Rider":20000}),null);
});


test("exact weighted dispatch retains a ranged and heavy role instead of filling from the first weight",()=>{
  const {fullAttackArmy}=require("../database/orangeEmpireTactics");
  const stock={"Railgunner":60000,"Hover Drone Rider":20000,"Particle Blaster":20000,"Rover Scout":2000};
  const selected=fullAttackArmy(stock);
  assert.equal(armyPopulation(selected),50000);
  assert.ok(selected["Particle Blaster"]>0&&selected["Rover Scout"]>0&&selected["Railgunner"]>0&&selected["Hover Drone Rider"]>0);
  assert.ok(Object.entries(selected).every(([unit,n])=>n<=stock[unit]));
});
