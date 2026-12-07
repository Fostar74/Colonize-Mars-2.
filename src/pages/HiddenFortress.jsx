import React, {useCallback,useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {useLanguage} from "../language";
import TroopRoster from "../shared/TroopRoster";
import FortressInstructions from "../shared/FortressInstructions";
import FortressBattlefield from "./FortressBattlefield";
import {draftGroupFor,rewardForRank} from "../shared/hiddenFortress";
import "./HiddenFortress.css";

const art = (process.env.PUBLIC_URL || "") + "/";
const unitArt = unit => art+"unit-art/"+unit.toLowerCase().replaceAll(" ","-")+".webp";
const errors = {
  draft:["Choose four different troop types and one offered opponent.","Избери четири различни вида войници и един от предложените противници."],
  locked:["Cyber Knight level 10 is required.","Изисква се ниво 10 на Cyber Knight."],
  limit:["All daily attempts have been used.","Всички дневни опити са използвани."],
  complete:["All obstacles are cleared.","Всички препятствия са преодолени."],
  stale:["The challenge changed. Review the latest status.","Предизвикателството се промени. Виж текущото състояние."],
  target:["Choose an eligible group for the current phase.","Избери допустима група за текущата фаза."],
  expired:["The week ended before this battle was finished.","Седмицата приключи преди края на битката."],
  missing:["This report is unavailable.","Този доклад е недостъпен."],
  network:["The Fortress is unavailable. Try again.","Крепостта е недостъпна. Опитай отново."],
};

const commanderName=(id,t)=>id===10?t("Emperor","Император"):t("Commander","Командир")+" "+id;

function BattleReport({report,t,label,locale}) {
  const {obstacle,result,snapshot}=report;
  const protocols={
    rangedAttack:t("Ranged attack","Стрелкова атака"), allHealth:t("Unit life","Живот на войските"),
    infantryAttack:t("Ground attack","Сухопътна атака"), infantryHealth:t("Ground life","Живот на сухопътните"),
    desertion:t("Enemy desertion","Вражеско дезертьорство"), dodge:t("Evasion","Избягване"),
    revive:t("Regeneration","Регенерация"), mobileAttack:t("Mobile attack","Мобилна атака"),
    artilleryAttack:t("Heavy systems attack","Атака на тежки системи"),
  };
  return <section className="fortress-card">
    <h2>{t("Battle report","Боен доклад")} · {obstacle.number} · {result.victory?t("Victory","Победа"):t("Defeat","Поражение")}</h2>
    <p><time dateTime={new Date(report.at).toISOString()}>{new Date(report.at).toLocaleString(locale,{timeZone:"UTC"})} UTC</time>
      {" · Cyber Knight "}{t("level","ниво")} {snapshot.knightLevel}{obstacle.opponentId&&<> · {commanderName(obstacle.opponentId,t)}</>}</p>
    {result.expired&&<p>{t(...errors.expired)}</p>}
    <TroopRoster title={t("Temporary army","Временна армия")} initial={report.army} survivors={result.activeSurvivors}/>
    <details>
      <summary>{t("Deployed armies and bonuses","Разположени армии и бонуси")}</summary>
      <TroopRoster title={t("Garrison","Гарнизон")} initial={obstacle.army} survivors={result.defenderSurvivors}/>
      <p>{t("Military upgrades (attack / defense)","Военни подобрения (атака / защита)")}</p>
      <ul>{Object.entries(snapshot.bonuses.unitUpgrades).map(([unit,levels])=><li key={unit}>
        {label(unit)} · {levels.attack||1}/{levels.defense||1}
      </li>)}</ul>
      <ul>{Object.entries(protocols).filter(([key])=>snapshot.bonuses[key]>0).map(([key,name])=><li key={key}>
        {name} · +{Number(snapshot.bonuses[key]).toLocaleString(locale)}%
      </li>)}</ul>
      {Object.keys(snapshot.equipped).length>0&&<p>{t("Equipment used","Използвана екипировка")} · {Object.entries(snapshot.equipped)
        .map(([slot,item])=>label(item?.name||slot)).join(", ")}</p>}
    </details>
    <details>
      <summary>{t("Round-by-round combat","Бой по рундове")} ({result.rounds})</summary>
      <ol className="fortress-rounds">
        {result.report.map(round=><li key={round.round}>
          <b>{t("Round","Рунд")} {round.round}</b>
          <ul>{round.events.map((event,i)=><li key={i}>
            {event.kind==="regeneration" ? <>{event.sourceSide?t("Garrison","Гарнизон"):t("Your army","Твоята армия")} · {label(event.unit)}
              {" · "}+{event.restoredHp.toLocaleString(locale,{maximumFractionDigits:2})} {t("HP","живот")} · {event.revived} {t("revived","възкресени")}</> :
             event.restored != null ? <>{label(event.unit)} · {t("Recovered","Възстановени")} {event.restored}</> :
             event.deserted!=null ? <>{label(event.unit)} · {t("Desertion","Дезертьорство")} {event.deserted ?? event.count ?? 0}</> :
             event.target ? <>{event.sourceSide===0?t("Your army","Твоята армия"):t("Garrison","Гарнизон")} · {label(event.unit)} → {label(event.target)}
               {" · "}{t("Damage","Щети")} {Number(event.damage||0).toLocaleString(locale)} · {t("Losses","Загуби")} {event.kills||0}</> :
             <>{label(event.unit)} · {t("No target","Няма цел")}</>}
          </li>)}</ul>
        </li>)}
      </ol>
    </details>
  </section>;
}

export default function HiddenFortress() {
  const {t,label,locale}=useLanguage();
  const [status,setStatus]=useState(null);
  const [units,setUnits]=useState([]);
  const [opponentId,setOpponentId]=useState("");
  const [report,setReport]=useState(null);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [playback,setPlayback]=useState(null);
  const [impact,setImpact]=useState(null);
  const [offset,setOffset]=useState(0);
  const [clock,setClock]=useState(Date.now);
  const userId=sessionStorage.getItem("userId");
  const token=sessionStorage.getItem("authToken");
  const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
  const endpoint=api+"/hidden-fortress/"+userId;
  const pendingKey="fortress-request-"+userId;
  const request=useCallback(async (suffix="",body)=>{
    const response=await fetch(endpoint+suffix,{
      headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{method:"POST",body:JSON.stringify(body)}:{}),
    });
    const data=await response.json();
    if(data.status||(!suffix&&response.ok)){
      const snapshot=data.status||data;
      setOffset(snapshot.serverTime-Date.now());
      setStatus(snapshot);
      setOpponentId(selected=>snapshot.offers?.some(offer=>offer.id===selected)?selected:"");
    }
    if(!response.ok) throw new Error(data.error||"network");
    return data;
  },[endpoint,token]);

  useEffect(()=>{
    if(!userId||!token)return;
    request().catch(()=>setNotice("network"));
    const timer=window.setInterval(()=>setClock(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[request,userId,token]);

  const expired=Boolean(status && clock+offset>=status.nextDay);
  useEffect(()=>{
    if(expired)request().catch(()=>setNotice("network"));
  },[expired,request]);

  async function fight() {
    if(busy||!status?.unlocked||!status.nextObstacle||!status.attemptsRemaining||expired||units.length!==4||!opponentId)return;
    setBusy(true);
    setNotice("");
    try{
      const candidate={requestId:crypto.randomUUID(),week:status.week,day:status.day,
        obstacle:status.nextObstacle.number,attempt:status.maxAttempts-status.attemptsRemaining+1,units,opponentId};
      const pending=JSON.parse(sessionStorage.getItem(pendingKey)||"null");
      const body=pending?.week===candidate.week&&pending?.day===candidate.day&&
        pending?.obstacle===candidate.obstacle&&pending?.attempt===candidate.attempt&&pending?.opponentId===opponentId&&
        JSON.stringify(pending.units)===JSON.stringify(units)?pending:candidate;
      sessionStorage.setItem(pendingKey,JSON.stringify(body));
      const result=await request("/attempt",body);
      sessionStorage.removeItem(pendingKey);
      setReport(result.attempt);
      setUnits([]);
    }catch(error){
      if(errors[error.message]&&error.message!=="network")sessionStorage.removeItem(pendingKey);
      setNotice(errors[error.message]?error.message:"network");
    }finally{setBusy(false);}
  }

  async function strike(unit,target,action) {
    const battle=status?.activeBattle;
    if(!battle||busy)return;
    setBusy(true);
    setPlayback(battle);
    setImpact(null);
    setNotice("");
    try {
      const response=await request("/strike",{id:battle.id,version:battle.version,unit,target,action});
      const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const shots=response.events.filter(event=>event.target||event.kind==="regeneration");
      let shown=battle;
      for(const [index,event] of shots.entries()){
        setImpact({event,key:`${battle.id}-${battle.version}-${index}`});
        const healing=event.kind==="regeneration";
        const affectedSide=healing?event.sourceSide:1-event.sourceSide;
        const affectedUnit=healing?event.unit:event.target;
        shown={...shown,sides:shown.sides.map((groups,side)=>groups.map(group=>
          side===affectedSide&&group.unit===affectedUnit?{...group,count:event.count,hp:event.hp}:group
        ))};
        setPlayback(shown);
        await new Promise(resolve=>window.setTimeout(resolve,reduced?180:440));
      }
      if(response.attempt)setReport(response.attempt);
    }catch(error){setNotice(errors[error.message]?error.message:"network");}
    finally{setPlayback(null);setBusy(false);}
  }

  async function openReport(id) {
    setNotice("");
    try{setReport(await request("/reports/"+id));}
    catch(error){setNotice(errors[error.message]?error.message:"network");}
  }

  if(!userId||!token)return <main className="fortress-page"><Link to="/">{t("Log in","Вход")}</Link></main>;
  const battle=playback||status?.activeBattle;
  const seconds=status?Math.max(0,Math.floor((status.nextWeek-clock-offset)/1000)):0;
  const duration=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60];
  const countdownLabels=[t("days","дни"),t("hrs","ч"),t("min","мин"),t("sec","сек")];
  return <main className="fortress-page">
    <header className="fortress-hero" style={{backgroundImage:`linear-gradient(90deg,#081420ed,#08142022),url("${art}earth-map/hidden-fortress.webp")`}}>
      <Link to="/map" className="fortress-back">← {t("Back to Earth","Назад към Земята")}</Link>
      <h1>{t("The Hidden Fortress","Скритата крепост")}</h1>
      <p>{t("Weekly PvE challenge","Седмично PvE предизвикателство")}</p>
    </header>
    {notice&&<p role="status" className="fortress-card">{t(...errors[notice])}{!status&&<button onClick={()=>request().then(()=>setNotice("")).catch(()=>{})}>{t("Retry","Опитай отново")}</button>}</p>}
    {!status&&!notice&&<p>{t("Loading…","Зареждане…")}</p>}
    {status&&<div className="fortress-layout">
      <div className="fortress-column">
        <section className="fortress-card">
          <h2>{t("Your challenge","Твоето предизвикателство")}</h2>
          <div className="fortress-stats">
            <span>{t("Cleared","Преодолени")} <b>{status.cleared}/{status.totalObstacles}</b></span>
            <span>{t("Attempts left today","Оставащи опити днес")} <b>{status.attemptsRemaining}/{status.maxAttempts}</b></span>
          </div>
          {status.progressCredit&&<p>{t("Compensated victories","Компенсирани победи")} · {status.progressCredit.victories}</p>}
          {battle?null:!status.unlocked?<p>{t(...errors.locked)} ({status.knightLevel}/{status.requiredLevel})</p>:status.nextObstacle?<>
            <h3>{t("Next obstacle","Следващо препятствие")} {status.nextObstacle.number}
              {status.nextObstacle.boss&&" · "+t("Boss","Бос")}</h3>
            <fieldset className="fortress-draft" disabled={busy||expired}>
              <legend>{t("Choose four troop types","Избери четири вида войници")} · {units.length}/4</legend>
              <div className="fortress-formation">
                {(status.troopTypes||[]).map(unit=>{
                  const group=draftGroupFor(unit);
                  if(!group?.count)return null;
                  return <button key={unit} type="button" className="fortress-unit"
                  aria-pressed={units.includes(unit)} disabled={units.length===4&&!units.includes(unit)}
                  onClick={()=>setUnits(selected=>selected.includes(unit)?selected.filter(item=>item!==unit):[...selected,unit])}>
                  <img className="fortress-troop" src={unitArt(unit)} alt="" width="42" height="42"/>
                  <span>{label(unit)}</span>
                  <small>{group.population} {t("pop. per troop","поп. на войник")}</small>
                  <strong>{group.count} {t("troops","войници")}</strong>
                </button>;
                })}
              </div>
            </fieldset>
            <fieldset className="fortress-draft" disabled={busy||expired}>
              <legend>{t("Choose an opponent","Избери противник")}</legend>
              {(status.offers||[]).map(offer=><label key={offer.id} className="fortress-offer">
                <input type="radio" name="fortress-opponent" checked={offer.id===opponentId} onChange={()=>setOpponentId(offer.id)}/>
                {commanderName(offer.commanderId,t)} · {t("Hidden army","Скрита армия")}
              </label>)}
            </fieldset>
            <button className="fortress-primary" onClick={fight} disabled={busy||expired||status.attemptsRemaining===0||units.length!==4||!opponentId}>
              {busy?t("Resolving battle…","Битката се изчислява…"):t("Fight obstacle","Започни битката")}
            </button>
          </>:<p>{t(...errors.complete)}</p>}
        </section>
        {battle&&<FortressBattlefield key={battle.id} battle={battle} unitArt={unitArt} terrainArt={art+"earth-map/fortress-battlefield.webp"} t={t} label={label}
          locale={locale} busy={busy} impact={impact} onAttack={strike}/>}
        {report&&<BattleReport report={report} t={t} label={label} locale={locale}/>}
        {status.recentReports.length>0&&<section className="fortress-card">
          <h2>{t("Recent battles","Последни битки")}</h2>
          {status.recentReports.map(entry=><button className="fortress-report-link" key={entry.id} onClick={()=>openReport(entry.id)}>
            <span>{t("Obstacle","Препятствие")} {entry.obstacle} · {entry.victory?t("Victory","Победа"):t("Defeat","Поражение")}</span>
            <time>{new Date(entry.at).toLocaleString(locale,{timeZone:"UTC"})} UTC</time>
          </button>)}
        </section>}
      </div>
      <div className="fortress-column">
        <section className="fortress-card">
          <h2>{t("Weekly reset","Седмично нулиране")}</h2>
          <FortressInstructions/>
          <div className="fortress-countdown">
            {duration.map((value,i)=><span key={i}><b>{String(value).padStart(2,"0")}</b>{countdownLabels[i]}</span>)}
          </div>
          <p><time dateTime={new Date(status.nextWeek).toISOString()}>{new Date(status.nextWeek).toLocaleString(locale,{timeZone:"UTC"})} UTC</time></p>
          <h3><img src={art+"alliance-art/crystal-green.webp"} width="24" height="24" alt=""/> {t("Green crystal rewards","Награди в зелени кристали")}</h3>
          <p>{[1,2,3].map(rank=>`#${rank} · ${rewardForRank(rank)}`).join(" / ")} · {t("Other participants","Други участници")} {rewardForRank(4)}</p>
          {status.priorReward&&<p>{t("Last weekly reward","Последна седмична награда")} · #{status.priorReward.rank} · {status.priorReward.amount}</p>}
        </section>
        {[
          [t("Current week","Текуща седмица"),status.week,status.leaderboard],
          [t("Previous week · Final standings","Предходна седмица · Окончателно класиране"),status.previousWeek,status.previousLeaderboard],
        ].map(([title,week,rows])=><section className="fortress-card" key={title}>
          <h2>{title}</h2>
          {week!=null&&<p><time dateTime={new Date(week).toISOString()}>{new Date(week).toLocaleDateString(locale,{timeZone:"UTC"})}</time> UTC</p>}
          {rows?.length?<ol className="fortress-ranking">
            {rows.map(row=><li key={row.rank} className={row.isYou?"fortress-you":undefined}>
              <span><b>#{row.rank}</b> {row.commanderId?(row.commanderId===10?t("Emperor","Император"):t("Commander","Командир")+" "+row.commanderId):row.name??t("Participant unavailable","Няма данни за участника")}</span>
              <strong>{row.cleared==null?"—":row.cleared+"/"+status.totalObstacles}</strong>
            </li>)}
          </ol>:<p>{rows==null?t("No saved final standings.","Няма запазено окончателно класиране."):t("No participants yet.","Все още няма участници.")}</p>}
        </section>)}
      </div>
    </div>}
  </main>;
}
