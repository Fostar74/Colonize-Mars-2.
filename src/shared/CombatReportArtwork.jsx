import React from "react";
import {useLanguage} from "../language";
import {profileFor} from "./unitProfiles";
import UnitArtwork from "./UnitArtwork";
import alienArtwork from "../images/alien-base.png";

const defenseArtwork=(process.env.PUBLIC_URL||"")+"/earth-base/defense.webp";

export function ReportUnitImage({unit,alien,size=42}) {
  return alien||!profileFor(unit)?<img className="combat-fallback-art" src={alienArtwork} width={size} height={size} alt="" loading="lazy"/>
    :<UnitArtwork unit={unit} size={size}/>;
}

export function DefenseNetwork({grid}) {
  const {t,label,locale}=useLanguage();
  return <div className="combat-defense-network">
    <img src={defenseArtwork} alt="" />
    <strong>{label("Defense Grid")} · {grid?.level!=null?t("Level","Ниво")+" "+grid.level:t("No level recorded","Няма записано ниво")}</strong>
    {grid?.startHealth!=null&&<span>{t("Health","Живот")} {Number(grid.startHealth).toLocaleString(locale)} → {Number(grid.endHealth).toLocaleString(locale)}
      {grid.endHealth===0&&" · "+t("Destroyed","Разрушена")}</span>}
  </div>;
}

