import React,{useState} from "react";
import {useLanguage} from "../language";
import BattleReplay from "./BattleReplay";
import BattleKnights from "./BattleKnights";
import DesertionReport from "./DesertionReport";
import {protocolLabels} from "./cyberKnightEquipment";
import {battleEventText} from "./localizedMessages";

const total=army=>Object.values(army).reduce((sum,count)=>sum+count,0);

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
  const list=army=>Object.entries(army).filter(([,count])=>count>0)
    .map(([unit,count])=>label(unit)+" × "+number(count)).join(", ")||"0";
  return <>
    <p>{t("Defended base","Защитавана база")} · {result.base.name} ({result.base.x}:{result.base.y})</p>
    <p>{result.victory?t("Victory","Победа"):t("Defeat","Поражение")} · {t("Defeats","Поражения")}: {result.defeats}/2</p>
    <p>{t("Attacking aliens","Нападащи извънземни")} · {number(result.enemyUnits)} · {t("Eliminated aliens","Елиминирани извънземни")} · {number(result.alienCasualties)}</p>
    <div style={{overflowX:"auto"}}><table>
      <thead><tr>{[[ "Player","Играч"],["Effective damage","Ефективни щети"],["Kill credit","Отчетени елиминации"],["Points","Точки"],["Casualties","Загуби"]]
        .map(pair=><th key={pair[0]} scope="col">{t(...pair)}</th>)}</tr></thead>
      <tbody>{result.owners.map(owner=><tr key={owner.userId}>
        <th scope="row">{owner.name}</th><td>{number(owner.effectiveDamage)}</td><td>{number(owner.points)}</td>
        <td>{number(owner.points)}</td><td>{number(owner.armies.reduce((sum,army)=>sum+total(army.wounded)+total(army.regenerated),0))}</td>
      </tr>)}</tbody>
    </table></div>
    <p>{t("Alliance points earned","Получени точки за алианса")} · {number(result.alliancePoints)}</p>
    <p>{t("Troops transferred to the hospital","Войници, изпратени в болницата")} · {number(result.troopsWounded)}</p>
    {result.owners.map(owner=><details key={owner.userId}>
      <summary>{owner.name} · {t("Troops, protocols and equipment","Войски, протоколи и екипировка")}</summary>
      {owner.armies.map((army,index)=><section key={index}>
        <h4>{army.contingentId==null?t("Home army","Домашна армия"):t("Reinforcements","Подкрепления")}</h4>
        <p>{t("Initial army","Начална армия")} · {list(army.initial)}</p>
        <p>{t("Hospital casualties","Ранени, изпратени в болницата")} · {list(army.wounded)}</p>
        <p>{t("Regenerated","Възстановени в боя")} · {list(army.regenerated)}</p>
        <p>{t("Survivors","Оцелели")} · {list(army.survivors)}</p>
      </section>)}
      <p>{t("Protocol levels","Нива на протоколите")} · {Object.entries(owner.protocolTiers||{})
        .filter(([,tier])=>tier>0).map(([key,tier])=>(protocolLabels[key]?.[language==="bg"?1:0]||label(key))+" "+tier).join(" · ")||"0"}</p>
      <BattleKnights knights={{defender:owner.knight}} />
    </details>)}
    <DesertionReport report={result.report} recorded={!!result.traceVersion} />
    <BattleReplay result={result} />
  </>;
}

export default function InvasionReports({api,userId}) {
  const {t,locale}=useLanguage();
  const [reports,setReports]=useState([]);
  const [next,setNext]=useState(null);
  const [state,setState]=useState("idle");
  const [opened,setOpened]=useState({});
  async function load(before) {
    setState("loading");
    try {
      const url=api+"/events/invasion-reports/"+encodeURIComponent(userId)+(before?"?before="+before:"");
      const response=await fetch(url,{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
      if(!response.ok)throw Error();
      const page=await response.json();
      setReports(previous=>before?[...previous,...page.reports]:page.reports);
      setNext(page.nextBefore);
      setState("ready");
    } catch {
      setState("error");
    }
  }
  return <details onToggle={event=>{if(event.currentTarget.open&&state==="idle")load();}}>
    <summary>{t("Invasion battle reports","Бойни доклади от нашествието")}</summary>
    {state==="error"&&<p role="alert">{t("Reports unavailable","Докладите са недостъпни")}</p>}
    {state==="ready"&&!reports.length&&<p>{t("No reports yet","Все още няма доклади")}</p>}
    {reports.map(({id,result,resolvedAt,level})=><details key={id} onToggle={event=>{
      const open=event.currentTarget.open;
      setOpened(previous=>({...previous,[id]:open}));
    }}>
      <summary>{t("Alien Invasion — Wave","Извънземно нашествие — вълна")} {result.wave??level}
        {result.base?.name&&" · "+result.base.name} · {new Date(resolvedAt).toLocaleString(locale)}</summary>
      {opened[id]&&<InvasionWaveReport result={result} />}
    </details>)}
    {state==="loading"?<p>{t("Loading…","Зареждане…")}</p>:<>
      <button type="button" onClick={()=>load()}>{t("Refresh reports","Обнови докладите")}</button>
      {next&&<button type="button" onClick={()=>load(next)}>{t("Older reports","По-стари доклади")}</button>}
    </>}
  </details>;
}
