import React from "react";
import {useLanguage} from "../language";
import alienBaseArtwork from "../images/alien-base.png";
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
  const amount = (army, unit) => army == null ? "—" : Number(army[unit] ?? 0).toLocaleString(locale);
  return <section className="troop-roster">
    <strong>{title}</strong>
    {!units.length ? <div>{initial == null && survivors == null ? t("Not recorded", "Няма данни") : "0"}</div> :
      <ul className={home ? "troop-tiles troop-tiles-home" : "troop-tiles"}>
        {units.map(unit => <li className="troop-tile" key={unit}>
          {alien || !homeUnits.includes(unit)
            ? <img className="troop-tile-fallback" src={alienBaseArtwork} width={44} height={44} loading="lazy" alt="" />
            : <UnitArtwork unit={unit} size={44} />}
          <span className="troop-tile-name">{alienUnitLabel(unit, unitNames, language, label)}</span>
          {home ? <strong>{amount(available, unit)}</strong> : <dl>
            {initial !== undefined && <div><dt>{t("Initial", "Начални")}</dt><dd>{amount(initial, unit)}</dd></div>}
            {survivors !== undefined && <div><dt>{t("Survivors", "Оцелели")}</dt><dd>{amount(survivors, unit)}</dd></div>}
            {losses !== undefined && <div className="troop-tile-loss"><dt>{t("Losses", "Загуби")}</dt><dd>{amount(losses, unit)}</dd></div>}
          </dl>}
        </li>)}
      </ul>}
  </section>;
}
