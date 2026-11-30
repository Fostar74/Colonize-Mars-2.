const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {execFileSync}=require("node:child_process");
const SQLite=require("better-sqlite3");
const {commanderXpThresholds}=require("../src/shared/playerTargeting");
const {armyPopulation}=require("../src/shared/unitProfiles");

test("Orange Empire schedules only the exact Tuesday and Thursday UTC windows",()=>{
  const dir=mkdtempSync(join(tmpdir(),"orange-empire-schedule-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED="true";
  process.env.ORANGE_EMPIRE_ATTACKS_ENABLED="true";
  const Game=require("../database/database");
  const game=new Game(),sql=new SQLite(process.env.DATABASE_PATH);
  const day=86400000,tuesday=Date.UTC(2026,11,1),wednesday=tuesday+day,thursday=tuesday+2*day,friday=tuesday+3*day;
  const maxXp=commanderXpThresholds.at(-1);
  const attacks=id=>sql.prepare("SELECT * FROM orange_empire_attacks WHERE player_id=? ORDER BY id").all(id);
  const total=()=>sql.prepare("SELECT COUNT(*) AS n FROM orange_empire_attacks").get().n;
  const player=(name,xp=maxXp)=>{
    const {userId}=game.createUser(name+"@example.test",name,"fixture");
    sql.prepare("UPDATE users SET created_at='2020-01-01 00:00:00' WHERE id=?").run(userId);
    game.awardPlayerXp(userId,xp);
    return userId;
  };
  const restartAt=now=>execFileSync(process.execPath,["-e",`
    const Game=require("./database/database");const game=new Game();
    game.scheduleOrangeEmpireAttacks(${now});game.close();
  `],{env:process.env});
  try{
    const eligible=Array.from({length:15},(_,i)=>player("Commander"+i));
    const lower=player("LowerLevel",maxXp-1);
    const late=player("LateTuesday",0);
    const skipped=player("MissedTuesday");
    const lastThursday=player("LateThursday",0);
    const tooLate=player("AfterThursday",0);
    const protectedPlayer=player("ShieldedPilot");
    const setShield=sql.prepare("INSERT INTO alliance_market_buffs(user_id,kind,expires_at) VALUES (?,'protection',?)");
    setShield.run(skipped,thursday);
    setShield.run(protectedPlayer,friday+day);
    game.advanceOrangeEmpire(tuesday-day);
    assert.equal(game.getOrangeEmpireBases().length,10);

    game.scheduleOrangeEmpireAttacks(tuesday-5*day);
    game.scheduleOrangeEmpireAttacks(tuesday-1);
    assert.equal(total(),0);
    game.scheduleOrangeEmpireAttacks(tuesday);
    for(const id of eligible){
      assert.deepEqual(attacks(id).map(row=>[row.slot,row.launched_at,row.week_start]),[[1,tuesday,tuesday-day]]);
      assert.ok(armyPopulation(JSON.parse(attacks(id)[0].army))<=50000);
    }
    assert.equal(total(),eligible.length);
    for(const id of [lower,late,skipped,protectedPlayer])assert.equal(attacks(id).length,0);
    restartAt(tuesday+1);
    assert.equal(total(),eligible.length);

    game.awardPlayerXp(late,maxXp);
    game.scheduleOrangeEmpireAttacks(wednesday-1);
    const launched=attacks(late)[0];
    assert.equal(launched.launched_at,wednesday-1);
    assert.ok(launched.arrives_at>wednesday);
    game.scheduleOrangeEmpireAttacks(wednesday);
    assert.equal(attacks(late)[0].result,null);
    game.scheduleOrangeEmpireAttacks(thursday-1);
    assert.ok(attacks(late)[0].result);
    assert.notEqual(JSON.parse(attacks(late)[0].result).cancelled,true);
    assert.equal(attacks(skipped).length,0);
    assert.equal(total(),eligible.length+1);

    game.scheduleOrangeEmpireAttacks(thursday);
    assert.deepEqual(attacks(skipped).map(row=>[row.slot,row.launched_at,row.commander_id]),[[2,thursday,1]]);
    assert.deepEqual(attacks(eligible[0]).map(row=>[row.slot,row.commander_id]),[[1,1],[2,2]]);
    game.awardPlayerXp(lastThursday,maxXp);
    game.scheduleOrangeEmpireAttacks(friday-1);
    assert.deepEqual(attacks(lastThursday).map(row=>[row.slot,row.launched_at]),[[2,friday-1]]);
    restartAt(friday-1);
    assert.equal(attacks(lastThursday).length,1);
    assert.deepEqual(attacks(eligible[0]).map(row=>row.slot),[1,2]);

    game.awardPlayerXp(tooLate,maxXp);
    for(const time of [friday,friday+day,friday+2*day,friday+3*day])game.scheduleOrangeEmpireAttacks(time);
    assert.equal(attacks(tooLate).length,0);
    assert.equal(attacks(lower).length,0);
    assert.equal(attacks(protectedPlayer).length,0);
    game.scheduleOrangeEmpireAttacks(tuesday+7*day);
    assert.deepEqual(attacks(tooLate).map(row=>[row.slot,row.launched_at]),[[1,tuesday+7*day]]);
    assert.deepEqual(attacks(skipped).map(row=>row.slot),[2,1]);
  }finally{
    sql.close();game.close();rmSync(dir,{recursive:true,force:true});
  }
});
