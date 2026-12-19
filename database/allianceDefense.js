const {formationWithArmy}=require("../src/shared/campaignArmy");
const {defaultFormation} = require("../src/shared/formations");
const {equipmentCombatBonuses} = require("../src/shared/cyberKnightEquipment");

const maxSupport = 3;

function reserved(db, recipient) {
  return db.prepare(`SELECT count(*) AS n FROM alliance_reinforcements
    WHERE recipient_id=? AND recall_at IS NULL AND returned_at IS NULL
      AND (delivered_at IS NULL OR stationed=1)
      AND EXISTS (SELECT 1 FROM json_each(units) WHERE value>0)`).get(recipient).n;
}

function reservedForAttack(db, recipient) {
  return db.prepare(`SELECT SUM(n) AS n FROM (
    SELECT COUNT(*) AS n FROM player_battle_support s JOIN player_missions m ON m.id=s.mission_id
      WHERE m.defender_id=? AND m.resolved_at IS NULL AND s.returns_at IS NULL
    UNION ALL
    SELECT COUNT(*) AS n FROM orange_empire_support s JOIN orange_empire_attacks a ON a.id=s.attack_id
      WHERE a.player_id=? AND a.result IS NULL AND a.station_id IS NULL AND s.returns_at IS NULL
  )`).get(recipient,recipient).n || 0;
}

function layout(game, ownerId, defaults, home) {
  const presets=game.getFormations(ownerId);
  const rows=(home&&presets.defenseLayout) || presets.defensePresets?.[presets.defenseSlot] || {};
  return {...defaults,...rows};
}

function formationFromLayout(army, rows) {
  return Object.entries(army).filter(([,count])=>count>0).map(([unit,count])=>({
    unit,count,row:rows[unit]||1,column:rows.columns?.[unit],
  }));
}

function formation(game, ownerId, army, defaults=defaultFormation(true), home=true) {
  return formationFromLayout(army,layout(game,ownerId,defaults,home));
}

function humanDefense(game, ownerId, army, at, enemyGear={}, defaults=defaultFormation(true), knightLevel, home=true, sharedGear) {
  const level=knightLevel ?? (game.knightOnReinforcement?.(ownerId)?0:game.knightLevelForReport?.(ownerId)??1);
  const current=game.syncGame(ownerId,at);
  const equipped=level?game.getUserEquipment(ownerId)?.equippedItems||{}:{};
  const gear=sharedGear || equipmentCombatBonuses(equipped);
  const protocols=game.protocolCombatBonuses(ownerId,gear,enemyGear);
  const alliance=current?.allianceBonuses||{};
  const rows=layout(game,ownerId,defaults,home);
  return {ownerId,army,layout:rows,formation:formationFromLayout(army,rows),equipped,gear,knight:level?{kind:"cyber",level,equipped}:false,bonuses:{
    ...protocols,protocolTrace:protocols,unitUpgrades:current?.unitUpgrades,unitResearch:alliance.units,
    allAttack:Number(alliance.attack)||0,allHealth:protocols.allHealth+(Number(alliance.health)||0),
    unitEffects:gear.unitEffects,enemyDebuffs:gear.enemyDebuffs,
  }};
}

function stationed(db,game,recipient,at,enemyGear={},limit=maxSupport) {
  if(limit<=0)return [];
  return db.prepare(`SELECT r.id,r.sender_id,r.units,r.formation_snapshot,r.knight_level FROM alliance_reinforcements r
    JOIN alliance_members a ON a.user_id=r.sender_id AND a.alliance_id=r.alliance_id
    JOIN alliance_members d ON d.user_id=r.recipient_id AND d.alliance_id=r.alliance_id
    WHERE r.recipient_id=? AND r.arrives_at<=? AND r.stationed=1
      AND r.recall_at IS NULL AND r.returned_at IS NULL
      AND EXISTS (SELECT 1 FROM json_each(r.units) WHERE value>0)
    ORDER BY r.arrives_at,r.id LIMIT ?`).all(recipient,at,limit).map(row=>({
      id:"stationed:"+row.id,stationedId:row.id,...supportDefense(game,row.sender_id,JSON.parse(row.units),at,enemyGear,row.formation_snapshot,row.knight_level),
    }));
}

function supportDefense(game,ownerId,army,at,enemyGear,snapshot,knightLevel,sharedGear) {
  const force=humanDefense(game,ownerId,army,at,enemyGear,undefined,knightLevel===null?(game.knightLevelForReport?.(ownerId)??1):knightLevel,false,sharedGear);
  if(snapshot)force.formation=formationWithArmy(JSON.parse(snapshot).groups,army)??force.formation;
  return force;
}

function saveStationed(db,force,survivors,at) {
  const empty=!Object.values(survivors).some(count=>count>0);
  db.prepare("UPDATE alliance_reinforcements SET units=?,returned_at=? WHERE id=?")
    .run(JSON.stringify(survivors),empty?at:null,force.stationedId);
}

function wounds(initial,survivors,fraction) {
  return Object.fromEntries(Object.entries(initial)
    .map(([unit,count])=>[unit,Math.floor(Math.max(0,count-(survivors[unit]||0))*fraction)])
    .filter(([,count])=>count>0));
}

function opponentProtocolGear(primary,support) {
  const enemyProtocolDebuffs={...primary.enemyProtocolDebuffs};
  for(const force of support)for(const [name,effect] of Object.entries(force.gear.enemyProtocolDebuffs)){
    if(effect.value>(enemyProtocolDebuffs[name]?.value||0))enemyProtocolDebuffs[name]=effect;
  }
  return {...primary,enemyProtocolDebuffs};
}

function summarize(game,result,forces) {
  const regenerated=new Map();
  for(const round of result.report)for(const event of round.events){
    if(event.sourceSide!==1||!event.restored)continue;
    const id=Object.hasOwn(event,"contingentId")?event.contingentId:round.start[1][event.sourceGroup].contingentId;
    const army=regenerated.get(id)||{};
    army[event.unit]=(army[event.unit]||0)+event.restored;
    regenerated.set(id,army);
  }
  return forces.map(force=>{
    const id=force.id??null,snapshot=game.battleParticipant(force.ownerId);
    const survivors=id==null?result.defenderSurvivors:result.contingentSurvivors[id];
    const creditKey=id==null?"defender":"support:"+id;
    return {userId:force.ownerId,name:snapshot?.name,contingentId:id,initial:force.army,
      survivors,losses:wounds(force.army,survivors,1),regenerated:regenerated.get(id)||{},
      protocols:force.bonuses.protocolTrace,knight:force.knight,
      wounded:wounds(force.army,survivors,.3),creditedKills:result.creditedKills?.[creditKey]||{},
      effectiveDamage:result.effectiveDamage[creditKey]||0};
  });
}

module.exports={maxSupport,reserved,reservedForAttack,formation,humanDefense,supportDefense,stationed,saveStationed,wounds,opponentProtocolGear,summarize};
