// Each entry applies only when creating a new battle. Active battles retain their snapshot.
const attackMultipliers = [
  1,1,1,1,1.5,1.6,1.7,1.8,1.9,2,
  1.96,1.92,1.88,1.84,1.80,1.76,1.72,1.68,1.64,1.60,
  1.56,1.52,1.48,1.44,1.40,1.36,1.32,1.28,1.24,1.20,
];
const COMBAT_VERSION=4;
const BALANCE={knightHealMaxPercent:50,knightHealMinRatio:0.92,knightHealMaxRatio:0.99,monsterHealCapFromStage:6,monsterHealCapMultiplier:0.85,monsterHealSoftCapRatio:0.80};
function knightHealSoftCapRatio(stage){return Math.min(0.99,0.92+(stage-1)*(0.07/24));}

function originalAttack(stage,chamber){
  const base=Math.round((65+chamber*17)*(stage===1?1:8*Math.pow(1.22,stage-2)));
  return Math.round(base*attackMultipliers[stage-1]);
}

function knightAttackPower(level,helmet){
  const levelsAboveEntry=Math.max(0,Math.min(50,level)-7);
  return Math.round((1000+30*levelsAboveEntry+2*levelsAboveEntry**2)*(1+helmet/100));
}

function currentMonsterStats(room,stage,chamber,boss){
  const floors=stage-1, chambers=chamber-1;
  // Prior rooms' existing permanent HP rewards approximate unarmored knight progression.
  const earnedHp=500*floors*(floors-1)+370*floors+chambers*(10+100*floors)+5*chambers*(chambers-1)/2;
  return {
    hp:Math.round(8200*Math.pow(210000/8200,(room-1)/299)),
    damage:Math.round(370+4*(room-1)+0.10*earnedHp),
    heal:stage<4?0:Math.min(3,(stage-3)*0.12+(boss?0.2:0)),
  };
}

function labyrinthMonster(room,version=COMBAT_VERSION) {
  const stage=Math.max(1,Math.min(30,Math.ceil(room/10)));
  const chamber=((room-1)%10)+1;
  const boss=stage===30&&chamber===10;
  const hp=1000+(chamber-1)*500+(stage-1)*10000+(boss?4500:0);
  const originalDamage=originalAttack(stage,chamber);
  // Preserve the opening attack of each floor and lower intermediate values
  // only where the old curve would overshoot the next floor's opening attack.
  const floorStart=originalAttack(stage,1);
  const nextFloorStart=originalAttack(Math.min(30,stage+1),1);
  const ceiling=floorStart+Math.floor((nextFloorStart-floorStart)*(chamber-1)/10);
  const damage=stage===30?originalDamage:Math.min(originalDamage,ceiling);
  const rewardHp=Math.floor((hp+(chamber===10&&!boss?4500:0))/100);
  const heal=stage<4?0:Math.min(15,2+Math.floor((stage-4)/3)*2+(boss?1:0));
  const names=["Spore Mutant","Xeno Stalker","Plasma Beast","Cave Reaper","Void Sentinel","Alien Warden","Abyss Predator","Crystal Devourer","Nightmare Guardian","Alien Overlord"];
  // Avoid a regeneration equilibrium that even level-50 equipment cannot overcome.
  // The reference kit deals 1,500 damage and halves both enemy HP and healing.
  const ref=2*Math.floor(1500-Math.ceil(hp/2)/135);
  const healingCap=version>=2?(stage>=6?Math.max(1,Math.floor(ref*0.85)):undefined):(stage>=10?ref:undefined);
  const stats=version>=4?currentMonsterStats(room,stage,chamber,boss):{hp,damage,heal,healingCap};
  return {room,stage,chamber,boss,name:names[chamber===10&&!boss?7:chamber-1],...stats,rewardHp};
}

function adjustedMonsterHp(monster,knight){
  return Math.max(1,Math.round(monster.hp*(1-(knight.enemyHpReduction||0)/100)));
}

function updateFormerBoss(active){
  if(!active?.monster?.boss||active.room>=291)return active;
  const monster=labyrinthMonster(active.room,active.combatVersion??1);
  const monsterMaxHp=adjustedMonsterHp(monster,active.knight);
  const monsterHp=active.monsterHp>0
    ? Math.max(1,Math.min(monsterMaxHp,Math.ceil(active.monsterHp*monsterMaxHp/active.monsterMaxHp)))
    : 0;
  return {...active,monster,monsterMaxHp,monsterHp};
}

function counterattackPower(monster,knight){
  return Math.max(1,Math.round(monster.damage*2*(1-(knight.enemyAttackReduction||0)/100)));
}

function createBattle(monster,knight,startedAt) {
  const monsterMaxHp=adjustedMonsterHp(monster,knight);
  return {room:monster.room,monster,knight,knightHp:knight.maxHp,monsterHp:monsterMaxHp,monsterMaxHp,round:0,log:[],startedAt,combatVersion:COMBAT_VERSION,criticalUsed:false,regenUsed:false};
}

function strikeV1(active) {
  const {knight,monster}=active;
  active.round++;
  const damage=Math.min(active.monsterHp,Math.max(1,knight.attack*2));
  active.monsterHp=Math.max(0,active.monsterHp-damage);
  active.log.push({round:active.round,actor:"knight",damage,knightHp:active.knightHp,monsterHp:active.monsterHp});
  if(active.monsterHp>0){
    const monsterDamage=Math.min(active.knightHp,counterattackPower(monster,knight));
    active.knightHp-=monsterDamage;
    const knightRegen=active.knightHp>0&&knight.healing>0
      ? Math.floor((knight.maxHp-active.knightHp)*knight.healing/100) : 0;
    active.knightHp+=knightRegen;
    let monsterRegen=0;
    if(active.knightHp>0&&monster.heal>0){
      const missing=active.monsterMaxHp-active.monsterHp;
      const mitigation=1-(knight.enemyHealingReduction||0)/100;
      const healing=monster.healingCap==null
        ? Math.floor(missing*Math.max(0,monster.heal*mitigation)/100)
        : Math.floor(Math.min(missing*monster.heal/100,monster.healingCap)*mitigation);
      // Older snapshots can otherwise heal an entire strike indefinitely.
      monsterRegen=Math.max(0,Math.min(healing,Math.floor(damage*BALANCE.monsterHealSoftCapRatio),missing));
      active.monsterHp+=monsterRegen;
    }
    active.log.push({round:active.round,actor:"monster",damage:monsterDamage,regen:monsterRegen,knightRegen,knightHp:active.knightHp,monsterHp:active.monsterHp});
  }
  return {victory:active.monsterHp<=0,defeat:active.knightHp<=0};
}

function strikeV2(active){
  const {knight,monster}=active;
  active.round++;
  const damage=Math.min(active.monsterHp,Math.max(1,knight.attack*2));
  active.monsterHp-=damage;
  active.log.push({round:active.round,actor:"knight",damage,regen:0,knightHp:active.knightHp,monsterHp:active.monsterHp});
  if(active.monsterHp<=0)return {victory:true,defeat:false};
  const incoming=counterattackPower(monster,knight);
  const monsterDamage=Math.min(active.knightHp,incoming);
  active.knightHp-=monsterDamage;
  let knightRegen=0,monsterRegen=0;
  if(active.knightHp>0){
    knightRegen=Math.min(Math.floor(knight.maxHp*Math.min(50,knight.healing||0)/100),Math.floor(incoming*knightHealSoftCapRatio(monster.stage)),knight.maxHp-active.knightHp);
    active.knightHp+=knightRegen;
    const mitigation=1-(knight.enemyHealingReduction||0)/100;
    monsterRegen=Math.min(Math.floor(Math.min(active.monsterMaxHp*monster.heal/100,monster.healingCap??Infinity)*mitigation),Math.floor(knight.attack*0.8),active.monsterMaxHp-active.monsterHp);
    active.monsterHp+=monsterRegen;
  }
  active.log.push({round:active.round,actor:"monster",damage:monsterDamage,regen:monsterRegen,knightRegen,knightHp:active.knightHp,monsterHp:active.monsterHp});
  return {victory:false,defeat:active.knightHp<=0};
}
function strikeV3(active,action="attack"){
  const current=active.combatVersion>=4;
  const {knight,monster}=active;
  if(!["attack","critical","regen"].includes(action))return {error:"Invalid combat action."};
  if(action==="critical"&&active.criticalUsed)return {error:"Critical Hit already used."};
  if(action==="regen"&&active.regenUsed)return {error:"Regeneration already used."};
  active.round++;
  let damage=0,heal=0;
  if(action==="regen"){active.regenUsed=true;heal=Math.min(knight.maxHp-active.knightHp,Math.floor(knight.maxHp/2));active.knightHp+=heal;}
  else{if(action==="critical")active.criticalUsed=true;damage=Math.min(active.monsterHp,Math.max(1,Math.round(knight.attack*(action==="critical"?2:1))));active.monsterHp-=damage;}
  active.log.push({round:active.round,actor:"knight",action,damage,heal,regen:0,knightHp:active.knightHp,monsterHp:active.monsterHp});
  if(active.monsterHp<=0)return {victory:true,defeat:false};
  const incoming=counterattackPower(monster,knight);
  const monsterDamage=Math.min(active.knightHp,incoming);
  active.knightHp-=monsterDamage;
  let knightRegen=0,monsterRegen=0;
  if(active.knightHp>0){
    const boots=Math.min(50,knight.healing||0);
    const healRatio=current?0.55*boots/50:knightHealSoftCapRatio(monster.stage);
    knightRegen=Math.min(Math.floor(knight.maxHp*boots/100),Math.floor(incoming*healRatio),knight.maxHp-active.knightHp);
    active.knightHp+=knightRegen;
    const mitigation=1-(knight.enemyHealingReduction||0)/100;
    const healing=active.monsterMaxHp*monster.heal/100;
    monsterRegen=current
      ? Math.min(Math.floor(Math.min(healing,knight.attack*0.30)*mitigation),active.monsterMaxHp-active.monsterHp)
      : Math.min(Math.floor(Math.min(healing,monster.healingCap??Infinity)*mitigation),Math.floor(knight.attack*0.8),active.monsterMaxHp-active.monsterHp);
    active.monsterHp+=monsterRegen;
  }
  active.log.push({round:active.round,actor:"monster",damage:monsterDamage,regen:monsterRegen,knightRegen,knightHp:active.knightHp,monsterHp:active.monsterHp,
    ...(current?{grossDamage:incoming,netHpLost:monsterDamage-knightRegen}:{})});
  return {victory:false,defeat:active.knightHp<=0};
}
function strike(active,action="attack"){
  if(active.monsterHp<=0||active.knightHp<=0)return {victory:active.monsterHp<=0,defeat:active.knightHp<=0};
  if(active.combatVersion>=3)return strikeV3(active,action);
  if(action!=="attack")return {error:"Special abilities require a new battle."};
  return active.combatVersion===2?strikeV2(active):strikeV1(active);
}
function strikeAutomatically(active){
  if(active.combatVersion>=3){
    if(active.round===0&&!active.criticalUsed)return strike(active,"critical");
    if(!active.regenUsed&&active.knightHp>0&&active.knightHp*5<active.knight.maxHp)return strike(active,"regen");
  }
  return strike(active);
}
module.exports={attackMultipliers,COMBAT_VERSION,BALANCE,knightHealSoftCapRatio,knightAttackPower,labyrinthMonster,createBattle,updateFormerBoss,counterattackPower,strike,strikeAutomatically,strikeV1,strikeV2,strikeV3};
