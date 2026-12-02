// One-off recovery. Defaults to a read-only inspection. See the recovery procedure.
const assert=require("node:assert/strict");
const Database=require("better-sqlite3");
const [mode,expectedId,...extra]=process.argv.slice(2);
assert.ok(!extra.length&&(mode===undefined||mode==="--apply"&&/^[1-9]\d*$/.test(expectedId||"")));
const apply=mode==="--apply";
if(apply&&process.env.RENDER==="true"){
  const {execFileSync}=require("node:child_process");
  const backup=execFileSync(process.execPath,[require.resolve("./rolling-backup.js"),"--verify","predeploy"],{encoding:"utf8"});
  const timestamp=Date.parse(backup.match(/verified (\S+) SQLite integrity_check ok/)?.[1]);
  assert.ok(Number.isFinite(timestamp)&&Date.now()-timestamp<15*60000,"A recent verified backup is required");
}
const db=new Database(process.env.DATABASE_PATH||"/var/data/colonize_mars.db",{readonly:!apply,fileMustExist:true});
const asOf=Date.now();
const day=Date.UTC(2026,11,2);
const normalize=army=>Object.fromEntries(Object.entries(army).filter(([,count])=>count>0));
const script=db.transaction(()=>{
  const battle=db.prepare(`SELECT m.*,u.username FROM alien_missions m JOIN users u ON u.id=m.user_id WHERE m.id=1218`).get();
  assert.ok(battle,"Battle #1218 not found");
  assert.equal(battle.username,"XenoReaper");
  if(apply)assert.equal(battle.user_id,Number(expectedId),"Immutable player ID does not match");
  assert.equal(battle.level,20);
  assert.ok(battle.launched_at>=day+7*3600000&&battle.launched_at<day+7.5*3600000,"Unexpected launch time");
  assert.ok(battle.resolved_at&&battle.returned_at,"Battle or troop return is pending");
  const {units,target}=JSON.parse(battle.army);
  assert.deepEqual({x:target?.x,y:target?.y},{x:50,y:50});
  const result=JSON.parse(battle.result);
  if(result.reversal)return {alreadyReversed:true,reversal:result.reversal};
  assert.equal(result.victory,false);
  assert.equal(result.xpEarned,0);
  assert.ok(!result.reward&&!result.equipmentReward&&!result.greenCrystals&&!result.redCrystals,"Unexpected rewards");
  assert.ok(units&&result.survivors&&result.wounded,"Exact troop records are missing");
  const hospital=db.prepare("SELECT * FROM hospital_entries WHERE user_id=? AND source='alien-base' AND source_id=?").all(battle.user_id,battle.id);
  const originalWounded=normalize(result.wounded);
  assert.equal(hospital.length,Number(Object.keys(originalWounded).length>0),"Missing or duplicate hospital record");
  const entry=hospital[0];
  const pending=entry&&entry.status!=="healed"?normalize(JSON.parse(entry.wounded)):{};
  if(entry){
    assert.ok(["waiting","healing","healed"].includes(entry.status));
    assert.ok(Object.values(JSON.parse(entry.healing_cost)).every(cost=>cost===0),"Paid treatment requires separate reconciliation");
    if(entry.status==="waiting")assert.deepEqual(pending,originalWounded);
  }
  for(const [unit,count] of Object.entries(pending))assert.ok(count<=(originalWounded[unit]||0),"Hospital roster mismatch");
  const restored={};
  for(const [unit,initial] of Object.entries(units)){
    const lost=initial-(result.survivors[unit]||0),wounded=originalWounded[unit]||0;
    assert.ok(Number.isSafeInteger(lost)&&lost>=0&&wounded===Math.floor(lost*0.3),"Inconsistent wounded or survivor record");
    const delta=lost-wounded+(pending[unit]||0);
    if(delta)restored[unit]=delta;
  }
  assert.ok(Object.keys(originalWounded).every(unit=>Object.hasOwn(units,unit)));
  const progression=db.prepare("SELECT prestige,knight_level,bonus_missions FROM alien_rewards WHERE user_id=?").get(battle.user_id);
  assert.ok(progression?.prestige>0);
  assert.equal(progression.knight_level,Math.min(50,1+Math.floor(progression.prestige/20)),"Unexplained knight progression");
  const attempts=db.prepare(`SELECT COUNT(*) FROM alien_missions WHERE user_id=? AND launched_at>=? AND launched_at<?
    AND json_extract(result,'$.reversal') IS NULL`).pluck().get(battle.user_id,day,day+86400000);
  const bonusAttemptsRestored=Number(attempts>20);
  const summary={battleId:battle.id,userId:battle.user_id,launchedAt:new Date(battle.launched_at).toISOString(),
    restored,alreadyReleasedFromHospital:Object.fromEntries(Object.entries(originalWounded).map(([u,n])=>[u,n-(pending[u]||0)])),
    hospitalId:entry?.id??null,bonusAttemptsRestored,prestigeRemoved:1};
  if(apply){
    const runtime=db.prepare("SELECT army FROM game_runtime WHERE user_id=?").get(battle.user_id);
    assert.ok(runtime,"Missing current army");
    const army=JSON.parse(runtime.army);
    for(const [unit,count] of Object.entries(restored))army[unit]=(army[unit]||0)+count;
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(army),battle.user_id);
    if(entry&&entry.status!=="healed")db.prepare("UPDATE hospital_entries SET status='reversed',recovered_at=? WHERE id=?").run(asOf,entry.id);
    db.prepare("UPDATE alien_rewards SET prestige=prestige-1,knight_level=?,bonus_missions=bonus_missions+? WHERE user_id=?")
      .run(Math.min(50,1+Math.floor((progression.prestige-1)/20)),bonusAttemptsRestored,battle.user_id);
    result.reversal={issue:223,at:asOf,...summary};
    db.prepare("UPDATE alien_missions SET result=? WHERE id=?").run(JSON.stringify(result),battle.id);
  }
  return {applied:apply,...summary};
});
try{console.log(JSON.stringify(apply?script.immediate():script(),null,2));}
finally{db.close();}
