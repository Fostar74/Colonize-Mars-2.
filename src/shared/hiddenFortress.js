const maxAttempts = 5;
const requiredLevel = 10;
const dayMs = 86400000;
const weekMs = dayMs * 7;
const { categories } = require("./unitEconomy");
const { profileFor } = require("./unitProfiles");
const units = Object.values(categories).flat();
const draftGroupBudget = 100;

function draftGroupFor(unit) {
  const population = profileFor(unit)?.population;
  if (!Number.isSafeInteger(population) || population < 1) return null;
  return { population, count: Math.floor(draftGroupBudget / population) };
}
const temporaryArmy = Object.freeze(Object.fromEntries(units.map(unit => [unit, 100])));
const rewardForRank = rank => [150, 130, 120][rank - 1] ?? 50;

// Equal garrisons. Difficulty is fixed per obstacle through upgrades and forge gear.
const obstacles = Array.from({length:35},(_,index) => {
  const number = index + 1;
  const boss = number % 5 === 0;
  const tier = Math.floor(index / 5);
  const level = 1 + tier + (boss ? 2 : 0);
  return {
    number, boss, army: temporaryArmy,
    unitUpgrades: Object.fromEntries(units.map(unit => [unit, { attack: level, defense: level }])),
    combatModifiers: { allAttack:-24+tier*4+(boss?5:0), allHealth:-18+tier*3+(boss?5:0) },
    regenerationGear: { boots: 2 + tier*3 + (boss?6:0), gloves: tier*2 + (boss?4:0) },
  };
});
function periodAt(now) {
  const day = Math.floor(now / dayMs) * dayMs;
  const weekday = (new Date(day).getUTCDay() + 6) % 7;
  const week = day - weekday * dayMs;
  return { day, week, nextDay: day + dayMs, nextWeek: week + weekMs };
}

module.exports = { maxAttempts, requiredLevel, dayMs, weekMs, temporaryArmy, draftGroupFor, obstacles, rewardForRank, periodAt };
