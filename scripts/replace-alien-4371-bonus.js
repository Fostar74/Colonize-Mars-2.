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

    if(report.equipmentRecovery4371)return {status:"already applied",redCrystals:report.redCrystals??null};
    const bonusId="alien-4371-bonus";
    const gear=db.prepare("SELECT gear_inventory,equipped_items FROM user_equipment WHERE user_id=1").get();
    const inventory=JSON.parse(gear.gear_inventory);
    const equipped=Object.values(JSON.parse(gear.equipped_items));
    const original=report.equipmentReward;
    const ownsOriginal=[...inventory,...equipped].some(item=>item?.id===original.id);
    const matches=inventory.filter(item=>item.id===bonusId);
    const equippedBonus=equipped.find(item=>item?.id===bonusId);
    const owned=matches[0]??equippedBonus;
    const bonus=report.bonusEquipmentReward;
    assert.equal(bonus?.id,bonusId);
    assert.equal(bonus.stars,5);
    assert.ok(["BOOTS","SHIELD"].includes(bonus.slot));
    if(owned){
      assert.equal(owned.stars,5);
      assert.equal(owned.slot,bonus.slot);
    }
    if(owned?.slot==="BOOTS"){
      assert.equal(matches.length,1);
      assert.ok(!equippedBonus,"Bonus boots are equipped");
      assert.equal(owned.level,1,"Bonus boots have been upgraded");
      assert.equal(owned.rarity,"Common");
    }

    if(!ownsOriginal)inventory.push(original.effects?.length===5?original:equipmentReward(20,original.id,{slot:"BOOTS"}));
    const shield=owned?.slot==="SHIELD"?bonus:equipmentReward(20,bonusId,{slot:"SHIELD"});
    if(owned?.slot==="BOOTS")inventory[inventory.indexOf(owned)]=shield;
    if(!owned)inventory.push(shield);
    report.bonusEquipmentReward=shield;
    report.equipmentRecovery4371=true;
    assert.equal(db.prepare("UPDATE user_equipment SET gear_inventory=? WHERE user_id=1").run(JSON.stringify(inventory)).changes,1);
    assert.equal(db.prepare("UPDATE alien_missions SET result=? WHERE id=4371 AND user_id=1").run(JSON.stringify(report)).changes,1);
    return {status:"five-star boots and shield verified",redCrystals:report.redCrystals??null};
  }).immediate();
  console.log("Mission 4371 equipment recovery",JSON.stringify(result));
} finally {
  db.close();
}
