import React from "react";
import {useLanguage} from "../language";
import {ReportUnitImage} from "./CombatReportArtwork";
import {alienUnitLabel} from "./alienDisplay";
import {categories} from "./unitEconomy";
import UnitArtwork from "./UnitArtwork";
import "./TroopRoster.css";

const homeUnits = Object.values(categories).flat();

export default function TroopRoster({title, initial, survivors, losses, available, unitNames, alien = false}) {
  const {t, label, language, locale} = useLanguage();
  const home = available != null;
  const units = home ? homeUnits : [...new Set([
    ...Object.keys(initial || {}), ...Object.keys(survivors || {}), ...Object.keys(losses || {}),
  ])].filter(unit => [initial, survivors, losses].some(army => Number(army?.[unit]) > 0));
  const amount = value => value==null?"—":Number(value).toLocaleString(locale);
  const initialLabel=t("Initial","Начални"), lossesLabel=t("Losses","Загуби");
  return <section className="troop-roster">
    <strong>{title}</strong>
    {!units.length ? <div>{initial == null && survivors == null && losses == null ? t("Not recorded", "Няма данни") : "0"}</div> :
      <ul className={home ? "troop-tiles troop-tiles-home" : "troop-tiles troop-tiles-report"} tabIndex={home?undefined:0}>
        {units.map(unit=>{
          const name=alienUnitLabel(unit,unitNames,language,label);
          const sent=initial==null?null:initial[unit]??0;
          const lost=losses!==undefined
            ? losses==null?null:losses[unit]??0
            : initial!=null&&survivors!=null?Math.max(0,sent-(survivors[unit]??0)):null;
          const description=name+" · "+initialLabel+" "+amount(sent)+" · "+lossesLabel+" "+amount(lost);
          return <li className="troop-tile" key={unit} title={home?undefined:description}
            aria-label={home?undefined:description}>
            {home?<><UnitArtwork unit={unit} size={44}/><span className="troop-tile-name">{name}</span>
              <strong>{amount(available[unit]??0)}</strong></>:<>
              <ReportUnitImage unit={unit} alien={alien} size={38}/>
              <div className="troop-tile-counts" aria-hidden="true"><strong>{amount(sent)}</strong><strong className="troop-tile-loss">{amount(lost)}</strong></div>
            </>}
          </li>;
        })}
      </ul>}
  </section>;
}
