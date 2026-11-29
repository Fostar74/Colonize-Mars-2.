import {alienUnitLabel} from "./alienDisplay";
import React from "react";
import {useLanguage} from "../language";
import {battleEventText} from "./localizedMessages";

export default function DesertionReport({report,unitNames,recorded}) {
  const {label, t, language,locale} = useLanguage();
  const rounds = (report || []).flatMap(({round,events}) => {
    const desertions = (events || []).filter(event => event.deserted > 0 && typeof event.unit==="string");
    return desertions.length ? [{round,desertions}] : [];
  });
  if (!rounds.length) return <p>{t("Desertion","Дезертьорство")} · {recorded?"0":t("Unavailable","Няма данни")}</p>;
  return <details>
    <summary>{t("Desertion by round","Дезертьорство по рундове")}</summary>
    {rounds.map(({round,desertions}) => <div key={round}>
      <strong>{t("Round","Рунд")} {round}</strong>
      <ul>{desertions.map(event => <li key={event.side+":"+event.contingentId+":"+event.unit}>
        {battleEventText(event,label,t,(side,unit)=>alienUnitLabel(unit,side===1?unitNames:null,language,label),locale)}
      </li>)}</ul>
    </div>)}
  </details>;
}
