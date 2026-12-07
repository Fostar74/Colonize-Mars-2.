import React from "react";
import {useLanguage} from "../language";
import TroopRoster from "./TroopRoster";
import ReportLocation from "./ReportLocation";
import {CampaignFormation} from "./CampaignArmy.jsx";

export default function MothershipReport({battle,time,forward,onNavigate}) {
  const {t,locale}=useLanguage();
  const {attacker,defender,shipCoordinates,formation,units,result}=battle;
  const amount=value=>value==null?"—":Number(value).toLocaleString(locale);
  return <article className="visual-combat-report">
    <div className="combat-inbox-time">{time}</div>
    <header className="ship-report-summary">
      <strong>{t("Alien Command Ship","Команден кораб на извънземните")}</strong>
      <ReportLocation coordinates={shipCoordinates??defender?.coordinates} ship onNavigate={onNavigate}/>
      {attacker?.name&&<span>{t("Attacker","Нападател")} · {attacker.name}</span>}
      <strong>{t("Shield damage","Щети по щита")} · {amount(result?.damage)}</strong>
      <span>{amount(result?.xpEarned)} XP</span>
    </header>
    <TroopRoster title={t("Deployed army","Изпратена армия")} initial={units} losses={result?.losses??null}/>
    {formation?.length>0&&<details className="ship-report-formation">
      <summary>{t("Full report","Пълен доклад")} · {t("Formation","Формация")}</summary>
      <CampaignFormation formation={formation} reportLosses={result?.losses??null}/>
    </details>}
    {forward&&<div className="combat-actions">{forward}</div>}
  </article>;
}
