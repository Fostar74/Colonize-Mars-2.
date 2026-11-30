const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");

test("mine officers recall only their arrived gatherers and tutorial indicators follow claims",()=>{
  const dir=mkdtempSync(join(tmpdir(),"alliance-mine-recall-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  const game=new(require("../database/database"))();
  const db=new SQLite(process.env.DATABASE_PATH);
  const realNow=Date.now;
  const now=realNow();
  let currentTime=now;
  Date.now=()=>currentTime;
  try{
    const unit="Explorer Trooper";
    const create=name=>game.createUser(name+"@example.test",name,"fixture").userId;
    const [leader,deputy,member,travelling,outsider]=["Leader","Deputy","Member","Travelling","Outsider"].map(create);
    game.createAlliance(leader,"Recall Fleet");
    game.createAlliance(outsider,"Other Fleet");
    const allianceId=id=>db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(id).alliance_id;
    const home=allianceId(leader);
    const join=db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,?)");
    join.run(deputy,home,"Co-Leader");join.run(member,home,"Member");join.run(travelling,home,"Member");
    const addMine=db.prepare("INSERT INTO alliance_mines(alliance_id,resource,x,y,status,amount) VALUES (?,'Gold',?,?,'gathering',1000)");
    const mine=Number(addMine.run(home,40,70).lastInsertRowid);
    const otherMine=Number(addMine.run(allianceId(outsider),42,72).lastInsertRowid);
    const march=db.prepare(`INSERT INTO alliance_mine_marches(mine_id,user_id,mode,units,population,capacity,origin_x,origin_y,
      launched_at,arrives_at,credited_at,gathering_started_at) VALUES (?,?,'gathering',?,1,50,1,1,?,?,?,?)`);
    for(const [id,idMine,arrives] of [[leader,mine,now-3600],[member,mine,now-5400],[travelling,mine,now+1000],[outsider,otherMine,now+1000]]){
      game.runtime(id);
      march.run(idMine,id,JSON.stringify({[unit]:1}),now-10000,arrives,arrives,arrives);
    }
    const gold=id=>JSON.parse(db.prepare("SELECT resources FROM game_progress WHERE user_id=?").get(id).resources).Gold;
    const troops=id=>JSON.parse(game.runtime(id).army)[unit]||0;
    const [leaderGold,memberGold]=[gold(leader),gold(member)];
    const [leaderArmy,memberArmy]=[troops(leader),troops(member)];
    assert.equal(game.getAllianceMine(leader).canRecallAll,true);
    assert.equal(game.getAllianceMine(deputy).canRecallAll,true);
    assert.equal(game.getAllianceMine(member).canRecallAll,false);
    assert.equal(game.recallAllAllianceMineArmies(member,mine,true).status,403);
    assert.equal(game.recallAllAllianceMineArmies(outsider,mine,true).status,404);
    assert.equal(game.recallAllAllianceMineArmies(leader,mine,false).status,400);

    assert.deepEqual(game.recallAllAllianceMineArmies(deputy,mine,true),{success:true,recalled:2});
    assert.equal(gold(leader),leaderGold+2);
    assert.equal(gold(member),memberGold+3);
    assert.equal(troops(leader),leaderArmy+1);
    assert.equal(troops(member),memberArmy+1);
    assert.equal(db.prepare("SELECT amount FROM alliance_mines WHERE id=?").get(mine).amount,995);
    assert.ok(game.getAllianceMineMarch(travelling));
    assert.ok(game.getAllianceMineMarch(outsider));
    assert.deepEqual(db.prepare("SELECT amount,reason,returned_at FROM resource_gathering_reports ORDER BY user_id").all(),[
      {amount:2,reason:"alliance_recall",returned_at:now},{amount:3,reason:"alliance_recall",returned_at:now},
    ]);
    for(const id of [leader,member])assert.equal(game.listPlayerNotifications(id).notifications.filter(row=>row.kind==="alliance_mine_recalled").length,1);
    for(const id of [deputy,travelling,outsider])assert.equal(game.listPlayerNotifications(id).notifications.filter(row=>row.kind==="alliance_mine_recalled").length,0);
    assert.deepEqual(game.recallAllAllianceMineArmies(leader,mine,true),{success:true,recalled:0});
    assert.equal(gold(leader),leaderGold+2);
    assert.equal(gold(member),memberGold+3);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_gathering_reports").get().n,2);

    currentTime=now+4600;
    const travellerGold=gold(travelling);
    const travellerArmy=troops(travelling);
    const notifications=db.prepare("INSERT INTO player_notifications(recipient_id,kind,created_at) VALUES (?,'game_message',?)");
    for(let i=0;i<21;i++)notifications.run(travelling,now);
    assert.ok(game.withdrawAllianceMine(travelling,mine).success);
    assert.equal(game.withdrawAllianceMine(travelling,mine).success,undefined);
    assert.equal(gold(travelling),travellerGold+2);
    assert.equal(troops(travelling),travellerArmy+1);
    const manual=game.getResourceGatheringReports(travelling,-1);
    assert.equal(manual.length,1);
    assert.deepEqual([manual[0].source,manual[0].reason,manual[0].resource,manual[0].amount,manual[0].returnedAt],
      ["alliance","recalled","Gold",2,currentTime]);
    const notice=game.listPlayerNotifications(travelling).notifications.filter(row=>row.kind==="gathering_return");
    assert.equal(notice.length,1);
    assert.equal(notice[0].allianceName,"Gold · 2");
    assert.equal(game.markPlayerNotificationRead(travelling,notice[0].id).success,true);
    assert.equal(game.getResourceGatheringReports(travelling,-1).length,1);

    const outsiderGold=gold(outsider);
    currentTime=now+100000;
    game.settleAllianceMines();
    game.settleAllianceMines();
    const automatic=game.getResourceGatheringReports(outsider,-1);
    assert.equal(gold(outsider),outsiderGold+50);
    assert.equal(automatic.length,1);
    assert.deepEqual([automatic[0].source,automatic[0].reason,automatic[0].resource,automatic[0].amount],
      ["alliance","cargo_full","Gold",50]);
    assert.equal(game.listPlayerNotifications(outsider).notifications.filter(row=>row.kind==="gathering_return").length,1);

    const buildings={"Gold Synthesizer":3,"Iron Driller":3,"Water Extractor":3,"Solar Array":3};
    assert.deepEqual(game.claimableTutorialRewards(leader),[]);
    db.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run(JSON.stringify(buildings),leader);
    assert.deepEqual(game.claimableTutorialRewards(leader),[1]);
    assert.deepEqual(game.claimableTutorialRewards(leader),[1]);
    assert.equal(game.sideQuests.unreadReward(leader),null);
    assert.equal(game.claimTutorialMission(leader,1).missionId,1);
    assert.deepEqual(game.claimableTutorialRewards(leader),[]);
    assert.match(game.claimTutorialMission(leader,1).error,/already claimed/);
  }finally{
    Date.now=realNow;db.close();game.close();rmSync(dir,{recursive:true,force:true});
  }
});
