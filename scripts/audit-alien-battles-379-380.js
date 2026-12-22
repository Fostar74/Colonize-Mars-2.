const SQLite=require("better-sqlite3");
const {unitPrice}=require("../src/shared/unitEconomy");

const targets=[
  {player:"MazeRunner",time:"2026-12-22T12:50:26Z",victory:true,target:{x:50,y:50}},
  {player:"XenoReaper",time:"2026-12-22T12:52:54Z",mission:4372},
  {player:"XenoReaper",time:"2026-12-22T13:14:15Z",mission:4373},
];

function inspect(db,expected){
  const time=Date.parse(expected.time);
  const rows=db.prepare(`SELECT m.id,m.user_id,m.launched_at,m.resolved_at,m.returned_at,m.army,m.result
    FROM alien_missions m JOIN users u ON u.id=m.user_id
    WHERE u.username=? COLLATE NOCASE AND m.level=20 AND m.resolved_at IS NOT NULL
      AND (m.launched_at>=? AND m.launched_at<? OR m.resolved_at>=? AND m.resolved_at<?)
      AND (? IS NULL OR m.id=?)`).all(expected.player,time,time+1000,time,time+1000,expected.mission??null,expected.mission??null);
  const matched=rows.map(row=>({...row,march:JSON.parse(row.army),battle:JSON.parse(row.result)})).filter(row=>
    (!expected.victory||row.battle.victory===true)&&
    (!expected.target||row.march.target?.x===expected.target.x&&row.march.target?.y===expected.target.y));
  if(matched.length!==1)return {expected,blocker:"Expected exactly one matching resolved battle",matches:matched.map(row=>row.id)};
  const {id,user_id,march,battle,returned_at}=matched[0];
  const hospital=db.prepare("SELECT id,wounded,status,created_at,recovered_at FROM hospital_entries WHERE source='alien-base' AND source_id=? AND user_id=?").all(id,user_id);
  const gear=db.prepare("SELECT equipped_items,gear_inventory FROM user_equipment WHERE user_id=?").get(user_id);
  const itemIds=[battle.equipmentReward,battle.bonusEquipmentReward].filter(Boolean).map(item=>({id:item.id,slot:item.slot,stars:item.stars}));
  const knownIds=new Set(itemIds.map(item=>item.id));
  const ownedIds=[...JSON.parse(gear?.gear_inventory||"[]"),...Object.values(JSON.parse(gear?.equipped_items||"{}"))]
    .filter(item=>knownIds.has(item?.id)).map(item=>({id:item.id,slot:item.slot,stars:item.stars}));
  const kills=Object.entries(battle.creditedKills?.attacker||{}).map(([unit,count])=>{
    const price=unitPrice(unit);
    return {unit,count,cost:price?Object.values(price).reduce((sum,value)=>sum+value,0):null};
  });
  return {expected,id,userId:user_id,returnedAt:returned_at,victory:battle.victory,battleItems:march.battleItems,
    rewardMultiplier:march.rewardMultiplier??1,allianceCombat:march.allianceCombat,
    deployed:march.units,survivors:battle.survivors,medicHealed:battle.medicHealed,
    reportedWounds:battle.wounded,hospital,itemIds,ownedIds,kills,xpEarned:battle.xpEarned,killXp:battle.killXp,victoryXp:battle.victoryXp,
    currentXp:db.prepare("SELECT xp FROM player_talents WHERE user_id=?").pluck().get(user_id),
    rewards:{secondary:battle.reward,landingTokens:battle.landingTokens,redCrystals:battle.redCrystals}};
}

if(require.main===module){
  const path=process.env.DATABASE_PATH||"/var/data/colonize_mars.db";
  if(!path.startsWith("/var/data/"))throw new Error("Expected a mounted Render database");
  const db=new SQLite(path,{readonly:true,fileMustExist:true});
  try{
    console.log(JSON.stringify({
      currentCombatXpMultiplier:process.env.COMBAT_XP_MULTIPLIER??"1 (default)",
      battles:targets.map(target=>inspect(db,target)),
    },null,2));
  }finally{db.close();}
}

module.exports={inspect};
