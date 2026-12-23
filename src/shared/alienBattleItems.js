const {armyPopulation,legacyCombatProfileVersion}=require("./unitProfiles");

const keys=["alien_medic","alien_stimulator"];

function valid(selection){
  return selection&&typeof selection==="object"&&!Array.isArray(selection)&&
    Object.entries(selection).every(([key,on])=>keys.includes(key)&&typeof on==="boolean");
}

// Use the same versioned population weights as the main combat report.
function medicPopulationSummary(result){
  if(!result?.medicHealed)return null;
  const version=result.combatProfileVersion??legacyCombatProfileVersion;
  const pop=army=>armyPopulation(army||{},version);
  const revived=pop(result.medicHealed),hospital=pop(result.wounded),permanent=pop(result.permanentDeaths);
  return {revived,hospital,permanent,losses:revived+hospital+permanent};
}

module.exports={keys,valid,medicPopulationSummary};
