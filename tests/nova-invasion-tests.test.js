const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");

test("NOVA LEGION has three manual non-overlapping Sunday tests with fresh waves, counters and permanent reports",()=>{
  const folder=mkdtempSync(join(tmpdir(),"nova-invasion-tests-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const game=new(require("../database/database"))();
  const sql=new SQLite(process.env.DATABASE_PATH);
  const clock=Date.now;
  let now=Date.UTC(2026,10,29,12);
  Date.now=()=>now;
  try{
    const make=name=>game.createUser(name+"@example.test",name,"fixture").userId;
    const leader=make("NovaLeader"),deputy=make("NovaDeputy"),member=make("NovaMember"),other=make("OtherLeader");
    assert.equal(game.createAlliance(leader,"NOVA LEGION").error,undefined);
    assert.equal(game.createAlliance(other,"Other Fleet").error,undefined);
    const alliance=game.allianceState(leader).alliance.id;
    sql.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,'Co-Leader'),(?,?,'Member')")
      .run(deputy,alliance,member,alliance);
    for(const id of [leader,deputy,member]){
      game.runtime(id);
      sql.prepare("UPDATE game_runtime SET army='{}' WHERE user_id=?").run(id);
    }
    const status=(id=leader)=>game.getSaturdayAllianceInvasion(id);
    assert.deepEqual(status().alliance.testAttempts,{remaining:3,total:3,blocked:false});
    assert.deepEqual(status().regularSchedule,{
      startsAt:Date.UTC(2026,11,5),endsAt:Date.UTC(2026,11,6),nextStartsAt:Date.UTC(2026,11,12),attemptsRemaining:1,
    });
    assert.equal(status(other).regularSchedule.startsAt,status().regularSchedule.startsAt);
    const ship=game.getMothershipEvent(leader);
    assert.equal(ship.schedule.startsAt,Date.UTC(2026,10,30));
    assert.equal(ship.schedule.endsAt,Date.UTC(2026,11,1));
    assert.equal(status(deputy).alliance.canStart,true);
    assert.equal(status(member).alliance.canStart,false);
    assert.equal(status(other).alliance.testAttempts,null);
    assert.equal(status(other).alliance.canStart,false);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM saturday_invasion_runs").get().n,0);
    assert.match(game.startSaturdayAllianceInvasion(other,3).error,/Saturday/);
    assert.match(game.startSaturdayAllianceInvasion(member,3).error,/Only an alliance leader/);
    assert.match(game.startSaturdayAllianceInvasion(leader).error,/changed/);
    const reports=()=>game.getInvasionReports(leader,Number.MAX_SAFE_INTEGER).reports;
    let reportCount=0;
    for(const remaining of [3,2,1]){
      const run=game.startSaturdayAllianceInvasion(remaining===2?deputy:leader,remaining);
      assert.ok(run.success,run.error);
      assert.equal(status().alliance.testAttempts.remaining,remaining-1);
      assert.equal(status().alliance.canStart,false);
      assert.match(game.startSaturdayAllianceInvasion(deputy,remaining-1).error,/already in progress/);
      assert.match(game.restartSaturdayAllianceInvasion(leader).error,/Saturday/);
      assert.equal(status().myAttacks[0].level,1);
      assert.equal(status().myResult.defeats,0);
      now+=120000;
      game.resolveSaturdayAllianceInvasions(now);
      assert.equal(status().myResult.defeats,1);
      now+=120000;
      game.resolveSaturdayAllianceInvasions(now);
      assert.equal(status().myResult.defeats,2);
      assert.equal(status().alliance.run.status,"completed");
      assert.equal(status().alliance.canStart,remaining>1);
      assert.equal(reports().length,reportCount+=2);
      if(remaining>1)assert.match(game.startSaturdayAllianceInvasion(leader,remaining).error,/changed/);
    }
    assert.match(game.startSaturdayAllianceInvasion(leader,0).error,/No invasion test attempts/);
    now=Date.UTC(2026,10,30);
    assert.equal(status().alliance.testAttempts,null);
    assert.equal(status().alliance.canStart,false);
    assert.equal(reports().length,6);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM saturday_invasion_reward_ledger").get().n,0);
    now=Date.UTC(2026,11,5,12);
    assert.equal(status().alliance.canStart,true);
    assert.ok(game.startSaturdayAllianceInvasion(leader).success);
  }finally{
    Date.now=clock;
    sql.close();
    game.close();
    rmSync(folder,{recursive:true,force:true});
  }
});
