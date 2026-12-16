const mineNames = ["Gold Synthesizer","Iron Driller","Water Extractor","Solar Array"];
const crystalColors = ["yellow","blue","orange","purple"];
const maxMineLevel = 40;

function synthesisCost(name, targetLevel) {
  if (!mineNames.includes(name) || !Number.isInteger(targetLevel) || targetLevel < 31 || targetLevel > maxMineLevel) return 0;
  return targetLevel <= 35 ? 2 : 3;
}

module.exports = {mineNames,crystalColors,maxMineLevel,synthesisCost};
