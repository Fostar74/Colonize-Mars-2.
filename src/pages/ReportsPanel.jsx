import VisualCombatReport,{ReportTime} from "../shared/VisualCombatReport";
import gatherGold from "../images/gold.png";
import gatherIron from "../images/iron.png";
import gatherWater from "../images/water.png";
import gatherSolar from "../images/solar.png";
import {IncomingAttackTiming,incomingAttacker} from "../shared/IncomingAttacks";
import TroopRoster from "../shared/TroopRoster";
import ReportShare from "../shared/ReportShare";
import {localizedMessageBody} from "../shared/localizedMessages";
import InvasionReports from "../shared/InvasionReports";
import AlienDefenseDetails from "../shared/AlienDefenseDetails";
import BattleArmySummary from "../shared/BattleArmySummary";
import BattleReportHeader from "../shared/BattleReportHeader";
import BattleReplay from "../shared/BattleReplay";
import DesertionReport from "../shared/DesertionReport";
import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "../language";
import { useNavigate } from "react-router-dom";
import BattleKnights from "../shared/BattleKnights";
import {importLocalReportReads,saveReportReads} from "../shared/reportReads";

const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
const auth=()=>({Authorization:"Bearer "+sessionStorage.getItem("authToken")});
const countUnits=units=>Object.values(units||{}).reduce((total,count)=>total+(Number(count)||0),0);
const diff=(initial,remaining)=>Object.fromEntries(Object.entries(initial||{}).map(([unit,count])=>[unit,Math.max(0,(Number(count)||0)-(Number(remaining?.[unit])||0))]).filter(([,count])=>count>0));


function FullBattleReport({result}) {
  const {t}=useLanguage();
  const [open,setOpen]=useState(false);
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{t("Full report","Пълен доклад")}</summary>
    {open&&<><BattleReportHeader result={result} /><AlienDefenseDetails defense={result.alienDefense} /><BattleKnights knights={result.knights} alienUnitNames={result.alienDefense?.unitNames} /><BattleReplay result={result.replay||result} /></>}
  </details>;
}


export default function ReportsPanel({onClose,onRead,initialTab="military"}) {
  const {locale,t,language,label:localLabel}=useLanguage();
  const list=units=>Object.entries(units||{}).filter(([,count])=>Number(count)>0).map(([unit,count])=>localLabel(unit)+": "+Number(count).toLocaleString(locale)).join(", ")||"0";
  const navigate=useNavigate();
  const coordinateLink=(x,y)=>Number.isInteger(Number(x))&&Number.isInteger(Number(y))&&Number(x)>=1&&Number(x)<=100&&Number(y)>=1&&Number(y)<=100?<button type="button" title={t("Show on map","Покажи на картата")} onClick={()=>{sessionStorage.setItem("mapReportTarget",JSON.stringify({x:Number(x),y:Number(y)}));onClose?.();navigate("/map");}} style={{border:0,background:"transparent",color:"#78d7ff",textDecoration:"underline",cursor:"pointer",font:"inherit",padding:0}}>{x}:{y}</button>:<span>{x??"?"}:{y??"?"}</span>;
  const userId=sessionStorage.getItem("userId");
  const [data,setData]=useState(null);
  const [activeTab,setActiveTab]=useState(initialTab==="trade"?"economy":initialTab);
  const [economyTab,setEconomyTab]=useState(initialTab==="trade"?"trade":"gathering");
  const [militaryTab,setMilitaryTab]=useState("player");
  const [page,setPage]=useState(1);
  const selectTab=tab=>{setActiveTab(tab);setPage(1);};
  const [error,setError]=useState("");
  const unreadKeys=data?.reportUnread?.unreadKeys||[];
  const countFor=(...kinds)=>unreadKeys.filter(key=>kinds.includes(key.split(":")[0])).length;
  const badge=count=>count>0&&<span className="messages-badge">{count}</span>;
  const readQueue=useRef(Promise.resolve());
  const category=activeTab==="economy"?economyTab:activeTab==="espionage"?"scout":activeTab==="invasion"?"invasion":militaryTab;
  const hasUnread=countFor(category)>0;
  useEffect(()=>{
    if(!hasUnread)return;
    readQueue.current=readQueue.current.then(async()=>{
      const summary=await saveReportReads(api,userId,{category});
      setData(current=>({...current,reportUnread:summary}));
      onRead?.(summary);
      window.dispatchEvent(new Event("game-progress-updated"));
    }).catch(error=>setError(error.message));
  },[category,hasUnread,onRead,userId]);
  
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{
    const timer=window.setInterval(()=>setClock(Date.now()),1000);
    return()=>window.clearInterval(timer);
  },[]);
  const shareControls=(type,id,forward=false)=><ReportShare key={type+":"+id} api={api} userId={userId} type={type} id={id} forward={forward}/>;

  useEffect(()=>{
    const controller=new AbortController();
    (async()=>{
      try{
        await importLocalReportReads(api,userId).catch(()=>{});
        const response=await fetch(api+"/reports/"+encodeURIComponent(userId)+"?history=1",
          {headers:auth(),cache:"no-store",signal:controller.signal});
        const body=await response.json();
        if(!response.ok)throw Error(body.message||"Reports unavailable.");
        if(!controller.signal.aborted)setData(body);
      }catch(e){if(!controller.signal.aborted)setError(e.message);}
    })();
    return()=>controller.abort();
  },[userId]);
  const allPlayer=(data?.playerMissions||[]).filter(m=>m.result);
  const activeIncoming=[
    ...(data?.incomingPlayerBattles||[]).map(row=>({...row,faction:"pvp"})),
    ...(data?.orangeEmpireAttacks||[]).map(row=>({...row,faction:"orange"})),
  ];
  const alienReports=[
    ...(data?.missions||[]).filter(m=>m.result).map(report=>({type:"alien",report})),
    ...(data?.mothershipReports||[]).map(report=>({type:"mothership",report})),
  ].sort((a,b)=>b.report.resolved_at-a.report.resolved_at||b.report.id-a.report.id);
  const scoutReports=(data?.playerScoutMissions||[]).filter(m=>m.report);
  const gathering=(data?.gatheringReports||[]);
  const tradeReports=data?.tradeReports||[];
  const army=(title,units)=> <div><strong>{title}:</strong> {units===null?t("Not recorded","Не е записано"):list(units)}</div>;
  const lootSummary=result=>["Gold","Iron","Water","Solar"].map(key=>
    t(key,{Gold:"Злато",Iron:"Желязо",Water:"Вода",Solar:"Слънчева енергия"}[key])+": "+Number(result.loot[key]||0).toLocaleString(locale)
  ).join(" · ")+" · "+t("Total","Общо")+": "+Number(result.totalLoot||0).toLocaleString(locale)
    +" · "+t("Cargo capacity","Товароносимост")+": "+Number(result.cargoCapacity||0).toLocaleString(locale);
  const orangeEmpireReports=data?.orangeEmpireReports||[];
  const playerReport=m=>{
    const ownInitial=m.incoming?(m.result.defenderInitial||{}):(m.units||{});
    const ownRemaining=m.incoming?(m.result.defenderSurvivors||{}):(m.result.survivors||{});
    const ownInitialRecorded=!m.incoming||Object.prototype.hasOwnProperty.call(m.result,"defenderInitial");
    const didLose=m.incoming?!!m.result.victory:!m.result.victory;
    const noWitness=!m.result.recalled&&!m.result.shielded&&didLose&&Number(m.result.rounds||0)<=1&&countUnits(ownRemaining)===0;
    const title=m.incoming?t("Incoming attack from","Атака от")+" "+m.attacker_name:t("Attack on","Атака срещу")+" "+m.defender_name;
    const outcome=m.result.recalled?t("Attack recalled before arrival","Атаката е върната преди пристигане"):m.result.shielded?t("Blocked by protection","Спряна от протекция"):m.incoming?(m.result.victory?t("Base lost","Базата е превзета"):t("Defense held","Защитата устоя")):(m.result.victory?t("Victory","Победа"):t("Defeat","Поражение"));
    // Even a decisive first-round defeat has a report, including surviving defenders.
    if(false&&noWitness)return <article key={"player-"+m.id} style={card}><h3>{title} · {coordinateLink(m.target?.x,m.target?.y)}</h3><p>{t("The battle ended too quickly. No survivors remained to report what happened.","Битката се състоя твърде бързо и няма оцелели, които да докладват какво се е случило.")}</p></article>;
    const enemyInitial=m.incoming?(m.units||{}):null;
    const enemyRemaining=m.incoming?(m.result.survivors||{}):null;
    return <article key={"player-"+m.id} style={card}>
      <h3>{title} · {coordinateLink(m.target?.x,m.target?.y)}</h3>
      {Number.isFinite(m.resolved_at)&&<time dateTime={new Date(m.resolved_at).toISOString()}>{new Date(m.resolved_at).toLocaleString(locale)}</time>}
      {m.result.report?.[0]?.grid&&<p>{t("Defense Grid level","Ниво на Отбранителната мрежа")}: {m.result.report[0].grid.level}</p>}
      <p>{outcome}{!m.result.recalled&&" · "+t("Rounds","Рундове")+": "+(m.result.rounds??"—")}</p>
      {!m.incoming&&m.cyberKnightLevel&&<p>{t("Commander: Cyber Knight level","Командир: Cyber Knight ниво")} {m.cyberKnightLevel}</p>}
      {m.result.loot&&!m.result.recalled&&<p><strong>{m.incoming?t("Resources plundered","Отнети ресурси"):t("Loot","Плячка")}:</strong> {lootSummary(m.result)}</p>}
      <TroopRoster title={m.incoming?t("Your defending army","Твоята защитаваща армия"):t("Your attacking army","Твоята нападаща армия")}
        initial={ownInitialRecorded?ownInitial:null} survivors={ownRemaining} losses={ownInitialRecorded?diff(ownInitial,ownRemaining):undefined} />
      {m.incoming&&Object.keys(enemyInitial||{}).length>0&&<details><summary>{t("Attacking force","Нападателна армия")}</summary>
        <TroopRoster title={t("Attacking army","Нападаща армия")} initial={enemyInitial} survivors={enemyRemaining} losses={diff(enemyInitial,enemyRemaining)} />
      </details>}
      {m.result.recalled&&<p>{t("No battle took place; the attacking army returned unchanged.","Битка не е имало; нападателната армия се е върнала непокътната.")}</p>}
      {!m.incoming&&!m.result.recalled&&m.result.defenderSurvivors&&<TroopRoster title={t("Enemy surviving defenders","Оцелели защитници на противника")} survivors={m.result.defenderSurvivors} />}
      {m.result.error&&<p>{localLabel(m.result.error)}</p>}
      <BattleArmySummary result={m.result} showSurvivors={false} />
    <DesertionReport report={m.result.report} recorded={!!m.result.traceVersion} />
      <div className="battle-report-actions">
        {!m.result.recalled&&!m.result.shielded&&<FullBattleReport result={m.result} />}
        {shareControls("player",m.id)}
      </div>}
    </article>;
  };
  const alienReport=m=>{
    const equipment=m.result.equipmentReward||m.result.reward?.item;
    const effectLabel=effect=>{
      const target=localLabel(effect.target),value=Number(effect.value)||0;
      if(effect.kind==="unitAttack")return t("Attack of","Атака на")+" "+target+": +"+value+"%";
      if(effect.kind==="unitHealth")return t("Health of","Живот на")+" "+target+": +"+value+"%";
      if(effect.kind==="enemyUnitAttack")return t("Enemy attack of","Атака на противниковия")+" "+target+": −"+value+"%";
      if(effect.kind==="enemyUnitHealth")return t("Enemy health of","Живот на противниковия")+" "+target+": −"+value+"%";
      if(effect.kind==="protocolBoost")return t("Combat protocol","Боен протокол")+" "+target+": +"+value+"%";
      if(effect.kind==="enemyProtocol")return t("Opponent combat protocol","Противников боен протокол")+" "+target+": −"+value+"%";
      return localLabel(effect.target)+": "+value+"%";
    };
    const reward=m.result.reward;
    const secondary=reward&&typeof reward==="object"&&!reward.item
      ?reward.type==="crafting"?t("Forge points","Точки за изковаване")+": "+reward.amount
      :reward.type==="resources"?t("Resources deposited in Inventory","Ресурси, добавени в Инвентара")+": "+["Gold","Iron","Water","Solar"].map(key=>t(key,{Gold:"Злато",Iron:"Желязо",Water:"Вода",Solar:"Слънчева енергия"}[key])+": "+Number(reward.resources?.[key]??reward.amount??0).toLocaleString(locale)).join(" · ")+" · "+t("Total","Общо")+": "+["Gold","Iron","Water","Solar"].reduce((sum,key)=>sum+Number(reward.resources?.[key]??reward.amount??0),0).toLocaleString(locale)
      :reward.type==="army"?t("Troops","Войници")+": "+Number(reward.amount||0).toLocaleString(locale)+" "+localLabel(reward.unit)
      :""
      :"";
    const gearNames={
      HELMET:t("Plasma Helmet","Плазмен шлем"),ARMOR:t("Plasma Armor","Плазмена броня"),BOOTS:t("Plasma Boots","Плазмени ботуши"),
      WEAPON:t("Plasma Weapon","Плазмено оръжие"),SHIELD:t("Plasma Shield","Плазмен щит"),GLOVES:t("Plasma Gloves","Плазмени ръкавици")
    };
    const returnStatus=m.returned_at?t("Army returned","Армията се прибра"):m.returns_at?`${t("Returning","Връща се")} · ${Math.max(0,Math.ceil((Number(m.returns_at)-clock)/1000))} ${t("sec.","сек.")}`:"";
    return <article key={"alien-"+m.id} style={card}>
    <h3>{t("Attacks against aliens","Атаки срещу извънземни")}{m.target&&<> · {coordinateLink(m.target.x,m.target.y)}</>}</h3>
    {Number.isFinite(m.resolved_at)&&<time dateTime={new Date(m.resolved_at).toISOString()}>{new Date(m.resolved_at).toLocaleString(locale)}</time>}
    <p>{t("Mission #","Мисия №")}{m.id} · {t("Alien Base level","Извънземна база ниво")} {m.level} · {m.result.reversal?t("Reversed","Отменена"):m.result.victory?t("Victory","ПОБЕДА"):t("Defeat","ПОРАЖЕНИЕ")}{returnStatus&&" · "+returnStatus}</p>
    {m.cyberKnightLevel&&<p>{t("Commander: Cyber Knight level","Командир: Cyber Knight ниво")} {m.cyberKnightLevel}</p>}
    <p>{t("Rounds","Рундове")}: {m.result.rounds??"—"} · {t("Remaining alien defenders","Оставащи извънземни защитници")}: {m.result.defendersRemaining??0}</p>
    {equipment&&<><p>🎁 {t("Cyber Knight gear reward","Получена екипировка за Cyber Knight")}: <strong>{gearNames[String(equipment.slot||equipment.type||"").toUpperCase()]||localLabel(equipment.name)}</strong> · {localLabel(equipment.rarity)} · {"★".repeat(Number(equipment.stars)||1)}</p>{(equipment.effects||[]).length>0&&<ul>{equipment.effects.map((effect,index)=><li key={index}>{effectLabel(effect)}</li>)}</ul>}</>}
    {secondary&&<p>🎁 {t("Additional reward","Допълнителна награда")}: {secondary}</p>}
    <p>⭐ <strong>{t("Experience earned (XP)","Получен опит (XP)")}:</strong> {m.result.xpEarned==null?t("Not recorded","Няма данни"):Number(m.result.xpEarned).toLocaleString(locale)}</p>
    {Number(m.result.greenCrystals)>0&&<p>🎁 💚 {t("Green crystals","Зелени кристали")}: {Number(m.result.greenCrystals).toLocaleString(locale)}</p>}
    {Number(m.result.redCrystals)>0&&<p>🎁 🔴 {t("Red crystals","Червени кристали")}: {Number(m.result.redCrystals).toLocaleString(locale)}</p>}
    {m.result.wounded&&Object.keys(m.result.wounded).length>0&&<p>{t("Sent to hospital (30%)","Изпратени в болницата (30%)")}: {list(m.result.wounded)}</p>}
    {m.result.alienDefense&&<BattleArmySummary result={m.result} />}
    <DesertionReport report={m.result.report} recorded={!!m.result.traceVersion} unitNames={m.result.alienDefense?.unitNames} />
    <div className="battle-report-actions"><FullBattleReport result={m.result} />{shareControls("alien",m.id)}</div>
    <TroopRoster title={t("Attacking army","Нападаща армия")} initial={m.units??null} survivors={m.result.survivors??null}
      losses={diff(m.units,m.result.survivors)} />
  </article>;
  };
  const mothershipReport=report=><article key={"mothership-"+report.id} style={card}>
    <h3>{t("Attack on the Alien Command Ship","Атака срещу командния кораб на извънземните")} · #{report.id}</h3>
    <p><strong>{t("Damage dealt","Нанесени щети")}:</strong> {Number(report.damage).toLocaleString(locale)} · {Number(report.xp).toLocaleString(locale)} XP</p>
    <p>{new Date(report.resolved_at).toLocaleString(locale)} · {t("Cyber Knight level","Ниво на Cyber Knight")} {report.knight_level}</p>
    {army(t("Deployed army","Изпратена армия"),report.army)}
    <details><summary>{t("Knight equipment","Екипировка на рицаря")}</summary><BattleKnights knights={report.knights} /></details>
    <details><summary>{t("Formation","Формация")}</summary>
      {[...new Set(report.formation.map(group=>group.row))].sort((a,b)=>a-b).map(row=><div key={row}>
        {t("Row","Ред")} {row} · {report.formation.filter(group=>group.row===row).map(group=>localLabel(group.unit)+" × "+Number(group.count).toLocaleString(locale)).join(", ")}
      </div>)}
    </details>
    {shareControls("mothership",report.id)}
  </article>;
  const gatheringReport=report=>{
    const key=String(report.resource).toLowerCase();
    const resource={gold:t("gold","злато"),iron:t("iron","желязо"),water:t("water","вода"),solar:t("solar energy","слънчева енергия")}[key]||report.resource;
    const image={gold:gatherGold,iron:gatherIron,water:gatherWater,solar:gatherSolar}[key];
    const amount=Number(report.amount||0).toLocaleString(locale);
    return <article key={"gathering-"+report.id} style={card}>
      <p>{image&&<img src={image} alt="" width={22} height={22} style={{verticalAlign:"middle",objectFit:"contain",marginInlineEnd:6}}/>}{t("Your workers returned to your base and brought","Вашите работници се завърнаха във вашата база и донесоха")}{" "}<strong>{amount} {resource}</strong>.</p>
      <ReportTime at={new Date(report.returnedAt).getTime()}/>
      {shareControls("gathering",report.id)}
    </article>;
  };
  const espionageReport=m=><article key={"scout-"+m.id} style={card}>
    <h3>🔎 {t("Espionage against","Шпионаж срещу")} {m.target.username} · {coordinateLink(m.target.x,m.target.y)}</h3>
    <p>{new Date(m.report.scoutedAt||m.arrives_at).toLocaleString(locale)}</p>
    <p><strong>{t("Player last active","Последна активност на играча")}:</strong> {m.report.lastSeenAt?new Date(m.report.lastSeenAt).toLocaleString(locale):t("Unknown","Неизвестна")}</p>
    {m.report.abandoned&&<p style={{color:"#c5c5c5",fontWeight:700}}>{t("Abandoned base — inactive for at least 7 days","Необитаема база — неактивна поне 7 дни")}</p>}
    <p>{t("Sent scouts","Изпратени разузнавачи")}: {m.quantity.toLocaleString(locale)} · {t("Your losses","Твои загуби")}: {Number(m.report.attackerLost||0).toLocaleString(locale)} · {t("Enemy scout losses","Загуби на противниковите разузнавачи")}: {Number(m.report.defenderLost||0).toLocaleString(locale)} · {t("Survivors","Оцелели")}: {Number(m.report.survivors??m.quantity).toLocaleString(locale)}</p>
    {m.report.cancelled?<p>{localLabel(m.report.error)}</p>:m.report.success===false?<p><strong>{t("All your scouts died during espionage. No survivor returned to report.","При шпионажа всичките ви шпиони загинаха и не се завърна оцелял, за да докладва.")}</strong></p>:<>
      {m.report.resources&&<p><strong>{t("Unprotected resources","Незащитени ресурси")}:</strong> {Object.entries(m.report.resources).map(([name,n])=>localLabel(name)+": "+Number(n).toLocaleString(locale)).join(" · ")}</p>}
      {m.report.resources&&<p>{t("The first 10,000 units of each resource are protected and excluded from this report.","Първите 10 000 единици от всеки ресурс са защитени и не се показват в доклада.")}</p>}
      {m.report.army&&<p><strong>{t("Defending army","Защитна армия")}:</strong> {list(m.report.army)}</p>}
      {m.report.structures&&<div><strong>{t("Buildings and levels","Сгради и нива")}:</strong><ul>{Object.entries(m.report.structures).map(([name,level])=><li key={name}>{localLabel(name)}: {t("Level","Ниво")} {level}</li>)}</ul></div>}
    </>}
    {shareControls("scout",m.id)}
  </article>;
  const incomingMarch=attack=><article key={attack.faction+":"+attack.id} style={card}>
    <strong>{incomingAttacker(attack,t)} → {attack.username} · {coordinateLink(attack.x,attack.y)}</strong>{" · "}
    <IncomingAttackTiming arrival={attack.arrives_at} population={attack.population}/>
  </article>;
  const visual=(type,row,details)=>{
    const me=sessionStorage.getItem("username");
    const battle={at:row.resolved_at??row.arrives_at,units:row.units??row.army,result:row.result,
      attacker:{name:row.attacker_name??me,coordinates:row.origin},
      defender:{name:row.defender_name,coordinates:row.target}};
    if(type==="alien")battle.defender={name:t("Alien Base","Извънземна база")+" "+row.level,kind:"alien",coordinates:row.target};
    if(type==="orange"){
      battle.attacker={name:incomingAttacker({...row,faction:"orange"},t),kind:"orange",commanderId:row.commander_id,
        coordinates:{x:row.origin_x,y:row.origin_y}};
      battle.defender={coordinates:{x:row.x,y:row.y}};
    }
    if(type==="mothership"){
      battle.defender={name:t("Alien Command Ship","Команден кораб на извънземните"),kind:"alien"};
      battle.result={xpEarned:row.xp,knights:row.knights};
    }
    return <VisualCombatReport key={type+":"+row.id} battle={battle} forward={shareControls(type,row.id,true)}>{details}</VisualCombatReport>;
  };
  const reportTime=r=>Number(r.resolved_at??r.returnedAt??r.sentAt??r.report?.scoutedAt??r.arrives_at)||0;
  const selectedReports=activeTab==="economy"?(economyTab==="trade"?tradeReports:gathering):activeTab==="espionage"?scoutReports:militaryTab==="player"?allPlayer:militaryTab==="orange"?orangeEmpireReports:alienReports.filter(x=>x.type===militaryTab).map(x=>x.report);
  const orderedReports=[...selectedReports].sort((a,b)=>reportTime(b)-reportTime(a)||Number(b.id)-Number(a.id));
  const pageCount=Math.max(1,Math.min(20,Math.ceil(orderedReports.length/5)));
  const currentPage=Math.min(page,pageCount);
  const visibleReports=orderedReports.slice((currentPage-1)*5,currentPage*5);
  return <div className="combat-inbox-overlay" style={overlay} onClick={onClose}><section role="dialog" aria-modal="true" aria-label={t("Reports","Доклади")} className="combat-inbox-panel" style={panel} onClick={e=>e.stopPropagation()}>
    <header style={header}><span title={t("Latest 100 reports across all categories","Последните 100 доклада от всички категории")}>{t("REPORTS","ДОКЛАДИ")}</span><button aria-label={t("Close reports","Затвори докладите")} onClick={onClose} style={close}>×</button></header>
    <div className="combat-inbox-scroll" style={{padding:"clamp(8px,2vw,20px)"}}>
      {error&&<p role="alert">{localLabel(error)}</p>}{!data&&!error&&<p>{t("Loading reports…","Зареждане на докладите…")}</p>}
      {data&&<div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16}}>
        <button type="button" onClick={()=>selectTab("military")} style={{...tabButton,background:activeTab==="military"?"#24629b":"#293443"}}>{t("Military","Военни")}{badge(countFor("player","alien","mothership","orange"))}</button>
        <button type="button" onClick={()=>selectTab("espionage")} style={{...tabButton,background:activeTab==="espionage"?"#24629b":"#293443"}}>🔎 {t("Espionage","Шпионажи")}{badge(countFor("scout"))}</button>
        <button type="button" onClick={()=>selectTab("economy")} style={{...tabButton,background:activeTab==="economy"?"#24629b":"#293443"}}>{t("Economy","Икономика")}{badge(countFor("gathering","trade"))}</button>
        <button type="button" onClick={()=>selectTab("invasion")} style={{...tabButton,background:activeTab==="invasion"?"#24629b":"#293443"}}>{localLabel("Alien Invasion")}{badge(countFor("invasion"))}</button>
      </div>}
      {activeTab==="invasion"&&<InvasionReports api={api} userId={userId} inline/>}
      {data&&activeTab==="economy"&&<div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:12}}>
        {[["gathering",t("Mine returns","Връщане от мини")],["trade",t("Trade","Търговия")]].map(([key,label])=>
          <button key={key} type="button" style={{...tabButton,background:economyTab===key?"#24629b":"#293443"}}
            onClick={()=>{setEconomyTab(key);setPage(1);}}>{label}{badge(countFor(key))}</button>)}
      </div>}
      {data&&activeTab==="military"&&<><div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:12}}>
        {[["player",t("Player battles","Битки с играчи")],["alien",t("Alien bases","Извънземни бази")],["mothership",t("Command ship","Команден кораб")],["orange",t("Orange Empire","Orange Empire")]].map(([key,label])=><button key={key} type="button" style={{...tabButton,background:militaryTab===key?"#24629b":"#293443"}} onClick={()=>{setMilitaryTab(key);setPage(1);}}>{label}{badge(countFor(key))}</button>)}
      </div>{militaryTab==="player"&&activeIncoming.length>0&&<section className="combat-inbox-incoming"><h2>{t("Attacks in progress","Походи към теб")}</h2>{activeIncoming.map(incomingMarch)}</section>}</>}

      {data&&activeTab!=="invasion"&&visibleReports.length===0&&<p>{t("No reports yet.","Все още няма доклади.")}</p>}
      {data&&activeTab==="military"&&militaryTab==="player"&&visibleReports.map(row=>visual("player",row,playerReport(row)))}
      {data&&activeTab==="military"&&militaryTab==="alien"&&visibleReports.map(row=>visual("alien",row,alienReport(row)))}
      {data&&activeTab==="military"&&militaryTab==="mothership"&&visibleReports.map(row=>visual("mothership",row,mothershipReport(row)))}
      {data&&activeTab==="military"&&militaryTab==="orange"&&visibleReports.map(report=>visual("orange",report,<article style={card}>
            <h3>{t("The Orange Empire","Orange Empire")} · {report.commander_id===10?t("Emperor","Император"):t("Commander","Командир")+" "+report.commander_id} · {coordinateLink(report.x,report.y)}</h3>
            <p>{new Date(report.arrives_at).toLocaleString(locale)} · {report.result.cancelled?t("Attack cancelled","Нападението е отменено"):report.result.victory?t("Orange Empire victory","Победа за Orange Empire"):t("Defense held","Защитата устоя")}</p>
            <BattleArmySummary result={report.result} />
            <DesertionReport report={report.result.report} recorded={!!report.result.traceVersion} />
            {!report.result.cancelled&&<FullBattleReport result={report.result} />}
            {report.result.defenseRewards?.length>0&&<details>
              <summary>{t("Defense victory rewards","Награди при успешна защита")}</summary>
              {report.result.defenseRewards.map(reward=><section key={reward.userId}>
                <h4>{reward.name}</h4>
                <p>{t("Effective damage","Ефективни щети")} {Number(reward.damage).toLocaleString(locale,{maximumFractionDigits:2})} · {t("Credited enemy population killed","Отчетена елиминирана противникова популация")} {reward.creditedPopulation.toLocaleString(locale)}</p>
                <p>{t("Combat XP","Боен опит")} {reward.xp.toLocaleString(locale)} · {t("Personal alliance points","Лични алиансни точки")} {reward.alliancePoints.toLocaleString(locale)}</p>
                <p>{Object.entries(reward.resources).map(([resource,amount])=>`${localLabel(resource)} ${amount.toLocaleString(locale)}`).join(" · ")}</p>
                <p>{localLabel(reward.equipment.slot)} · {localLabel(reward.equipment.rarity)} · {t("Level","Ниво")} {reward.equipment.level} · {t("Bonuses","Бонуси")} {reward.equipment.effects.length}</p>
              </section>)}
            </details>}
            {report.result.loot&&<p><strong>{t("Resources plundered","Отнети ресурси")}:</strong> {lootSummary(report.result)}</p>}
          </article>))}
      {data&&activeTab==="espionage"&&visibleReports.map(espionageReport)}
      {data&&activeTab==="economy"&&(economyTab==="gathering"?visibleReports.map(gatheringReport):visibleReports.map(report=><article key={report.id} style={card}>
        <h3>{t("Trade report","Търговски доклад")} · {report.sender}</h3>
        <time>{new Date(report.sentAt).toLocaleString(locale)}</time>
        <p>{localizedMessageBody(report.body,"trade",language,localLabel)}</p>
        {shareControls("trade",report.id)}
      </article>))}
    </div>
      {data&&activeTab!=="invasion"&&pageCount>1&&<nav aria-label={t("Report pages","Страници с доклади")} className="combat-inbox-pages"><button type="button" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>{t("Previous","Предишна")}</button><div className="combat-inbox-page-numbers">{Array.from({length:pageCount},(_,i)=><button key={i+1} type="button" aria-current={currentPage===i+1?"page":undefined} onClick={()=>setPage(i+1)}>{i+1}</button>)}</div><button type="button" disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}>{t("Next","Следваща")}</button></nav>}
    </section></div>;
}
const tabButton={border:"1px solid #64839a",borderRadius:6,color:"white",padding:"9px 14px",cursor:"pointer",fontWeight:"bold"};
const overlay={position:"fixed",inset:0,zIndex:10000,background:"rgba(0,0,0,.8)",display:"grid",gridTemplateColumns:"minmax(0,1fr)",placeItems:"center",padding:12};
const panel={width:"min(100%,1050px)",boxSizing:"border-box",background:"#c5d9e8",border:"3px solid #6a94ad",color:"#122c42",overflow:"hidden",boxShadow:"0 10px 40px #000"};
const header={position:"sticky",top:0,display:"flex",alignItems:"center",justifyContent:"space-between",background:"#234057",color:"#f4fbff",padding:"14px 20px",fontSize:22};
const close={background:"red",color:"white",border:0,fontSize:28,fontWeight:"bold",width:44,height:44,cursor:"pointer"};
const card={border:"1px solid #64839a",borderRadius:10,background:"#182c3e",color:"#eef5ff",padding:"12px 16px",marginBottom:12,lineHeight:1.7};
