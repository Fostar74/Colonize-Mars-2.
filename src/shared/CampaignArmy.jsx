import React,{useState} from "react";
import {useLanguage} from "../language";
import {units,cellsPerRow} from "./formations";
import {ReportTroopTile} from "./TroopRoster";
import UnitArtwork from "./UnitArtwork";
import {categories} from "./unitEconomy";
import {armyPopulation} from "./unitProfiles";
import {adjustUnit,armySize,campaignCargo,proportionalArmy,selectCategory,unitSelectionMax} from "./campaignArmy";
import "./CampaignArmy.css";

const fmt=(value,locale)=>Number(value||0).toLocaleString(locale);

export function CampaignUnits({army,available,onSelect,selectedUnit}) {
  const {t,label,locale}=useLanguage();
  return <div className="campaign-units" aria-label={t("Army units","Военни единици")} tabIndex={0}>
    {units.filter(unit=>available||army[unit]>0).map(unit=>{
      const contents=<><UnitArtwork unit={unit}/>
        <strong>{label(unit)}</strong>
        {available&&<span>{t("Available","Налични")} {fmt(available[unit],locale)}</span>}
        <span>{available?t("Selected","Избрани"):t("Count","Брой")} <b>{fmt(army[unit],locale)}</b></span></>;
      return onSelect?<button key={unit} type="button" className="campaign-unit" aria-pressed={unit===selectedUnit} onClick={()=>onSelect(unit)}>{contents}</button>
        :<article key={unit} className="campaign-unit">{contents}</article>;
    })}
  </div>;
}

export function CampaignFormation({formation,reportLosses}) {
  const {t,label,locale}=useLanguage();
  if(!formation)return <p>{t("Formation was not recorded","Формацията не е записана")}</p>;
  if(!formation.length)return <p>{t("No units selected","Няма избрани войски")}</p>;
  const report=reportLosses!==undefined;
  const groupLosses=group=>reportLosses==null||formation.some(other=>other!==group&&other.unit===group.unit)
    ? null : reportLosses[group.unit]??0;
  // Older attack records can omit columns. Preserve rows and assign only the presentation positions.
  const cells=Array.from({length:4},()=>Array.from({length:cellsPerRow},()=>[]));
  for(const group of formation.filter(group=>Number.isInteger(group.column)))cells[group.row-1]?.[group.column]?.push(group);
  for(const group of formation.filter(group=>!Number.isInteger(group.column))){
    const row=cells[group.row-1];
    if(row)(row.find(cell=>!cell.length)||row.at(-1)).push(group);
  }
  return <div className="campaign-formation-scroll" tabIndex={0} aria-label={t("Formation","Формация")}>
    <div className="campaign-formation-grid">
      {[4,3,2,1].map(row=><React.Fragment key={row}>
        <strong>{t("Row","Ред")} {row}</strong>
        {cells[row-1].map((groups,column)=><div key={column} className={report?"report-formation-cell":undefined}>
          {groups.map((group,index)=>report?<ReportTroopTile key={index} unit={group.unit} initial={group.count} losses={groupLosses(group)}/>:<span key={index}><UnitArtwork unit={group.unit} size={24} inline/>{label(group.unit)} <b>× {fmt(group.count,locale)}</b></span>)}
        </div>)}
      </React.Fragment>)}
    </div>
  </div>;
}

export default function CampaignArmy({available,selected,onChange,limit}) {
  const {t,label,locale}=useLanguage();
  const [slider,setSlider]=useState(null);
  const choose=value=>{
    const army=proportionalArmy(available,value,limit);
    setSlider({army,value});
    onChange(army);
  };
  const population=armyPopulation(selected);
  const capacity=limit.basis==="population"&&limit.max!==null?limit.max-population:null;
  const maximum=Math.min(limit.max??Infinity,armySize(available,limit.basis));
  const percentage=slider?.army===selected?slider.value:maximum?Math.min(100,Math.round(100*armySize(selected,limit.basis)/maximum)):0;
  const categoryLabels={
    Ground:["Ground","Наземни"], Ranged:["Ranged","Далекобойни"], Mobile:["Mobile","Мобилни"],
    "Heavy Systems":["Heavy machines","Тежки машини"], Elite:["Elite","Елитни"],
  };
  return <section className="campaign-selector">
    <div className="campaign-stats" aria-live="polite">
      <span>{t("Available home army population","Налична популация на армията в базата")} <strong>{fmt(armyPopulation(available),locale)}</strong></span>
      <span>{t("Selected population","Избрана популация")} <strong>{fmt(population,locale)}{limit.max!==null&&limit.basis==="population"&&" / "+fmt(limit.max,locale)}</strong></span>
      {capacity!==null&&<span>{t("Remaining capacity","Оставащ капацитет")} <strong>{fmt(capacity,locale)}</strong></span>}
      {limit.basis==="troops"&&<span>{t("Troops","Войници")} <strong>{fmt(armySize(selected,"troops"),locale)} / {fmt(limit.max,locale)}</strong></span>}
      <span>{t("Cargo capacity","Товароносимост")} <strong>{fmt(campaignCargo(selected),locale)}</strong></span>
    </div>
    <label className="campaign-slider">{t("Percentage of march maximum","Процент от максимума за похода")} <strong>{percentage}%</strong>
      <input type="range" min="0" max="100" step="1" value={percentage} onChange={event=>choose(Number(event.target.value))} />
    </label>
    <div className="campaign-actions">
      {[[25,"¼"],[50,"½"],[75,"¾"],[100,t("MAX","МАКС")],[0,t("CLEAR","ИЗЧИСТИ")]].map(([value,text])=><button key={value} type="button" onClick={()=>choose(value)}>{text}</button>)}
    </div>
    <div className="campaign-actions" role="group" aria-label={t("Select all by category","Избери всички по категория")}>
      {Object.entries(categories).map(([category,members])=><button key={category} type="button"
        onClick={()=>onChange(selectCategory(selected,available,members,limit))}>{t(...categoryLabels[category])}</button>)}
    </div>
    <div className="campaign-units" aria-label={t("Army units","Военни единици")} tabIndex={0}>
      {units.map(unit=>{
        const name=label(unit);
        const max=unitSelectionMax(selected,available,unit,limit);
        const change=event=>onChange(adjustUnit(selected,available,unit,event.target.value,limit));
        return <article key={unit} className="campaign-unit">
          <UnitArtwork unit={unit}/>
          <strong>{name}</strong>
          <span>{t("Available","Налични")} {fmt(available[unit],locale)}</span>
          <input type="range" aria-label={name+" · "+t("Quantity slider","Плъзгач за количество")}
            min="0" max={max} step="1" value={selected[unit]||0} disabled={!max} onChange={change}/>
          <input type="number" aria-label={name+" · "+t("Selected quantity","Избрано количество")}
            min="0" max={max} step="1" value={selected[unit]||0} disabled={!max} onChange={change}/>
        </article>;
      })}
    </div>
  </section>;
}
