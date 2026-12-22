import React from "react";
import {useLanguage} from "../language";
import marketProducts from "./allianceMarket";
import {keys} from "./alienBattleItems";

export function AlienBattleItemSelection({stock,selection={},onChange,disabled,preview=false}){
  const {t}=useLanguage();
  const available=keys.filter(key=>preview||stock?.[key]>0||selection[key]);
  return available.length>0&&<fieldset disabled={disabled}>
    <legend>{preview?t("Preview battle items","Предмети за симулацията","Предметы для симуляции"):t("Battle items","Предмети за битката","Предметы для боя")}</legend>
    {available.map(key=>{
      const item=marketProducts[key];
      return <label key={key} style={{display:"block"}}>
        <input type="checkbox" checked={selection[key]===true} disabled={!preview&&!stock?.[key]&&!selection[key]}
          onChange={event=>onChange({...selection,[key]:event.target.checked})}/>
        {" "}{t(item.label,item.bg,item.ru)} {!preview&&`(${stock?.[key]||0})`}
        {" · "}{key==="alien_medic"
          ?t("Revive 50% of battle losses; 30% go to hospital","Възкресява 50% от загубите, а 30% отиват в болницата","Воскрешает 50% потерь, 30% отправляются в госпиталь")
          :t("+20% army attack and health","Армията получава +20% атака и живот","+20% атаки и здоровья армии")}
      </label>;
    })}
  </fieldset>;
}

export function AlienBattleItemReport({result}){
  const {t,locale}=useLanguage();
  const total=army=>Object.values(army||{}).reduce((sum,count)=>sum+count,0).toLocaleString(locale);
  return <>
    {result.permanentDeaths&&<p>{t("Permanent losses (troops)","Окончателни загуби (войници)","Безвозвратные потери (бойцов)")} · {total(result.permanentDeaths)}</p>}
    {result.combatStimulator&&<p>{t("Combat Stimulator","Боен стимулатор","Боевой стимулятор")} · {t("+20% army attack and health","Армията получава +20% атака и живот","+20% атаки и здоровья армии")}</p>}
    {result.medicHealed&&<p>{t("Revived by Medic (troops)","Възкресени от Медика (войници)","Воскрешено медиком (бойцов)")} · {total(result.medicHealed)}
      {" / "}{t("Sent to hospital","Изпратени в болницата","Отправлено в госпиталь")} · {total(result.wounded)}</p>}
  </>;
}
