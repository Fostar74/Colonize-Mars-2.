const { applyCombatProfile, troopAttack, evadePercent, playerTypes, maxRevivePercent } = require("./combatEngine");
const { applyDesertion } = require("./neuralCommand");
const {forgeSlotPercent}=require("../src/shared/cyberKnightEquipment");
const { categories } = require("../src/shared/unitEconomy");
const { temporaryArmy } = require("../src/shared/hiddenFortress");

const alive = group => group.count > 0;
const anyAlive = groups => groups.some(alive);
const health = group => Math.max(0,group.count * group.hp - group.wounds);
// In the Fortress, heavy systems are valid siege targets for the wall-only unit.
const attackAgainst = (group,target) => group.unit==="Demolition Bot"&&target.category==="artillery"
  ? group.wallAttack : troopAttack(group,target);

function targetsFor(state,side,group) {
  return state.sides[1-side].filter(target=>alive(target)&&group.range>=group.row+target.row-1&&attackAgainst(group,target)>0);
}

function choices(state,side) {
  return state.sides[side].filter(group=>alive(group)&&!group.spent).flatMap(group=>{
    const targets=targetsFor(state,side,group);
    return targets.length ? [{attacker:group.unit,targets:targets.map(target=>target.unit)}] : [];
  });
}

function beginRound(state) {
  state.round++;
  const round={round:state.round,events:[]};
  state.report.push(round);
  if(!state.pendingOpeningDesertion)applyDesertion(state.sides,side=>state.bonuses[side],round.events);
  for(const groups of state.sides)for(const group of groups){
    if(!alive(group))group.wounds=0;
    group.startCount=group.count;
    group.spent=false;
  }
}

function createBattle(obstacle,bonuses,seed,{equipped={},legacy=false}={}) {
  const bySide=[bonuses,{...obstacle.combatModifiers,unitUpgrades:obstacle.unitUpgrades}];
  const roster=Object.entries(obstacle.army).filter(([unit])=>!legacy||categories.Ground.includes(unit));
  const sides=bySide.map((owner,side)=>roster.map(([unit,count])=>{
    return applyCombatProfile({
      ...playerTypes[unit],unit,count:legacy&&!side?temporaryArmy[unit]:count,
      original:legacy&&!side?temporaryArmy[unit]:count,row:1,wounds:0,reviveCarry:0,
    },owner.unitUpgrades?.[unit],owner,bySide[1-side].enemyDebuffs,undefined,{attack:0,health:0});
  }));
  const state={sides,bonuses:bySide,seed,round:0,version:0,report:[],outcome:null};
  if(!legacy){
    state.rulesVersion=2;
    state.phase="attack";
    state.pendingOpeningDesertion=true;
    const gear=[{boots:forgeSlotPercent(equipped,"BOOTS"),gloves:forgeSlotPercent(equipped,"GLOVES")},obstacle.regenerationGear||{}];
    state.regeneration=gear.map((item,side)=>{
      const boots=item.boots||0;
      const suppression=gear[1-side].gloves||0;
      return {boots,suppression,net:Math.max(0,boots-suppression)};
    });
  }
  beginRound(state);
  advanceRoundIfNeeded(state);
  return state;
}

function impact(state,side,attacker,target) {
  const random=()=>{
    state.seed=(Math.imul(state.seed,1664525)+1013904223)>>>0;
    return state.seed/4294967296;
  };
  const evadedPercent=evadePercent(state.bonuses[1-side],random);
  const damage=Math.min(health(target),attacker.count*attackAgainst(attacker,target)*(1-evadedPercent/100));
  const remaining=Math.max(0,health(target)-damage);
  const count=Math.max(0,Math.ceil(remaining/target.hp-1e-9));
  const kills=target.count-count;
  target.count=count;
  target.wounds=count ? Math.max(0,count*target.hp-remaining) : 0;
  attacker.spent=true;
  return {sourceSide:side,unit:attacker.unit,target:target.unit,damage:Math.round(damage),kills,evadedPercent,
    count:target.count,hp:Math.ceil(health(target))};
}

function aiChoice(state,side) {
  let best=null;
  for(const group of state.sides[side]){
    if(!alive(group)||group.spent)continue;
    for(const target of targetsFor(state,side,group)){
      const damage=group.count*attackAgainst(group,target);
      const kills=Math.min(target.count,Math.floor((target.wounds+damage)/target.hp));
      // Prefer silencing an unused stack, then eliminating the most troops.
      const score=((kills===target.count&&!target.spent)?1000000:0)+kills*1000+Math.min(health(target),damage);
      if(!best||score>best.score)best={attacker:group,target,score};
    }
  }
  return best;
}

function recover(state) {
  for(const [side,army] of state.sides.entries()){
    const rate=Math.max(0,Math.min(maxRevivePercent,Number(state.bonuses[side]?.revive)||0))/100;
    if(!rate)continue;
    for(const group of army){
      group.reviveCarry+=Math.max(0,group.startCount-group.count)*rate;
      const restored=Math.min(group.original-(group.deserted||0)-group.count,Math.floor(group.reviveCarry+1e-9));
      if(restored<=0)continue;
      group.count+=restored;
      group.reviveCarry-=restored;
      state.report.at(-1).events.push({sourceSide:side,unit:group.unit,restored});
    }
  }
}

function recoveryChoices(state,side) {
  const net=state.regeneration?.[side]?.net||0;
  return state.sides[side].filter(group=>health(group)<group.original*group.hp-1e-9 &&
    Math.floor(group.original*group.hp*net/100)>0);
}

function weakestRecoveryTarget(state,side) {
  return recoveryChoices(state,side).reduce((weakest,group)=>
    !weakest||health(group)<health(weakest)?group:weakest,null);
}

function applyRegeneration(state,side,group) {
  const {boots,suppression,net}=state.regeneration[side];
  const oldHp=health(group);
  const maxHp=group.original*group.hp;
  const hp=Math.min(maxHp,oldHp+Math.floor(maxHp*net/100));
  const restoredHp=hp-oldHp;
  const count=Math.min(group.original,Math.ceil(hp/group.hp-1e-9));
  const revived=count-group.count;
  group.count=count;
  group.wounds=Math.max(0,count*group.hp-hp);
  const event={kind:"regeneration",sourceSide:side,unit:group.unit,restoredHp,revived,count,
    hp:Math.ceil(health(group)),boots,suppression,net};
  state.report.at(-1).events.push(event);
  return event;
}

function closeRound(state) {
  if(state.rulesVersion!==2)recover(state);
  else {
    if(recoveryChoices(state,0).length){state.phase="regeneration";return false;}
    const target=weakestRecoveryTarget(state,1);
    if(target)applyRegeneration(state,1,target);
  }
  if(state.round>=80){state.outcome="defeat";return false;}
  beginRound(state);
  return true;
}

function regenerate(state,unit) {
  if(state.outcome||state.phase!=="regeneration")return null;
  const group=recoveryChoices(state,0).find(candidate=>candidate.unit===unit);
  if(!group)return null;
  const round=state.report.at(-1);
  const before=round.events.length;
  applyRegeneration(state,0,group);
  const enemy=weakestRecoveryTarget(state,1);
  if(enemy)applyRegeneration(state,1,enemy);
  state.phase="attack";
  if(state.round>=80)state.outcome="defeat";
  else {
    beginRound(state);
    advanceRoundIfNeeded(state);
  }
  state.version++;
  return eventsSince(state,round,before);
}

function eventsSince(state,round,before) {
  return round.events.slice(before).concat(state.report.slice(round.round).flatMap(entry=>entry.events));
}

function terminal(state) {
  if(!anyAlive(state.sides[0]))state.outcome="defeat";
  else if(!anyAlive(state.sides[1]))state.outcome="victory";
  return Boolean(state.outcome);
}

function advanceRoundIfNeeded(state) {
  while(!terminal(state)&&!choices(state,0).length){
    const enemy=aiChoice(state,1);
    if(enemy){
      state.report.at(-1).events.push(impact(state,1,enemy.attacker,enemy.target));
      continue;
    }
    if(!closeRound(state))break;
  }
}

function strike(state,unit,target){
  if(state.outcome||state.phase==="regeneration")return null;
  const pick=choices(state,0).find(entry=>entry.attacker===unit);
  if(!pick?.targets.includes(target))return null;
  const round=state.report.at(-1);
  const from=state.sides[0].find(group=>group.unit===unit);
  const to=state.sides[1].find(group=>group.unit===target);
  const before=round.events.length;
  if(state.pendingOpeningDesertion){
    applyDesertion(state.sides,side=>state.bonuses[side],round.events);
    state.pendingOpeningDesertion=false;
  }
  if(!terminal(state)&&alive(from)&&alive(to))round.events.push(impact(state,0,from,to));
  if(!terminal(state)){
    const enemy=aiChoice(state,1);
    if(enemy)round.events.push(impact(state,1,enemy.attacker,enemy.target));
    advanceRoundIfNeeded(state);
  }
  state.version++;
  return eventsSince(state,round,before);
}

function autoStrike(state) {
  if(state.phase==="regeneration")return regenerate(state,weakestRecoveryTarget(state,0)?.unit);
  const pick=aiChoice(state,0);
  return pick?strike(state,pick.attacker.unit,pick.target.unit):null;
}

function publicBattle(id,state,obstacle) {
  return {id,obstacle,round:state.round,version:state.version,outcome:state.outcome,
    rulesVersion:state.rulesVersion||1,phase:state.phase||"attack",regeneration:state.regeneration,
    regenerationTargets:!state.outcome&&state.phase==="regeneration"?recoveryChoices(state,0).map(group=>group.unit):[],
    eligible:state.outcome||state.phase==="regeneration"?[]:choices(state,0),
    sides:state.sides.map(groups=>groups.map(group=>({
      unit:group.unit,count:group.count,hp:Math.ceil(health(group)),
      maxHp:Math.ceil(group.original*group.hp),spent:group.spent,
    }))),
  };
}

function resultFor(state) {
  const counts=army=>Object.fromEntries(army.map(group=>[group.unit,group.count]));
  return {
    victory:state.outcome==="victory",rounds:state.round,report:state.report,
    activeSurvivors:counts(state.sides[0]),defenderSurvivors:counts(state.sides[1]),
    expired:state.outcome==="expired",rulesVersion:state.rulesVersion||1,regeneration:state.regeneration,
  };
}

module.exports={createBattle,strike,regenerate,autoStrike,publicBattle,resultFor};
