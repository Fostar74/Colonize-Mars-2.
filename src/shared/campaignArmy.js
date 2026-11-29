const {units,marchLimit,defaultFormation,cellsPerRow}=require("./formations");
const {armyPopulation,profileFor}=require("./unitProfiles");
const {cargoCapacity,armyTravelDuration}=require("./unitEconomy");

const troopCount=army=>Object.values(army||{}).reduce((sum,count)=>sum+(Number(count)||0),0);
const campaignCargo=(army={})=>Object.entries(army).reduce((sum,[unit,count])=>sum+Math.max(0,Number(count)||0)*Number(cargoCapacity[unit]||0),0);
const unitPopulation=unit=>profileFor(unit)?.population??1;

function campaignLimit(type,target) {
  if(type==="Support"&&!target.playerAttackId&&!target.orangeEmpireAttackId)return {max:null,basis:"population"};
  if(type==="Defend"||(type==="Attack"&&target.type==="castle")||(type==="Gather"&&target.type==="mine"))
    return {max:marchLimit,basis:"troops"};
  return {max:marchLimit,basis:"population"};
}

function armySize(army,basis) {
  return basis==="troops"?troopCount(army):armyPopulation(army);
}

function proportionalArmy(available,percentage,{max,basis}) {
  const army=Object.fromEntries(units.map(unit=>[unit,Math.max(0,Math.floor(Number(available[unit])||0))]));
  const total=armySize(army,basis);
  const budget=Math.min(max??Infinity,Math.round(total*Math.min(100,Math.max(0,percentage))/100));
  const ratio=total?budget/total:0;
  const entries=units.map(unit=>{
    const ideal=army[unit]*ratio,count=Math.floor(ideal);
    return {unit,count,fraction:ideal-count,cost:basis==="troops"?1:unitPopulation(unit)};
  });
  let remaining=budget-entries.reduce((sum,entry)=>sum+entry.count*entry.cost,0);
  for(const entry of [...entries].sort((a,b)=>b.fraction-a.fraction)){
    if(entry.fraction>0&&entry.cost<=remaining&&entry.count<army[entry.unit]){
      entry.count++;
      remaining-=entry.cost;
    }
  }
  return Object.fromEntries(entries.filter(entry=>entry.count>0).map(({unit,count})=>[unit,count]));
}

function adjustUnit(selected,available,unit,requested,{max,basis}) {
  const other={...selected,[unit]:0};
  const cost=basis==="troops"?1:unitPopulation(unit);
  const remaining=max===null?Infinity:Math.max(0,max-armySize(other,basis))/cost;
  return {...selected,[unit]:Math.max(0,Math.min(Number(available[unit])||0,Math.floor(remaining),Math.floor(Number(requested)||0)))};
}

function campaignFormation(army,rows,defense=false) {
  const board={...defaultFormation(defense),...rows};
  const selected=units.filter(unit=>Number(army[unit])>0);
  const positions=Array.from({length:4},()=>new Set());
  for(const unit of selected){
    const column=board.columns?.[unit];
    if(Number.isInteger(column))positions[board[unit]-1].add(column);
  }
  return selected.map(unit=>{
    const row=board[unit];
    const occupied=positions[row-1];
    let column=board.columns?.[unit];
    if(!Number.isInteger(column)){
      column=Array.from({length:cellsPerRow},(_,index)=>index).find(index=>!occupied.has(index));
      if(column!==undefined)occupied.add(column);
    }
    return {unit,count:Number(army[unit]),row,column};
  });
}

function formationWithArmy(formation,army) {
  return formation?.filter(group=>army[group.unit]>0).map(group=>({...group,count:army[group.unit]}))??null;
}

function campaignTravel({type,origin,target},army,speedBonus,invasionSupport) {
  const dx=target.x-origin.x,dy=target.y-origin.y;
  if(type==="Attack"){
    if(target.type==="alien")return 0;
    if(target.type==="mothership")return armyTravelDuration(30000,army);
    return Math.max(1,Math.abs(dx),Math.abs(dy))*30000;
  }
  if(type==="Support"){
    if(target.orangeEmpireAttackId)return 60000;
    if(target.playerAttackId)return Math.min(3600000,Math.max(1,Math.abs(dx),Math.abs(dy))*60000);
    return invasionSupport?30000:armyTravelDuration(60000,army,speedBonus);
  }
  if(type==="Defend")return armyTravelDuration(60000,army,speedBonus);
  return Math.max(10000,armyTravelDuration(Math.hypot(dx,dy)*1000,army,speedBonus));
}
module.exports={troopCount,campaignCargo,unitPopulation,campaignLimit,armySize,proportionalArmy,adjustUnit,campaignFormation,formationWithArmy,campaignTravel};
