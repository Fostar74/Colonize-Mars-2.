const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join,resolve}=require("node:path");
const {randomUUID}=require("node:crypto");
const {Worker}=require("node:worker_threads");
const {once}=require("node:events");
const SQLite=require("better-sqlite3");

test("bulk alien attempts are atomic, validated, and safe to replay",async()=>{
  const folder=mkdtempSync(join(tmpdir(),"alien-attempts-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const Game=require("../database/database");
  const game=new Game(),sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const player=(name,quantity)=>{
      const {userId}=game.createUser(name+"@example.test",name,"fixture");
      game.getInventory(userId);
      sql.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run(JSON.stringify({alien_attempt:quantity,labyrinth_attempt:2}),userId);
      return userId;
    };
    const bonus=userId=>sql.prepare("SELECT bonus_missions FROM alien_rewards WHERE user_id=?").get(userId)?.bonus_missions||0;
    const amount=userId=>game.getInventory(userId).items.alien_attempt||0;
    const missions=userId=>sql.prepare("SELECT COUNT(*) AS count FROM alien_missions WHERE user_id=?").get(userId).count;
    const own=player("BulkPilot",55);
    assert.equal(game.useInventoryItem(own,"alien_attempt",1).amount,1);
    assert.equal(game.useInventoryItem(own,"alien_attempt",40,randomUUID()).amount,40);
    assert.equal(bonus(own),41);
    assert.equal(amount(own),14);
    assert.equal(game.getAlienCampaign(own).used,0);
    assert.equal(game.getAlienCampaign(own).remaining,61);
    assert.equal(missions(own),0);
    for(const invalid of [0,-1,1.5,NaN,Infinity,true,"2",null,Number.MAX_SAFE_INTEGER+1]){
      assert.match(game.useInventoryItem(own,"alien_attempt",invalid,randomUUID()).error,/valid item quantity/);
    }
    assert.match(game.useInventoryItem(own,"alien_attempt",2).error,/Invalid activation request/);
    assert.match(game.useInventoryItem(own,"alien_attempt",15,randomUUID()).error,/that many items/);
    assert.match(game.useInventoryItem(own,"labyrinth_attempt",2).error,/Invalid activation request/);
    assert.equal(amount(own),14);
    assert.equal(bonus(own),41);
    assert.equal(game.useInventoryItem(own,"alien_attempt",14,randomUUID()).amount,14);
    assert.equal(amount(own),0);
    assert.equal(bonus(own),55);
    assert.equal(game.getInventory(own).items.labyrinth_attempt,2);
    assert.equal(missions(own),0);

    async function race(userId,requestIds){
      const source=`
        const {parentPort,workerData}=require("node:worker_threads");
        const Game=require(workerData.module);
        const game=new Game();
        parentPort.once("message",()=>{
          try{parentPort.postMessage(game.useInventoryItem(workerData.userId,"alien_attempt",40,workerData.requestId));}
          finally{game.close();}
        });
        parentPort.postMessage("ready");
      `;
      const workers=requestIds.map(requestId=>new Worker(source,{eval:true,workerData:{module:resolve(__dirname,"../database/database.js"),userId,requestId}}));
      try{
        await Promise.all(workers.map(worker=>once(worker,"message")));
        const outcomes=workers.map(worker=>once(worker,"message").then(([result])=>result));
        workers.forEach(worker=>worker.postMessage("start"));
        return await Promise.all(outcomes);
      } finally {
        await Promise.all(workers.map(worker=>worker.terminate()));
      }
    }

    const competing=player("CompetingPilot",55);
    const competingResults=await race(competing,[randomUUID(),randomUUID()]);
    assert.deepEqual(competingResults.map(result=>result.amount||0).sort((a,b)=>a-b),[0,40]);
    assert.match(competingResults.find(result=>result.error).error,/that many items/);
    assert.equal(amount(competing),15);
    assert.equal(bonus(competing),40);

    const duplicate=player("DuplicatePilot",100);
    const key=randomUUID();
    const duplicateResults=await race(duplicate,[key,key]);
    assert.deepEqual(duplicateResults.map(result=>result.amount).sort((a,b)=>a-b),[0,40]);
    assert.equal(duplicateResults.filter(result=>result.alreadyActivated).length,1);
    assert.equal(amount(duplicate),60);
    assert.equal(bonus(duplicate),40);
    assert.equal(missions(duplicate),0);
  }finally{
    sql.close();
    game.close();
    rmSync(folder,{recursive:true,force:true});
  }
});
