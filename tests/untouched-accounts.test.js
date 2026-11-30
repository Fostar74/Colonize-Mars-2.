const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");
const {
  day,observeExistingAccounts,listUntouchedAccounts,deleteUntouchedAccounts,deleteApprovedAccounts,
}=require("../database/untouchedAccounts");

test("account cleanup preserves historical reports and only removes verified accounts",()=>{
  const folder=mkdtempSync(join(tmpdir(),"untouched-201-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const Game=require("../database/database"),game=new Game(),db=new SQLite(process.env.DATABASE_PATH);
  const now=Date.now(),old=now-16*day,cutoff=now-14*day;
  const sqlTime=ms=>new Date(ms).toISOString().slice(0,19).replace("T"," ");
  const create=(name,{age=old,seen=old,login=null}={})=>{
    const {userId:id,position}=game.createUser(name+"@example.com",name,"$2b$10$"+"a".repeat(53));
    assert.equal(db.prepare("SELECT last_login_at FROM player_activity WHERE user_id=?").get(id).last_login_at,null);
    db.prepare("UPDATE users SET created_at=? WHERE id=?").run(sqlTime(age),id);
    db.prepare("UPDATE game_progress SET last_saved=? WHERE user_id=?").run(sqlTime(age),id);
    db.prepare("UPDATE game_stats SET last_updated=? WHERE user_id=?").run(sqlTime(age),id);
    if(seen===null)db.prepare("DELETE FROM player_activity WHERE user_id=?").run(id);
    else db.prepare("UPDATE player_activity SET last_seen_at=?,last_login_at=? WHERE user_id=?").run(seen,login,id);
    return {id,name,position};
  };
  const resource=(gold=10000)=>JSON.stringify({Gold:gold,Iron:10000,Water:10000,Solar:10000});
  try{
    db.pragma("foreign_keys = ON");
    const ready=create("ReadyPilot",{seen:cutoff});
    const noHistory=create("ObservedPilot",{seen:null});
    const passive=create("PassivePilot",{seen:cutoff});
    const young=create("YoungPilot",{age:cutoff+5000,seen:cutoff+5000});
    const recent=create("RecentPilot",{login:now-100});
    const protectedAccount=create("ProtectedPilot");
    const admin=create("CyberAdmin");
    const progressed=create("VeteranPilot");
    db.prepare("INSERT INTO player_talents(user_id,xp) VALUES (?,1)").run(progressed.id);
    const builder=create("BuilderPilot");
    db.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run('{"Cargo Depot":1}',builder.id);
    const ambiguous=create("AmbiguousPilot");
    db.prepare("UPDATE game_progress SET resources=? WHERE user_id=?").run(resource(10001),ambiguous.id);
    const active=create("ActivePilot");
    const member=create("MemberPilot");
    const {lastInsertRowid}=db.prepare("INSERT INTO alliances(name,leader_id) VALUES (?,?)").run("Cleanup fixture",progressed.id);
    db.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(member.id,lastInsertRowid);
    db.prepare(`INSERT INTO player_missions(attacker_id,defender_id,army,launched_at,arrives_at,returns_at)
      VALUES (?,?,'{}',?,?,?)`).run(progressed.id,active.id,old,now+1000,now+2000);
    const {lastInsertRowid:reportId}=db.prepare(`INSERT INTO player_missions
      (attacker_id,defender_id,army,launched_at,arrives_at,resolved_at,returns_at,returned_at,result)
      VALUES (?,?,?, ?,?,?,?,? ,?)`).run(progressed.id,passive.id,'{"units":{}}',old,old,old,old,old,'{"loot":{"Gold":4}}');
    db.prepare("UPDATE game_progress SET resources=? WHERE user_id=?").run(resource(9996),passive.id);
    db.prepare("INSERT INTO saturday_invasion_reward_ledger VALUES (1,?,?,1,100,?)").run(lastInsertRowid,passive.id,old);
    db.prepare("INSERT INTO inventory_reserves(user_id,resources,army,items) VALUES (?, ?, '{}','{}')").run(passive.id,JSON.stringify({Gold:10100,Iron:10100,Water:10100,Solar:10100}));
    const beforeReport=db.prepare("SELECT * FROM player_missions WHERE id=?").get(reportId);
    const options={now,protectedIds:[protectedAccount.id],backup:{createdAt:now,integrity:"ok"}};
    observeExistingAccounts(db,now);
    assert.equal(db.prepare("SELECT 1 FROM player_activity WHERE user_id=?").get(noHistory.id),undefined);
    const preview=listUntouchedAccounts(db,options);
    assert.deepEqual(preview.map(x=>x.id),[ready.id,passive.id]);
    assert.throws(()=>deleteUntouchedAccounts(db,{...options,preview,backup:{createdAt:old,integrity:"ok"}}),/fresh/);
    assert.deepEqual(deleteUntouchedAccounts(db,{...options,preview}).map(x=>x.outcome),["deleted","retired; historical links retained"]);
    assert.equal(game.findUserById(passive.id),undefined);
    assert.equal(game.usernameTaken(passive.name),false);
    assert.equal(db.prepare("SELECT 1 FROM base_positions WHERE x=? AND y=?").get(passive.position.x,passive.position.y),undefined);
    assert.deepEqual(db.prepare("SELECT * FROM player_missions WHERE id=?").get(reportId),beforeReport);
    assert.equal(game.getPlayerMissions(progressed.id,-1).find(x=>x.id===reportId).defender_name,passive.name);
    assert.equal(game.rankings(progressed.id).players.some(row=>row.id===passive.id),false);
    assert.ok(listUntouchedAccounts(db,{...options,now:now+14*day}).some(row=>row.id===noHistory.id));

    const approved=create("ApprovedPilot",{age:now-10000,seen:null});
    const changed=create("ChangedPilot",{age:now-10000,seen:now});
    db.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run('{"Cargo Depot":1}',approved.id);
    const accounts=[[approved.id,approved.name,sqlTime(now-10000)],[changed.id,changed.name,sqlTime(now-10000)],
      [active.id,active.name,sqlTime(old)],[admin.id,admin.name,sqlTime(old)]];
    const first=deleteApprovedAccounts(db,{...options,accounts});
    assert.deepEqual(first.map(x=>x.outcome),["deleted","skipped: activity changed since snapshot",
      "skipped: active march or unsettled assets","skipped: protected or uncertain identity"]);
    assert.deepEqual(deleteApprovedAccounts(db,{...options,accounts}),[]);
    assert.ok(game.findUserById(changed.id));
    assert.ok(game.findUserById(active.id));
    assert.deepEqual(db.pragma("foreign_key_check"),[]);
  }finally{
    db.close();
    game.close();
    rmSync(folder,{recursive:true,force:true});
  }
});
