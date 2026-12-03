const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const SQLite = require("better-sqlite3");
const {castleMarkerSize,nearestMapMarker} = require("../src/shared/mapHitTargets");
const directory = mkdtempSync(join(tmpdir(),"cm127-"));
process.env.DATABASE_PATH = join(directory,"game.sqlite");
const Game = require("../database/database");

test("logins repair missing records, preserve progress, and survive a restart",async()=>{
  let child, base, db;
  const start=async()=>{
    child=spawn(process.execPath,["-e",`
      const express=require("express"),app=express();
      app.use(express.json()).use(require("./routes/auth"));
      const listener=app.listen(0, "127.0.0.1",()=>console.log("PORT="+listener.address().port));
    `],{env:process.env,stdio:["ignore","pipe","inherit"]});
    base=await new Promise((resolve,reject)=>{
      child.once("exit",code=>reject(Error("Auth test server exited "+code)));
      child.stdout.on("data",chunk=>{
        const port=String(chunk).match(/PORT=(\d+)/)?.[1];
        if(port)resolve("http://127.0.0.1:"+port);
      });
    });
  };
  const stop=async()=>{
    const exited=once(child,"exit");
    child.kill();
    await exited;
    child=null;
  };
  const request=async(endpoint,{body,token,method}={},status=200)=>{
    const response=await fetch(base+endpoint,{method:method||(body?"POST":"GET"),
      headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});
    const data=response.status===204?null:await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return data;
  };
  try{
    await start();
    const first={username:"Explorer",email:"explorer@example.test",password:"fixture-password-01"};
    const second={username:first.email,email:"second@example.test",password:"fixture-password-02"};
    const {userId,position}=await request("/register",{body:first},201);
    await request("/register",{body:second},400);
    for(const username of ["ab","x".repeat(25),"@pilot"]){
      await request("/register",{body:{...second,username}},400);
    }
    await request("/register",{body:{...second,username:first.username.toUpperCase()}},409);
    db=new SQLite(process.env.DATABASE_PATH);
    const passwordHash=await require("bcrypt").hash(second.password,4);
    const legacyId=Number(db.prepare("INSERT INTO users(username,email,password) VALUES (?,?,?)")
      .run(second.username,second.email,passwordHash).lastInsertRowid);
    const legacySession=await request("/login",{body:{username:second.username,password:second.password}});
    assert.equal(legacySession.userId,legacyId);
    assert.equal(legacySession.username,"~player-"+legacyId);
    assert.equal((await request("/profile/"+legacyId,{token:legacySession.token})).canChangeUsername,true);
    const map=await request("/map/bases",{token:legacySession.token});
    assert.ok(map.bases.some(base=>base.username===legacySession.username));
    assert.ok(!JSON.stringify({map,legacySession}).includes(second.username));
    const change=(username,confirmed=true,id=legacyId)=>request("/profile/username",{
      token:legacySession.token,body:{userId:id,username,confirmed}
    },confirmed===false?400:id!==legacyId?403:username==="explorer"?409:username==="NewPilot"?200:403);
    await change("NewPilot",false);
    await change("NewPilot",true,userId);
    await change("explorer");
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run('{"Railgunner":7}',legacyId);
    await change("NewPilot");
    await change("OtherPilot");
    assert.equal((await request("/profile/"+legacyId,{token:legacySession.token})).canChangeUsername,false);
    for(const username of ["NewPilot",second.email,second.username]){
      const renamed=await request("/login",{body:{username,password:second.password}});
      assert.equal(renamed.userId,legacyId);
      assert.equal(renamed.username,"NewPilot");
      assert.equal(renamed.gameProgress.army.Railgunner,7);
      assert.deepEqual(renamed.gameProgress.castle,{...legacySession.gameProgress.castle,username:"NewPilot"});
    }
    assert.deepEqual(db.prepare("SELECT email,password FROM users WHERE id=?").get(legacyId),{email:second.email,password:passwordHash});
    await request("/login",{body:{username:first.username,password:"wrong"}},401);
    const login=identifier=>request("/login",{body:{username:identifier,password:first.password}});
    const session=await login(first.username);
    assert.equal(session.userId,userId);
    assert.deepEqual(session.gameProgress.castle,{username:first.username,...position});
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM player_talents WHERE user_id=? AND xp>0").get(userId).n,0);
    assert.notEqual(db.prepare("SELECT token_hash FROM login_sessions WHERE user_id=?").get(userId).token_hash,session.token);
    const crystalsPath="/events/labyrinth/crystals/"+userId;
    await request(crystalsPath,{},401);
    await request("/events/labyrinth/crystals/"+legacyId,{token:session.token},403);
    assert.deepEqual(await request(crystalsPath,{token:session.token}),{crystals:{yellow:0,blue:0,orange:0,purple:0}});
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM labyrinth_players WHERE user_id=?").get(userId).n,0);
    db.prepare("INSERT INTO labyrinth_players(user_id,mission_day,crystals,maze,current_room) VALUES (?,?,?,?,?)")
      .run(userId,"fixture",JSON.stringify({yellow:4,blue:3,orange:2,purple:1,green:60,red:20}),"{}","0:0");
    assert.deepEqual(await request(crystalsPath,{token:session.token}),{crystals:{yellow:4,blue:3,orange:2,purple:1}});
    assert.equal(db.prepare("SELECT mission_day FROM labyrinth_players WHERE user_id=?").get(userId).mission_day,"fixture");
    db.prepare("DELETE FROM labyrinth_players WHERE user_id=?").run(userId);
    const simulator="/battle-simulator/simulate";
    const progressSnapshot=db.prepare("SELECT * FROM game_progress WHERE user_id=?").get(userId);
    db.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run(
      JSON.stringify({...JSON.parse(progressSnapshot.structures),"Combat Simulator":1}),userId);
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run('{"Explorer Trooper":10}',userId);
    const tables=["game_progress","game_runtime","player_talents","user_equipment"];
    const snapshot=()=>tables.map(table=>db.prepare("SELECT * FROM "+table+" WHERE user_id=?").get(userId));
    const beforeSimulation=snapshot();
    const simulate=(army,mode,status=200)=>request(simulator,{token:session.token,body:{
      userId,level:1,army,mode,formation:Object.entries(army).map(([unit,count])=>({unit,count,row:1,column:0})),
    }},status);
    assert.ok((await simulate({"Explorer Trooper":10})).result);
    await simulate({"Railgunner":22},"current",400);
    assert.ok((await simulate({"Railgunner":22},"custom")).result);
    assert.ok((await simulate({"Explorer Trooper":11},"custom")).result);
    await simulate({"Mech Walker":50000},"custom",400);
    await simulate({"Railgunner":1.5},"custom",400);
    await simulate({"Railgunner":-1},"custom",400);
    await simulate({"toString":1},"custom",400);
    await simulate({"Explorer Trooper":1},"other",400);
    assert.deepEqual(snapshot(),beforeSimulation);
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run("{}",userId);
    db.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run(progressSnapshot.structures,userId);
    await stop();
    await start();
    const path="/get-progress/"+userId;
    await request(path,{token:session.token});
    await request("/logout",{token:session.token,method:"POST"},204);
    await request(path,{token:session.token},401);
    const byEmail=await login(first.email.toUpperCase());
    assert.equal(byEmail.userId,userId);
    db.prepare("DELETE FROM game_progress WHERE user_id=?").run(userId);
    db.prepare("DELETE FROM game_stats WHERE user_id=?").run(userId);
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run('{"Railgunner":7}',userId);
    const repaired=await login(first.username);
    assert.deepEqual(repaired.gameProgress.castle,{username:first.username,...position});
    assert.equal(repaired.gameProgress.army.Railgunner,7);
    assert.equal(repaired.gameStats.total_play_time,0);
    db.prepare("UPDATE game_progress SET resources=? WHERE user_id=?").run('{"Gold":123,"Iron":4,"Water":5,"Solar":6}',userId);
    assert.equal((await login(first.username)).gameProgress.resources.Gold,123);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_progress WHERE user_id=?").get(userId).n,1);

    const token=repaired.token;
    await request("/alliance/create",{token,body:{userId,name:"Rename Fleet"}});
    db.prepare("INSERT INTO alliance_wallets(user_id,points) VALUES (?,20000) ON CONFLICT(user_id) DO UPDATE SET points=excluded.points").run(userId);
    const bought=await request("/alliance/market/buy",{token,body:{userId,item:"rename_commander"}});
    assert.equal(bought.inventory.items.rename_commander,1);
    assert.equal(bought.economy.points,0);
    const buyAgain=()=>request("/alliance/market/buy",{token,body:{userId,item:"rename_commander"}},400);
    await buyAgain();
    const rename=(username,code,confirmed=true,id=userId)=>request("/inventory/use-item",{
      token,body:{userId:id,item:"rename_commander",amount:1,username,confirmed}
    },code);
    await rename("newpilot",409);
    await rename("explorer",400);
    await rename("bad@name",400);
    await rename("CommanderNova",400,false);
    await rename("CommanderNova",403,true,legacyId);
    assert.equal((await request("/inventory/"+userId,{token})).items.rename_commander,1);
    const before=db.prepare("SELECT email,password FROM users WHERE id=?").get(userId);
    const renameResult=await rename("CommanderNova",200);
    assert.equal(renameResult.inventory.items.rename_commander,undefined);
    assert.equal(renameResult.username,"CommanderNova");
    assert.deepEqual(db.prepare("SELECT email,password FROM users WHERE id=?").get(userId),before);
    assert.equal((await request("/profile/"+userId,{token})).username,"CommanderNova");
    await rename("DifferentName",400);
    await request("/register",{body:{...first,email:"another@example.test",username:"EXPLORER"}},409);
    for(const identifier of ["CommanderNova",first.email]){
      const account=await login(identifier);
      assert.equal(account.userId,userId);
      assert.deepEqual(account.gameProgress.castle,{username:"CommanderNova",...position});
      assert.equal(account.gameProgress.resources.Gold,123);
      assert.equal(account.gameProgress.army.Railgunner,7);
      assert.equal((await request("/alliance/"+userId,{token:account.token})).alliance.name,"Rename Fleet");
    }
  }finally{
    if(child)await stop();
    db?.close();
  }
});


test("attack population cap applies with and without Cyber Knight before troops are reserved",()=>{
  const game=new Game(), sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const attacker=game.createUser("cap-attacker@example.test","CapAttacker","fixture");
    const defender=game.createUser("cap-defender@example.test","CapDefender","fixture");
    const id=attacker.userId;
    sql.prepare("UPDATE users SET created_at=datetime('now','-9 days') WHERE id IN (?,?)").run(id,defender.userId);
    const setArmy=sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?");
    const getArmy=()=>JSON.parse(sql.prepare("SELECT army FROM game_runtime WHERE user_id=?").get(id).army);
    const marches=()=>sql.prepare("SELECT COUNT(*) AS n FROM player_missions WHERE attacker_id=?").get(id).n;
    const target={...defender.position,username:"CapDefender"};
    game.runtime(id);
    for(const withKnight of [false,true]){
      setArmy.run(JSON.stringify({"Mech Walker":10001}),id);
      const before=marches();
      assert.match(game.launchPlayerAttack(id,{"Mech Walker":10001},null,target,withKnight,true).error,/50,000 population/);
      assert.equal(getArmy()["Mech Walker"],10001);
      assert.equal(marches(),before);
      const attack=game.launchPlayerAttack(id,{"Mech Walker":10000},null,target,withKnight,true);
      assert.ok(attack.missionId,JSON.stringify(attack));
      assert.equal(getArmy()["Mech Walker"],1);
      assert.equal(marches(),before+1);
    }
  }finally{
    sql.close();
  }
});

test("full report history contains older espionage and gathering reports",()=>{
  const game=new Game(), sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const {userId}=game.createUser("report-history@example.test","ReportHistory","fixture");
    const scout=sql.prepare(`INSERT INTO player_scout_missions
      (user_id,target_user_id,quantity,origin,target,launched_at,arrives_at,returns_at,report,returned_at)
      VALUES (?, ?, 1, '{}', '{}', 1, 2, 3, '{}', 3)`);
    const gather=sql.prepare(`INSERT INTO resource_gathering_reports
      (user_id,mine_id,resource,amount,returned_at,reason,source) VALUES (?,1,'gold',1,3,'depleted','resource')`);
    for(let i=0;i<52;i++){
      scout.run(userId,userId);
      gather.run(userId);
    }
    assert.equal(game.getPlayerScoutMissions(userId).length,30);
    assert.equal(game.getResourceGatheringReports(userId).length,50);
    const history=game.getAlienCampaign(userId,true);
    for(const reports of [history.playerScoutMissions,history.gatheringReports]){
      assert.equal(reports.length,52);
      assert.ok(reports[0].id>reports.at(-1).id);
    }
  }finally{
    sql.close();
  }
});

test("inactive bases ignore only the level gap and their visible marker selects the true coordinates",()=>{
  const game=new Game(), sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const attacker=game.createUser("officer@example.test","Officer","fixture");
    const target=game.createUser("moyaz@example.test","MoyazFixture","fixture");
    const id=attacker.userId, enemy=target.userId;
    game.runtime(id);
    sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run('{"Rover Scout":10,"Explorer Trooper":100}',id);
    sql.prepare("INSERT INTO player_talents(user_id,xp) VALUES (?,10000)").run(id);
    const destination={username:"MoyazFixture",...target.position};
    const scout=()=>game.launchPlayerScout(id,destination,1);
    const attack=()=>game.launchPlayerAttack(id,{"Explorer Trooper":2},null,destination,false,true);
    assert.match(scout().error,/level difference/);
    assert.match(attack().error,/level difference/);
    sql.prepare("UPDATE users SET created_at=datetime('now','-9 days') WHERE id=?").run(enemy);
    assert.equal(game.getPublicBases().find(base=>base.user_id===enemy).abandoned,1);
    assert.ok(scout().missionId);
    assert.ok(attack().missionId);
    game.markPlayerActive(enemy);
    assert.match(scout().error,/level difference/);
    assert.match(attack().error,/level difference/);
    sql.prepare("UPDATE player_activity SET last_seen_at=? WHERE user_id=?").run(Date.now()-8*86400000,enemy);
    game.createAlliance(id,"Map test alliance");
    const alliance=game.allianceState(id).alliance.id;
    sql.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(enemy,alliance);
    assert.match(attack().error,/member of your alliance/);
    sql.prepare("DELETE FROM alliance_members WHERE user_id=?").run(enemy);
    sql.prepare("INSERT INTO alliance_market_buffs(user_id,kind,expires_at) VALUES (?,'protection',?)").run(enemy,Date.now()+60000);
    assert.match(scout().error,/Plasma Shield/);
    assert.match(attack().error,/Plasma Shield/);
    const marker={x:5,y:35};
    const offset={x:23,y:-101};
    for(let zoom=.15;zoom<=1;zoom+=.05){
      const size=60*zoom;
      const x=(marker.x-.5)*size+offset.x,y=35.05*size+offset.y;
      assert.equal(nearestMapMarker([marker],{x,y},offset,size,castleMarkerSize(size)*.54),marker);
      assert.equal(nearestMapMarker([marker],{x:x+castleMarkerSize(size),y},offset,size,castleMarkerSize(size)*.54),null);
    }
  }finally{sql.close();game.close();rmSync(directory,{recursive:true,force:true});}
});
