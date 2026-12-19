import {ReportUnitImage,DefenseNetwork} from "./CombatReportArtwork";
import {ReportTroopTile} from "./TroopRoster";
import {alienUnitLabel} from "./alienDisplay";
import React, {useState} from "react";
import {useLanguage} from "../language";
import {battleEventText} from "./localizedMessages";
import "./BattleKnights.css";

const protocolNames = {
  rangedAttack:"Precision Targeting", allHealth:"Nano Armor Systems",
  infantryAttack:"Combat Augmentation", infantryHealth:"Combat Augmentation",
  desertion:"Neural Command", dodge:"Probability Matrix", revive:"Nano Regeneration",
  mobileAttack:"Assault Mobility", artilleryAttack:"Siege Engineering",
};

export default function BattleReplay({result}) {
  const {t,label,locale,language} = useLanguage();
  const [selected,setSelected] = useState(0);
  const [analyse,setAnalyse] = useState(false);
  const round = result.report?.[selected];
  if (!round) return <p>{t("Round replay was not recorded for this battle.","За тази битка няма запис по рундове.")}</p>;
  const sideName = side => side===0?t("Attackers","Нападатели"):t("Defenders","Защитници");
  const coordinate = group => group?.column==null
    ? t("Row","Ред")+" "+(group?.row??"—")
    : t("Row","Ред")+" "+group.row+" · "+t("Cell","Клетка")+" "+(group.column+1);
  const count = number => Number(number).toLocaleString(locale);
  const unitLabel = (side,unit) => alienUnitLabel(unit,side===1?result.alienDefense?.unitNames:null,language,label);
  const ownerName = id => result.owners?.find(owner=>owner.armies.some(army=>army.contingentId===id))?.name
    ?? result.defendingArmies?.find(army=>army.contingentId===id)?.name;
  const groupCell = (side,group) => <ReportTroopTile key={group.id} unit={group.unit} initial={group.count}
    losses={round.losses?.[side]?round.losses[side][group.id]??0:null}
    alien={side===1&&!!result.alienDefense} unitNames={side===1?result.alienDefense?.unitNames:undefined}
    owner={side===1?(group.owners?.map(({contingentId,count:troops})=>
      (ownerName(contingentId)||(contingentId==null?sideName(1):String(contingentId)))+" · "+count(troops)
    ).join(" / ")??ownerName(group.contingentId)):undefined}/>;
  const formation = side => {
    if(!round.start?.[side])return <p>{sideName(side)} · {t("Formation not recorded","Няма записана формация")}</p>;
    const groups = round.start[side].filter(group=>group.count>0);
    const rows = side===0?[4,3,2,1]:[1,2,3,4];
    const unpositioned = groups.filter(group=>group.column==null);
    return <section className={side===0?"combat-round-attacker":"combat-round-defender"}>
      <h4>{sideName(side)}</h4>
      <div className="battle-replay-scroll">
        <div className="battle-replay-grid">
          {rows.map(row=>Array.from({length:7},(_,column)=><div className="battle-replay-cell report-formation-cell" key={row+":"+column} aria-label={coordinate({row,column})}>
            {groups.filter(group=>group.row===row&&group.column===column).map(group=>groupCell(side,group))}
          </div>))}
        </div>
      </div>
      {unpositioned.length>0&&<details><summary>{t("Stacks without recorded columns","Групи без записана колона")}</summary>
        {unpositioned.map(group=><div key={group.id}>{coordinate(group)} {groupCell(side,group)}</div>)}
      </details>}
    </section>;
  };
  const recoveries = (round.events||[]).filter(event=>event.restored>0);
  return <section className="battle-replay">
    <nav className="combat-round-nav" aria-label={t("Rounds","Рундове")}>
      {result.report.map((entry,index)=><button type="button" aria-pressed={index===selected} key={entry.round}
        onClick={()=>{setSelected(index);setAnalyse(false);}}>{entry.round}</button>)}
    </nav>
    <h3>{t("Round","Рунд")} {round.round}</h3>
    <h4>{t("Effective protocols at round start","Ефективни протоколи в началото на рунда")}</h4>
    {round.protocols?.map((army,side)=><div key={side}><strong>{sideName(side)}</strong>
      {army.map(({contingentId,values})=><p key={contingentId??"main"}>
        {side===1&&(ownerName(contingentId)||(contingentId!=null&&t("Reinforcement","Подкрепление")+" #"+contingentId))}
        {[...new Set(Object.entries(values).map(([key,value])=>label(protocolNames[key])+" "+count(value)+"%"))].join(" · ")||"—"}
      </p>)}
    </div>)}
    {formation(0)}
    <DefenseNetwork grid={round.grid}/>
    {formation(1)}
    <div className="battle-knights">
      {[0,1].map(side=><section key={side}>
        <h4>{sideName(side)}</h4>
        {[[t("Restored","Възстановени"),recoveries.filter(event=>event.sourceSide===side).map(event=>[event.unit,event.restored])],
          [t("Deserters","Дезертирали"),(round.events||[]).filter(event=>event.deserted>0&&event.side===(side===0?"attacker":"defender")).map(event=>[event.unit,event.deserted])],
          [t("Survivors at round end","Оцелели в края на рунда"),round.end?.[side]?.flatMap((count,index)=>count>0&&round.start?.[side]?.[index]?.unit?[[round.start[side][index].unit,count]]:[])]
        ].map(([title,entries])=><div key={title}><strong>{title}</strong>
          <div className="combat-tiles">{entries?.length?entries.map(([unit,n],index)=><div key={index} title={unitLabel(side,unit)}>
            <ReportUnitImage unit={unit} size={32}/><span aria-label={unitLabel(side,unit)}>{count(n)}</span>
          </div>):entries?"0":t("Not recorded","Няма данни")}</div>
        </div>)}
      </section>)}
    </div>
    <button type="button" aria-expanded={analyse} onClick={()=>setAnalyse(!analyse)}>{analyse?t("Hide round analysis","Скрий анализа на рунда"):t("Show round analysis","Покажи анализа на рунда")}</button>
    {analyse&&<ol>{(round.events||[]).filter(event=>!["grid-no-target","no-target"].includes(event.kind)).map((event,index)=><li key={index}>
      {event.kind==="grid-attack"
        ? <>{sideName(0)} · {coordinate(round.start?.[0]?.[event.sourceGroup])} · {count(event.units)} {unitLabel(event.sourceSide,event.unit)}
          {" → "}{label("Defense Grid")} · {t("Damage","Щети")} {count(event.appliedDamage)}
          {event.destroyed&&" · "+t("Destroyed","Разрушена")}</>
        : event.kind==="grid-shot"
        ? <>{label("Defense Grid")} #{event.turret} · {count(event.baseDamage)} {t("base damage","базови щети")}
          {" → "}{coordinate(round.start?.[0]?.[event.targetGroup])} · {battleEventText(event,label,t,unitLabel,locale)}</>
        : event.sourceGroup!=null&&event.targetGroup!=null
        ? <>{sideName(event.sourceSide)} · {coordinate(round.start?.[event.sourceSide]?.[event.sourceGroup])} · {count(event.units)} {unitLabel(event.sourceSide,event.unit)}
          {" → "}{sideName(event.targetSide)} · {coordinate(round.start?.[event.targetSide]?.[event.targetGroup])} · {unitLabel(event.targetSide,event.target)}
          {" · "}{t("Damage","Щети")} {count(event.effectiveDamage??event.appliedDamage)} · {t("Target losses","Загуби на целта")} {count(event.targetLoss??event.phaseTargetLoss)}
          {event.dodged&&" · "+t("Evaded","Избегнат удар")+" "+event.evadedPercent+"%"}
          {event.segments>1&&" · "+t("Subgroup","Подгрупа")+" "+event.segment+"/"+event.segments}
          {event.eligibleTargets>1&&" · "+t("Random target","Случайна цел")+" "+(event.targetIndex+1)+"/"+event.eligibleTargets}</>
        : battleEventText(event,label,t,unitLabel,locale)}
    </li>)}</ol>}
  </section>;
}
