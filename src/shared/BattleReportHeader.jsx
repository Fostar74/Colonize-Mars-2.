import React from "react";
import {useLanguage} from "../language";
import PlayerAvatar from "./PlayerAvatar";
import ReportLocation from "./ReportLocation";

const protocols={
  rangedAttack:["◎","Precision Fire"],allHealth:["⬡","Reinforced Armor"],
  infantryAttack:["⚔","Infantry Command"],infantryHealth:["⬡","Infantry Command"],
  desertion:["⌁","Battle Command"],dodge:["◇","Evasion Protocol"],
  revive:["✚","Combat Recovery"],mobileAttack:["➤","Mobile Warfare"],
  artilleryAttack:["✦","Heavy Artillery"],
};

export default function BattleReportHeader({result,hideWinner=false,lootDisplay,stolenDisplay,onNavigate}) {
  const {t,label,locale}=useLanguage();
  const participants=result.participants;
  const winner=result.victory===true?t("Attackers won","Нападателите победиха"):
    result.victory===false?t("Defense held","Защитата устоя"):null;
  const xp=result.combatXp||{attacker:result.xpEarned};
  return <header className="battle-report-header">
    {!hideWinner&&winner&&<h4>{winner}</h4>}
    <div className="battle-knights">
      {["attacker","defender"].map((side,index)=>{
        const player=participants?.[side];
        const name=player?.name||(player?.kind==="alien"?t("Alien Base","Извънземна база"):
          player?.kind==="orange"?(player.commanderId===10?t("Emperor","Император"):t("Commander","Командир")+" "+player.commanderId):null);
        const coords=player?.coordinates;
        return <section key={side}>
          <strong>{side==="attacker"?t("Attackers","Нападатели"):t("Defenders","Защитници")}</strong>
          {name&&<p><PlayerAvatar player={{avatarId:player.avatarId,npc:player.kind==="orange",commanderId:player.commanderId}} size={30}/> {name} · {t("Level","Ниво")} {player.level??"—"}
            {player.alliance&&" · "+player.alliance}{coords&&<> · <ReportLocation coordinates={coords} onNavigate={onNavigate}/></>}</p>}
          <p>{t("XP awarded","Получен опит")}: {xp[side]==null?t("Not recorded","Няма данни"):Number(xp[side]).toLocaleString(locale)}</p>
          {side==="attacker"?lootDisplay:stolenDisplay}
          <div className="combat-protocols">
            {result.report?.[0]?.protocols?.[index]?.[0]?.values
              ? Object.entries(result.report[0].protocols[index][0].values).filter(([key])=>protocols[key]).map(([key,value])=>{
                const [icon,protocol]=protocols[key];
                const description=label(protocol)+" · "+Number(value).toLocaleString(locale)+"%";
                return <span key={key} tabIndex={0} aria-label={description} title={description} className="battle-protocol-tier">
                  <span aria-hidden="true">{icon}</span> {Number(value).toLocaleString(locale)}%
                </span>;
              })
              : <span>{t("Protocol effects not recorded","Няма записани ефекти от протоколи")}</span>}
          </div>
        </section>;
      })}
    </div>
    {lootDisplay===undefined&&result.loot&&<p>{t("Loot","Плячка")}: {Object.entries(result.loot).map(([resource,count])=>
      label(resource)+" "+Number(count).toLocaleString(locale)).join(" · ")}</p>}
  </header>;
}
