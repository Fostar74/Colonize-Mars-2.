const assert=require("node:assert/strict");
const SQLite=require("better-sqlite3");
const {equipmentReward}=require("../database/alienMissionRules");

const path=process.env.DATABASE_PATH||"/var/data/colonize_mars.db";
assert.ok(require("node:path").resolve(path).startsWith("/var/data/"),"Expected a mounted Render database");
const db=new SQLite(path,{fileMustExist:true});

try {
  const result=db.transaction(()=>{
    const mission=db.prepare(`SELECT m.army,m.result FROM alien_missions m JOIN users u ON u.id=m.user_id
      WHERE m.id=4371 AND m.user_id=1 AND u.username='MazeRunner' COLLATE NOCASE AND m.level=20 AND m.resolved_at IS NOT NULL`).get();
    assert.ok(mission,"Expected resolved MazeRunner mission 4371");
    assert.equal(JSON.parse(mission.army).rewardMultiplier,2);
    const report=JSON.parse(mission.result);
    assert.equal(report.victory,true);
    assert.equal(report.equipmentReward?.id,"alien-4371");
    assert.equal(report.equipmentReward?.slot,"BOOTS");
    assert.equal(report.equipmentReward?.stars,5);

    const bonusId="alien-4371-bonus";
    const gear=db.prepare("SELECT gear_inventory,equipped_items FROM user_equipment WHERE user_id=1").get();
    const inventory=JSON.parse(gear.gear_inventory);
    const matches=inventory.filter(item=>item.id===bonusId);
    const equipped=Object.values(JSON.parse(gear.equipped_items)).find(item=>item?.id===bonusId);
    const owned=matches[0]??equipped;
    assert.ok(owned,"Bonus item missing from inventory and equipped gear");
    const bonus=report.bonusEquipmentReward;
    assert.equal(bonus?.id,bonusId);
    assert.equal(bonus.stars,5);
    assert.equal(owned.stars,5);
    if (bonus.slot==="SHIELD"&&owned.slot==="SHIELD")return "Mission 4371 bonus shield already present";
    assert.equal(bonus.slot,"BOOTS");
    assert.equal(owned.slot,"BOOTS");
    assert.equal(matches.length,1);
    assert.ok(!equipped,"Bonus boots are equipped");
    assert.equal(owned.level,1,"Bonus boots have been upgraded");
    assert.equal(owned.rarity,"Common");

    const shield=equipmentReward(20,bonusId,{slot:"SHIELD"});
    inventory[inventory.indexOf(owned)]=shield;
    report.bonusEquipmentReward=shield;
    assert.equal(db.prepare("UPDATE user_equipment SET gear_inventory=? WHERE user_id=1").run(JSON.stringify(inventory)).changes,1);
    assert.equal(db.prepare("UPDATE alien_missions SET result=? WHERE id=4371 AND user_id=1").run(JSON.stringify(report)).changes,1);
    return "Mission 4371 bonus replaced with a five-star Common shield";
  }).immediate();
  console.log(result);
} finally {
  db.close();
}
