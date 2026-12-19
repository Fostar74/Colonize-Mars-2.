const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const {execFileSync}=require("node:child_process");
const {fight}=require("../shared/combatEngine");
const {unitTrainingDuration}=require("../src/shared/unitEconomy");

const unit="Explorer Trooper";
const sum=army=>Object.values(army||{}).reduce((total,count)=>total+count,0);

test("effective damage excludes overkill and shares net alien kills between owners after regeneration",()=>{
  const aliens={"Alien Infantry":12};
  const defender={[unit]:5};
  const options={
    attackerIsAlien:true,playerDefense:true,trackEffectiveDamage:true,trace:true,random:()=>0,
    defenderContingents:[{id:1,army:{[unit]:10},bonuses:{allAttack:100}}],
  };
  const overkill=fight(aliens,defender,null,{},options);
  assert.equal(overkill.effectiveDamage.defender,180);
  assert.equal(overkill.effectiveDamage["support:1"],720);
  assert.equal(sum(overkill.creditedKills.defender)+sum(overkill.creditedKills["support:1"]),12);
  const regenerated=fight({"Alien Infantry":100},defender,null,{allHealth:500}, {
    ...options,attackerBonuses:{revive:15},maxRounds:4,
  });
  const net=100-sum(regenerated.survivors);
  assert.ok(regenerated.report.some(round=>round.events.some(event=>event.sourceSide===0&&event.restored)));
  assert.equal(sum(regenerated.creditedKills.defender)+sum(regenerated.creditedKills["support:1"]),net);
});

test("a merged cell splits damage by owner, fires once per segment and ignores reinforcement arrival order",()=>{
  const force=(id,count,allAttack,ownerId=id)=>({
    id,ownerId,army:{[unit]:count},bonuses:{allAttack},formation:[{unit,count,row:4,column:6}],
  });
  const support=[force("a",40,100),force("b",30,0),force("b-second",5,0,"b")];
  const encounter=defenderContingents=>fight({"Alien Infantry":100},{[unit]:25},null,{},{
    attackerIsAlien:true,playerDefense:true,trackEffectiveDamage:true,trace:true,random:()=>0,maxRounds:1,
    defenderFormation:[{unit,count:25,row:1,column:3}],defenderContingents,
  });
  const battle=encounter(support);
  assert.deepEqual(battle,encounter([...support].reverse()));
  const [round]=battle.report;
  const [cell]=round.start[1];
  assert.equal(round.start[1].length,1);
  assert.deepEqual([cell.count,cell.row,cell.column],[100,1,3]);
  const strike=round.events.find(event=>event.sourceSide===0&&event.ownership);
  assert.deepEqual(strike.ownership.map(part=>[part.contingentId,part.appliedDamage/strike.appliedDamage]),[
    [null,.25],["a",.4],["b",.3],["b-second",.05],
  ]);
  const volleys=round.events.filter(event=>event.sourceSide===1&&event.outgoing);
  assert.equal(volleys.length,2);
  const damage=volleys[0].outgoing.map(part=>part.baseDamage);
  assert.equal(damage[1]/damage[0],3.2);
  assert.equal(Object.values(battle.creditedKills).reduce((total,army)=>total+sum(army),0),
    100-sum(battle.survivors)+100-sum(battle.defenderSurvivors)-Object.values(battle.contingentSurvivors)
      .reduce((total,army)=>total+sum(army),0));
});

test("invasion resolves two defeats, three combined contingents, treatment and permanent reports atomically",()=>{
  const dir=mkdtempSync(join(tmpdir(),"invasion-defense-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  const game=new(require("../database/database"))();
  const SQLite=require("better-sqlite3");
  const sql=new SQLite(process.env.DATABASE_PATH);
  const realNow=Date.now;
  const start=Date.UTC(2031,0,4,12);
  let now=start;
  Date.now=()=>now;
  try{
    const create=name=>game.createUser(name+"@example.test",name,"fixture").userId;
    const ids=["Home","SupportA","SupportB","SupportC","SupportD","Outsider"].map(create);
    const [home,a,b,c,d,outsider]=ids;
    assert.equal(game.createAlliance(home,"Fixture Fleet").error,undefined);
    const alliance=game.allianceState(home).alliance.id;
    for(const id of [a,b,c,d])sql.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(id,alliance);
    const setArmy=(id,count)=>sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify({[unit]:count}),id);
    const army=id=>JSON.parse(game.runtime(id).army)[unit]||0;
    for(const id of ids)game.runtime(id);
    for(const [id,count] of [[home,3],[a,1],[b,200],[c,200],[d,1500]])setArmy(id,count);
    now=start-86400000;
    assert.match(game.startSaturdayAllianceInvasion(home).error,/only be started on Saturday/);
    now=start;
    assert.match(game.startSaturdayAllianceInvasion(a).error,/Only an alliance leader or co-leader/);
    sql.prepare("UPDATE alliance_members SET role='Co-Leader' WHERE user_id=?").run(a);
    assert.equal(game.getSaturdayAllianceInvasion(home).alliance.canStart,true);
    assert.equal(game.getSaturdayAllianceInvasion(a).alliance.canStart,true);
    assert.equal(game.getSaturdayAllianceInvasion(b).alliance.canStart,false);
    const started=game.startSaturdayAllianceInvasion(a);
    assert.match(game.startSaturdayAllianceInvasion(home).error,/already started/);
    assert.ok(started.success,started.error);
    const run=started.runId;
    const state=id=>sql.prepare("SELECT * FROM saturday_invasion_members WHERE run_id=? AND user_id=?").get(run,id);
    const latest=id=>JSON.parse(state(id).last_battle);
    const arrivals=()=>game.resolveSaturdayAllianceInvasions(now);

    now+=120000;arrivals();
    assert.equal(state(home).defeats,1);
    assert.equal(state(home).eliminated,0);
    assert.equal(army(home),0);
    assert.equal(latest(home).troopsWounded,3);
    assert.equal(latest(home).owners.length,1);
    assert.equal(state(a).defeats,1);
    const treatment=game.startHospitalTreatment(home);
    assert.equal(treatment.healsAt-now,3*unitTrainingDuration(unit)*1000);
    assert.deepEqual(treatment.cost,{Gold:0,Iron:0,Water:0,Solar:0});

    const ordinary=game.recordHospitalWounds(home,"player-defense",123,{[unit]:5});
    // Arrive exactly with the second wave.
    now+=90000;
    const s1=game.sendAllianceReinforcement(b,home,{[unit]:40});
    const s2=game.sendAllianceReinforcement(c,home,{[unit]:40});
    sql.prepare("UPDATE game_runtime SET unit_upgrades=? WHERE user_id=?")
      .run(JSON.stringify({[unit]:{attack:10,defense:10}}),c);
    assert.equal(s1.arrivesAt,now+30000);
    assert.equal(s2.arrivesAt,s1.arrivesAt);
    game.advanceCampaignTimeline(now);
    assert.equal(army(home),0);
    now+=1000;
    const late=game.sendAllianceReinforcement(d,home,{[unit]:1000});
    assert.equal(late.arrivesAt,s1.arrivesAt+1000);
    assert.match(game.sendAllianceReinforcement(b,home,{[unit]:1}).error,/No reinforcement slot/);
    now=s1.arrivesAt;arrivals();
    const combined=latest(home);
    assert.equal(combined.wave,2);
    assert.equal(combined.defeats,1);
    assert.equal(combined.victory,true);
    assert.deepEqual(combined.owners.map(owner=>owner.userId),[home,b,c]);
    assert.equal(combined.report[0].start[1].length,1);
    assert.deepEqual(combined.report[0].start[1][0].owners,[
      {contingentId:"stationed:"+s1.missionId,count:40},
      {contingentId:"stationed:"+s2.missionId,count:40},
    ]);
    assert.equal(combined.owners[0].points,0);
    assert.ok(combined.owners[1].effectiveDamage>0);
    assert.ok(combined.owners[2].effectiveDamage>0);
    const volley=combined.report[0].events.find(row=>row.sourceSide===1&&row.outgoing?.length===2);
    assert.ok(volley.outgoing[1].baseDamage>volley.outgoing[0].baseDamage);
    for(const owner of combined.owners){
      const wounded=owner.armies.reduce((n,army)=>n+sum(army.wounded),0);
      const hospital=sql.prepare("SELECT wounded FROM hospital_entries WHERE source='saturday-invasion' AND user_id=? AND created_at=?").all(owner.userId,now);
      assert.ok(hospital.reduce((n,row)=>n+sum(JSON.parse(row.wounded)),0)>=wounded);
    }
    assert.equal(combined.owners.reduce((total,owner)=>total+owner.points,0),combined.alienCasualties);
    assert.equal(state(a).eliminated,1);
    assert.equal(latest(a).wave,2);
    assert.equal(latest(a).defeats,2);
    assert.equal(latest(a).enemyUnits,113);
    assert.equal(game.getInvasionReports(b,Number.MAX_SAFE_INTEGER).reports.some(row=>row.result.base?.name==="Home"),true);
    assert.equal(game.getInvasionReports(outsider,Number.MAX_SAFE_INTEGER).reports.length,0);

    now+=120000;arrivals();
    const three=latest(home);
    assert.equal(three.owners.length,4);
    assert.equal(three.report[0].start[1].length,1);
    for(const [id,march] of [[b,s1],[c,s2],[d,late]]){
      const row=sql.prepare("SELECT returned_at FROM alliance_reinforcements WHERE id=?").get(march.missionId);
      if(row.returned_at==null)assert.ok(game.recallAllianceReinforcement(id,march.missionId).returnsAt);
    }
    setArmy(a,2400);
    const eliminatedSupport=game.sendAllianceReinforcement(a,home,{[unit]:2000});
    assert.ok(eliminatedSupport.missionId,eliminatedSupport.error);
    const initialOtherScore=state(a).score;
    now+=120000;arrivals();
    assert.ok(state(a).score>initialOtherScore);
    assert.deepEqual(latest(home).owners.map(owner=>owner.userId),[home,a]);
    assert.equal(state(a).eliminated,1);
    assert.equal(state(a).waves,2);
    assert.equal(latest(home).defeats,1);

    // Advance partial healing without scheduling intervening waves in this fixture.
    now=treatment.startsAt+2*unitTrainingDuration(unit)*1000;
    sql.prepare("UPDATE saturday_invasion_attacks SET arrives_at=? WHERE run_id=? AND resolved_at IS NULL").run(now+120000,run);
    sql.prepare("UPDATE saturday_invasion_members SET next_attack_at=? WHERE run_id=?").run(now+120000,run);
    assert.equal(game.getHospital(home).ready[unit],2);
    const mobilized=game.mobilizeHealedTroops(home,unit,1,"04a3f8ac-8189-4214-bc69-9fbfdf813958");
    assert.equal(mobilized.army[unit],1);
    assert.equal(mobilized.ready[unit],1);
    // Send the already mobilized troop into the next wave while treatment continues.
    sql.prepare("UPDATE saturday_invasion_attacks SET arrives_at=? WHERE run_id=? AND user_id=? AND resolved_at IS NULL")
      .run(now+1000,run,home);
    now+=1000;arrivals();
    assert.equal(latest(home).owners[0].armies[0].initial[unit],1);
    const recoveryFixtures=[[a,7,"waiting"],[b,8,"healing"],[c,9,"waiting"]];
    for(const [id,count,status] of recoveryFixtures)
      game.recordHospitalWounds(id,"saturday-invasion",run,{[unit]:count},status,now+999999);
    sql.prepare("INSERT INTO invasion_hospital_ready VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET quantity=quantity+excluded.quantity").run(run,c,unit,3);
    const totals=sql.prepare(`SELECT user_id,SUM(CAST(json_extract(wounded,'$."Explorer Trooper"') AS INTEGER)) AS n
      FROM hospital_entries WHERE source='saturday-invasion' AND source_id=? AND status IN ('waiting','healing','event') GROUP BY user_id`).all(run);
    const before=ids.map(army);
    const ready=sql.prepare("SELECT user_id,SUM(quantity) AS n FROM invasion_hospital_ready WHERE run_id=? GROUP BY user_id").all(run);
    sql.prepare("DELETE FROM saturday_invasion_attacks WHERE run_id=? AND resolved_at IS NULL").run(run);
    sql.prepare("UPDATE saturday_invasion_members SET waves=20 WHERE run_id=? AND eliminated=0").run(run);
    arrivals();
    assert.equal(sql.prepare("SELECT status FROM saturday_invasion_runs WHERE id=?").get(run).status,"completed");
    for(const [index,id] of ids.entries())assert.equal(army(id),before[index]+(totals.find(row=>row.user_id===id)?.n||0)+(ready.find(row=>row.user_id===id)?.n||0));
    assert.equal(sql.prepare("SELECT status FROM hospital_entries WHERE id=?").get(ordinary).status,"waiting");
    assert.equal(sql.prepare("SELECT count(*) AS n FROM invasion_hospital_ready WHERE run_id=?").get(run).n,0);
    const reportPoints=sql.prepare("SELECT result FROM saturday_invasion_reports").all()
      .reduce((points,row)=>points+JSON.parse(row.result).alliancePoints,0);
    assert.equal(sql.prepare("SELECT SUM(score) AS score FROM saturday_invasion_members WHERE run_id=?").get(run).score,reportPoints);
    const snapshot=ids.map(army);
    const count=sql.prepare("SELECT count(*) AS n FROM saturday_invasion_reports").get().n;
    execFileSync(process.execPath,["-e",`Date.now=()=>${now};const g=new(require('./database/database'))();g.resolveSaturdayAllianceInvasions(${now});g.close();`],{
      env:process.env,stdio:"pipe",
    });
    assert.deepEqual(ids.map(army),snapshot);
    assert.equal(sql.prepare("SELECT count(*) AS n FROM saturday_invasion_reports").get().n,count);
    assert.equal(sql.prepare("SELECT SUM(score) AS score FROM saturday_invasion_members WHERE run_id=?").get(run).score,reportPoints);

    const tactical=game.getSaturdayAllianceInvasion(home);
    assert.equal(tactical.players.reduce((score,row)=>score+row.score,0),tactical.alliances[0].score);
    for(const row of tactical.players){
      assert.equal(row.wavePoints.reduce((score,wave)=>score+wave.points,0),row.score);
    }
    const zero=create("ZeroReward");
    sql.prepare("INSERT INTO saturday_invasion_members(run_id,user_id,next_attack_at,support_only) VALUES (?,?,?,1)").run(run,zero,now);
    now=start+12*3600000;
    arrivals();
    assert.equal(game.getSaturdayAllianceInvasion(home).settled,true);
    assert.equal(game.getSaturdayAllianceInvasion(home).reward.amountEach,50000);
    assert.equal(game.getSaturdayAllianceInvasion(zero).reward,null);
    assert.equal(sql.prepare("SELECT count(*) AS n FROM saturday_invasion_reward_ledger").get().n,5);
    arrivals();
    assert.equal(sql.prepare("SELECT count(*) AS n FROM saturday_invasion_reward_ledger").get().n,5);

    now=start+7*86400000;
    for(const id of [home,a,b,c,d])setArmy(id,1000000);
    const next=game.startSaturdayAllianceInvasion(home);
    assert.ok(next.success,next.error);
    assert.equal(game.getSaturdayAllianceInvasion(home).myResult.defeats,0);
    for(let wave=1;wave<=20;wave++){now+=120000;arrivals();}
    assert.equal(game.getSaturdayAllianceInvasion(home).myResult.waves,20);
    assert.equal(game.getSaturdayAllianceInvasion(home).alliance.run.status,"completed");
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM saturday_invasion_attacks WHERE run_id=? AND user_id=?").get(next.runId,home).n,20);
    assert.ok(game.getInvasionReports(home,Number.MAX_SAFE_INTEGER).nextBefore);
  }finally{
    Date.now=realNow;sql.close();game.close();rmSync(dir,{recursive:true,force:true});
  }
});
