const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");

test("crystal offers reserve, cancel and exchange exactly once without touching resource barter",()=>{
  const folder=mkdtempSync(join(tmpdir(),"mars-372-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const game=new(require("../database/database"))();
  const db=new SQLite(process.env.DATABASE_PATH);
  try{
    const newPlayer=(name,level,wallet)=>{
      const {userId}=game.createUser(name+"@example.test",name,"fixture");
      db.prepare("UPDATE game_progress SET structures=?,resources=? WHERE user_id=?")
        .run(JSON.stringify({"Cargo Depot":level}),'{"Gold":100,"Iron":100}',userId);
      db.prepare("INSERT INTO labyrinth_players(user_id,mission_day,maze,current_room,crystals) VALUES (?,'','{}','',?)")
        .run(userId,JSON.stringify(wallet));
      return userId;
    };
    const seller=newPlayer("CrystalSeller",3,{blue:14,green:7});
    const buyer=newPlayer("CrystalBuyer",3,{orange:11,red:3});
    const locked=newPlayer("CrystalLocked",2,{orange:100});
    const trade={offeredColor:"blue",requestedColor:"orange",quantity:10};
    const post=(user,crystals=trade)=>game.createMarketOffer(user,undefined,undefined,crystals);
    const balance=user=>game.getPersonalLabyrinthCrystals(user);
    assert.match(post(locked).error,/level 3/);
    assert.match(game.createMarketOffer(seller,{Gold:1},undefined,trade).error,/separate/);
    for(const invalid of [{...trade,offeredColor:"green"},{...trade,requestedColor:"red"},{...trade,requestedColor:"blue"},
      {...trade,quantity:0},{...trade,quantity:1.5},{...trade,quantity:"10"},{...trade,requestedQuantity:2}]){
      assert.match(post(seller,invalid).error,/two different crystal colors/);
    }
    assert.equal(balance(seller).blue,14);
    const reserved=post(seller);
    assert.ok(reserved.offerId);
    assert.equal(balance(seller).blue,4);
    assert.deepEqual(game.getMarketOffers(buyer)[0].crystalTrade,trade);
    assert.match(post(seller).error,/Not enough/);
    assert.match(game.acceptMarketOffer(seller,reserved.offerId).error,/own offer/);
    assert.match(game.acceptMarketOffer(locked,reserved.offerId).error,/level 3/);
    assert.match(game.cancelMarketOffer(buyer,reserved.offerId).error,/Open offer/);
    assert.equal(game.cancelMarketOffer(seller,reserved.offerId).offerId,reserved.offerId);
    assert.equal(balance(seller).blue,14);
    assert.match(game.cancelMarketOffer(seller,reserved.offerId).error,/Open offer/);

    const exchange=post(seller).offerId;
    const insufficient=newPlayer("CrystalInsufficient",3,{orange:9});
    assert.match(game.acceptMarketOffer(insufficient,exchange).error,/Not enough/);
    assert.equal(game.acceptMarketOffer(buyer,exchange).offerId,exchange);
    assert.match(game.acceptMarketOffer(buyer,exchange).error,/no longer available/);
    assert.match(game.cancelMarketOffer(seller,exchange).error,/Open offer/);
    assert.deepEqual(balance(seller),{yellow:0,blue:4,orange:10,purple:0});
    assert.deepEqual(balance(buyer),{yellow:0,blue:10,orange:1,purple:0});
    assert.equal(JSON.parse(db.prepare("SELECT crystals FROM labyrinth_players WHERE user_id=?").get(seller).crystals).green,7);
    for(const user of [buyer,seller]){
      assert.equal(game.listMessages(user,"trade").messages.length,1);
      assert.equal(game.resourcesSentToday(user,Date.now()),0);
    }
    const barter=game.createMarketOffer(seller,{Gold:10},{Iron:5});
    assert.equal(game.acceptMarketOffer(buyer,barter.offerId).offerId,barter.offerId);
    assert.equal(game.resourcesSentToday(seller,Date.now()),10);
    assert.equal(game.resourcesSentToday(buyer,Date.now()),5);
  }finally{
    db.close();game.close();rmSync(folder,{force:true,recursive:true});
  }
});
