import React from "react";
import {useLanguage} from "../language";
import {profileFor} from "./unitProfiles";
import UnitArtwork from "./UnitArtwork";
import alienArtwork from "../images/alien-base.png";

const defenseArtwork=(process.env.PUBLIC_URL||"")+"/earth-base/defense.webp";

export function ReportUnitImage({unit,alien,size=42,fullBleed=false}) {
  return alien||!profileFor(unit)?<img className={fullBleed?"report-unit-art":"combat-fallback-art"} src={alienArtwork} width={size} height={size} alt="" loading="lazy"/>
    :<UnitArtwork unit={unit} size={size} className={fullBleed?"report-unit-art":undefined}/>;
}

export function DefenseNetwork({grid}) {
  const {t,label,locale}=useLanguage();
  const startHealth=grid?.startHealth??grid?.initialHealth;
  const endHealth=grid?.endHealth??grid?.finalHealth;
  if(!(Number(startHealth??grid?.level)>0))return null;
  return <div className="combat-defense-network">
    <img src={defenseArtwork} alt="" />
    <strong>{label("Defense Grid")} · {grid?.level!=null?t("Level","Ниво")+" "+grid.level:t("No level recorded","Няма записано ниво")}</strong>
    {startHealth!=null&&endHealth!=null&&<span>{t("Health","Живот")} {Number(startHealth).toLocaleString(locale)} → {Number(endHealth).toLocaleString(locale)}
      {endHealth===0&&" · "+t("Destroyed","Разрушена")}</span>}
  </div>;
}

