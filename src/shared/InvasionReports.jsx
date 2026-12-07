import VisualCombatReport from "./VisualCombatReport";
import ReportLocation from "./ReportLocation";
import TroopRoster from "./TroopRoster";
import ReportShare from "./ReportShare";
import React,{useEffect,useState} from "react";
import {useLanguage} from "../language";
import {CampaignFormation} from "./CampaignArmy.jsx";
import BattleReplay from "./BattleReplay";
import BattleKnights from "./BattleKnights";
import DesertionReport from "./DesertionReport";
import {protocolLabels} from "./cyberKnightEquipment";
import {battleEventText} from "./localizedMessages";

const total=army=>Object.values(army||{}).reduce((sum,count)=>sum+count,0);

export function InvasionWaveReport({result}) {
  const {t,label,locale,language}=useLanguage();
  const number=value=>Number(value).toLocaleString(locale,{maximumFractionDigits:2});
  if(result.cancelled)return <p>{t("Attack cancelled","Атаката е отменена")}</p>;
  if(!result.owners)return <>
    {result.alienCasualties!=null&&<p>{number(result.alienCasualties)} {t("aliens eliminated","елиминирани извънземни")}</p>}
    {result.troopsWounded!=null&&<p>{t("Troops transferred to the hospital","Войници, изпратени в болницата")} · {number(result.troopsWounded)}</p>}
    {result.knights&&<BattleKnights knights={result.knights} />}
    <BattleReplay result={result} />
    {!result.traceVersion&&result.report?.map(round=><details key={round.round}><summary>{t("Round","Рунд")} {round.round}</summary>
      {round.events?.map((event,index)=><p key={index}>{battleEventText(event,label,t,undefined,locale)}</p>)}
    </details>)}
  </>;
  return <>
    <p>{t("Defended base","Защитавана база")} · {result.base?.name} <ReportLocation coordinates={result.base}/></p>
    <p>{result.victory?t("Victory","Победа"):t("Defeat","Поражение")} · {t("Defeats","Поражения")}: {result.defeats}/2</p>
    {result.level!=null&&<p>{t("Attacking alien base level","Ниво на атакуващата извънземна база")} · {result.level}</p>}
    {result.attackingArmy&&<TroopRoster title={t("Attacking army","Нападаща армия")} initial={result.attackingArmy} survivors={result.survivors} alien />}
    <p>{t("Attacking aliens","Нападащи извънземни")} · {number(result.enemyUnits)} · {t("Eliminated aliens","Елиминирани извънземни")} · {number(result.alienCasualties)}</p>
    <div style={{overflowX:"auto"}}><table>
      <thead><tr>{[[ "Player","Играч"],["Effective damage","Ефективни щети"],["Kill credit","Отчетени елиминации"],["Points","Точки"],["Casualties","Загуби"]]
        .map(pair=><th key={pair[0]} scope="col">{t(...pair)}</th>)}</tr></thead>
      <tbody>{result.owners.map(owner=><tr key={owner.userId}>
        <th scope="row">{owner.name}</th><td>{number(owner.effectiveDamage)}</td><td>{number(owner.points)}</td>
        <td>{number(owner.points)}</td><td>{number(owner.armies.reduce((sum,army)=>sum+total(army.wounded)+total(army.regenerated),0))}</td>
      </tr>)}</tbody>
    </table></div>
    <p>{t("Each eliminated alien is one point. Kill credit is shared by effective damage, after regeneration and overkill are accounted for.","Всеки елиминиран извънземен носи една точка. Елиминациите се разпределят по ефективните щети след отчитане на възстановяването и излишните щети.")}</p>
    <DefenseGridSummary result={result}/>
    <p>{t("Alliance points earned","Получени точки за алианса")} · {number(result.alliancePoints)}</p>
    <p>{t("Troops transferred to the hospital","Войници, изпратени в болницата")} · {number(result.troopsWounded)}</p>
    {result.owners.map(owner=><details key={owner.userId}>
      <summary>{owner.name} · {t("Troops, protocols and equipment","Войски, протоколи и екипировка")}</summary>
      {owner.armies.map((army,index)=><section key={index}>
        <h4>{army.contingentId==null?t("Home army","Домашна армия"):t("Reinforcements","Подкрепления")}</h4>
        <TroopRoster title={t("Defending troops","Защитаващи войски")} initial={army.initial??null} survivors={army.survivors??null} />
        {army.effectiveDamage!=null&&<p>{t("Effective damage","Ефективни щети")} · {number(army.effectiveDamage)} · {t("Points","Точки")} {number(army.points)}</p>}
        <details><summary>{t("Formation","Формация")}</summary><CampaignFormation formation={army.formation} reportLosses={army.initial&&army.survivors
          ? Object.fromEntries(Object.entries(army.initial).map(([unit,count])=>[unit,Math.max(0,count-(army.survivors[unit]??0))]))
          : null}/></details>
        <p>{t("Hospital casualties","Ранени, изпратени в болницата")} · {army.wounded==null?"—":number(total(army.wounded))}</p>
        <p>{t("Regenerated","Възстановени в боя")} · {army.regenerated==null?"—":number(total(army.regenerated))}</p>
      </section>)}
      <p>{t("Protocol levels","Нива на протоколите")} · {Object.entries(owner.protocolTiers||{})
        .filter(([,tier])=>tier>0).map(([key,tier])=>(protocolLabels[key]?.[language==="bg"?1:0]||label(key))+" "+tier).join(" · ")||"0"}</p>
      {owner.bonuses&&<details><summary>{t("Applied military and alliance bonuses","Приложени военни и алиансни бонуси")}</summary>
        <p>{t("Alliance-wide attack and health bonuses","Алиансни бонуси към атака и живот")} · {number(owner.bonuses.allAttack||0)}% / {number(owner.bonuses.allHealth||0)}%</p>
        {Object.entries(owner.bonuses.unitUpgrades||{}).filter(([,levels])=>levels.attack||levels.defense).map(([unit,levels])=><p key={unit}>{label(unit)} · {t("Attack level","Ниво атака")} {levels.attack||0} · {t("Defense level","Ниво защита")} {levels.defense||0}</p>)}
        {Object.entries(owner.bonuses.unitResearch||{}).filter(([,values])=>values.attack||values.health).map(([unit,values])=><p key={unit}>{label(unit)} · {t("Research attack / health","Атака / живот от изследвания")} +{number(values.attack||0)}% / +{number(values.health||0)}%</p>)}
      </details>}
      <BattleKnights knights={{defender:owner.knight}} />
    </details>)}
    <DesertionReport report={result.report} recorded={!!result.traceVersion} />
    <BattleReplay result={result} />
  </>;
}

function DefenseGridSummary({result}) {
  const {t,label,locale}=useLanguage();
  const number=value=>Number(value).toLocaleString(locale,{maximumFractionDigits:2});
  const rounds=result.report?.filter(round=>round.grid)||[];
  const shots=rounds.flatMap(round=>round.events.filter(action=>action.kind==="grid-shot"));
  const grid=result.defenseGrid|| (rounds.length?{
    level:rounds[0].grid.level,initialHealth:rounds[0].grid.startHealth,finalHealth:rounds.at(-1).grid.endHealth,
    shots:shots.length,effectiveDamage:shots.every(shot=>shot.effectiveDamage!=null)?shots.reduce((sum,shot)=>sum+shot.effectiveDamage,0):null,
    directKills:shots.reduce((sum,shot)=>sum+(shot.targetLoss??shot.kills??0),0),
  }:null);
  if(!(Number(grid?.initialHealth??grid?.level)>0))return null;
  return <section>
    <h4>{label("Defense Grid")} · {t("Level","Ниво")} {grid.level}</h4>
    <p>{t("Starting health","Начален живот")} {number(grid.initialHealth)} · {t("Remaining health","Оставащ живот")} {number(grid.finalHealth)}
    {" · "}{t("Damage received","Получени щети")} {number(grid.initialHealth-grid.finalHealth)}{grid.finalHealth===0&&" · "+t("Destroyed","Разрушена")}</p>
    <p>{t("Turret shots","Изстрели на кулите")} {number(grid.shots)} · {t("Effective damage","Ефективни щети")} {grid.effectiveDamage==null?"—":number(grid.effectiveDamage)}
    {" · "}{t("Direct turret casualties","Преки загуби от кулите")} {number(grid.directKills)}</p>
    <p>{t("Points credited to the turrets","Точки, отчетени за кулите")} · {grid.points==null?t("Unavailable","Няма данни"):number(grid.points)}</p>
    <p>{t("Turret kill credit is included in the defending player's points.","Елиминациите от кулите се отчитат към точките на защитаващия се играч.")}</p>
  </section>;
}

export default function InvasionReports({api,userId,inline=false,unreadOnly=false,isUnread,unreadControl,onNavigate}) {
  const {t,locale}=useLanguage();
  const [reports,setReports]=useState([]);
  const [next,setNext]=useState(null);
  const [currentPage,setCurrentPage]=useState(1);
  const [state,setState]=useState("idle");
  const [opened,setOpened]=useState({});
  async function load(before) {
    setState("loading");
    try {
      const params=new URLSearchParams();
      if(inline&&!unreadOnly)params.set("inbox","1");
      if(before)params.set("before",before);
      if(unreadOnly)params.set("unread","1");
      const url=api+"/events/invasion-reports/"+encodeURIComponent(userId)+(params.size?"?"+params:"");
      const response=await fetch(url,{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
      if(!response.ok)throw Error();
      const page=await response.json();
      setReports(previous=>before?[...previous,...page.reports]:page.reports);
      setNext(page.nextBefore);
      setCurrentPage(previous=>before?previous+1:1);
      setState("ready");
    } catch {
      setState("error");
    }
  }
  useEffect(()=>{
    if(inline&&state==="idle")void load();
  });
  const visible=unreadOnly?reports.filter(report=>isUnread?.(report.id)):reports;
  const pageCount=Math.max(1,Math.ceil(visible.length/5));
  const page=Math.min(currentPage,pageCount);
  const content=<>
    {visible.length>5||next?<nav aria-label={t("Report pages","Страници с доклади")}>
      <button type="button" disabled={page===1||state==="loading"} onClick={()=>setCurrentPage(page-1)}>{t("Previous","Предишна")}</button>
      {" "}<span aria-live="polite">{page}{next?"":" / "+pageCount}</span>{" "}
      <button type="button" disabled={state==="loading"||(page===pageCount&&!next)} onClick={()=>page<pageCount?setCurrentPage(page+1):load(next)}>{t("Next","Следваща")}</button>
    </nav>:null}

    {state==="error"&&<p role="alert">{t("Reports unavailable","Докладите са недостъпни")}</p>}
    {state==="ready"&&!visible.length&&!next&&<p>{unreadOnly?t("No unread reports.","Няма непрочетени доклади."):t("No reports yet","Все още няма доклади")}</p>}
    {visible.slice((page-1)*5,page*5).map(({id,result,resolvedAt,level})=>inline&&!unreadOnly
      ? <VisualCombatReport key={id} battle={{at:resolvedAt,units:result.attackingArmy,result,defenseVictory:true,
          attacker:{kind:"alien",name:t("Alien Invasion — Wave","Извънземно нашествие — вълна")+" "+(result.wave??level)},
          defender:{name:result.base?.name,coordinates:result.base}}}
          onNavigate={onNavigate} forward={<ReportShare api={api} userId={userId} type="invasion" id={id} forward/>}>
          <InvasionWaveReport result={result}/>
        </VisualCombatReport>
      : <div key={id}>{unreadControl?.(id)}<details onToggle={event=>{
      const open=event.currentTarget.open;
      setOpened(previous=>({...previous,[id]:open}));
    }}>
      <summary>{t("Alien Invasion — Wave","Извънземно нашествие — вълна")} {result.wave??level}
        {result.base?.name&&" · "+result.base.name} · <ReportLocation coordinates={result.base} onNavigate={onNavigate}/> · {new Date(resolvedAt).toLocaleString(locale)}</summary>
      {opened[id]&&<><InvasionWaveReport result={result} /><ReportShare api={api} userId={userId} type="invasion" id={id}/></>}
    </details></div>)}
    {state==="loading"?<p>{t("Loading…","Зареждане…")}</p>:<>
      <button type="button" onClick={()=>load()}>{t("Refresh reports","Обнови докладите")}</button>
    </>}
  </>;
  return inline?<section>{content}</section>:<details onToggle={event=>{if(event.currentTarget.open&&state==="idle")load();}}>
    <summary>{t("Invasion battle reports","Бойни доклади от нашествието")}</summary>{content}
  </details>;
}
