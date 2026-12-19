const owner = (side, group) => side===0 ? (group?.contingent ? "rally:"+group.contingent.id : "attacker") : group?.contingent ? "support:"+group.contingent.id : "defender";

function trackVolleys(shots, hits, casualties, effectiveDamage, recordedDamage=effectiveDamage,trackGrid=false) {
  const contributions = new Map();
  if (recordedDamage) {
    for (const shot of shots) {
      const damage = shot.effectiveDamage;
      const key = owner(shot.side,shot.group);
      recordedDamage[key] = (recordedDamage[key]||0)+damage;
      contributions.set(shot.target,(contributions.get(shot.target)||0)+damage);
    }
  }
  for (const {side,target,group,appliedDamage,effectiveDamage: capped} of shots) {
    const killed = casualties.get(target);
    const damage = effectiveDamage ? capped : appliedDamage;
    if (!killed || !damage) continue;
    const key = owner(side,group);
    target.killedBy ??= {};
    const credit=killed*damage/(effectiveDamage ? contributions.get(target) : hits.get(target));
    target.killedBy[key] = (target.killedBy[key]||0)+credit;
    if(trackGrid&&side===1&&group==null)target.killedByGrid=(target.killedByGrid||0)+credit;
  }
}

function proportionalCredits(credit,totalCount) {
  const total=Object.values(credit).reduce((sum,weight)=>sum+weight,0);
  const split=Object.entries(credit).map(([id,weight])=>{
    const share=weight*totalCount/total;
    const count=Math.floor(share);
    return {id,count,fraction:share-count};
  }).sort((a,b)=>b.fraction-a.fraction||a.id.localeCompare(b.id));
  let remainder=totalCount-split.reduce((sum,row)=>sum+row.count,0);
  return split.map(({id,count})=>{
    const extra=Number(remainder>0);
    remainder-=extra;
    return {id,count:count+extra};
  });
}

function creditedKills(sides, hospitalSides, gridCredit, defenseOwners) {
  const casualties = new Map();
  for (let side=0;side<2;side++) for (const group of sides[side]) {
    const lost = group.original-group.count-(group.deserted||0);
    if (!lost) continue;
    const key = owner(side,group)+"/"+group.unit;
    if (!casualties.has(key)) casualties.set(key,{unit:group.unit,lost:0,side,credit:{}});
    const row = casualties.get(key);
    const weight = Object.values(group.killedBy||{}).reduce((sum,value)=>sum+value,0);
    if (!weight) continue;
    row.lost += lost;
    if(gridCredit&&group.killedByGrid)row.gridWeight=(row.gridWeight||0)+group.killedByGrid*lost/weight;
    for (const [id,count] of Object.entries(group.killedBy)) row.credit[id]=(row.credit[id]||0)+count*lost/weight;
  }
  const result = {};
  for (const {unit,lost,side,credit,gridWeight} of casualties.values()) {
    if (!lost) continue;
    const deaths = lost - (hospitalSides.includes(side) ? Math.floor(lost*0.3) : 0);
    let split;
    if(side===0&&defenseOwners){
      // Round the player's total before assigning whole kills to their marches.
      const weights={},marches={};
      for(const [id,weight] of Object.entries(credit)){
        const player=defenseOwners.get(id)??id;
        weights[player]=(weights[player]||0)+weight;
        (marches[player]??={})[id]=weight;
      }
      split=proportionalCredits(weights,deaths)
        .flatMap(({id,count})=>proportionalCredits(marches[id],count));
    }else split=proportionalCredits(credit,deaths);
    for (const {id,count} of split) {
      if (!count) continue;
      result[id] ??= {};
      result[id][unit]=(result[id][unit]||0)+count;
      // Split the defender's already-assigned credit. This cannot alter any owner's score.
      if(gridCredit&&id==="defender"&&gridWeight){
        const gridKills=Math.min(count,Math.round(count*gridWeight/credit.defender));
        if(gridKills>0)gridCredit[unit]=(gridCredit[unit]||0)+gridKills;
      }
    }
  }
  return result;
}

module.exports = {trackVolleys,creditedKills};
