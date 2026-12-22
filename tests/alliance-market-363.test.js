const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");
const {randomUUID}=require("node:crypto");
const products=require("../src/shared/allianceMarket");
const {calculateLoot,unprotectedResources}=require("../database/pvpLoot");

test("market catch-up, hospital acceleration and weekly VIP use isolated per-player state",()=>{
  const dir=mkdtempSync(join(tmpdir(),"mars-market-363-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  const game=new(require("../database/database"))();
  const db=new SQLite(process.env.DATABASE_PATH);
  const clock=Date.now;
  const day=86400000,monday=Date.UTC(2031,0,6);
  let now=monday+3600000;
  Date.now=()=>now;
  try{
    const buyer=game.createUser("buyer@example.test","Buyer","fixture").userId;
    const other=game.createUser("other@example.test","Other","fixture").userId;
    assert.equal(game.createAlliance(buyer,"Market Fleet").error,undefined);
    const points=()=>db.prepare("SELECT points FROM alliance_wallets WHERE user_id=?").get(buyer).points;
    db.prepare("INSERT INTO alliance_wallets(user_id,points) VALUES (?,200000) ON CONFLICT(user_id) DO UPDATE SET points=excluded.points").run(buyer);
    assert.equal(products.labyrinth_attempt.cost,2000);
    assert.match(game.buyAllianceMarket(buyer,"fortress_attempt").error,/No missed/);
    assert.equal(points(),200000);

    now+=day;
    for(let i=0;i<5;i++)assert.equal(game.buyAllianceMarket(buyer,"fortress_attempt").error,undefined);
    assert.match(game.buyAllianceMarket(buyer,"fortress_attempt").error,/No missed/);
    assert.equal(points(),175000);
    assert.equal(game.useInventoryItem(buyer,"fortress_attempt",1).inventory.fortressItems,4);
    assert.equal(require("../database/hiddenFortress").catchup(db,buyer,now).available,1);
    assert.equal(game.useInventoryItem(buyer,"fortress_attempt",2,randomUUID()).inventory.extraAttempts.fortress,3);
    assert.match(game.useInventoryItem(buyer,"fortress_attempt",3,randomUUID()).error,/Not enough Fortress/);
    assert.equal(game.getInventory(buyer).fortressItems,2);
    game.getInventory(other);
    db.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run('{"labyrinth_attempt":50,"landing_pack":3}',other);
    db.prepare("INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,7)").run(other);
    const key=randomUUID();
    assert.match(game.useInventoryItem(other,"labyrinth_attempt",51,key).error,/that many items/);
    const activated=game.useInventoryItem(other,"labyrinth_attempt",50,key);
    assert.equal(activated.amount,50);
    assert.equal(activated.inventory.extraAttempts.labyrinth,50);
    assert.equal(activated.inventory.items.labyrinth_attempt,undefined);
    assert.equal(game.useInventoryItem(other,"labyrinth_attempt",50,key).alreadyActivated,true);
    assert.equal(game.getLabyrinthStatus(other).bonusBattles,50);
    assert.equal(game.useInventoryItem(other,"landing_pack",2,randomUUID()).inventory.items.landing_pack,1);

    assert.equal(game.buyAllianceMarket(buyer,"hospital_1h").error,undefined);
    assert.match(game.useInventoryItem(buyer,"hospital_1h",1).error,/No hospital treatment/);
    for(const id of [1,2])game.recordHospitalWounds(buyer,"player-defense",id,{"Explorer Trooper":50000});
    game.startHospitalTreatment(buyer);
    const ends=()=>db.prepare("SELECT heals_at FROM hospital_entries WHERE user_id=? ORDER BY id").all(buyer).map(row=>row.heals_at);
    const before=ends();
    assert.equal(game.buyAllianceMarket(buyer,"hospital_1h").error,undefined);
    assert.match(game.useInventoryItem(buyer,"hospital_1h",3,randomUUID()).error,/that many items/);
    assert.equal(game.useInventoryItem(buyer,"hospital_1h",2,randomUUID()).error,undefined);
    assert.deepEqual(ends(),before.map(end=>end-7200000));
    assert.ok(game.getHospital(buyer).ready["Explorer Trooper"]>0);

    assert.equal(game.buyAllianceMarket(buyer,"vip").economy.vipExpiresAt,now+7*day);
    assert.equal(game.buyAllianceMarket(buyer,"vip").economy.vipExpiresAt,now+14*day);
    assert.equal(game.vipTravel(buyer,60000,now),50000);
    assert.equal(game.vipTravel(other,60000,now),60000);
    assert.equal(game.vipBonus(buyer,now),10);
    assert.equal(game.vipBonus(buyer,now+14*day),0);
    assert.equal(game.tradeLimits(buyer,3,now).daily,2*game.tradeLimits(other,3,now).daily);
    db.prepare("DELETE FROM player_activity WHERE user_id=?").run(other);
    assert.deepEqual(game.vipActivity(buyer,other),{lastSeenAt:null});
    game.markPlayerActive(other);
    assert.equal(game.vipActivity(buyer,other).lastSeenAt,now);
    assert.deepEqual(game.vipActivity(other,buyer),{});
    now=monday+7*day;
    assert.match(game.useInventoryItem(buyer,"fortress_attempt",1).error,/this week/);

    const queued=[
      {unit:"Explorer Trooper",stat:"attack",level:2,completionXp:0,durationMs:1000,endsAt:now+1000,upgradeSpeedVersion:10},
      {unit:"Explorer Trooper",stat:"defense",level:2,completionXp:0,durationMs:1000,upgradeSpeedVersion:10},
      {unit:"Railgunner",stat:"attack",level:2,completionXp:0,durationMs:1000,upgradeSpeedVersion:10},
    ];
    game.runtime(buyer);
    db.prepare("UPDATE game_runtime SET upgrade_jobs=? WHERE user_id=?").run(JSON.stringify(queued),buyer);
    assert.equal(game.syncGame(buyer,now+2000).upgradeJobs[0].endsAt,now+3000);
    assert.equal(game.syncGame(buyer,now+3000).unitUpgrades.Railgunner.attack,2);

    const gear=game.getUserEquipment(buyer);
    game.saveUserEquipment(buyer,gear?.equippedItems||{},gear?.gearInventory||[],{Universal:100,SHIELD:7});
    const balanceBefore=points();
    const conversion=randomUUID();
    assert.equal(game.allianceState(buyer).universalForgePoints,100);
    assert.match(game.convertAllianceForge(buyer,101,conversion).error,/Not enough/);
    assert.equal(points(),balanceBefore);
    assert.equal(game.convertAllianceForge(buyer,100,conversion).pointsEarned,1000);
    assert.deepEqual(game.convertAllianceForge(buyer,100,conversion),{alreadyConverted:true});
    assert.equal(game.allianceState(buyer).universalForgePoints,0);
    assert.equal(points(),balanceBefore+1000);
    assert.deepEqual(game.getUserEquipment(buyer).craftingPoints,{Universal:0,SHIELD:7});
    const stocked={Gold:30000};
    assert.equal(unprotectedResources(stocked,20000).Gold,10000);
    assert.equal(calculateLoot(stocked,50000,20000).Gold,5000);
  }finally{
    Date.now=clock;db.close();game.close();rmSync(dir,{force:true,recursive:true});
  }
});
