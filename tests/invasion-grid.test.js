const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {fight}=require("../shared/combatEngine");
const {defenseGridLevels}=require("../src/shared/unitEconomy");

const unit="Explorer Trooper";

test("aliens target the Grid exclusively until siege destroys it",()=>{
  const home={[unit]:100},support={[unit]:100};
  const options={
    playerDefense:true,attackerIsAlien:true,trace:true,trackEffectiveDamage:true,
    defenseGridLevel:1,maxRounds:1,random:()=>0.99,
    defenderContingents:[{id:7,army:support}],
  };
  const held=fight({"Alien Infantry":200},home,null,{},options);
  const round=held.report[0];
  assert.equal(round.grid.endHealth,defenseGridLevels[1].health);
  assert.equal(round.events.filter(event=>event.kind==="grid-shot").length,2);
  assert.ok(!round.events.some(event=>event.sourceSide===0&&event.targetSide===1));
  assert.deepEqual(held.defenderSurvivors,home);
  assert.deepEqual(held.contingentSurvivors[7],support);

  const breached=fight({"Siege Behemoth":12,"Alien Infantry":200},home,null,{},options);
  const events=breached.report[0].events;
  const breach=events.findIndex(event=>event.kind==="grid-attack"&&event.destroyed);
  const firstTroopHit=events.findIndex(event=>event.sourceSide===0&&event.targetSide===1);
  assert.ok(breach>=0&&firstTroopHit>breach);
  assert.equal(events[breach].appliedDamage,defenseGridLevels[1].health);
  assert.equal(events[firstTroopHit].targetGroup,0);
  assert.deepEqual(events[firstTroopHit].ownership.map(part=>part.contingentId),[null,7]);
  assert.equal(breached.report[0].grid.endHealth,0);
});

test("invasion waves use the completed Grid level and start fresh after structural damage",()=>{
  const dir=mkdtempSync(join(tmpdir(),"invasion-grid-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  const game=new(require("../database/database"))();
  const sql=new(require("better-sqlite3"))(process.env.DATABASE_PATH);
  const realNow=Date.now;
  let now=Date.UTC(2031,0,4,12);
  Date.now=()=>now;
  try{
    const defender=game.createUser("grid@example.test","Grid Owner","fixture").userId;
    game.createAlliance(defender,"Grid Fleet");
    game.runtime(defender);
    sql.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run('{"Defense Grid":2}',defender);
    sql.prepare("UPDATE game_runtime SET army='{}',building_job=? WHERE user_id=?")
      .run(JSON.stringify({name:"Defense Grid",level:3,endsAt:now+180000}),defender);
    // Exercise structural damage and turret kills even without a home army.
    game.getLegacyAlienArmy=()=>({"Siege Behemoth":1,"Alien Infantry":20});
    const started=game.startSaturdayAllianceInvasion(defender);
    assert.ok(started.runId,started.error);
    const waves=()=>sql.prepare("SELECT result FROM saturday_invasion_attacks WHERE run_id=? AND result IS NOT NULL ORDER BY level")
      .all(started.runId).map(row=>JSON.parse(row.result));
    for(let i=0;i<3;i++){now+=120000;game.resolveSaturdayAllianceInvasions(now);}
    const [first,second,third]=waves();
    assert.deepEqual([first,second,third].map(wave=>wave.report[0].grid.startHealth),[2000,3000,3000]);
    assert.deepEqual([first,second,third].map(wave=>wave.report[0].grid.level),[2,3,3]);
    for(const wave of [first,second,third]){
      assert.equal(wave.victory,true);
      assert.equal(wave.defeats,0);
      assert.equal(wave.troopsWounded,0);
      assert.equal(wave.alliancePoints,wave.enemyUnits);
      assert.equal(wave.owners[0].points,wave.enemyUnits);
      assert.equal(wave.defenseGrid.points,wave.enemyUnits);
      assert.ok(wave.defenseGrid.effectiveDamage>0);
      assert.ok(wave.report.at(-1).grid.endHealth<wave.report[0].grid.startHealth);
    }
  }finally{
    Date.now=realNow;sql.close();game.close();rmSync(dir,{recursive:true,force:true});
  }
});
