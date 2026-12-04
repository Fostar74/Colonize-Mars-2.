import React from "react";
import {useLanguage} from "../language";
import "./EventCountdown.css";

export default function EventCountdown({title,clock,schedule,remainingAttempts,oneTime=false,reset=false}) {
  const {locale,t}=useLanguage();
  if(!schedule)return null;
  const {startsAt,endsAt,nextStartsAt}=schedule;
  const active=clock!=null&&clock>=startsAt&&clock<endsAt;
  const target=reset?endsAt:active?endsAt:oneTime?startsAt:clock!=null&&clock>=endsAt?nextStartsAt:startsAt;
  const total=clock==null||target==null?null:Math.max(0,Math.ceil((target-clock)/1000));
  const parts=total==null?[]:[
    Math.floor(total/86400),Math.floor(total/3600)%24,Math.floor(total/60)%60,total%60,
  ];
  const labels=[t("Days","Дни"),t("Hours","Часове"),t("Minutes","Минути"),t("Seconds","Секунди")];
  const next=reset?endsAt:oneTime?null:(active||clock>=endsAt?nextStartsAt:startsAt);
  const date=value=>new Intl.DateTimeFormat(locale,{
    dateStyle:"medium",timeStyle:"medium",timeZone:"UTC",
  }).format(value)+" UTC";
  return <section className={reset?"event-countdown event-countdown--reset":"event-countdown"}>
    <h3>{title}</h3>
    {active&&!reset&&<p className="event-countdown-available">{t("Event available","Събитието е достъпно")}</p>}
    <p>{reset?t("Weekly reset in","Седмично нулиране след"):active?t("Event ends in","Събитието приключва след"):t("Event starts in","Събитието започва след")}</p>
    <div role="timer" aria-label={title} className="event-countdown-boxes">
      {labels.map((label,index)=><div key={label}>
        <strong>{parts[index]==null?"—":parts[index].toLocaleString(locale,{minimumIntegerDigits:2,useGrouping:false})}</strong>
        <small>{label}</small>
      </div>)}
    </div>
    {next!=null&&<p>{reset?t("Weekly reset","Седмично нулиране"):t("Next start","Следващо начало")} · <time dateTime={new Date(next).toISOString()}>{date(next)}</time></p>}
    {remainingAttempts!=null&&<p>{reset?t("Daily attempts remaining","Оставащи дневни опити"):t("Remaining attempts","Оставащи опити")} · <strong>{remainingAttempts}</strong></p>}
  </section>;
}
