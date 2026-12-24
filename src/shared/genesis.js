const defenders = Object.freeze({
  predator: Object.freeze({name:"Predator",specialization:"infantry",category:"Ground"}),
  behemoth: Object.freeze({name:"Behemoth",specialization:"artillery",category:"Heavy Systems"}),
  phantom: Object.freeze({name:"Phantom",specialization:"ranged",category:"Ranged"}),
  sentinel: Object.freeze({name:"Sentinel",specialization:"mobile",category:"Mobile"})
});

const stats = Object.freeze({health:100000,attack:1,range:4});
const costs = Object.freeze({Gold:100000,Iron:100000,Water:100000,Solar:100000,red:1});
const trainingHours = 72;
const trainingMs = trainingHours * 60 * 60 * 1000;
const defenseBonus = 5;

function isDefender(value) {
  return typeof value==="string" && Object.hasOwn(defenders,value);
}

module.exports = {defenders,stats,costs,isDefender,trainingHours,trainingMs,defenseBonus};
