const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");
const {day,listUntouchedAccounts,digest,deleteUntouchedAccounts}=require("../database/untouchedAccounts");

const folder=mkdtempSync(join(tmpdir(),"untouched-197-"));
process.env.DATABASE_PATH=join(folder,"game.sqlite");
const Game=require("../database/database");
const now=Date.now();
const old=now-15*day;
const cutoff=now-14*day;
const sqlTime=ms=>new Date(ms).toISOString().slice(0,19).replace("T"," ");

test("untouched cleanup fails closed, rechecks the approved list, and releases identifiers",()=>{
  const game=new Game(), db=new SQLite(process.env.DATABASE_PATH);
  const create=(name,{registered=old,lastSeen=cutoff,lastLogin=old}={})=>{
    const {userId:id,position}=game.createUser(name+"@example.com",name,"$2b$10$"+"a".repeat(53));
    db.prepare("UPDATE users SET created_at=? WHERE id=?").run(sqlTime(registered),id);
    db.prepare("UPDATE game_progress SET last_saved=? WHERE user_id=?").run(sqlTime(registered),id);
    db.prepare("UPDATE game_stats SET last_updated=? WHERE user_id=?").run(sqlTime(registered),id);
    if(lastSeen!==null)db.prepare("INSERT INTO player_activity(user_id,last_seen_at,last_login_at) VALUES (?,?,?)").run(id,lastSeen,lastLogin);
    return {id,position};
  };
  try{
    db.pragma("foreign_keys = ON");
    const ready=create("ReadyPilot");
    const alternate=create("LaterPilot",{lastSeen:cutoff+1});
    const recentlyRegistered=create("RecentlyRegistered",{registered:cutoff+1000,lastSeen:cutoff+1000,lastLogin:cutoff+1000});
    const noLogin=create("NoLogin",{lastLogin:null});
    const missingHistory=create("MissingHistory",{lastSeen:null});
    const invalidTimeline=create("InvalidTimeline",{lastLogin:now});
    const protectedAccount=create("ProtectedPilot");
    const admin=create("SystemBot");
    const experience=create("ExperiencePilot");
    db.prepare("INSERT INTO player_talents(user_id,xp) VALUES (?,1)").run(experience.id);
    const builder=create("BuilderPilot");
    db.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run('{"Cargo Depot":1}',builder.id);
    const changedResources=create("ResourcePilot");
    db.prepare("UPDATE game_progress SET resources=? WHERE user_id=?").run('{"Gold":10001}',changedResources.id);
    const troops=create("TroopsPilot");
    db.prepare("INSERT INTO game_runtime(user_id,production_at,army) VALUES (?,?,?)").run(troops.id,old,'{"Mech Walker":1}');
    const alliance=create("AlliancePilot");
    const {lastInsertRowid}=db.prepare("INSERT INTO alliances(name,leader_id) VALUES (?,?)").run("Cleanup fixture",experience.id);
    db.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(alliance.id,lastInsertRowid);
    const exposed=create("AttackedPilot");
    db.prepare(`INSERT INTO player_missions(attacker_id,defender_id,army,launched_at,arrives_at,returns_at)
      VALUES (?,?,'{}',?,?,?)`).run(experience.id,exposed.id,old,now+1000,now+2000);
    const historical=create("HistoricalPilot");
    db.prepare(`INSERT INTO player_missions(attacker_id,defender_id,army,launched_at,arrives_at,resolved_at,returns_at,returned_at,result)
      VALUES (?,?,'{}',?,?,?,?,?,'{}')`).run(experience.id,historical.id,old,old,old,old,old);
    const activeSession=create("SessionPilot");
    db.prepare("INSERT INTO login_sessions(token_hash,user_id,expires_at) VALUES (?,?,?)").run("fixture",activeSession.id,now+1000);
    const protectedIds=[protectedAccount.id];

    const reader=new SQLite(process.env.DATABASE_PATH,{readonly:true,fileMustExist:true});
    let preview;
    try{preview=listUntouchedAccounts(reader,{now,protectedIds});}finally{reader.close();}
    assert.deepEqual(preview.map(x=>x.id),[ready.id]);
    assert.equal(preview[0].lastActivityAt,new Date(cutoff).toISOString());
    assert.ok(game.findUserById(ready.id));
    const input={now,protectedIds,preview,approval:digest(preview),backup:{createdAt:now,integrity:"ok"}};
    assert.throws(()=>deleteUntouchedAccounts(db,{...input,approval:"a".repeat(64)}),/not approved/);
    assert.throws(()=>deleteUntouchedAccounts(db,{...input,backup:{createdAt:old,integrity:"ok"}}),/fresh/);
    db.prepare("UPDATE player_activity SET last_seen_at=? WHERE user_id=?").run(now,ready.id);
    assert.throws(()=>deleteUntouchedAccounts(db,input),/changed/);
    db.prepare("UPDATE player_activity SET last_seen_at=? WHERE user_id=?").run(cutoff,ready.id);
    assert.equal(deleteUntouchedAccounts(db,input),1);
    assert.equal(game.findUserById(ready.id),undefined);
    assert.equal(game.usernameTaken("ReadyPilot"),false);
    assert.equal(db.prepare("SELECT user_id FROM base_positions WHERE x=? AND y=?").get(ready.position.x,ready.position.y),undefined);
    for(const {id} of [alternate,recentlyRegistered,noLogin,missingHistory,invalidTimeline,protectedAccount,admin,experience,builder,changedResources,troops,alliance,exposed,historical,activeSession]){
      assert.ok(game.findUserById(id));
    }
    assert.equal(db.prepare("SELECT count(*) AS n FROM player_missions WHERE defender_id IN (?,?)").get(exposed.id,historical.id).n,2);

    const nextPreview=listUntouchedAccounts(db,{now:now+day,protectedIds});
    assert.ok(nextPreview.some(x=>x.id===alternate.id));
    assert.equal(deleteUntouchedAccounts(db,{...input,now:now+day,preview:nextPreview,backup:{createdAt:now+day,integrity:"ok"}}),nextPreview.length);
  }finally{
    db.close();
    try{rmSync(folder,{recursive:true,force:true});}catch(error){if(error.code!=="EBUSY"&&error.code!=="EPERM")throw error;}
  }
});
