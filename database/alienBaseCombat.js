const {randomInt} = require("node:crypto");
const config = require("../src/shared/alienBaseCombatConfig");
const {categories} = require("../src/shared/unitEconomy");
const {profileFor,armyPopulation} = require("../src/shared/unitProfiles");
const {defaultFormation, normalizeFormation, cellsPerRow} = require("../src/shared/formations");
const {combatProtocols, rollEquipmentBonuses, rarityByStars, rarityBonusPercent} = require("../src/shared/cyberKnightEquipment");

const slots = ["HELMET","ARMOR","WEAPON","SHIELD","GLOVES","BOOTS"];
const readTable = csv => csv.split("\n").map(line => line.split(","));
const [garrisonColumns,...garrisonRows] = readTable(config.garrisons);
const [militaryColumns,...militaryRows] = readTable(config.military);
const [protocolColumns,...protocolRows] = readTable(config.protocols);
const [, ...knightRows] = readTable(config.knights);
const standardCategories = Object.keys(categories).filter(category => category !== "Elite");
const standardUnits = standardCategories.flatMap(category => categories[category]);
const militaryByLevel = new Map(militaryRows.map(([level,...values]) => [Number(level),values]));
const knightByLevel = new Map(knightRows.map(([level,...values]) => [Number(level),values]));
const unitNames = Object.fromEntries([
  ...Object.values(config.units).map(([unit,...names]) => [unit,names]),
  [config.overlord.unit,config.overlord.names],
]);

function validate(condition, message) {
  if (!condition) throw new Error(`Invalid Alien Base configuration: ${message}`);
}

validate(garrisonRows.length === 20 && militaryRows.length === 11 && knightRows.length === 6, "table sizes");
validate(garrisonColumns.slice(1).join() === Object.keys(config.units).join(), "garrison columns");
validate(militaryColumns.slice(1).join() === standardCategories.join(), "military categories");
validate(protocolColumns.slice(1).join() === "15,16,17,18,19,20", "protocol levels");
validate(protocolRows.length === combatProtocols.length && combatProtocols.every(name =>
  protocolRows.filter(([key,...tiers]) => key === name && tiers.length === 6 && tiers.every(tier => /^[0-3]$/.test(tier))).length === 1
), "protocol keys and tiers");
validate(standardUnits.length === 15 && standardUnits.every(unit => unitNames[unit]?.every(Boolean) && profileFor(unit)), "unit mappings");
validate(config.overlord.level === 20 && config.overlord.count === 1, "Alien Overlord");

const levels = Object.fromEntries(garrisonRows.map(([levelText,...values],index) => {
  const level = Number(levelText);
  validate(level === index + 1 && values.length === standardUnits.length, `garrison row ${levelText}`);
  const ranges = Object.fromEntries(values.flatMap((range,i) => {
    if (range === "0") return [];
    const [min,max] = range.split("-").map(Number);
    validate(/^[1-9]\d*-[1-9]\d*$/.test(range) && Number.isSafeInteger(max) && min <= max, `range ${level} / ${garrisonColumns[i+1]}`);
    return [[config.units[garrisonColumns[i+1]][0],[min,max]]];
  }));
  const militaryRow = militaryByLevel.get(level);
  validate(level < 10 ? !militaryRow : militaryRow?.length === standardCategories.length, `military row ${level}`);
  const military = Object.fromEntries((militaryRow || []).map((pair,i) => {
    const [attack,defense] = pair.split("/").map(Number);
    validate(/^\d+\/\d+$/.test(pair) && [attack,defense].every(tier => tier >= 1 && tier <= 10), `military upgrade ${level}`);
    return [standardCategories[i],{attack,defense}];
  }));
  const unitUpgrades = Object.fromEntries(Object.entries(military).flatMap(([category,upgrades]) =>
    categories[category].filter(unit => ranges[unit]).map(unit => {
      const profile = profileFor(unit);
      validate(upgrades.attack <= profile.attackUpgrades.length + 1 && upgrades.defense <= profile.healthUpgrades.length + 1, `upgrade profile for ${unit}`);
      return [unit,upgrades];
    })
  ));
  const knightRow = knightByLevel.get(level);
  validate(level < 15 ? !knightRow : knightRow?.length === 4, `knight row ${level}`);
  let knight = false;
  if (knightRow) {
    const [knightLevel,itemLevel,rarity,starsText] = knightRow;
    const stars = Number(starsText);
    validate(Number(knightLevel) === level && Number(itemLevel) === level && stars === (level === 20 ? 4 : 3) && rarityByStars[stars] === rarity, `knight loadout ${level}`);
    knight = {level,itemLevel:Number(itemLevel),rarity,stars};
  }
  const protocolTiers = knight ? Object.fromEntries(protocolRows.map(([name,...tiers]) => [name,Number(tiers[level-15])])) : {};
  return [level,{ranges,military,unitUpgrades,knight,protocolTiers}];
}));

function generateDefense(level, random = randomInt) {
  const {ranges,knight} = levels[level];
  const army = Object.fromEntries(Object.entries(ranges).map(([unit,[min,max]]) => [unit,random(min,max+1)]));
  if (level === config.overlord.level) army[config.overlord.unit] = config.overlord.count;
  const defenderKnight = knight && {
    kind:"alien-inferno", level:knight.level,
    equipped:Object.fromEntries(slots.map(slot => {
      const {rarity,stars,itemLevel} = knight;
      return [slot,{
        id:`alien-base-${level}-${slot.toLowerCase()}`,slot,rarity,stars,level:itemLevel,
        rarityBonus:rarityBonusPercent[rarity],bonusSlots:stars,
        ...rollEquipmentBonuses(slot,rarity,stars,itemLevel),
      }];
    }))
  };
  return {army,knight:defenderKnight,...(level===20?{balance377:true}:{})};
}

function resizeFinalGarrison(db){
  db.transaction(()=>{
    const row=db.prepare("SELECT snapshot FROM alien_base_defenses WHERE level=20").get();
    if(!row)return;
    const snapshot=JSON.parse(row.snapshot);
    if(snapshot.balance377)return;
    const standard=Object.fromEntries(standardUnits.filter(unit=>snapshot.army[unit]>0).map(unit=>[unit,snapshot.army[unit]]));
    const population=armyPopulation(standard);
    if(!population)return;
    const fixedPopulation=armyPopulation(snapshot.army)-population;
    const scale=(56500-fixedPopulation)/population;
    for(const [unit,count] of Object.entries(standard))snapshot.army[unit]=Math.max(1,Math.round(count*scale));
    snapshot.balance377=true;
    db.prepare("UPDATE alien_base_defenses SET snapshot=? WHERE level=20").run(JSON.stringify(snapshot));
  }).immediate();
}

function defenseFormation(army) {
  const defaults = defaultFormation(true);
  const rows = normalizeFormation(Object.fromEntries(Object.keys(army).filter(unit => profileFor(unit)).map(unit =>
    [unit,profileFor(unit).range === 2 ? 2 : Math.min(defaults[unit],Math.max(1,profileFor(unit).range-1))]
  )));
  const occupiedFront = new Set(Object.keys(army).filter(unit => rows[unit] === 1).map(unit => rows.columns[unit]));
  const overlordColumn = Array.from({length:cellsPerRow},(_,column) => column).find(column => !occupiedFront.has(column));
  return Object.entries(army).map(([unit,count]) => ({
    unit,count,row:rows[unit] ?? 1,column:rows.columns[unit] ?? overlordColumn,
  }));
}

module.exports = {levels,unitNames,generateDefense,defenseFormation,resizeFinalGarrison};
