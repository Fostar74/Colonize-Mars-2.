const commanderXpThresholds = Object.freeze([0,1000,3000,6000,10000,20000,35000,50000,75000,100000,150000,200000,280000,380000,500000,700000,950000,1250000,1600000,2000000,2500000,3200000,4000000,5000000,6000000,7500000,9000000,11000000,13000000,15000000,18000000,22000000,26000000,30000000,35000000,40000000,47000000,54000000,62000000,70000000]);
const maxPlayerLevel = commanderXpThresholds.length;
function playerLevelFromXp(xp, maxLevel = maxPlayerLevel) {
  const value = Math.max(0, Number(xp) || 0);
  let level = 1;
  while (level < commanderXpThresholds.length && value >= commanderXpThresholds[level]) level++;
  return Math.min(maxLevel, level);
}
function nextPlayerLevelXp(level) {
  return commanderXpThresholds[level] ?? null;
}
function hasPvpLevelGap(attackerLevel, targetLevel, abandoned) {
  return !abandoned && Math.abs(attackerLevel - targetLevel) >= 6;
}
module.exports = {playerLevelFromXp, nextPlayerLevelXp, commanderXpThresholds, hasPvpLevelGap, maxPlayerLevel};
