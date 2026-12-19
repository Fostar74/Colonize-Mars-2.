const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {spawnSync}=require("node:child_process");
const SQLite=require("better-sqlite3");
const work=mkdtempSync(join(tmpdir(),"cm106-"));
process.env.DATABASE_PATH=join(work,"game.sqlite");
const Game=require("../database/database");

test("external mines replenish independently and alliance help includes all active jobs",()=>{
  const game=new Game(), db=new SQLite(process.env.DATABASE_PATH);
  const clock=Date.now;
  let now=clock();
  Date.now=()=>now;
  try{
    const player=game.createUser("one@example.test","One","hash").userId;
    const player2=game.createUser("two@example.test","Two","hash").userId;
    game.createAlliance(player,"Demo Alliance");
    assert.match(game.requestAllianceHelp(player).error,/No active/);
    game.runtime(player);
    const endsAt=now+120000;
    db.prepare("UPDATE game_runtime SET building_job=?,upgrade_jobs=? WHERE user_id=?").run(
      JSON.stringify({name:"Gold Synthesizer",level:1,startedAt:now,duration:120000,endsAt}),
      JSON.stringify([{unit:"Railgunner",stat:"attack",level:2,startedAt:now,endsAt},
        {unit:"Rover Scout",stat:"defense",level:2,startedAt:now,endsAt}]),player);
    assert.equal(game.requestAllianceHelp(player).requestIds.length,3);
    assert.match(game.requestAllianceHelp(player).error,/already/);
    const baseline=db.prepare("SELECT resource,COUNT(*) AS n FROM resource_mines GROUP BY resource ORDER BY resource").all();
    assert.equal(baseline.length,4);
    assert.ok(baseline.every(row=>row.n===20));
    game.runtime(player2);
    const grant=db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?");
    for(const user of [player,player2])grant.run(JSON.stringify({"Explorer Trooper":100}),user);
    const select=db.prepare("SELECT * FROM resource_mines WHERE resource=? ORDER BY id LIMIT 2");
    const weightedPlayer=game.createUser("weighted@example.test","Weighted","hash").userId;
    game.runtime(weightedPlayer);
    const weightedMine=db.prepare("SELECT id FROM resource_mines WHERE resource='iron' ORDER BY id LIMIT 1 OFFSET 2").get();
    const weighted={"Explorer Trooper":1,"Gene Warrior":25000};
    const {armyPopulation}=require("../src/shared/unitProfiles");
    weighted["Gene Warrior"]=Math.floor(50000/armyPopulation({"Gene Warrior":1}));
    weighted["Explorer Trooper"]=50001-armyPopulation({"Gene Warrior":weighted["Gene Warrior"]});
    grant.run(JSON.stringify(weighted),weightedPlayer);
    assert.equal(armyPopulation(weighted),50001);
    assert.match(game.startGathering(weightedPlayer,weightedMine.id,weighted).error,/50,000 population/);
    assert.equal(db.prepare("SELECT claimed_by FROM resource_mines WHERE id=?").get(weightedMine.id).claimed_by,null);
    assert.deepEqual(JSON.parse(game.runtime(weightedPlayer).army),weighted);
    assert.equal(game.startGathering(weightedPlayer,weightedMine.id,{...weighted,"Explorer Trooper":weighted["Explorer Trooper"]-1}).success,true);
    game.recallGathering(weightedPlayer,weightedMine.id);
    const ids=[];
    const claim=db.prepare("UPDATE resource_mines SET amount=?,gathering_started_at=?,arrives_at=? WHERE id=?");
    for(const [i,{resource}] of baseline.entries()){
      const [mine, untouched]=select.all(resource);
      const owner=i<2?player:player2;
      assert.equal(game.startGathering(owner,mine.id,{"Explorer Trooper":1}).success,true);
      claim.run(17,now+3600,now+3600,mine.id);
      ids.push([mine,untouched]);
      if(i===1)break;
    }
    // Two depleted mines and another occupied, partial mine are reconciled in one pass.
    const [water]=select.all("water");
    assert.equal(game.startGathering(player2,water.id,{"Explorer Trooper":1}).success,true);
    claim.run(85,now+17*3600,now+17*3600,water.id);
    const [solar]=select.all("solar");
    if(!ids.some(([mine])=>mine.id===solar.id)){
      assert.equal(game.startGathering(player2,solar.id,{"Explorer Trooper":1}).success,true);
      claim.run(13,now+3600+4*3600,now+3600+4*3600,solar.id);
      ids.push([solar,select.all("solar")[1]]);
    }
    const activeBeforeRestart=db.prepare("SELECT * FROM resource_mines WHERE claimed_by IS NOT NULL ORDER BY id").all();
    const activeRestart=spawnSync(process.execPath,["-e","const Game=require('./database/database'); new Game().close()"],{env:process.env,encoding:"utf8"});
    assert.equal(activeRestart.status,0,activeRestart.stderr);
    assert.deepEqual(db.prepare("SELECT * FROM resource_mines WHERE claimed_by IS NOT NULL ORDER BY id").all(),activeBeforeRestart);
    now+=18*3600;
    game.settleResourceMines(now);
    for(const [mine,untouched] of ids){
      assert.deepEqual(db.prepare("SELECT x,y,resource,amount,claimed_by FROM resource_mines WHERE id=?").get(mine.id),
        {x:mine.x,y:mine.y,resource:mine.resource,amount:5000,claimed_by:null});
      assert.deepEqual(db.prepare("SELECT * FROM resource_mines WHERE id=?").get(untouched.id),untouched);
      const report=db.prepare("SELECT * FROM resource_gathering_reports WHERE mine_id=?").get(mine.id);
      assert.equal(report.reason,"depleted");
      assert.equal(report.source,"resource");
      assert.equal(report.resource.toLowerCase(),mine.resource);
      assert.equal(report.amount,mine.resource==="solar"?13:17);
      assert.equal(report.x,mine.x);

    }
    const iron=db.prepare("SELECT * FROM resource_mines WHERE resource='water' ORDER BY id LIMIT 1").get();
    assert.equal(iron.claimed_by,player2);
    assert.equal(iron.amount,85);
    now+=2*3600;
    assert.equal(game.recallGathering(player2,water.id).amountCollected,3);
    assert.equal(game.recallGathering(player2,water.id).completed,true);
    const recallReport=game.getResourceGatheringReports(player2,-1).filter(report=>report.mineId===water.id);
    assert.equal(recallReport.length,1);
    assert.deepEqual([recallReport[0].resource,recallReport[0].amount,recallReport[0].reason],["Water",3,"recalled"]);
    assert.equal(db.prepare("SELECT amount FROM resource_mines WHERE id=?").get(water.id).amount,82);
    const final=game.startGathering(player2,water.id,{"Explorer Trooper":3});
    assert.equal(final.success,true);
    now=final.arrivesAt+82*3600;
    game.settleResourceMines(now);
    assert.equal(db.prepare("SELECT amount FROM resource_mines WHERE id=?").get(water.id).amount,5000);
    const before=db.prepare("SELECT * FROM resource_mines ORDER BY id").all();
    assert.deepEqual(db.prepare("SELECT resource,COUNT(*) AS n FROM resource_mines GROUP BY resource ORDER BY resource").all(),baseline);
    const restart=spawnSync(process.execPath,["-e","const Game=require('./database/database'); new Game().close()"],{env:process.env,encoding:"utf8"});
    assert.equal(restart.status,0,restart.stderr);
    assert.deepEqual(db.prepare("SELECT * FROM resource_mines ORDER BY id").all(),before);
    assert.equal(game.settleResourceMines(now),0);
    const pending=game.listPlayerNotifications(player).notifications.filter(notice=>notice.kind==="gathering_return");
    assert.equal(pending.length,2);
    assert.equal(new Set(pending.map(notice=>notice.id)).size,2);
    const notification=pending[0];
    assert.equal(game.markPlayerNotificationRead(player2,notification.id).success,false);
    assert.equal(game.markPlayerNotificationRead(player,notification.id).success,true);
    const readAt=db.prepare("SELECT read_at FROM player_notifications WHERE id=?");
    const acknowledgedAt=readAt.get(notification.id).read_at;
    now+=1;
    assert.equal(game.markPlayerNotificationRead(player,notification.id).success,true);
    assert.equal(readAt.get(notification.id).read_at,acknowledgedAt);
    assert.deepEqual(game.listPlayerNotifications(player).notifications
      .filter(notice=>notice.kind==="gathering_return").map(notice=>notice.id),[pending[1].id]);
    assert.equal(game.getResourceGatheringReports(player).length,2);
    assert.equal(game.syncGame(player).army["Explorer Trooper"],100);
    assert.equal(game.syncGame(player2).army["Explorer Trooper"],100);
    // Legacy central mines retain their coordinates without counting toward the outer quota.
    const hidden=db.prepare("SELECT id FROM resource_mines WHERE resource='iron' LIMIT 1").get();
    db.prepare("UPDATE resource_mines SET x=49,y=49 WHERE id=?").run(hidden.id);
    const onlyDepleted=db.prepare("SELECT id FROM resource_mines WHERE resource='water' LIMIT 1").get();
    db.prepare("UPDATE resource_mines SET amount=0 WHERE id=?").run(onlyDepleted.id);
    const visible=game.getMapResources(player).mines.filter(m=>Math.hypot(m.x-50,m.y-50)>15);
    assert.equal(visible.filter(m=>m.resource==="iron").length,20);
    assert.equal(visible.filter(m=>m.resource==="water").length,20);
    assert.equal(db.prepare("SELECT x FROM resource_mines WHERE id=?").get(hidden.id).x,49);
    assert.equal(db.prepare("SELECT amount FROM resource_mines WHERE id=?").get(onlyDepleted.id).amount,5000);

  }finally{
    Date.now=clock;
    game.close();
    db.close();
    rmSync(work,{recursive:true,force:true});
  }
});
