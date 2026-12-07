import React from "react";
import {useLanguage} from "../language";
import {ReportUnitImage} from "./CombatReportArtwork";
import {alienUnitLabel} from "./alienDisplay";
import {categories} from "./unitEconomy";
import UnitArtwork from "./UnitArtwork";
import "./TroopRoster.css";

const homeUnits = Object.values(categories).flat();

export function ReportTroopTile({unit, initial, losses, unitNames, alien, owner, as: Element = "div"}) {
  const {t,label,language,locale}=useLanguage();
  const amount=value=>value==null?"—":Number(value).toLocaleString(locale);
  const name=alienUnitLabel(unit,unitNames,language,label);
  const description=[name,owner,t("Initial","Начални")+" "+amount(initial),t("Losses","Загуби")+" "+amount(losses)].filter(Boolean).join(" · ");
  return <Element role={Element==="div"?"group":undefined} className="report-troop-tile" title={description} aria-label={description}>
    <div className="report-troop-art"><ReportUnitImage unit={unit} alien={alien} size={72} fullBleed/></div>
    <div className="troop-tile-counts" aria-hidden="true">
      <strong>{amount(initial)}</strong><strong className="troop-tile-loss">{amount(losses)}</strong>
    </div>
  </Element>;
}

export default function TroopRoster({title, initial, survivors, losses, available, unitNames, alien = false}) {
  const {t, label, language, locale} = useLanguage();
  const home = available != null;
  const units = home ? homeUnits : [...new Set([
    ...Object.keys(initial || {}), ...Object.keys(survivors || {}), ...Object.keys(losses || {}),
  ])].filter(unit => [initial, survivors, losses].some(army => Number(army?.[unit]) > 0));
  const amount = value => value==null?"—":Number(value).toLocaleString(locale);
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
          return home?<li className="troop-tile" key={unit}>
            <UnitArtwork unit={unit} size={44}/><span className="troop-tile-name">{name}</span>
            <strong>{amount(available[unit]??0)}</strong>
          </li>:<ReportTroopTile key={unit} as="li" unit={unit} initial={sent} losses={lost} unitNames={unitNames} alien={alien}/>;
        })}
      </ul>}
  </section>;
}
