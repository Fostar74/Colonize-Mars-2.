import React from "react";
import {useLanguage} from "../language";
import marketProducts from "./allianceMarket";
import {keys,medicPopulationSummary} from "./alienBattleItems";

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
  const medic=medicPopulationSummary(result);
  const number=value=>value.toLocaleString(locale);
  return <>

    {result.combatStimulator&&<p>{t("Combat Stimulator","Боен стимулатор","Боевой стимулятор")} · {t("+20% army attack and health","Армията получава +20% атака и живот","+20% атаки и здоровья армии")}</p>}
    {medic&&<>
      <p>{t("Population losses before recovery","Загубена популация преди възстановяване","Потери населения до восстановления")} · {number(medic.losses)}</p>
      <p>{t("Population revived by Medic","Възстановена от Медика популация","Население, восстановленное медиком")} · {number(medic.revived)}</p>
      <p>{t("Population sent to hospital","Популация в болницата","Население в госпитале")} · {number(medic.hospital)}</p>
      <p>{t("Permanent population losses","Окончателно загубена популация","Безвозвратные потери населения")} · {number(medic.permanent)}</p>
    </>}
  </>;
}
