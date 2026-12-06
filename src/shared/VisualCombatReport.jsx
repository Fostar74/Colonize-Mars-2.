import React,{useState} from "react";
import {useLanguage} from "../language";
import {armyPopulation,legacyCombatProfileVersion,profileFor} from "./unitProfiles";
import {alienUnitLabel} from "./alienDisplay";
import {ReportUnitImage,DefenseNetwork} from "./CombatReportArtwork";
import PlayerAvatar from "./PlayerAvatar";
import BattleReplay from "./BattleReplay";
import BattleKnights from "./BattleKnights";
import BattleReportHeader from "./BattleReportHeader";
import DesertionReport from "./DesertionReport";
import gold from "../images/gold.png";
import iron from "../images/iron.png";
import water from "../images/water.png";
import solar from "../images/solar.png";
import "./VisualCombatReport.css";

const resources={Gold:gold,Iron:iron,Water:water,Solar:solar};
const aggregate=groups=>groups?.reduce((army,group)=>{
  army[group.unit]=(army[group.unit]||0)+group.count;
  return army;
},{});

export function ReportTime({at}) {
  const {t}=useLanguage();
  return Number.isFinite(at)?<time dateTime={new Date(at).toISOString()}>{new Date(at).toISOString().slice(0,19).replace("T"," ")} UTC</time>
    :<span>{t("Time unavailable","Няма записан час")}</span>;
}

export function ReportLoot({loot,multiplier=1}) {
  const {label,locale,t}=useLanguage();
  return <div className="combat-loot" aria-label={t("Loot","Плячка")}>
    {Object.entries(resources).map(([key,src])=><span key={key} title={label(key)}>
      <img src={src} alt={label(key)} width={22} height={22}/><strong>{loot?(Number(loot[key]??0)*multiplier).toLocaleString(locale):"—"}</strong>
    </span>)}
  </div>;
}

function reportLosses(rounds,side) {
  if(!rounds.length||!rounds.every(round=>round.start?.[side]&&round.losses?.[side])){
    return null;
  }
  const losses={};
  for(const round of rounds){
    for(const group of round.start[side])losses[group.unit]=(losses[group.unit]||0)+(round.losses[side][group.id]||0);
    for(const event of round.events||[])if(event.sourceSide===side&&event.restored>0)losses[event.unit]=(losses[event.unit]||0)-event.restored;
  }
  return losses;
}

export default function VisualCombatReport({battle,forward,children}) {
  const {t,label,language,locale}=useLanguage();
  const [open,setOpen]=useState(false);
  const [full,setFull]=useState(false);
  const result=battle.result||{};
  const profileVersion=result.combatProfileVersion??legacyCombatProfileVersion;
  const population=army=>army&&Object.keys(army).every(profileFor)?armyPopulation(army,profileVersion):null;
  const replay=result.replay||result;
  const rounds=replay.report||[];
  const first=rounds[0];
  const people=["attacker","defender"].map(side=>({...battle[side],...result.participants?.[side]}));
  const sideName=side=>side===0?t("Attacker","Нападател"):t("Defender","Защитник");
  const name=side=>people[side].name||sideName(side);
  const coordinate=person=>person.coordinates?.x!=null&&person.coordinates?.y!=null?person.coordinates.x+":"+person.coordinates.y:"—";
  const number=value=>value==null?"—":Number(value).toLocaleString(locale);
  const winner=result.cancelled||result.recalled||result.shielded||result.reversal?t("No battle","Без битка"):
    typeof result.victory!=="boolean"?t("Outcome unavailable","Няма записан резултат"):
      (battle.defenseVictory?!result.victory:result.victory)?t("Attacker victory","Победа на нападателя"):t("Defense held","Защитата устоя");
  const loot=result.loot??(result.traceVersion||replay.traceVersion?{}:null);
  const isAlien=side=>people[side].kind==="alien"||(side===1&&!!result.alienDefense);
  const avatar=side=>{
    const {avatarId,kind,commanderId}=people[side];
    return <PlayerAvatar player={{avatarId,npc:kind==="orange",commanderId,emperor:commanderId===10}} size={32}/>;
  };
  const initial=[aggregate(first?.start?.[0])??battle.units??null,aggregate(first?.start?.[1])??result.defenderInitial??null];
  const defenders=result.defendingArmies??result.owners?.flatMap(owner=>owner.armies);
  const survivingDefenders=defenders?.length
    ? defenders.every(army=>army.survivors)
      ? aggregate(defenders.flatMap(army=>Object.entries(army.survivors).map(([unit,count])=>({unit,count}))))
      : null
    : result.defenderSurvivors;
  const survivors=[result.survivors,survivingDefenders];
  const losses=[0,1].map(side=>reportLosses(rounds,side));
  const identity=side=><div className="combat-identity">
    {avatar(side)}<div><strong>{name(side)}</strong> <span>{people[side].alliance}</span></div>
    <div className="combat-population">
      <span>{t("Initial population","Начална популация")} <b>{number(population(initial[side]))}</b></span>
      <span>{t("Surviving population","Оцеляла популация")} <b>{number(population(survivors[side]))}</b></span>
      <span>{t("Population losses","Загубена популация")} <b>{number(population(losses[side]))}</b></span>
    </div>
  </div>;
  const tiles=side=><div className="combat-tiles" aria-label={sideName(side)}>
    {initial[side]===null?<span>{t("Army not recorded","Няма записана армия")}</span>:
      Object.entries(initial[side]).filter(([,count])=>count>0).map(([unit,count])=>{
        const description=alienUnitLabel(unit,isAlien(side)?result.alienDefense?.unitNames:null,language,label);
        return <div className="combat-tile" key={unit} title={description} aria-label={description}>
          <ReportUnitImage unit={unit} alien={isAlien(side)}/>
          <strong aria-label={t("Initial units","Начални единици")}>{number(count)}</strong>
          <span aria-label={t("Losses","Загуби")}>☠ {number(losses[side]?losses[side][unit]??0:null)}</span>
        </div>;
      })}
  </div>;
  return <article className="visual-combat-report">
    <div className="combat-inbox-time"><ReportTime at={battle.at}/></div>
    <div className="combat-inbox-row">
      {avatar(0)}<span className="combat-attacker">{name(0)} <small>{coordinate(people[0])}</small></span>
      <span aria-hidden="true">→</span><span className="combat-defender">{name(1)} <small>{coordinate(people[1])}</small></span>
      <strong className="combat-outcome">{winner}</strong><ReportLoot loot={loot}/>
      <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)} aria-label={t("Battle report","Боен доклад")}>{open?"▴":"▾"}</button>
    </div>
    {open&&<div className="combat-main">
      {identity(0)}
      {tiles(0)}
      <DefenseNetwork grid={first?.grid||result.defenseGrid}/>
      {tiles(1)}
      {identity(1)}
      <div className="combat-actions">
        <button type="button" aria-expanded={full} onClick={()=>setFull(!full)}>{t("Full report","Пълен доклад")}</button>
        {forward}
      </div>
      {full&&<section className="combat-full">
        <header><strong>{winner}</strong> · <ReportTime at={battle.at}/></header>
        <BattleReportHeader result={{...result,participants:{attacker:people[0],defender:people[1]},report:rounds}} hideWinner lootDisplay={loot==null?null:<ReportLoot loot={loot}/>} stolenDisplay={result.loot?<ReportLoot loot={result.loot} multiplier={-1}/>:null} />
        <BattleKnights knights={result.knights} alienUnitNames={result.alienDefense?.unitNames}/>
        <DesertionReport report={result.report} recorded={!!replay.traceVersion} unitNames={result.alienDefense?.unitNames}/>
        <BattleReplay result={{...replay,alienDefense:result.alienDefense,owners:result.owners,defendingArmies:result.defendingArmies}}/>
        {children&&<details><summary>{t("Additional battle details","Допълнителни данни за битката")}</summary>{children}</details>}
      </section>}
    </div>}
  </article>;
}
