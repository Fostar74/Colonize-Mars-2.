const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {spawnSync}=require("node:child_process");
const SQLite=require("better-sqlite3");

test("report reads cover all pages, separate economic counts, and persist per player",()=>{
  const dir=mkdtempSync(join(tmpdir(),"reports-203-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  const Game=require("../database/database");
  const game=new Game();
  const sql=new SQLite(process.env.DATABASE_PATH);
  const now=Date.now()+100;
  try{
    const {userId:user}=game.createUser("reader@example.test","Reader","fixture");
    const {userId:other}=game.createUser("other@example.test","Other","fixture");
    const scout=sql.prepare(`INSERT INTO player_scout_missions
      (user_id,target_user_id,quantity,origin,target,launched_at,arrives_at,returns_at,report,returned_at)
      VALUES (?,?,1,'{}','{}',?,?,?,'{}',?)`);
    for(let i=0;i<7;i++)scout.run(user,other,now,now+i,now+i,now+i);
    const otherScout=Number(scout.run(other,user,now,now,now,now).lastInsertRowid);
    sql.prepare(`INSERT INTO player_missions
      (attacker_id,defender_id,army,launched_at,arrives_at,resolved_at,returns_at,returned_at,result,attacker_seen_at)
      VALUES (?,?,'{}',?,?,?,?,?,'{}',?)`).run(user,other,now,now,now,now,now,now);
    sql.prepare("INSERT INTO resource_gathering_reports(user_id,mine_id,resource,amount,returned_at,reason) VALUES (?,1,'Gold',1,?,'recalled')").run(user,now);
    sql.prepare("INSERT INTO player_notifications(recipient_id,kind,created_at) VALUES (?,'gathering_return',?)").run(user,now);
    const invasion=Number(sql.prepare("INSERT INTO saturday_invasion_reports(week_start,defender_id,wave,resolved_at,result) VALUES (?,?,?,?,?)").run(now,user,1,now,"{}").lastInsertRowid);
    sql.prepare("INSERT INTO saturday_invasion_report_viewers(report_id,user_id) VALUES (?,?)").run(invasion,user);
    assert.equal(game.getInvasionReports(user,Number.MAX_SAFE_INTEGER,true).reports.length,1);
    assert.equal(game.getUnreadReports(user).combat,8);
    sql.prepare("INSERT INTO player_messages(sender_id,recipient_id,body,sent_at,message_type) VALUES (?,?,?,?,'trade')").run(other,user,"Received water",now);
    assert.equal(game.getUnreadReports(user).economy,2);
    assert.equal(game.markReportsRead(user,{category:"trade"}).economy,1);
    assert.equal(game.listMessages(user,"trade",-1).messages[0].body,"Received water");
    const summary=game.markReportsRead(user,{keys:["scout:1","scout:"+otherScout]});
    assert.equal(summary.combat,7);
    assert.ok(game.getUnreadReports(other).unreadKeys.includes("scout:"+otherScout));
    assert.deepEqual(game.markReportsRead(user,{category:"scout"}).unreadKeys.sort(),["gathering:1","invasion:"+invasion].sort());
    assert.deepEqual(game.markReportsRead(user,{all:true}),{unreadKeys:[],combat:0,economy:0});
    assert.equal(game.listPlayerNotifications(user).notifications.length,0);
    assert.equal(game.getInvasionReports(user,Number.MAX_SAFE_INTEGER,true).reports.length,0);
    assert.equal(game.getInvasionReports(user,Number.MAX_SAFE_INTEGER).reports.length,1);
    scout.run(user,other,now,now+10,now+10,now+10);
    assert.equal(game.getUnreadReports(user).combat,1);
    assert.deepEqual(sql.prepare("SELECT COUNT(*) AS n FROM player_scout_missions WHERE user_id=?").get(user),{n:8});
    assert.equal(game.getUnreadReports(other).combat,2);
    const restart=spawnSync(process.execPath,["-e",`
      const game=new (require("./database/database"))();
      require("node:assert/strict").deepEqual(game.getUnreadReports(Number(process.argv[1])),{unreadKeys:["scout:9"],combat:1,economy:0});
      game.close();
    `,String(user)],{env:process.env,encoding:"utf8"});
    assert.equal(restart.status,0,restart.stderr);
  }finally{
    sql.close();game.close();rmSync(dir,{recursive:true,force:true});
  }
});
