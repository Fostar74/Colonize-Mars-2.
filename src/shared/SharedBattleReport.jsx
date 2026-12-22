import {AlienBattleItemReport} from "./AlienBattleItems";
import AlienBattleRewards from "./AlienBattleRewards";
import VisualCombatReport from "./VisualCombatReport";
import TroopRoster from "./TroopRoster";
import ReportLocation from "./ReportLocation";
import BattleArmySummary from "./BattleArmySummary";
import AlienDefenseDetails from "./AlienDefenseDetails";
import BattleReportHeader from "./BattleReportHeader";
import React, {useState} from "react";
import {useLanguage} from "../language";
import BattleKnights from "./BattleKnights";
import BattleReplay from "./BattleReplay";

export default function SharedBattleReport({messageId,api}) {
  const {t}=useLanguage();
  const [state,setState]=useState(null);
  async function load(event) {
    if (!event.currentTarget.open || state?.result || state?.loading) return;
    setState({loading:true});
    try {
      const userId=encodeURIComponent(sessionStorage.getItem("userId"));
      const response=await fetch(api+"/reports/shared/"+userId+"/"+messageId,{
        headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store",
      });
      if (!response.ok) throw new Error("Report unavailable");
      setState({result:await response.json()});
    } catch {
      setState({error:true});
    }
  }
  return <details onToggle={load}>
    <summary>{t("Open battle report","Отвори бойния доклад")}</summary>
    {state?.loading&&<p role="status">{t("Loading report…","Зареждане на доклада…")}</p>}
    {state?.error&&<p role="alert">{t("Report unavailable.","Докладът не е наличен.")}</p>}
    {state?.result?.battle?.kind==="location"?<ReportLocation coordinates={state.result.battle.coordinates}/>:state?.result?.battle?<VisualCombatReport battle={state.result.battle}/>:state?.result&&<><AlienBattleRewards result={state.result}/><AlienBattleItemReport result={state.result}/><BattleReportHeader result={state.result} /><AlienDefenseDetails defense={state.result.alienDefense} /><BattleKnights knights={state.result.knights} alienUnitNames={state.result.alienDefense?.unitNames} />{state.result.report?.[0]?.start?<BattleArmySummary result={state.result}/>:state.result.units&&<TroopRoster title={t("Attacking army","Нападаща армия")} initial={state.result.units} survivors={state.result.survivors}/> }<BattleReplay result={state.result} /></>}
  </details>;
}
