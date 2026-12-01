const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {execFileSync}=require("node:child_process");
const SQLite=require("better-sqlite3");
const {commanderXpThresholds}=require("../src/shared/playerTargeting");
const {armyPopulation}=require("../src/shared/unitProfiles");

test("Orange Empire preserves daily XP order and 30-minute dispatch spacing across downtime",()=>{
  const dir=mkdtempSync(join(tmpdir(),"orange-empire-schedule-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED="true";
  process.env.ORANGE_EMPIRE_ATTACKS_ENABLED="true";
  const Game=require("../database/database"),game=new Game(),sql=new SQLite(process.env.DATABASE_PATH);
  const day=86400000,step=1800000;
  const tuesday=Date.UTC(2026,11,1),start=tuesday+20*step,thursday=start+2*day;
  const maxXp=commanderXpThresholds.at(-1);
  const attacks=()=>sql.prepare("SELECT * FROM orange_empire_attacks ORDER BY id").all();
  const player=(name,xp,beginner=false)=>{
    const {userId}=game.createUser(name+"@example.test",name,"fixture");
    sql.prepare("UPDATE users SET created_at=? WHERE id=?").run(beginner?"2026-11-30 00:00:00":"2020-01-01 00:00:00",userId);
    game.awardPlayerXp(userId,xp);
    return userId;
  };
  const restartAt=now=>execFileSync(process.execPath,["-e",`
    const game=new (require("./database/database"))();
    game.scheduleOrangeEmpireAttacks(${now});game.close();
  `],{env:process.env});
  try{
    const lowest=player("Lowest",maxXp);
    const first=player("First",maxXp+20);
    const tied=player("Tied",maxXp+20);
    const middle=player("Middle",maxXp+10);
    const lower=player("LowerLevel",maxXp-1);
    const beginner=player("Beginner",maxXp+40,true);
    const late=player("Late",0);
    sql.prepare("INSERT INTO alliance_market_buffs(user_id,kind,expires_at) VALUES (?,'protection',?)").run(first,start+day);
    const target={username:"First",...sql.prepare("SELECT x,y FROM base_positions WHERE user_id=?").get(first)};
    assert.match(game.launchPlayerAttack(tied,{"Explorer Trooper":1},null,target,false,true).error,/Plasma Shield/);
    game.advanceOrangeEmpire(tuesday-day);
    for(const time of [start-1,tuesday,tuesday-day,start-day])game.scheduleOrangeEmpireAttacks(time);
    assert.equal(attacks().length,0);

    game.scheduleOrangeEmpireAttacks(start);
    game.scheduleOrangeEmpireAttacks(start);
    assert.deepEqual(attacks().map(a=>[a.player_id,a.launched_at]),[[first,start]]);
    assert.deepEqual(sql.prepare("SELECT player_id FROM orange_empire_dispatch_queue WHERE day_start=? ORDER BY position").pluck().all(tuesday),
      [first,tied,middle,lowest]);
    game.awardPlayerXp(lowest,1000);
    game.awardPlayerXp(late,maxXp+2000);
    game.scheduleOrangeEmpireAttacks(start+step);
    assert.deepEqual(attacks().map(a=>a.player_id),[first,tied]);
    const delayed=start+5*step+1000;
    restartAt(delayed);
    restartAt(delayed);
    game.scheduleOrangeEmpireAttacks(delayed+step-1);
    assert.deepEqual(attacks().map(a=>[a.player_id,a.launched_at]),[[first,start],[tied,start+step],[middle,delayed]]);
    restartAt(delayed+step);
    assert.deepEqual(attacks().map(a=>[a.player_id,a.launched_at]),[[first,start],[tied,start+step],[middle,delayed],[lowest,delayed+step]]);
    for(const attack of attacks()){
      assert.equal(attack.slot,1);
      assert.equal(attack.commander_id,1);
      assert.ok(armyPopulation(JSON.parse(attack.army))<=50000);
      assert.equal(attack.arrives_at-attack.launched_at,300000*Math.max(1,Math.abs(attack.x-attack.origin_x),Math.abs(attack.y-attack.origin_y)));
    }
    assert.equal(game.beginnerProtectionUntil(beginner,start)>start,true);
    game.advanceCampaignTimeline(start+day);
    assert.notEqual(JSON.parse(attacks().find(a=>a.player_id===first).result).cancelled,true);
    game.scheduleOrangeEmpireAttacks(start+day);
    game.scheduleOrangeEmpireAttacks(thursday-1);
    assert.equal(attacks().length,4);
    const lateThursday=thursday+13*3600000+45*60000;
    restartAt(lateThursday);
    restartAt(lateThursday);
    assert.deepEqual(attacks().slice(4).map(a=>[a.player_id,a.slot,a.launched_at]),[[late,2,lateThursday]]);
    const fast=attacks().at(-1);
    assert.equal(fast.arrives_at-fast.launched_at,60000*Math.max(1,Math.abs(fast.x-fast.origin_x),Math.abs(fast.y-fast.origin_y)));
    const original=attacks()[0];
    assert.equal(original.returns_at-original.arrives_at,original.arrives_at-original.launched_at);
    game.scheduleOrangeEmpireAttacks(tuesday+3*day);
    assert.equal(attacks().length,5);
    assert.ok(attacks().every(a=>a.player_id!==lower&&a.player_id!==beginner));
  }finally{sql.close();game.close();rmSync(dir,{recursive:true,force:true});}
});
