const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");

test("Martian Exchange credits transfers across all alliance combinations",()=>{
  const folder=mkdtempSync(join(tmpdir(),"martian-exchange-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const Game=require("../database/database");
  const game=new Game(),sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const add=(name,level=3)=>{
      const {userId}=game.createUser(name+"@example.test",name,"fixture");
      sql.prepare("UPDATE game_progress SET structures=?,resources=? WHERE user_id=?")
        .run(JSON.stringify({"Cargo Depot":level}),JSON.stringify({Gold:50000,Iron:0,Water:0,Solar:0}),userId);
      return userId;
    };
    const sender=add("Sender"),ally=add("Ally"),rival=add("Rival");
    const freeSender=add("FreeSender"),freeReceiver=add("FreeReceiver"),noDepot=add("NoDepot",0);
    assert.equal(game.createAlliance(sender,"Sender Fleet").error,undefined);
    assert.equal(game.createAlliance(rival,"Rival Fleet").error,undefined);
    const alliance=game.allianceState(sender).alliance.id;
    sql.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(ally,alliance);

    const mission=id=>game.getTutorial(id).missions.find(entry=>entry.number===15);
    assert.equal(mission(sender).titleEn,"Martian Exchange");
    assert.equal(mission(sender).progress,1);
    assert.match(game.sendPlayerResources(sender,sender,{Gold:1}).error,/another player/);
    assert.match(game.sendPlayerResources(sender,"orange-empire-1",{Gold:1}).error,/another player/);
    assert.match(game.sendPlayerResources(sender,99999,{Gold:1}).error,/Recipient not found/);
    assert.match(game.sendPlayerResources(noDepot,freeReceiver,{Gold:1}).error,/capacity/);
    assert.match(game.sendPlayerResources(sender,rival,{Gold:15001}).error,/capacity/);
    assert.equal(mission(sender).tradeSent,false);

    const pairs=[[sender,rival],[sender,ally],[sender,freeReceiver],[freeSender,rival],[freeSender,freeReceiver]];
    for(const [from,to] of pairs){
      const source=game.getGameProgress(from).resources.Gold;
      const target=game.getGameProgress(to).resources.Gold;
      const transfer=game.sendPlayerResources(from,to,{Gold:10});
      assert.equal(transfer.success,true,transfer.error);
      assert.equal(transfer.remaining.Gold,source-10);
      assert.equal(game.getGameProgress(to).resources.Gold,target+10);
      assert.equal(mission(from).tradeSent,true);
      assert.equal(mission(from).progress,2);
      assert.equal(mission(from).completed,true);
    }
    assert.equal(game.sendPlayerResources(sender,rival,{Gold:15000}).success,true);
    assert.equal(game.sendPlayerResources(sender,ally,{Gold:14970}).dailyRemaining,0);
    assert.match(game.sendPlayerResources(sender,freeReceiver,{Gold:1}).error,/Daily Cargo Depot/);
  }finally{
    sql.close();
    game.close();
    rmSync(folder,{recursive:true,force:true});
  }
});
