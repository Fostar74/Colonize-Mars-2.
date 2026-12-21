const defense=require("./allianceDefense");
const {legacyCombatProfileVersion}=require("../src/shared/unitProfiles");
const {fight,playerTypes}=require("../shared/combatEngine");
const {defaultFormation}=require("../src/shared/formations");

const total=army=>Object.values(army||{}).reduce((sum,count)=>sum+count,0);

function resolve(db,game,event,attack,participant,random) {
  const at=attack.arrives_at,level=attack.level;
  game.settleAllianceReinforcements(attack.user_id,at);
  const current=game.syncGame(attack.user_id,at);
  const home=Object.fromEntries(Object.entries(current?.army||{})
    .filter(([unit,count])=>Object.hasOwn(playerTypes,unit)&&count>0));
  const defenders=[
    {id:null,...defense.humanDefense(game,attack.user_id,home,at,{},defaultFormation())},
    ...defense.stationed(db,game,attack.user_id,at),
  ];
  const [owner,...support]=defenders;
  for(const force of defenders){
    const bonus=game.vipBonus?.(force.ownerId,at)||0;
    force.bonuses.allAttack+=bonus;
    force.bonuses.allHealth+=bonus;
  }
  const aliens=Object.fromEntries(Object.entries(game.getLegacyAlienArmy(level))
    .map(([unit,count])=>[unit,Math.ceil(count*1.5)]));
  const result=fight(aliens,home,null,owner.bonuses,{
    combatProfileVersion:attack.combat_profile_version??legacyCombatProfileVersion,
    playerDefense:true,attackerIsAlien:true,trackEffectiveDamage:true,trackGridContribution:true,trace:true,random,
    defenseGridLevel:current?.structures["Defense Grid"],defenseGridBonuses:current?.allianceBonuses,
    defenderLayout:owner.layout,defenderFormation:owner.formation,defenderContingents:support,
  });
  // A wave is a defeat when no defending force remains active and aliens survive.
  const victory=!result.victory;
  const defeats=(participant.defeats||0)+Number(!victory);
  const scores=new Map();
  const owners=new Map();
  const setArmy=db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?");
  const combatants=defenders.filter(force=>force.id===null||total(force.army)>0);
  for(const force of combatants){
    const key=force.id===null?"defender":"support:"+force.id;
    const survivors=force.id===null?result.defenderSurvivors:result.contingentSurvivors[force.id];
    const wounded=defense.wounds(force.army,survivors,1);
    game.recordHospitalWounds(force.ownerId,"saturday-invasion",event.id,wounded,"waiting",null,at);
    if(force.stationedId)defense.saveStationed(db,force,survivors,at);
    else if(current)setArmy.run(JSON.stringify({...current.army,...survivors}),force.ownerId);
    const points=total(result.creditedKills[key]);
    scores.set(force.ownerId,(scores.get(force.ownerId)||0)+points);
    const regenerated={};
    for(const round of result.report)for(const action of round.events){
      if(action.sourceSide!==1||!action.restored)continue;
      const id=Object.hasOwn(action,"contingentId")?action.contingentId:round.start[1][action.sourceGroup].contingentId;
      if(id!==force.id)continue;
      regenerated[action.unit]=(regenerated[action.unit]||0)+action.restored;
    }
    const snapshot=game.battleParticipant(force.ownerId);
    const knight=force.knight;
    if(!owners.has(force.ownerId))owners.set(force.ownerId,{userId:force.ownerId,name:snapshot?.name,knight,
      protocolTiers:snapshot?.protocolTiers,protocols:force.bonuses.protocolTrace,bonuses:force.bonuses,armies:[],effectiveDamage:0,points:0});
    const entry=owners.get(force.ownerId);
    if(knight)entry.knight=knight;
    const casualties=Object.fromEntries(Object.keys(force.army).map(unit=>[unit,(wounded[unit]||0)+(regenerated[unit]||0)]));
    entry.armies.push({contingentId:force.id,initial:force.army,formation:force.formation,casualties,wounded,regenerated,survivors,
      effectiveDamage:result.effectiveDamage[key]||0,creditedKills:result.creditedKills[key]||{},points});
    entry.effectiveDamage+=result.effectiveDamage[key]||0;
    entry.points+=points;
  }
  const alliancePoints=[...scores.values()].reduce((sum,points)=>sum+points,0);
  const enemyUnits=total(aliens);
  const alienCasualties=enemyUnits-total(result.survivors);
  if(alliancePoints!==alienCasualties)throw new Error("Invasion casualty attribution does not reconcile");
  const troopsWounded=[...owners.values()].reduce((n,entry)=>n+entry.armies.reduce((sum,army)=>sum+total(army.wounded),0),0);
  const gridRounds=result.report.filter(round=>round.grid);
  const gridShots=gridRounds.flatMap(round=>round.events.filter(action=>action.kind==="grid-shot"));
  const defenseGrid=gridRounds.length?{
    level:gridRounds[0].grid.level,initialHealth:gridRounds[0].grid.startHealth,
    finalHealth:gridRounds.at(-1).grid.endHealth,
    shots:gridShots.length,effectiveDamage:gridShots.reduce((sum,action)=>sum+(action.effectiveDamage||0),0),
    points:total(result.gridCredit),
    directKills:gridShots.reduce((sum,action)=>sum+(action.targetLoss||0),0),
  }:null;
  const battle={
    level,wave:participant.waves+1,at,defeats,victory,base:{name:owners.get(attack.user_id).name,x:current?.castle.x,y:current?.castle.y},
    combatProfileVersion:result.combatProfileVersion,rounds:result.rounds,report:result.report,traceVersion:result.traceVersion,survivors:result.survivors,
    knights:{attacker:false,defender:owners.get(attack.user_id).knight},
    owners:[...owners.values()],attackingArmy:aliens,defenseGrid,enemyUnits,alienCasualties,alliancePoints,troopsWounded,troopsLost:troopsWounded,
    remaining:total(result.defenderSurvivors)+Object.values(result.contingentSurvivors).reduce((sum,army)=>sum+total(army),0),
  };
  const text=JSON.stringify(battle);
  db.prepare(`UPDATE saturday_invasion_members SET waves=waves+1,defeats=?,eliminated=?,last_battle=?
    WHERE run_id=? AND user_id=?`).run(defeats,Number(defeats>=2),text,event.id,attack.user_id);
  const score=db.prepare(`INSERT INTO saturday_invasion_members(run_id,user_id,score,next_attack_at,support_only)
    VALUES (?,?,?,?,1) ON CONFLICT(run_id,user_id) DO UPDATE SET score=score+excluded.score`);
  db.prepare("UPDATE saturday_invasion_attacks SET resolved_at=?,result=? WHERE id=?").run(at,text,attack.id);
  db.prepare("INSERT INTO saturday_invasion_reports VALUES (?,?,?,?,?,?)").run(attack.id,event.week_start,attack.user_id,battle.wave,at,text);
  const grant=db.prepare("INSERT INTO saturday_invasion_report_viewers VALUES (?,?)");
  for(const [id,points] of scores){
    score.run(event.id,id,points,at);
    grant.run(attack.id,id);
  }
  return defeats>=2;
}

module.exports={resolve};
