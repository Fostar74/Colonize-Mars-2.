const {units,marchLimit,defaultFormation,cellsPerRow}=require("./formations");
const {armyPopulation,profileFor}=require("./unitProfiles");
const {cargoCapacity,armyTravelDuration}=require("./unitEconomy");

const troopCount=army=>Object.values(army||{}).reduce((sum,count)=>sum+(Number(count)||0),0);
const campaignCargo=(army={})=>Object.entries(army).reduce((sum,[unit,count])=>sum+Math.max(0,Number(count)||0)*Number(cargoCapacity[unit]||0),0);
const unitPopulation=unit=>profileFor(unit)?.population??1;

function campaignLimit(type,target) {
  if(type==="Gather"&&target.type==="mine")
    return {max:marchLimit,basis:"troops"};
  return {max:marchLimit,basis:"population"};
}

function armySize(army,basis) {
  return basis==="troops"?troopCount(army):armyPopulation(army);
}

const unitCost=(unit,basis)=>basis==="troops"?1:unitPopulation(unit);
const wholeCount=value=>Math.max(0,Math.floor(Number(value)||0));

// When the proportional floors leave a gap, determine which totals can be
// reached by trading units of different weights. Keep each count as close as
// possible to the rounded draft while assigning the largest reachable total.
function fillWithSwaps(entries,available,budget,rounded) {
  const suffix=[new Int32Array(budget+1).fill(-1)];
  suffix[0][0]=0;
  for(const {unit,cost} of [...entries].reverse()){
    const next=new Int32Array(budget+1).fill(-1);
    const previous=suffix[0];
    const stock=available[unit];
    for(let size=0;size<=budget;size++){
      if(previous[size]>=0)next[size]=Math.min(stock,Math.floor(budget/cost));
      else if(size>=cost&&next[size-cost]>0)next[size]=next[size-cost]-1;
    }
    suffix.unshift(next);
  }
  let size=budget;
  while(suffix[0][size]<0)size--;
  return entries.map(({unit,cost},index)=>{
    const maximum=Math.min(available[unit],Math.floor(size/cost));
    const preferred=Math.min(rounded[index],maximum);
    for(let distance=0;distance<=maximum;distance++){
      for(const count of [preferred-distance,preferred+distance]){
        if(count>=0&&count<=maximum&&suffix[index+1][size-count*cost]>=0){
          size-=count*cost;
          return count;
        }
      }
    }
    return 0;
  });
}

function proportionalArmy(available,percentage,{max,basis}) {
  const army=Object.fromEntries(units.map(unit=>[unit,wholeCount(available[unit])]));
  const total=armySize(army,basis);
  const budget=Math.floor(Math.min(max??Infinity,total)*Math.min(100,Math.max(0,percentage))/100);
  const ratio=total?budget/total:0;
  const entries=units.map(unit=>{
    const ideal=army[unit]*ratio,count=Math.floor(ideal);
    return {unit,count,fraction:ideal-count,cost:unitCost(unit,basis)};
  });
  const remaining=budget-entries.reduce((sum,entry)=>sum+entry.count*entry.cost,0);
  // The remainder is bounded by the sum of unit weights. Fill it as closely as
  // possible, preferring the smallest rounding error at equal population.
  let fills=[{score:0,counts:[]}];
  for(const {unit,count,fraction,cost} of entries){
    const next=[];
    for(let used=0;used<fills.length;used++){
      if(!fills[used])continue;
      const room=Math.min(army[unit]-count,Math.floor((remaining-used)/cost));
      for(let extra=0;extra<=room;extra++){
        const size=used+extra*cost;
        const score=fills[used].score+extra*(extra-2*fraction);
        if(!next[size]||score<next[size].score)next[size]={score,counts:[...fills[used].counts,extra]};
      }
    }
    fills=next;
  }
  const extras=fills.at(-1).counts;
  const rounded=entries.map(({count},index)=>count+extras[index]);
  const counts=fills.length-1===remaining?rounded:fillWithSwaps(entries,army,budget,rounded);
  return Object.fromEntries(entries.map(({unit},index)=>[unit,counts[index]]).filter(([,count])=>count>0));
}

function unitSelectionMax(selected,available,unit,{max,basis}) {
  const other=armySize(selected,basis)-(selected[unit]||0)*unitCost(unit,basis);
  const room=max==null?Infinity:Math.floor(Math.max(0,max-other)/unitCost(unit,basis));
  return Math.min(wholeCount(available[unit]),room);
}

function adjustUnit(selected,available,unit,requested,limit) {
  return {...selected,[unit]:Math.min(unitSelectionMax(selected,available,unit,limit),wholeCount(requested))};
}

function selectCategory(selected,available,category,{max,basis}) {
  const additions=Object.fromEntries(category.map(unit=>[unit,Math.max(0,wholeCount(available[unit])-(selected[unit]||0))]));
  const remaining=max==null?null:Math.max(0,max-armySize(selected,basis));
  const result={...selected};
  for(const [unit,count] of Object.entries(proportionalArmy(additions,100,{max:remaining,basis}))){
    result[unit]=(result[unit]||0)+count;
  }
  return result;
}

function restoreArmy(quantities,available,limit) {
  const army=Object.fromEntries(units.map(unit=>[unit,Math.min(wholeCount(quantities[unit]),wholeCount(available[unit]))]));
  return proportionalArmy(army,100,limit);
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
module.exports={troopCount,campaignCargo,unitPopulation,campaignLimit,armySize,proportionalArmy,adjustUnit,unitSelectionMax,selectCategory,restoreArmy,campaignFormation,formationWithArmy,campaignTravel};
