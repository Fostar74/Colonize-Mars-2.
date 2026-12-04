const maxAttempts = 5;
const requiredLevel = 10;
const dayMs = 86400000;
const weekMs = dayMs * 7;
const { categories } = require("./unitEconomy");
const ground = categories.Ground;
const temporaryArmy = Object.freeze(Object.fromEntries(ground.map(unit => [unit, 100])));
const rewardForRank = rank => [150, 130, 120][rank - 1] ?? 50;

// Fixed headcounts. Every fifth obstacle also fields two levels of upgrades
// beyond its tier's baseline. A new weekly season uses the same table.
const headcounts = [
  48, 66, 83, 101, 122, 134, 151, 168, 185, 207,
  220, 237, 253, 270, 292, 305, 324, 341, 358, 380,
  397, 417, 438, 458, 484, 502, 525, 548, 572, 605,
  630, 655, 682, 711, 750,
];
const obstacles = headcounts.map((count, index) => {
  const number = index + 1;
  const boss = number % 5 === 0;
  const tier = Math.floor(index / 5);
  const level = Math.min(10, 1 + tier + (boss ? 2 : 0));
  const weights = boss ? [.16, .25, .32] : [.32, .26, .22];
  const numbers = weights.map(weight => Math.floor(count * weight));
  numbers.push(count - numbers.reduce((total, units) => total + units, 0));
  return {
    number, boss,
    army: Object.fromEntries(ground.map((unit, slot) => [unit, numbers[slot]])),
    unitUpgrades: Object.fromEntries(ground.map(unit => [unit, { attack: level, defense: level }])),
  };
});
function periodAt(now) {
  const day = Math.floor(now / dayMs) * dayMs;
  const weekday = (new Date(day).getUTCDay() + 6) % 7;
  const week = day - weekday * dayMs;
  return { day, week, nextDay: day + dayMs, nextWeek: week + weekMs };
}

module.exports = { maxAttempts, requiredLevel, dayMs, weekMs, temporaryArmy, obstacles, rewardForRank, periodAt };
