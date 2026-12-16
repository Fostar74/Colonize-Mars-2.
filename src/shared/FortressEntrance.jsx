import React from "react";
import {useLanguage} from "../language";
import FortressInstructions from "./FortressInstructions";
import "./FortressEntrance.css";

const art = (process.env.PUBLIC_URL || "") + "/earth-map/";

export default function FortressEntrance({status,clock,onEnter,back}) {
  const {locale,t} = useLanguage();
  const Heading = onEnter ? "h3" : "h1";
  const hasReset = Number.isFinite(status?.nextWeek);
  const seconds = hasReset && Number.isFinite(clock) ? Math.max(0,Math.ceil((status.nextWeek-clock)/1000)) : null;
  const duration = seconds==null ? [] : [
    Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60
  ];
  const labels = [t("Days","Дни"),t("Hours","Часове"),t("Minutes","Минути"),t("Seconds","Секунди")];
  const unlocked = status && (status.unlocked ?? status.knightLevel>=status.requiredLevel);

  return <section className={onEnter?"fortress-entrance fortress-entrance-card":"fortress-entrance fortress-entrance-page"}>
    <div className="fortress-entrance-scene">
      <img src={art+"hidden-fortress.webp"} alt="" width="1200" height="600" decoding="async"/>
      {back}
    </div>
    <div className="fortress-entrance-content">
      <Heading>{t("The Hidden Fortress","Скритата крепост")}</Heading>
      <p className="fortress-entrance-subtitle">{t("Weekly PvE challenge","Седмично PvE предизвикателство")}</p>
      <div className="fortress-entrance-status">
        <p className={unlocked?"fortress-entrance-unlocked":undefined}>
          {unlocked?t("Fortress unlocked","Крепостта е отключена"):t("Unlocks at Cyber Knight level 10.","Отключва се на ниво 10 на Cyber Knight.")}
          {status&&<> · {status.knightLevel}/{status.requiredLevel}</>}
        </p>
        {status&&<p>{t("Daily attempts remaining","Оставащи дневни опити")} <strong>{status.attemptsRemaining}/{status.maxAttempts}</strong></p>}
      </div>
      <div className="fortress-entrance-time">
        <p>{t("Weekly reset in","Седмично нулиране след")}</p>
        <div role="timer" aria-label={t("Weekly reset","Седмично нулиране")} className="fortress-entrance-clock">
          {labels.map((label,index)=><div key={label}>
            <strong>{duration[index]==null?"—":duration[index].toLocaleString(locale,{minimumIntegerDigits:2,useGrouping:false})}</strong>
            <span>{label}</span>
          </div>)}
        </div>
        {hasReset&&<time dateTime={new Date(status.nextWeek).toISOString()}>
          {new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"medium",timeZone:"UTC"}).format(status.nextWeek)} UTC
        </time>}
      </div>
      {onEnter&&<button type="button" className="fortress-entrance-action" onClick={onEnter}>
        {t("Open the Hidden Fortress","Отвори Скритата крепост")} <span aria-hidden="true">→</span>
      </button>}
    </div>
    {onEnter&&<div className="fortress-entrance-guide"><FortressInstructions/></div>}
  </section>;
}
