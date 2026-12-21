import React, { useEffect, useState } from "react";
import { useLanguage } from "../language";
import research from "../shared/allianceResearch";
import gold from "../images/gold.png";
import iron from "../images/iron.png";
import water from "../images/water.png";
import solar from "../images/solar.png";
import "./AllianceResearch.css";

const icons = { Gold: gold, Iron: iron, Water: water, Solar: solar };
const tabs = [["attack", "Attack", "Атака"], ["health", "Health", "Живот"], ["development", "Development", "Развитие"]];

export default function AllianceResearch({ economy, role, busy, start }) {
  const {locale, t, label } = useLanguage();
  const [branch, setBranch] = useState("attack");
  const bonuses = economy?.bonuses || {};
  const jobs=economy?.researchJobs||{};
  const job=jobs[branch];
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const canStart = ["Leader", "Co-Leader"].includes(role);
  const rows = branch === "development"
    ? [research.development.slice(0,1),research.development.slice(1,4),research.development.slice(4,7),research.development.slice(7)]
    : research.combatRows.map(names => names.map(unit => ({ unit, kind: research.combatKey(branch, unit) })));

  function title(entry) {
    return entry.unit ? label(entry.unit) : t(entry.en,entry.bg,entry.ru);
  }

  function jobTitle(kind){
    const unit=kind.split(":")[1];
    return unit?label(unit):title(research.catalog[kind]);
  }

  function remaining(endsAt){
    const seconds=Math.max(0,Math.ceil((endsAt-clock)/1000));
    return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
      .map(value=>String(value).padStart(2,"0")).join(":");
  }

  return <section className="alliance-research">
    <h3>{t("Alliance Research", "Изследвания на алианса")}</h3>
    <p>{t("Three independent research branches: Attack, Health and Development. One research can run in each branch at the same time.", "Три отделни клона: Атака, Живот и Развитие. Във всеки клон може да върви по едно изследване едновременно.")}</p>
    <div className="alliance-research-tabs">
      {tabs.map(([key, en, bg]) => <button key={key} type="button" aria-pressed={key === branch} onClick={() => setBranch(key)}>{t(en,bg)} · {jobs[key]?remaining(jobs[key].endsAt):t("Available","Свободен","Свободно")}</button>)}
    </div>
    <p>{t("Treasury", "Хазна")} · {Object.keys(icons).map(resource => <span key={resource} className="alliance-research-cost">
      <img src={icons[resource]} alt={label(resource)} /> {economy?.treasury?.[resource] || 0}
    </span>)}</p>
    {job && <p role="status">{t("Research in progress until", "Изследване до")} {new Date(job.endsAt).toLocaleString(locale)} · {jobTitle(job.kind)} · {t("Level", "Ниво")} {job.level}</p>}
    <div className="alliance-research-tree" data-branch={branch}>
      {rows.map((entries, index) => <div className="alliance-research-row" key={entries[0].kind}>
        {entries.map((entry, column) => {
          const { kind } = entry;
          const item = research.catalog[kind];
          const level = bonuses[kind] || 0;
          const complete = level >= research.maxLevel;
          const locked = item.parent && (bonuses[item.parent] || 0) < research.prerequisiteLevel;
          const {cost,durationMs}=research.nextResearch(item,level);
          const affordable=Object.entries(cost).every(([resource,amount])=>(economy?.treasury?.[resource]||0)>=amount);
          const parent = rows[index - 1]?.find(candidate => candidate.kind === item.parent);
          const previous = rows[index - 1];
          const offset = parent ? previous.indexOf(parent) - (previous.length - 1) / 2 - column + (entries.length - 1) / 2 : 0;
          const angle = Math.atan(offset * 11.75 / 2);
          return <article className="alliance-research-node" key={kind} style={parent ? { "--parent-angle": `${-angle}rad`, "--parent-offset": -offset } : undefined}>
            <h4><span aria-hidden="true">{branch === "attack" ? "⚔" : branch === "health" ? "🛡" : "⚙"} </span>{title(entry)}</h4>
            {entry.unit ? ["attack", "health"].map(stat => {
              const statLevel = bonuses[research.combatKey(stat, entry.unit)] || 0;
              return <p key={stat}>{stat === "attack" ? t("Attack", "Атака") : t("Health", "Живот")} +{statLevel * research.bonusPerLevel}% · {statLevel}/{research.maxLevel}</p>;
            }) : kind==="expansion" ? <p>{t("Capacity","Капацитет")} {research.allianceCapacity(bonuses)}/20 · {t("Level","Ниво")} {level}/{research.maxLevel}{!complete&&" · "+t("+1 member at next level","+1 член при следващото ниво")}</p> : <p>{item.reduction?"−":"+"}{research.effect(kind,level)}% · {t("Level", "Ниво")} {level}/{research.maxLevel}</p>}
            {kind==="growth2"&&<p>{t("Adds to Resource Production","Добавя се към „Добив на ресурси“","Суммируется с добычей ресурсов")}</p>}
            {kind==="transport"&&<p>{t("Trade per transaction and per day","Търговия на сделка и на ден","Торговля за сделку и за день")}</p>}
            {locked && parent && <p>🔒 {title(parent)} · {t("Level", "Ниво")} {research.prerequisiteLevel}</p>}
            {!complete && <div className="alliance-research-prices">{Object.entries(cost).map(([resource,amount])=><span
              className="alliance-research-cost" key={resource} data-affordable={(economy?.treasury?.[resource]||0)>=amount}>
              <img src={icons[resource]} alt={label(resource)}/> {amount.toLocaleString(locale)}
            </span>)}<p>{durationMs/3600000} {t("h","ч.")}</p></div>}
            {!complete && canStart && <button type="button" disabled={busy || !!job || !!locked || !affordable} onClick={() => start(kind)}>{t("Research", "Изследвай")}</button>}
          </article>;
        })}
      </div>)}
    </div>
  </section>;
}
