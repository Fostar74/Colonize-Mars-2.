const {randomInt}=require("node:crypto");
const {starsForAlienMission,rarityBonusPercent,rollEquipmentBonuses}=require("../src/shared/cyberKnightEquipment");
const {unitTrainingDuration,categories}=require("../src/shared/unitEconomy");
const dailyLimit=20;
const regularTroops=[...categories.Ground,...categories.Ranged,...categories.Mobile,...categories["Heavy Systems"]];
function crystalRewardQuantity(level) {
  return level>=9&&level<=20?1:0;
}
function crystalRewardColor(level) {
  return crystalRewardQuantity(level)?(Number(level)===20?"red":"green"):null;
}
function woundedTroops(army,survivors) {
  return Object.fromEntries(Object.entries(army||{}).map(([unit,count])=>
    [unit,Math.floor(Math.max(0,count-Number(survivors?.[unit]||0))*.30)]).filter(([,count])=>count>0));
}
const trainingMs=unit=>Math.max(1000,unitTrainingDuration(unit)*1000);

function equipmentReward(level,id,{slot,excludeSlot}={}) {
  const slots=["HELMET","SHIELD","BOOTS","WEAPON","ARMOR","GLOVES"];
  const eligible=slots.filter(candidate=>candidate!==excludeSlot);
  slot=slot??eligible[randomInt(eligible.length)];
  if(!eligible.includes(slot))throw new Error("Invalid equipment reward slot");
  const stars=starsForAlienMission(level), rarity="Common";
  return {id,name:"Plasma "+slot[0]+slot.slice(1).toLowerCase(),slot,rarity,stars,level:1,
    ...rollEquipmentBonuses(slot,rarity,stars),bonusSlots:stars,rarityBonus:rarityBonusPercent[rarity],
    maximumBonus:50,obtainedFrom:"Alien Base "+level};
}
function secondaryReward(level,missionId) {
  const type=["crafting","resources","army"][(missionId-1)%3];
  if(type==="crafting")return {type,amount:5*(20+5*(level-1))};
  if(type==="resources")return {type,amount:level*750*5};
  return {type,unit:"Explorer Trooper",amount:50*level};
}
function secondaryRewards(level,missionId){
  if(level<11)return [secondaryReward(level,missionId)];
  return [
    {type:"resources",amount:level*750*5},
    {type:"army",unit:level===20?regularTroops[randomInt(regularTroops.length)]:"Explorer Trooper",amount:level*50},
  ];
}
const landingTokenReward=level=>level;
function battleWounds(army,survivors,battleItems={}){
  const wounded=woundedTroops(army,survivors);
  const result={wounded};
  if(battleItems.alien_stimulator)result.combatStimulator=true;
  if(battleItems.alien_medic){
    result.medicHealed={};
    result.permanentDeaths={};
    for(const [unit,count] of Object.entries(army)){
      const lost=Math.max(0,count-(survivors?.[unit]||0));
      const healed=Math.floor(lost/2);
      if(healed)result.medicHealed[unit]=healed;
      const dead=lost-healed-(wounded[unit]||0);
      if(dead)result.permanentDeaths[unit]=dead;
    }
  }
  return result;
}

module.exports={landingTokenReward,dailyLimit,crystalRewardQuantity,crystalRewardColor,woundedTroops,battleWounds,trainingMs,equipmentReward,secondaryReward,secondaryRewards};
