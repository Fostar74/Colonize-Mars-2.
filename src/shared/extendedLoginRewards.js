const market = require("./allianceMarket");

const armor = day => ({
  type:"equipment", label:"Cyber Knight Armor", amount:2,
  item:{id:"login-armor-"+day,name:"Cyber Knight Armor",slot:"ARMOR",rarity:"Rare",level:1,stats:["+5 Defense"]},
});

function extendedLoginReward(day) {
  const slot=(day-1)%30+1;
  const veteran=day>=61;
  if(slot===30)return {type:"item",key:"alien_double_reward",label:market.alien_double_reward.label,amount:veteran?2:1};
  if(slot===10||slot===20)return {type:"crafting",label:"Universal Forge",amount:(slot===10?60:80)+(veteran?20:0)};
  if(slot===7||slot===21)return armor(day);
  if(slot===5||slot===15||slot===25){
    const key=slot===15?"labyrinth_attempt":"alien_attempt";
    return {type:"item",key,label:market[key].label,amount:1};
  }
  if(slot===14)return {type:"item",key:"protection",label:market.protection.label,amount:1};
  if(slot===17||slot===27)return {type:"green",label:"Green crystals",amount:veteran?3:2};
  if(slot===28)return {type:"red",label:"Red crystals",amount:1};
  if(slot%3===0)return {type:"crafting",label:"Universal Forge",amount:veteran?35:25};
  return {type:"resources",label:"Gold, Iron, Water, Solar",amount:veteran?22000:18000};
}

module.exports = {extendedLoginReward};
