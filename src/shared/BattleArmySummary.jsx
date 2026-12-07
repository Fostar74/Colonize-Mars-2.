import TroopRoster from "./TroopRoster";
import React from "react";
import {useLanguage} from "../language";

export default function BattleArmySummary({result}) {
  const {t}=useLanguage();
  const rounds=(result.replay||result).report;
  const formations=rounds?.[0]?.start;
  if(!formations)return null;
  return <div className="battle-knights">
    {formations.map((formation,side)=>{
      const army={};
      for(const group of formation)(army[group.unit]??={initial:0,losses:0}).initial+=group.count;
      const recorded=rounds.every(round=>round.start?.[side]&&round.losses?.[side]);
      for(const round of recorded?rounds:[]){
        for(const group of round.start[side]){
          (army[group.unit]??={initial:0,losses:0}).losses+=(round.losses[side][group.id]||0);
        }
        for(const event of round.events){
          if(event.sourceSide===side&&event.restored>0)(army[event.unit]??={initial:0,losses:0}).losses-=event.restored;
        }
      }
      const counts=key=>Object.fromEntries(Object.entries(army).map(([unit,values])=>[unit,Math.max(0,values[key])]));
      const alien=side===1&&!!result.alienDefense;
      return <TroopRoster key={side}
        title={side===0?t("Attacking army","Нападаща армия"):t("Defending army","Защитаваща армия")}
        initial={counts("initial")} losses={recorded?counts("losses"):undefined}
        survivors={side===0?result.survivors:result.defenderSurvivors}
        alien={alien} unitNames={alien?result.alienDefense.unitNames:undefined} />;
    })}
  </div>;
}
