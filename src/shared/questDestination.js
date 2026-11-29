const {unitRequirement}=require("./unitEconomy");

const unitDestination=(unit,player)=>{
  if(player.barracksReserve?.[unit]>0)return {tab:"units",reserve:true};
  const requirement=unitRequirement(unit);
  return requirement&&Number(player.structures?.[requirement.building]||0)<requirement.level
    ? {building:requirement.building}
    : {tab:"units",unit};
};

function sideQuestDestination(quest,player={}) {
  switch(quest.kind){
    case "train": return unitDestination(quest.detail,player);
    case "population": return {tab:"units",reserve:Object.values(player.barracksReserve||{}).some(count=>count>0)};
    case "mine": return {map:"/map?questMine=1"};
    case "alienAttack":
    case "alienVictory": return {map:"/map?questAlien="+quest.detail};
    case "spy": return (player.army?.["Rover Scout"]||0)>0?{map:"/map?questPlayers=1"}:unitDestination("Rover Scout",player);
    case "donate": return {panel:"alliance",tab:"market"};
    case "avatar": return {panel:"avatar"};
    case "mothership": return {map:"/map?questShip=1"};
    case "labyrinthStart":
    case "labyrinthFloor": return {panel:"labyrinth"};
    case "equipment": return {panel:"equipment"};
    case "knight": return {map:"/map?campaign=1"};
    case "heal": return {panel:"hospital"};
    case "path": return quest.path==="conqueror"?{map:"/map?questPlayers=1"}:{panel:"alliance",tab:"reinforcements"};
    default: return null;
  }
}

module.exports={sideQuestDestination};
