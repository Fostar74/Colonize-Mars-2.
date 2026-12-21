const { categories } = require("./unitEconomy");

const units = Object.values(categories).flat();
const combatRows = [];
for (let start = 0, width = 1; start < units.length; width = width === 1 ? 2 : 3) {
  combatRows.push(units.slice(start, start + width));
  start += width;
}

const development = [
  { kind: "growth", en: "Resource Production", bg: "Добив на ресурси", ru: "Добыча ресурсов" },
  { kind: "speed", en: "Faster Upgrades", bg: "По-бързи подобрения", ru: "Ускоренные улучшения", parent: "growth" },
  { kind: "discount", en: "Cheaper Upgrades", bg: "По-евтини подобрения", ru: "Удешевление улучшений", parent: "growth" },
  { kind: "expansion", en: "Alliance Expansion", bg: "Разширяване на алианса", ru: "Расширение альянса" },
  {kind:"growth2", en:"Resource Production II", bg:"Добив на ресурси II", ru:"Добыча ресурсов II"},
  {kind:"gridHealth", en:"Defense Grid Health", bg:"Живот на Отбранителната мрежа", ru:"Здоровье оборонительной сети"},
  {kind:"gridAttack", en:"Defense Grid Attack", bg:"Атака на Отбранителната мрежа", ru:"Атака оборонительной сети"},
  {kind:"training", en:"Faster Army Training", bg:"По-бързо обучение на армията", ru:"Ускоренное обучение войск", reduction:true},
  {kind:"transport", en:"Market Transport", bg:"Пазарен транспорт", ru:"Рыночный транспорт", perLevel:10}
];
const combatKey = (stat, unit) => `${stat}:${unit}`;
const catalog = Object.fromEntries(development.map(item => [item.kind, item]));
for (const [row, names] of combatRows.entries()) {
  for (const [column, unit] of names.entries()) {
    for (const stat of ["attack", "health"]) {
      const previous = combatRows[row - 1];
      const parent = previous?.[Math.min(column, previous.length - 1)];
      catalog[combatKey(stat, unit)] = {
        parent: parent && combatKey(stat, parent), rank: row + 1
      };
    }
  }
}

const maxLevel = 10;
const bonusPerLevel = 2;
const prerequisiteLevel = 3;
const researchSlot=kind=>kind.startsWith("attack:")?"attack":kind.startsWith("health:")?"health":"development";
const isProduction=kind=>kind==="growth"||kind==="growth2";
const effect=(kind,level)=>(catalog[kind]?.perLevel||bonusPerLevel)*level;

function splitPrice(price){
  const Solar=Math.round(price*4/5);
  const minor=price-Solar, part=Math.floor(minor/3), remainder=minor%3;
  return {Gold:part+Number(remainder>0),Iron:part+Number(remainder>1),Water:part,Solar};
}

function nextResearch(item,level){
  const rank=(level+1)*(item.rank||1);
  const price=1000*rank;
  return {price,cost:splitPrice(price),durationMs:3600000*rank};
}

const allianceCapacity = bonuses => 10 + Math.max(0, Math.min(maxLevel, Number(bonuses?.expansion) || 0));

module.exports = { allianceCapacity, units, combatRows, development, combatKey, catalog, maxLevel, bonusPerLevel, prerequisiteLevel, nextResearch, researchSlot, isProduction, effect, splitPrice };
