const defenders = Object.freeze({
  predator: Object.freeze({name:"Predator",specialization:"infantry"}),
  behemoth: Object.freeze({name:"Behemoth",specialization:"armored"}),
  phantom: Object.freeze({name:"Phantom",specialization:"ranged"}),
  sentinel: Object.freeze({name:"Sentinel",specialization:null})
});

const stats = Object.freeze({health:100000,attack:1,range:4});
const costs = Object.freeze({Gold:100000,Iron:100000,Water:100000,Solar:100000,red:1});
const gameplayEnabled = false;

// Existing combat profiles have no armored category. Do not infer targets
// from unit names, mobile/artillery classification or formation positions.
function isDefender(value) {
  return typeof value==="string" && Object.hasOwn(defenders,value);
}

function creationReadiness(hasAllianceBase) {
  return {
    gameplayEnabled,
    // These are the approved timing rules, not a unit grant or payment trigger.
    timing:hasAllianceBase?"instant":"after-placement"
  };
}

module.exports = {defenders,stats,costs,isDefender,creationReadiness};
