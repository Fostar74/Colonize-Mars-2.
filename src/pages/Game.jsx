import "./LabyrinthEntrance.css";
import marketProducts from "../shared/allianceMarket";
import LabyrinthCrystals,{labyrinthCrystalLabels,novaArt} from "../shared/LabyrinthCrystals";
import {canStartHospitalTreatment} from "../shared/hospitalTreatment";
import {IncomingAttackTiming,incomingAttacker} from "../shared/IncomingAttacks";
import OrangeEmpireRules from "../shared/OrangeEmpireRules";
import FortressEntrance from "../shared/FortressEntrance";
import EventCountdown from "../shared/EventCountdown";
import InvasionStandings from "../shared/InvasionStandings";
import InvasionStartButton, {canLeadInvasion} from "../shared/InvasionStartButton";
import ChangeUsername from "../shared/ChangeUsername";
import InvasionReports from "../shared/InvasionReports";
import ResourceTransferForm,{canSendResources} from "../shared/ResourceTransferForm";
import { createPortal } from "react-dom";
import { LanguageOptions, useLanguage } from "../language";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import StructurePanel from "./StructurePanel";
import BattleSimulator from "./BattleSimulator";
import CyberKnightPanel from "./CyberKnightPanel";
import Quests from "./Quests";
import AlliancePanel,{AllianceNavigation} from "./AlliancePanel";
import Rankings from "./Rankings";
import MessagePanel from "./MessagePanel";
import PlayerTalents from "./PlayerTalents";
import Inventory from "./Inventory";
import ReportsPanel from "./ReportsPanel";
import InformationPanel from "./InformationPanel";
import SettingsDialog from "./SettingsDialog";

import "./Game.css";
import EarthBase from "./EarthBase";
import usePlayerNotifications from "../utils/usePlayerNotifications";
import {importLocalReportReads} from "../shared/reportReads";
import {gatheringReportNoticeText,isGatheringReportNotice} from "../shared/gatheringReports";
import useAllianceMessageReads from "../utils/useAllianceMessageReads";
import {useNotificationReads} from "../utils/useNotificationReads";
import labyrinthKnightArt from "../images/cyber-knight-continues.jpg";
import labyrinthMonsterArt from "../images/labyrinth-monster.svg";
import AVATARS from "../shared/avatarCatalog";
import PlayerAvatar from "../shared/PlayerAvatar";
// Restore the original Mars aircraft artwork on both desktop and mobile.



const hospitalReadStorageKey = userId => `colonize-mars-read-hospital-alerts:${userId}`;
const readHospitalAlertIds = userId => {
  try {
    const ids=JSON.parse(localStorage.getItem(hospitalReadStorageKey(userId))||`[]`);
    return new Set(Array.isArray(ids)?ids.map(String):[]);
  } catch {
    return new Set();
  }
};
const saveHospitalAlertIds = (userId,ids) => {
  if(!userId)return;
  try { localStorage.setItem(hospitalReadStorageKey(userId),JSON.stringify([...new Set(ids.map(String))])); } catch {}
};

const attackBannerKey = attack => attack.faction+":"+attack.id+":"+attack.launched_at;

function readDismissedAttackBanners(storageKey) {
  try {
    const keys=JSON.parse(localStorage.getItem(storageKey)||"[]");
    return new Set(Array.isArray(keys)?keys:[]);
  } catch {
    return new Set();
  }
}

function MarketPanel({mode,setMode}) {
  const [crystals,setCrystals]=useState({});
  const [offeredColor,setOfferedColor]=useState("yellow");
  const [requestedColor,setRequestedColor]=useState("blue");
  const [quantity,setQuantity]=useState("1");
  const [limits,setLimits]=useState({transaction:0,daily:0});
  const {locale,t,label}=useLanguage();
  const resources=["Gold","Iron","Water","Solar"];
  const empty=()=>({Gold:0,Iron:0,Water:0,Solar:0});
  const [offers,setOffers]=useState([]);
  const [offered,setOffered]=useState(empty);
  const [requested,setRequested]=useState(empty);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [userId]=useState(()=>sessionStorage.getItem("userId"));
  const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
  const headers={"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")};
  const refresh=async()=>{
    const response=await fetch(api+"/market/"+encodeURIComponent(userId),{headers,cache:"no-store"});
    const data=await response.json();
    if(!response.ok)throw Error(data.message||"Marketplace unavailable.");
    setOffers(data.offers||[]);
    setCrystals(data.crystals||{});
    setLimits(data.cargoLimits||{transaction:0,daily:0});
  };
  useEffect(()=>{refresh().catch(error=>setNotice(error.message));},[]);
  const send=async(path,body={})=>{
    setBusy(true);setNotice("");
    try{
      const response=await fetch(api+path,{method:"POST",headers,body:JSON.stringify({userId,...body})});
      const data=await response.json();if(!response.ok)throw Error(data.message||"Trade action failed.");
      await refresh();
      setNotice(path==="/market/offers"
        ? t("Offer published successfully.","Офертата е публикувана успешно.")
        : path.endsWith("/accept")
          ? t("Trade completed. Both players have been notified in Messages.","Сделката приключи. И двамата играчи получиха съобщение.")
          : mode==="crystals"
            ? t("Offer cancelled and crystals returned.","Офертата е отменена и кристалите са върнати.","Предложение отменено, кристаллы возвращены.")
            : t("Offer cancelled and resources returned.","Офертата е отменена и ресурсите са върнати."));
      setOffered(empty());setRequested(empty());setQuantity("1");window.dispatchEvent(new Event("game-progress-updated"));
    }catch(error){setNotice(error.message);}finally{setBusy(false);}
  };
  const total=obj=>Object.values(obj).reduce((sum,value)=>sum+Number(value||0),0);
  const format=obj=>resources.filter(key=>Number(obj?.[key]||0)>0).map(key=>Number(obj[key]).toLocaleString(locale)+" "+label(key)).join(" · ")||"—";
  const inputGrid=(values,setValues,title)=><section style={{padding:10,border:"1px solid #6a8193",borderRadius:8,margin:"10px 0"}}>
    <strong>{title}</strong><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8,marginTop:8}}>
      {resources.map(key=><label key={key} style={{display:"flex",flexDirection:"column",gap:4,fontSize:13}}>{label(key)}
        <input type="number" min="0" max={limits.transaction} value={values[key]} onChange={e=>setValues(old=>({...old,[key]:Math.max(0,Math.min(limits.transaction,Math.floor(Number(e.target.value)||0)))}))}/>
      </label>)}
    </div><small>{t("Total","Общо")}: {total(values).toLocaleString(locale)} / {limits.transaction.toLocaleString(locale)}</small>
  </section>;
  const crystalMode=mode==="crystals";
  const shownOffers=offers.filter(offer=>Boolean(offer.crystalTrade)===crystalMode);
  const available=crystals[offeredColor]||0;
  const quantityNumber=Number(quantity);
  const crystalChoices=labyrinthCrystalLabels.map(([id,en,bg,ru])=><option key={id} value={id}>{t(en,bg,ru)}</option>);
  const crystalAmount=(color,count)=>{
    const name=labyrinthCrystalLabels.find(row=>row[0]===color);
    return name&&<span style={{display:"inline-flex",alignItems:"center",gap:4}}>
      <img src={novaArt+"/crystal-"+color+".webp"} width="24" height="24" alt=""/>
      {Number(count).toLocaleString(locale)} {t(...name.slice(1))}
    </span>;
  };
  return <div style={{color:"#f5f0e6"}}>
    <div role="group" aria-label={t("Marketplace mode","Вид размяна","Вид обмена")} style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <button type="button" aria-pressed={!crystalMode} onClick={()=>{setMode("resources");setNotice("");}}>{t("Resources","Ресурси","Ресурсы")}</button>
      <button type="button" aria-pressed={crystalMode} onClick={()=>{setMode("crystals");setNotice("");}}>{t("Crystal exchange","Размяна на кристали","Обмен кристаллов")}</button>
    </div>
    {crystalMode?<section>
      <p>{t("Exchange two different crystal colors 1:1. Both players need a level 3 Cargo Depot.","Размени два различни цвята кристали 1:1. И двамата играчи трябва да имат Товарно депо ниво 3.","Обменивайте кристаллы двух разных цветов 1:1. Обоим игрокам нужен грузовой склад 3-го уровня.")}</p>
      <LabyrinthCrystals balances={crystals}/>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",margin:"10px 0"}}>
        <label>{t("You offer","Ти предлагаш","Вы предлагаете")} <select value={offeredColor} onChange={e=>setOfferedColor(e.target.value)}>{crystalChoices}</select></label>
        <label>{t("You request in exchange","Искаш в замяна","Вы запрашиваете взамен")} <select value={requestedColor} onChange={e=>setRequestedColor(e.target.value)}>{crystalChoices}</select></label>
        <label>{t("Quantity per side","Количество от всяка страна","Количество с каждой стороны")} <input type="number" min="1" max={available} step="1" value={quantity} onChange={e=>setQuantity(e.target.value)} style={{width:"6rem"}}/></label>
      </div>
      <button type="button" disabled={busy||offeredColor===requestedColor||!Number.isSafeInteger(quantityNumber)||quantityNumber<1||quantityNumber>available}
        onClick={()=>send("/market/offers",{crystals:{offeredColor,requestedColor,quantity:quantityNumber}})}>{t("Publish offer","Публикувай оферта")}</button>
    </section>:<>
    <p>{t("Create a barter offer. Offered resources are reserved until it is accepted or you cancel it. Both players need a level 3 Cargo Depot.","Създай бартерна оферта. Предложените ресурси се запазват, докато бъде приета или отменена. И двамата играчи трябва да имат Товарно депо ниво 3.")}</p>
    <p>{t("Transaction capacity","Капацитет на сделка")}: {limits.transaction.toLocaleString(locale)} · {t("Daily transfer limit","Дневен лимит за изпращане на ресурси")}: {Number(limits.used||0).toLocaleString(locale)} / {limits.daily.toLocaleString(locale)}</p>
    {inputGrid(offered,setOffered,t("You offer","Ти предлагаш"))}
    {inputGrid(requested,setRequested,t("You request in exchange","Искаш в замяна"))}
    <button type="button" disabled={busy||total(offered)<=0||total(requested)<=0||total(offered)>limits.transaction||total(requested)>limits.transaction}
      onClick={()=>send("/market/offers",{offered,requested})}>{t("Publish offer","Публикувай оферта")}</button>
    </>}
    {notice&&<p role="status">{label(notice)}</p>}
    <h3>{t("Marketplace offers","Оферти на пазара")}</h3>
    {!shownOffers.length&&<p>{t("No offers yet.","Все още няма оферти.")}</p>}
    <div style={{display:"grid",gap:10}}>
      {shownOffers.map(offer=><article key={offer.id} style={{padding:12,background:"#20384d",border:"1px solid #668196",borderRadius:8}}>
        <strong>#{offer.id} · {t("Seller:","Продавач:")} {offer.seller_name}</strong>
        <div style={{marginTop:6}}><b>{t("Offers:","Предлага:")}</b> {offer.crystalTrade?crystalAmount(offer.crystalTrade.offeredColor,offer.crystalTrade.quantity):format(offer.offeredResources)}</div>
        <div><b>{t("Wants:","Иска:")}</b> {offer.crystalTrade?crystalAmount(offer.crystalTrade.requestedColor,offer.crystalTrade.quantity):format(offer.requestedResources)}</div>
        <div style={{display:"flex",gap:8,marginTop:8}}>
          {offer.status==="open"&&String(offer.seller_id)!==String(userId)&&<button disabled={busy||(offer.crystalTrade&&(crystals[offer.crystalTrade.requestedColor]||0)<offer.crystalTrade.quantity)} onClick={()=>send("/market/offers/"+offer.id+"/accept")}>{t("Accept offer","Приеми офертата")}</button>}
          {offer.status==="open"&&String(offer.seller_id)===String(userId)&&<button disabled={busy} onClick={()=>send("/market/offers/"+offer.id+"/cancel")}>{offer.crystalTrade?t("Cancel and return crystals","Отмени и върни кристалите","Отменить и вернуть кристаллы"):t("Cancel and return resources","Отмени и върни ресурсите")}</button>}
          {offer.status!=="open"&&<span>{offer.status==="accepted"?t("Accepted","Приета"):t("Cancelled","Отменена")}</span>}
        </div>
      </article>)}
    </div>
  </div>;
}

function HospitalPanel() {
  const {locale,t,label}=useLanguage();
  const [entries,setEntries]=useState([]);
  const [ready,setReady]=useState({});
  const [amounts,setAmounts]=useState({});
  const pendingHospitalMobilizations=useRef(new Map());
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [tick,setTick]=useState(Date.now());
  const [speedups,setSpeedups]=useState({});
  const userId=sessionStorage.getItem("userId");
  const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
  const headers={"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")};
  const refresh=async()=>{
    const response=await fetch(api+"/hospital/"+encodeURIComponent(userId),{headers,cache:"no-store"});
    const data=await response.json();if(!response.ok)throw Error(data.message||"Hospital unavailable.");
    setEntries(data.entries||[]);
    setReady(data.ready||{});
    setSpeedups(data.speedups||{});
  };
  useEffect(()=>{refresh().catch(error=>setNotice(error.message));const timer=setInterval(()=>{setTick(Date.now());refresh().catch(()=>{});},5000);return()=>clearInterval(timer);},[]);
  const treat=async()=>{
    setBusy(true);setNotice("");
    try{
      const response=await fetch(api+"/hospital/treat",{method:"POST",headers,body:JSON.stringify({userId})});
      const data=await response.json();if(!response.ok)throw Error(data.message||"Could not start treatment.");
      await refresh();
      setNotice(data.queued?t("Treatment queued after the current batch.","Лечението е добавено след текущата опашка."):t("Treatment started. The recovery time is shown above.","Лечението започна. Времето за възстановяване е показано по-горе."));
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch(error){setNotice(error.message);}finally{setBusy(false);}
  };
  const applySpeedup=async(item)=>{
    setBusy(true);setNotice("");
    try{
      const response=await fetch(api+"/inventory/use-item",{method:"POST",headers,body:JSON.stringify({userId,item,amount:1})});
      const data=await response.json();
      if(!response.ok)throw Error(data.message);
      await refresh();
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch(error){setNotice(label(error.message));}finally{setBusy(false);}
  };
  const mobilize=async(unit)=>{
    setBusy(true);setNotice("");
    try{
      const amount=Number(amounts[unit]||ready[unit]);
      const key=unit+":"+amount;
      if(!pendingHospitalMobilizations.current.has(key))pendingHospitalMobilizations.current.set(key,crypto.randomUUID());
      const response=await fetch(api+"/hospital/mobilize",{method:"POST",headers,
        body:JSON.stringify({userId,unit,amount,requestId:pendingHospitalMobilizations.current.get(key)})});
      const data=await response.json();
      if(response.status<500)pendingHospitalMobilizations.current.delete(key);
      if(!response.ok)throw Error(data.message);
      setReady(data.ready);
      setAmounts(old=>({...old,[unit]:""}));
      setNotice(t("Healed troops mobilized.","Излекуваните войници са мобилизирани."));
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch(error){setNotice(label(error.message));}finally{setBusy(false);}
  };
  const waiting=entries.filter(canStartHospitalTreatment);
  const active=entries.find(entry=>entry.status==="healing");
  const total=entries.reduce((sum,entry)=>sum+Object.values(entry.wounded||{}).reduce((subtotal,count)=>subtotal+Number(count||0),0),0);
  const fmt=army=>Object.entries(army||{}).filter(([,count])=>Number(count)>0).map(([unit,count])=>Number(count).toLocaleString(locale)+" "+label(unit)).join(" · ")||"0";
  const remainingTime=healsAt=>{
    const total=Math.max(0,Math.ceil((Number(healsAt)-tick)/1000));
    const hours=Math.floor(total/3600);
    const minutes=Math.floor((total%3600)/60);
    const seconds=total%60;
    return hours+" "+t("h","ч.")+" "+minutes+" "+t("min","мин.")+" "+seconds+" "+t("sec","сек.");
  };
  const sourceName=source=>source==="orange-empire-defense"?t("Orange Empire defense","Защита срещу Orange Empire"):source==="player-support"?t("Alliance defense","Съюзническа защита"):source==="player-defense"?t("Base Defense","Защита на базата"):source==="player-attack"?t("Player Attack","Атака срещу играч"):source==="alien-base"?t("Alien Base Mission","Мисия срещу извънземна база"):source==="mothership"?t("Attack on the Alien Command Ship","Атака срещу командния кораб на извънземните"):label("Alien Invasion");
  const frame={color:"#38251c",padding:14,borderRadius:12,border:"3px solid #ab7149",background:"linear-gradient(145deg,#f3e4c8 0%,#e7c79d 48%,#d99463 100%)",boxShadow:"inset 0 0 0 2px rgba(255,255,255,.4)"};
  const card={margin:"10px 0",padding:12,background:"rgba(255,248,230,.84)",border:"1px solid #bb8b61",borderRadius:8};
  return <div style={frame}>
    <header style={{padding:"12px 14px",marginBottom:12,borderRadius:8,color:"#fff4df",background:"linear-gradient(90deg,#65331f,#a4492e,#65331f)",textAlign:"center"}}>
      <div style={{fontSize:12,letterSpacing:2}}>{t("EARTH BASE · MEDICAL DECK","БАЗА НА ЗЕМЯТА · МЕДИЦИНСКИ ОТСЕК")}</div>
      <h2 style={{margin:"5px 0"}}>✚ {t("Field Hospital","Полева болница")}</h2>
      <div>{t("Hospital capacity: Unlimited","Капацитет на болницата: Неограничен")} · {t("Wounded units:","Ранени войници:")} <strong>{total.toLocaleString(locale)}</strong></div>
    </header>
    {notice&&<p role="status" style={{padding:10,borderRadius:6,background:"rgba(255,255,255,.65)"}}>{label(notice)}</p>}
    {active&&<section style={{...card,border:"2px solid #b05d35"}}>
      <strong>{t("Treatment in progress","Лечението продължава")}</strong>
      <div>{t("Time remaining:","Оставащо време:")} {remainingTime(active.heals_at)}</div>
      <div>{fmt(active.wounded)}</div>
    </section>}
    {Object.keys(ready).length>0&&<section style={card}>
      <h3>{t("Healed troops ready to mobilize","Излекувани войници, готови за мобилизация")}</h3>
      {Object.entries(ready).map(([unit,count])=><div key={unit}>
        <label>{label(unit)} · {Number(count).toLocaleString(locale)}{" "}
          <input aria-label={t("Quantity","Количество")+" "+label(unit)} type="number" min="1" max={count}
            value={amounts[unit]??""} placeholder={String(count)} onChange={e=>setAmounts(old=>({...old,[unit]:e.target.value}))} />
        </label>{" "}
        <button type="button" disabled={busy} onClick={()=>mobilize(unit)}>{t("Mobilize","Мобилизирай")}</button>
      </div>)}
    </section>}
    {entries.map(entry=><article key={entry.id} style={card}>
      <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
        <strong>{sourceName(entry.source)}</strong>
        <span>{entry.status==="event"?t("Auto-recovery after event","Автоматично възстановяване след събитието"):entry.status==="healing"?t("In treatment","На лечение"):t("Waiting for treatment","Очакват лечение")}</span>
      </div>
      <div style={{marginTop:8}}><strong>{t("Wounded units:","Ранени войници:")}</strong> {fmt(entry.wounded)}</div>
      {canStartHospitalTreatment(entry)&&<div style={{marginTop:6}}>
        <div>{t("Treatment cost: Free","Цена на лечението: Безплатно")}</div>
        <div>{t("Treatment time follows the unit training time.","Времето за лечение съответства на времето за обучение на войниците.")}</div>
      </div>}
      {entry.status==="healing"&&<div>{t("Time remaining:","Оставащо време:")} {remainingTime(entry.heals_at)}</div>}
      {entry.status==="event"&&entry.recoveryAt&&<div>{t("Returns to the garrison after:","Войниците се връщат в гарнизона след:")} {new Date(entry.recoveryAt).toLocaleString(locale)}</div>}
    </article>)}
    {!entries.length&&<div style={card}>{t("No wounded troops. Your garrison is ready.","Няма ранени войници. Гарнизонът е в готовност.")}</div>}
    {!!waiting.length&&<button type="button" disabled={busy} onClick={treat} style={{padding:"11px 18px",border:0,borderRadius:7,color:"white",fontWeight:"bold",background:"#26853a",cursor:busy?"wait":"pointer",opacity:busy?.7:1}}>
      {busy?t("Adding to treatment queue…","Добавяне в опашката за лечение…"):active?t("Queue wounded troops","Добави ранените в опашката"):t("Treat wounded troops","Лекувай ранените войници")}
    </button>}
    {Object.entries(speedups).filter(([,count])=>count>0).map(([item,count])=><button key={item}
      type="button" disabled={!active||busy} onClick={()=>applySpeedup(item)}>
      {t(marketProducts[item].label,marketProducts[item].bg,marketProducts[item].ru)} · {count}
    </button>)}
    <p style={{fontSize:12,marginBottom:0}}>{t("Only 30% of troops lost in alien base and player battles are sent here. Treatment is free and takes the same time as training those units. Alien Invasion sends all casualties to the hospital. Remaining invasion casualties return automatically when your alliance finishes.","В болницата отиват 30% от загубените войници при битки с извънземни бази и играчи. Лечението е безплатно и отнема същото време като обучението на тези единици. Всички ранени от Извънземното нашествие отиват в болницата. Останалите ранени от нашествието се връщат автоматично, когато алиансът приключи участието си.")}</p>
  </div>;
}


function LabyrinthMap({labyrinth,busy,onMove,onBacktrack,t}){
  const rooms=labyrinth.mapRooms||[],byId=Object.fromEntries(rooms.map(room=>[room.id,room]));
  const corridors=labyrinth.corridors||{},step=62,offset=43;
  const position=room=>({x:offset+room.x*step,y:offset+room.y*step});
  const accessible=new Set((labyrinth.movesToday||0)>=(labyrinth.movesPerDay||10)?[]:(labyrinth.exits||[]).map(exit=>exit.id));
  const width=11*step+offset*2,height=11*step+offset*2;
  return <div style={{margin:"14px 0",padding:12,border:"1px solid #8064a3",borderRadius:14,background:"linear-gradient(145deg,#101629,#1b1325)"}}>
    <strong>🗺️ {t("Underground Labyrinth — your map","Подземен лабиринт — твоята карта")}</strong>
    <p style={{fontSize:12,color:"#c9c0df",margin:"8px 0"}}>{t("Only your discovered chambers and connecting corridors are visible. Dark stone marks unexplored areas. North ↑ · East → · South ↓ · West ←.","Виждаш само своите открити зали и свързващите ги коридори. Тъмният камък скрива неизследваните части. Север ↑ · Изток → · Юг ↓ · Запад ←.")}</p>
    <div style={{overflow:"auto",maxHeight:540,border:"2px solid #4c405b",borderRadius:9,background:"#090d17"}}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{width:Math.max(320,width),height,display:"block"}} role="img" aria-label={t("Underground labyrinth","Подземен лабиринт")}>
        <defs><pattern id="maze-stone" width="25" height="25" patternUnits="userSpaceOnUse"><rect width="25" height="25" fill="#111723"/><path d="M0 12H25M12 0V12M5 12V25" stroke="#1c2431" strokeWidth="1"/></pattern><radialGradient id="maze-floor"><stop stopColor="#334254"/><stop offset="1" stopColor="#202736"/></radialGradient></defs>
        <rect width={width} height={height} fill="url(#maze-stone)"/>
        {rooms.map(room=>{const p=position(room);return <rect key={"floor-"+room.id} x={p.x-22} y={p.y-22} width="44" height="44" rx="5" fill={room.visited?"url(#maze-floor)":"#171525"} stroke={room.visited?"#58657b":"#3a304e"} strokeWidth="3"/>;})}
        {Object.entries(corridors).flatMap(([id,exits])=>{const a=byId[id];if(!a)return [];return exits.filter(otherId=>byId[otherId]&&id<otherId).map(otherId=>{const b=byId[otherId],p=position(a),q=position(b),both=a.visited&&b.visited;return <g key={id+"-"+otherId}><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#090d17" strokeWidth="26"/><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={both?"#53677a":"#352b50"} strokeWidth="17" strokeDasharray={both?"none":"4 6"}/></g>;});})}
        {rooms.map(room=>{const p=position(room),canMove=(room.visited&&!room.current)||accessible.has(room.id);return <g key={room.id} onClick={()=>{if(busy||!canMove)return;room.visited?onBacktrack(room.id):onMove(room.id);}} style={{cursor:canMove&&!busy?"pointer":"default"}} role={canMove?"button":undefined} aria-label={room.id}>
          <rect x={p.x-19} y={p.y-19} width="38" height="38" rx="5" fill={room.current?"#8b692b":room.goal?"#913f76":room.visited?"#304a65":"#242037"} stroke={room.current?"#ffe3a1":room.goal?"#ff9ee2":canMove?"#bba3e9":"#556078"} strokeWidth={room.current?4:2}/>
          <text x={p.x} y={p.y+5} textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">{room.current?"♞":room.goal?"✚":room.visited?room.x+","+room.y:"?"}</text>
        </g>;})}
        <text x="16" y="23" fill="#d6c3ff" fontSize="15" fontWeight="bold">↑ N</text>
      </svg>
    </div>
    <p style={{fontSize:12,color:"#d6c9e8",marginTop:8}}>🟨 {t("Cyber Knight","Cyber Knight")} · 🟦 {t("Visited","Посетена")} · 🟪 {t("Unknown passage","Неизследван проход")} · 🩷 {t("Medicine, once discovered","Лекарство, след откриване")}</p>
    <p style={{fontSize:12,color:"#d6c9e8"}}>{t("Current coordinates","Текущи координати")}: <b>{byId[labyrinth.currentRoom]?.x??5}, {byId[labyrinth.currentRoom]?.y??5}</b> · {t("Depth","Дълбочина")} {labyrinth.currentDepth}/10</p>
  </div>;
}

export function EventsPanel({onOpenInventory,initialLabyrinth=false}) {
  const {locale,t,label}=useLanguage();
  const navigate=useNavigate();
  const [data,setData]=useState(null);
  const [motherShip,setMotherShip]=useState(null);
  const [hiddenFortress,setHiddenFortress]=useState(null);
  const [labyrinth,setLabyrinth]=useState(null);
  const [labyrinthBattle,setLabyrinthBattle]=useState(null);
  const [labyrinthImpact,setLabyrinthImpact]=useState(0);
  const [labyrinthOpen,setLabyrinthOpen]=useState(initialLabyrinth);
  const [labyrinthInside,setLabyrinthInside]=useState(false);
  const [labyrinthBusy,setLabyrinthBusy]=useState(false);
  const [labyrinthBatchProgress,setLabyrinthBatchProgress]=useState(null);
  const labyrinthWork=useRef(null);
  const labyrinthRevision=useRef(0);
  const [labyrinthNotice,setLabyrinthNotice]=useState("");
  const [labyrinthTick,setLabyrinthTick]=useState(Date.now());
  const [serverOffset,setServerOffset]=useState(null);
  const eventClock=serverOffset==null?null:labyrinthTick+serverOffset;

  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const userId=sessionStorage.getItem("userId");
  const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
  const headers={Authorization:"Bearer "+sessionStorage.getItem("authToken"),"Content-Type":"application/json"};
  const refresh=async()=>{
    const revision=labyrinthRevision.current;
    const requestedAt=Date.now();
    const response=await fetch(api+"/events/"+encodeURIComponent(userId),{headers,cache:"no-store"});
    const result=await response.json();
    if(!response.ok)throw Error(result.message||"Events unavailable.");
    const receivedAt=Date.now();
    if(Number.isFinite(result.serverTime)){
      setServerOffset(result.serverTime-(requestedAt+receivedAt)/2);
      setLabyrinthTick(receivedAt);
    }
    setData(result.saturdayInvasion);
    setMotherShip(result.motherShip||null);
    setHiddenFortress(result.hiddenFortress||null);
    if(labyrinthWork.current||revision!==labyrinthRevision.current)return;
    const battleResponse=await fetch(api+"/events/labyrinth/battle",{method:"POST",headers,body:JSON.stringify({userId:Number(userId),action:"status"})});
    const battleResult=battleResponse.ok?await battleResponse.json():null;
    if(labyrinthWork.current||revision!==labyrinthRevision.current)return;
    setLabyrinth(battleResult?.status||result.labyrinth||null);
    if(battleResult)setLabyrinthBattle(battleResult.battle||null);
  };
  useEffect(()=>{
    refresh().catch(error=>setNotice(error.message));
    const update=()=>refresh().catch(()=>{});
    const timer=setInterval(update,10000);
    const tick=setInterval(()=>setLabyrinthTick(Date.now()),1000);
    window.addEventListener("game-progress-updated",update);
    return()=>{labyrinthWork.current=null;labyrinthRevision.current++;clearInterval(timer);clearInterval(tick);
      window.removeEventListener("game-progress-updated",update);};

  },[]);
  const beginLabyrinthWork=()=>{
    if(labyrinthWork.current)return null;
    const revision=++labyrinthRevision.current;
    labyrinthWork.current=revision;
    setLabyrinthBusy(true);setLabyrinthNotice("");
    return revision;
  };
  const endLabyrinthWork=revision=>{
    if(labyrinthWork.current!==revision)return;
    labyrinthWork.current=null;
    setLabyrinthBusy(false);
  };
  const restart=async()=>{
    setBusy(true);setNotice("");
    try{
      const response=await fetch(api+"/events/saturday-invasion/restart",{method:"POST",headers,body:JSON.stringify({userId:Number(userId)})});
      const result=await response.json();
      if(!response.ok)throw Error(result.message||"The event could not be restarted.");
      setNotice(t("Event restarted from wave 1. Troops wounded in the previous run have been returned.","Събитието е рестартирано от вълна 1. Войниците, ранени в предишното участие, са върнати."));
      await refresh();
    }catch(error){setNotice(error.message);}
    finally{setBusy(false);}
  };
  const formatDuration=ms=>{
    const seconds=Math.ceil(ms/1000), days=Math.floor(seconds/86400), hours=Math.floor(seconds/3600)%24;
    const minutes=Math.floor(seconds/60)%60, remaining=seconds%60;
    return [[days,t("d","д")],[hours,t("h","ч")],[minutes,t("min","мин")],[remaining,t("s","сек")]]
      .filter(([value],index)=>value||index===3).map(([value,suffix])=>value.toLocaleString(locale)+" "+suffix).join(" ");
  };
  const crystalLabel={yellow:t("yellow","жълт"),blue:t("blue","син"),orange:t("orange","оранжев"),purple:t("purple","лилав")};
  const replayClearedLabyrinthRoom=async(room,automaticId)=>{
    const revision=beginLabyrinthWork();
    if(!revision)return;
    try{
      if(labyrinthBattle&&!automaticId){
        const leave=await fetch(api+"/events/labyrinth/battle",{method:"POST",headers,body:JSON.stringify({userId:Number(userId),action:"retreat"})});
        const left=await leave.json();
        if(!leave.ok||left.error)throw Error(left.message||left.error||"Could not leave current battle.");
        setLabyrinthBattle(null);
        if(left.status)setLabyrinth(left.status);
      }
      let result;
      do{
        const response=await fetch(api+"/events/labyrinth/mission",{method:"POST",headers,body:JSON.stringify({userId:Number(userId),room,automaticId})});
        result=await response.json();
        if(!response.ok||result.error)throw Error(result.message||result.error||t("Automatic battle failed.","Автоматичната битка е неуспешна."));
        if(result.status)setLabyrinth(result.status);
        setLabyrinthBattle(result.battle||null);
        automaticId=result.battle?.automaticId;
      }while(automaticId);
      if(!result.victory&&!result.defeat)return;
      setLabyrinthNotice((result.victory?t("VICTORY","ПОБЕДА"):t("DEFEAT","ЗАГУБА"))+" · "+(result.monster?.name||"")+" · "+(result.victory?"+ "+Number(result.gainedHp).toLocaleString(locale)+" "+t("HP","живот"):"0 "+t("HP","живот"))+(result.crystalReward?" · "+({yellow:"💛",blue:"💙",orange:"🧡",purple:"💜"}[result.crystalReward]||"💎")+" +1 "+t("crystal","кристал"):""));
    }catch(error){setLabyrinthNotice(error.message);}
    finally{endLabyrinthWork(revision);}
  };
  const displayedMonster=labyrinthBattle?.monster||labyrinth?.monster;
  const lastLabyrinthAction=labyrinthBattle?.log?.findLast(entry=>entry.actor==="knight");
  const lastLabyrinthCounter=labyrinthBattle?.log?.findLast(entry=>entry.actor==="monster");
  const labyrinthPortrait=(()=>{
    const room=labyrinthBattle?.room||labyrinth?.room||1;
    const stage=Math.ceil(room/10);
    if(stage===30){
      // The final chamber uses Helen's original portrait before her first counterattack.
      // Every monster strike reveals the next cursed form; victory restores Helen.
      if(room===300){
        if(labyrinthBattle?.monster?.door==="left")return "/labyrinth-monsters/floor-30-1.webp";
        if(labyrinthBattle?.monster?.door==="right")return "/labyrinth-monsters/floor-30-2.webp";
        const attacks=(labyrinthBattle?.log||[]).filter(entry=>entry.actor==="monster").length;
        return attacks>0?"/labyrinth-monsters/helen-curse-"+(((attacks-1)%5)+1)+".webp":"/labyrinth-monsters/floor-30-3.webp";
      }
      return "/labyrinth-monsters/floor-30-1.webp";
    }
    return "/labyrinth-monsters/floor-"+String(stage).padStart(2,"0")+".webp";
  })();
  const requestLabyrinthAction=async(action,room,expectedBattle,strikes,door)=>{
    const response=await fetch(api+"/events/labyrinth/battle",{method:"POST",headers,
      body:JSON.stringify({userId:Number(userId),action,room,expectedBattle,strikes,door})});
    const result=await response.json();
    if(result.status){
      setLabyrinthBattle(result.battle||null);
      setLabyrinth(result.status);
    }
    if(!response.ok||result.error)throw Error(result.message||result.error||t("Battle action failed.","Действието в битката е неуспешно."));
    return result;
  };
  const showLabyrinthResult=result=>{
    if(result.testReset)setLabyrinthNotice(t("Test battles reset. Earned HP and progress preserved.","Тестовите опити са възстановени. Бонусът към живота и напредъкът са запазени."));
    if(result.medicineFound&&result.victory)setLabyrinthNotice(t("Helen is freed! Nova’s medicine is found.","Хелена е освободена! Лекарството за Nova е намерено.","Елена освобождена! Лекарство для Новы найдено."));
    else if(result.victory)setLabyrinthNotice(t("VICTORY!","ПОБЕДА!")+" +"+Number(result.gainedHp).toLocaleString(locale)+" "+t("HP","живот")+(result.crystalReward?" · "+({yellow:"💛",blue:"💙",orange:"🧡",purple:"💜"}[result.crystalReward]||"💎")+" +1 "+t("crystal","кристал"):""));
    if(result.defeat)setLabyrinthNotice(t("DEFEAT","ЗАГУБА"));
    if(result.retreated)setLabyrinthNotice(t("Battle left. Your daily attempt is spent, but you can now replay cleared rooms.","Напусна битката. Дневният опит е изразходван, но вече можеш да преиграваш вече преминати зали."));
  };
  const labyrinthCombat=async(action,room,door)=>{
    const revision=beginLabyrinthWork();
    if(!revision)return;
    try{
      const result=await requestLabyrinthAction(action,room,undefined,undefined,door);
      if(action==="strike"||action==="attack"||action==="critical"){
        setLabyrinthImpact(n=>n+1);
        await new Promise(resolve=>setTimeout(resolve,1700));
      }
      showLabyrinthResult(result);
    }catch(error){setLabyrinthNotice(error.message);}
    finally{endLabyrinthWork(revision);}
  };
  const attackRepeatedly=async(total,strikes)=>{
    if(!labyrinthBattle||labyrinthBattle.knightHp<=0||labyrinthBattle.monsterHp<=0)return;
    const revision=beginLabyrinthWork();
    if(!revision)return;
    let battle=labyrinthBattle,completed=0;
    setLabyrinthBatchProgress({completed,total});
    try{
      while(completed<total&&labyrinthWork.current===revision&&battle&&battle.knightHp>0&&battle.monsterHp>0){
        const {battleId,startedAt,room,round}=battle;
        const result=await requestLabyrinthAction("strike",undefined,{battleId,startedAt,room,round},strikes);
        if(labyrinthWork.current!==revision)return;
        setLabyrinthImpact(n=>n+1);
        if(result.victory||result.defeat){showLabyrinthResult(result);return;}
        completed+=strikes??1;
        setLabyrinthBatchProgress({completed,total});
        battle=result.battle;
      }
      if(labyrinthWork.current===revision)setLabyrinthNotice(t(
        completed+"/"+total+" attacks completed.","Изпълнени атаки: "+completed+"/"+total+"."
      ));
    }catch(error){
      if(labyrinthWork.current===revision)setLabyrinthNotice(error.message);
    }finally{
      if(labyrinthWork.current===revision){
        setLabyrinthBatchProgress(null);
        endLabyrinthWork(revision);
      }
    }
  };
  const labyrinthAction=async(path,payload,successText)=>{
    const revision=beginLabyrinthWork();
    if(!revision)return;
    try{const response=await fetch(api+path,{method:"POST",headers,body:JSON.stringify({userId:Number(userId),...payload})});const result=await response.json();if(!response.ok)throw Error(result.message||"Labyrinth action failed.");setLabyrinth(result.status);setLabyrinthNotice(successText);}
    catch(error){setLabyrinthNotice(error.message);}
    finally{endLabyrinthWork(revision);}
  };
  if(!data)return <div><p>{label(notice)||t("Loading events…","Зареждане на събитията…")}</p></div>;
  return <div style={{color:"#eef6ff",padding:12,minWidth:0}}>
    <h2>{label("Alien Invasion")}</h2>
    <div className="event-countdown-grid">
      <EventCountdown title={t("Saturday Alien Invasion","Съботно извънземно нашествие")}
        clock={eventClock} schedule={data.regularSchedule}
        remainingAttempts={data.regularSchedule?.attemptsRemaining}/>
      <EventCountdown title={t("Alien Command Ship","Команден кораб на извънземните")}
        clock={eventClock} schedule={motherShip?.schedule} remainingAttempts={motherShip?.attacksRemaining}/>
    </div>
    {data.active&&(!data.alliance?.run||data.alliance.testAttempts?.remaining>0&&data.alliance.run.status==="completed")&&<p>{t("Awaiting alliance leader activation","Очаква активиране от лидера")}</p>}
    {!data.active&&data.settled&&<p>{t("Event results are final","Класирането е окончателно")}</p>}
    {data.alliance?.testAttempts&&<EventCountdown title={t("NOVA LEGION Sunday invasion tests","Неделни тестове на NOVA LEGION")}
      clock={eventClock} schedule={data} oneTime/>}
    {data.alliance?.testAttempts&&<p>{t("NOVA LEGION test runs are separate from weekly standings and prizes.","Тестовите участия на NOVA LEGION са отделни от седмичното класиране и наградите.")}</p>}
    {!data.alliance?.testAttempts&&<p>{t("Alliance prizes are awarded at the Sunday 00:00 UTC reset after all alliances finish: 1st place 50,000, 2nd 30,000, 3rd 15,000 of EACH resource for each member with points. Prizes are saved in Inventory and can be withdrawn later.","Наградите се раздават при ресета в неделя в 00:00 UTC, след като приключат всички алианси: 1-во място 50 000, 2-ро 30 000, 3-то 15 000 от ВСЕКИ ресурс за всеки член с точки. Наградите се пазят в Инвентара и могат да се изтеглят по-късно.")}</p>}
    {data.reward&&<p role="status" style={{fontWeight:700}}>🎁 {t("Reward deposited in Inventory","Наградата е добавена в Инвентара")}: #{data.reward.rank} · {Number(data.reward.amountEach).toLocaleString(locale)} {t("of each resource","от всеки ресурс")}. <button type="button" onClick={onOpenInventory}>{t("Open Inventory","Отвори Инвентара")}</button></p>}
    <p>{t("The first alien wave launches immediately from an alien base and reaches each participating alliance member after two minutes. The next wave can launch after the previous attack resolves. Alliance reinforcements sent to an active participant arrive in 30 seconds. The event ends when all participants are eliminated or wave 20 is completed.","Първата извънземна вълна потегля веднага от извънземна база и достига всеки участващ член на алианса след две минути. Следващата вълна може да потегли след приключването на предишната атака. Подкрепленията към участник пристигат за 30 секунди. Събитието приключва, когато всички участници бъдат елиминирани или бъде завършена вълна 20.")}</p>
    {data.alliance&&<div style={{border:"1px solid #789",borderRadius:8,padding:10,marginBottom:12}}>
      <strong>{data.alliance.name}</strong>
      {data.alliance.run&&<span> · {data.alliance.run.status==="active"?t("Invasion in progress","Нашествието е в ход"):t("Alliance participation completed","Алиансът приключи участието си")}</span>}
      <InvasionStartButton api={api} userId={userId} headers={headers} role={data.alliance.role} status={data} onRefresh={refresh}/>
      {data.active&&data.alliance.run&&!data.alliance.testAttempts&&canLeadInvasion(data.alliance.role)&&<div style={{marginTop:8}}><button type="button" disabled={busy} onClick={restart}>{busy?t("Restarting…","Рестартиране…"):t("Restart from wave 1","Рестартирай от вълна 1")}</button></div>}
      {data.myResult&&<div style={{marginTop:8,padding:10,borderRadius:8,background:"rgba(30,50,70,.7)"}}>
        <p style={{margin:"0 0 6px"}}>{t("Your rank","Твоето място")}: #{data.myResult.rank} · {t("points","точки")}: {Number(data.myResult.score||0).toLocaleString(locale)} · {data.myResult.eliminated?t("Eliminated","Елиминиран"):t("Still defending","Продължаваш защитата")}</p>
        <p style={{margin:"0 0 6px"}}>{t("Waves resolved","Приключили вълни")}: {Number(data.myResult.waves||0)} / 20</p>
        {!data.myResult.supportOnly&&<p>{t("Defeats","Поражения")}: {data.myResult.defeats==null?t("Unavailable","Няма данни"):`${data.myResult.defeats}/2`}</p>}
        {data.myResult.lastBattle&&<p style={{margin:"0 0 6px"}}>{t("Last attack","Последна атака")} · {t("Alien base level","Ниво на извънземната база")} {data.myResult.lastBattle.level}: {Number(data.myResult.lastBattle.alienCasualties||0).toLocaleString(locale)} {t("aliens eliminated","извънземни елиминирани")} · {Number(data.myResult.lastBattle.remaining||0).toLocaleString(locale)} {t("troops remaining","войници остават")}</p>}
        {data.alliance.run?.status==="active"&&!data.myResult.eliminated&&!data.myResult.supportOnly&&data.myResult.waves<20&&<p style={{margin:0}}>{t("Next wave in","Следваща вълна след")}: {Math.max(0,Math.ceil((Number(data.myResult.nextAttackAt||labyrinthTick)-labyrinthTick)/1000))} {t("seconds","секунди")}</p>}
      </div>}
      {data.myAttacks?.filter(attack=>!attack.result).map(attack=><p key={attack.id}>
        {t("Incoming alien attack","Приближаваща извънземна атака")} · {t("Wave","Вълна")} {attack.level} · {formatDuration(Math.max(0,attack.arrivesAt-labyrinthTick))}
      </p>)}
      {data.alliance&&!data.alliance.run&&!data.alliance.testAttempts&&!canLeadInvasion(data.alliance.role)&&<p>{t("Only an alliance leader or co-leader can start the event, and only during Saturday UTC.","Само лидерът или заместникът на алианса може да стартира събитието в събота по UTC.")}</p>}
    </div>}
    <InvasionReports api={api} userId={userId} />
    <section style={{margin:"18px 0",padding:16,border:"1px solid #536c80",borderRadius:12,background:"rgba(14,27,44,.75)"}} aria-label={t("Saturday invasion standings","Класиране на съботната инвазия")}>
    <h3>{t("Alliance standings","Класиране на алиансите")}</h3>
    {data.alliances.length?<div style={{overflowX:"auto"}}><table><thead><tr><th>#</th><th>{t("Alliance","Алианс")}</th><th>{t("Points","Точки")}</th><th>{t("Status","Статус")}</th></tr></thead><tbody>{data.alliances.map(row=><tr key={row.id}><td>{row.rank}</td><td>{row.name}</td><td>{Number(row.score||0).toLocaleString(locale)}</td><td>{row.status==="active"?t("Active","Активен"):t("Complete","Приключил")}</td></tr>)}</tbody></table></div>:<p>{t("No alliances have started yet.","Все още няма стартирали алианси.")}</p>}
    <h3>{t("Individual standings","Индивидуално класиране")}</h3>
    {data.players.length?<InvasionStandings players={data.players} clock={labyrinthTick} formatDuration={formatDuration} allianceId={data.alliance?.id}/>
      :<p>{t("No scores yet.","Все още няма точки.")}</p>}

    <p>{t("Members with points in the top three alliances receive resources:","Членовете с точки в първите три алианса получават ресурси:")} 1) {(50000).toLocaleString(locale)} · 2) {(30000).toLocaleString(locale)} · 3) {(15000).toLocaleString(locale)} {t("of each resource.","от всеки ресурс.")}</p>
    </section>
    {motherShip&&<div style={{border:"1px solid #789",borderRadius:8,padding:10,marginBottom:12}}>
      <h2>{t("Attack on the Alien Command Ship","Атака срещу командния кораб на извънземните")}</h2>
      {motherShip.settled&&<p>{t("Results are final","Класирането е окончателно")}</p>}
      <p>{t("The flight takes 30 seconds. After the battle, your full army and Cyber Knight return immediately, ready to attack again. Each attack has a damage total in Reports.","Полетът трае 30 секунди. След битката цялата армия и Cyber Knight се връщат веднага и са готови за нова атака. Нанесените щети от всяка атака се виждат в „Доклади“.")}</p>
      <p>{t("Alien Command Ship health","Живот на командния кораб на извънземните")}: {Number(motherShip.hp||0).toLocaleString(locale)}</p>
      {motherShip.rankings?.length>0&&<div style={{overflowX:"auto"}}><table><thead><tr><th>#</th><th>{t("Player","Играч")}</th><th>{t("Damage","Щети")}</th><th>{t("Attacks","Атаки")}</th></tr></thead><tbody>{motherShip.rankings.slice(0,10).map((row,index)=><tr key={row.user_id}><td>{index+1}</td><td>{row.username}</td><td>{Number(row.damage||0).toLocaleString(locale)}</td><td>{row.attacks}</td></tr>)}</tbody></table></div>}
      <button type="button" onClick={()=>navigate("/map?campaign=1")}>{t("Open command ship campaign","Отвори кампанията срещу кораба")}</button>
    </div>}
    <details style={{margin:"12px 0",padding:12,border:"1px solid #e77d25",borderRadius:8}}>
      <summary>{t("🟠 Orange Empire","🟠 Orange Empire")}</summary>
      <OrangeEmpireRules />
    </details>
    <div className="labyrinth-event-card" style={{"--labyrinth-art":"url(/alliance-art/market-labyrinth_attempt.webp)"}}>
      <h2>⚔️ {t("Underground Labyrinth","Подземен лабиринт")}</h2>
      <p>{t("30 floors · 10 chambers per floor · Player-controlled combat","30 нива · 10 зали на ниво · Битки, управлявани от играча")}</p>
      <button type="button" onClick={()=>{setLabyrinthOpen(true);setLabyrinthInside(Boolean(labyrinthBattle));}} style={{padding:"15px 32px",fontSize:18,fontWeight:900,background:"#ae6b27",color:"white",borderRadius:10}}>🚪 {labyrinthBattle?t("Continue battle","Продължи битката"):t("ENTER THE LABYRINTH","ВЛЕЗ В ЛАБИРИНТА")}</button>
    </div>
    <FortressEntrance status={hiddenFortress} clock={eventClock} onEnter={()=>navigate("/hidden-fortress")}/>
    {labyrinthOpen&&createPortal(<div role="dialog" aria-modal="true" aria-label={t("Cyber Knight Labyrinth","Лабиринтът на Cyber Knight")} style={{position:"fixed",inset:0,zIndex:99999,background:"#02050df2",overflowY:"auto",padding:"clamp(8px,2vw,28px)"}}>
      <div style={{maxWidth:1400,margin:"auto",minHeight:"100%"}}>
          <section style={{position:"relative",border:"1px solid #896da9",borderRadius:14,padding:16,background:"linear-gradient(145deg,#11101b,#282035)",color:"#f5edff",minHeight:"100%"}}>
      <button type="button" disabled={labyrinthBatchProgress!==null} onClick={()=>{setLabyrinthOpen(false);setLabyrinthInside(false);}} style={{position:"sticky",top:0,float:"right",zIndex:15,padding:"9px 16px",background:"#a52e41",color:"white",borderRadius:8,fontWeight:900}}>✕ {t("Leave labyrinth","Изход")}</button>
      <h2 style={{color:"#e1bbff"}}>⚔️ {t("The Labyrinth · Cyber Knight","Лабиринтът · Cyber Knight")}</h2>
      <p>{t("Thirty underground stages, ten battles per stage. Nova’s medicine awaits after chamber 30-10.","30 подземни нива с по 10 битки. Лекарството за Nova те очаква след зала 30-10.")}</p>
      {!labyrinth?<p>{t("Loading…","Зареждане…")}</p>:!labyrinth.unlocked?<p>{t("Unlocks at Cyber Knight level 7.","Отключва се на ниво 7 на Cyber Knight.")} · {labyrinth.knightLevel}/7</p>:<>
        <div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:10,marginBottom:14}}>
          <strong>🛡️ {t("Stage","Ниво")} {labyrinth.stage} / 30 · {t("Chamber","Зала")} {labyrinth.chamber} / 10</strong>
          <div>
            <strong>⚔️ {t("Available battles","Налични опити","Доступные попытки")}: {Math.max(0,labyrinth.missionsPerDay-labyrinth.missionsToday)+Number(labyrinth.bonusBattles||0)}</strong>
            <div>{t("Daily battles used","Използвани дневни опити","Использованные дневные попытки")}: {labyrinth.missionsToday} / {labyrinth.missionsPerDay} · {t("Extra battles","Допълнителни битки")}: {labyrinth.bonusBattles||0}</div>
          </div>
          <span>💚 {t("Green crystals","Зелени кристали")}: {labyrinth.crystals?.green||0}</span>
          <LabyrinthCrystals balances={labyrinth.crystals} />
        </div>
        <div style={{display:"flex",gap:5,marginBottom:14}}>
          {Array.from({length:10},(_,i)=><div key={i} title={String(i+1)} style={{flex:1,textAlign:"center",borderRadius:5,padding:"7px 0",fontSize:12,fontWeight:700,background:i+1<labyrinth.chamber?"#286b59":i+1===labyrinth.chamber?"#7952a8":"#262334",border:"1px solid #5e5275"}}>{i+1}</div>)}
        </div>
        {!labyrinthInside?<div className="labyrinth-gate" style={{"--labyrinth-art":"url(/earth-map/labyrinth-gate.webp)"}}>
          <div>
            <h2 style={{fontSize:"clamp(24px,4vw,42px)",color:"#ffe5b5"}}>{t("The entrance to the underground chamber","Вход към подземната зала")} {labyrinth.stage}-{labyrinth.chamber}</h2>
            {labyrinth.finalDoors?.length?<p>{t("Three doors await in the final chamber.","В последната зала те очакват три врати.","В последнем зале тебя ждут три двери.")}</p>:<p>{t("Behind the gate awaits","Зад портата те очаква")} <strong>{label(labyrinth.monster?.name)}</strong>. {t("Enter to face it.","Влез, за да се изправиш срещу него.")}</p>}
            <button type="button" onClick={()=>setLabyrinthInside(true)} style={{background:"linear-gradient(90deg,#a94a18,#e29c39)",color:"white",padding:"17px 36px",borderRadius:10,fontWeight:900,fontSize:20}}>{t("OPEN GATE AND ENTER","ОТВОРИ ПОРТАТА И ВЛЕЗ")}</button>
          </div>
        </div>:<>
        {(!labyrinth.finalDoors?.length||labyrinthBattle)&&<div style={{border:"2px solid #5477aa",borderRadius:14,padding:16,background:"linear-gradient(180deg,#081223,#101c2e 55%,#050915)",overflow:"hidden",position:"relative",minHeight:330}}>
          <div style={{textAlign:"center",fontWeight:900,color:"#ffe2a3",marginBottom:8}}>{labyrinthBattle?t("UNDERGROUND CHAMBER","ПОДЗЕМНА ЗАЛА")+" "+Math.ceil(labyrinthBattle.room/10)+"-"+(((labyrinthBattle.room-1)%10)+1)+" · "+t("ROUND","РУНД")+" "+(labyrinthBattle.round+1):t("UNDERGROUND CHAMBER","ПОДЗЕМНА ЗАЛА")+" "+labyrinth.stage+"-"+labyrinth.chamber}</div>
          {labyrinthImpact>0&&labyrinthBusy&&<div key={"blast"+labyrinthImpact} aria-hidden="true" style={{position:"absolute",left:"12%",right:"12%",top:"56%",height:15,pointerEvents:"none",zIndex:7}}>
            <span style={{position:"absolute",left:0,top:0,width:55,height:12,borderRadius:"50%",background:"linear-gradient(90deg,#05a7ff,#b5ffff,#fff)",boxShadow:"0 0 16px 7px #00c9ff,0 0 35px 14px #007fff",animation:"labyrinthBolt .8s ease-in forwards"}}/>
            <span style={{position:"absolute",right:0,top:0,width:65,height:15,borderRadius:"50%",background:"linear-gradient(90deg,#fff,#ff5d5d,#b90038)",boxShadow:"0 0 15px 6px #ff334f",animation:"labyrinthCounter .8s ease-in .8s both"}}/>
          </div>}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,alignItems:"end"}}>
            <div style={{textAlign:"center"}}>
              <strong>{t("Cyber Knight","Cyber Knight")}</strong>
              <div style={{background:"#162136",border:"1px solid #3bb3e6",borderRadius:8,overflow:"hidden",margin:"8px auto",maxWidth:320,height:20}}><div style={{width:Math.max(0,100*(labyrinthBattle?.knightHp??labyrinth.knight?.maxHp??1)/(labyrinthBattle?.knight?.maxHp||labyrinth.knight?.maxHp||1))+"%",height:"100%",background:"linear-gradient(90deg,#15934b,#53ef91)",transition:"width .5s"}}/></div>
              <div>{Number(labyrinthBattle?.knightHp??labyrinth.knight?.maxHp??0).toLocaleString(locale)} / {Number(labyrinthBattle?.knight?.maxHp||labyrinth.knight?.maxHp||0).toLocaleString(locale)} {t("HP","живот")}</div>
              <img src={labyrinthKnightArt} alt={t("Cyber Knight in armor","Cyber Knight в броня")} style={{width:"min(100%,320px)",height:300,objectFit:"contain",objectPosition:"center",borderRadius:12,maskImage:"linear-gradient(to bottom,#000 70%,transparent 100%)",filter:"drop-shadow(0 0 18px #13b5fc)",animation:labyrinthImpact?"labyrinthHeroStrike .65s ease-out":"none"}} key={"knight"+labyrinthImpact}/>
            </div>
            <div style={{textAlign:"center"}}>
              <strong>{label(displayedMonster?.name)}</strong>
              {displayedMonster&&<div>{t("Base attack","Базова атака")} · {Number(displayedMonster.damage).toLocaleString(locale)}</div>}
              <div style={{background:"#261322",border:"1px solid #e45c78",borderRadius:8,overflow:"hidden",margin:"8px auto",maxWidth:320,height:20}}><div style={{width:Math.max(0,100*(labyrinthBattle?.monsterHp??labyrinth.monster?.hp??1)/(labyrinthBattle?.monsterMaxHp||labyrinth.monster?.hp||1))+"%",height:"100%",background:"linear-gradient(90deg,#b3203e,#ff6c61)",transition:"width .5s"}}/></div>
              <div>{Number(labyrinthBattle?.monsterHp??labyrinth.monster?.hp??0).toLocaleString(locale)} / {Number(labyrinthBattle?.monsterMaxHp||labyrinth.monster?.hp||0).toLocaleString(locale)} {t("HP","живот")}</div>
              <img src={labyrinthPortrait} onError={event=>{const img=event.currentTarget;if(!img.dataset.labyrinthFallback){img.dataset.labyrinthFallback="1";img.src="/labyrinth-monsters/floor-01.webp";}else{img.onerror=null;img.src=labyrinthMonsterArt;}}} alt={label(displayedMonster?.name)||t("Alien monster","Извънземно чудовище")} style={{width:"min(100%,290px)",height:280,objectFit:"contain",filter:"drop-shadow(0 0 25px #fa4769)",animation:labyrinthImpact?"labyrinthMonsterHit .65s ease-out":"none"}} key={"monster"+labyrinth.stage+"-"+labyrinth.chamber+"-"+labyrinthImpact}/>
            </div>
          </div>
          <style>{`@keyframes labyrinthBolt{0%{left:0;opacity:0;transform:scale(.5)}15%{opacity:1}85%{opacity:1}100%{left:95%;opacity:0;transform:scale(1.6)}}@keyframes labyrinthCounter{0%{right:0;opacity:0;transform:scale(.5)}15%{opacity:1}85%{opacity:1}100%{right:95%;opacity:0;transform:scale(1.6)}}@keyframes labyrinthHeroStrike{0%{transform:translateX(0)}35%{transform:translateX(25px) scale(1.05)}100%{transform:translateX(0)}}@keyframes labyrinthMonsterHit{0%{transform:translateX(0);filter:brightness(1)}40%{transform:translateX(12px);filter:brightness(2.5)}70%{transform:translateX(-12px)}100%{transform:translateX(0);filter:brightness(1)}}`}</style>
          {lastLabyrinthCounter&&<p style={{background:"#060c1dcc",padding:10,borderRadius:8,textAlign:"center"}}>
            {lastLabyrinthAction&&<>{t("Last action","Последно действие")} · {lastLabyrinthAction.action==="regen"
              ? t("Regeneration","Регенерация")+" +"+Number(lastLabyrinthAction.heal).toLocaleString(locale)
              : (lastLabyrinthAction.action==="critical"?t("Critical Hit","Критичен удар"):t("Damage dealt","Нанесена щета"))+" "+Number(lastLabyrinthAction.damage).toLocaleString(locale)}<br/></>}
            {t("Last counterattack","Последна контраатака")} · {t("Damage dealt","Нанесена щета")} {Number(lastLabyrinthCounter.damage).toLocaleString(locale)}
            {lastLabyrinthCounter.knightRegen>0&&<>
              {" · "}{t("Knight HP recovered","Възстановен живот на рицаря")} +{Number(lastLabyrinthCounter.knightRegen).toLocaleString(locale)}
              {" · "}{t("Net HP lost","Нетна загуба на живот")} {(lastLabyrinthCounter.netHpLost??Math.max(0,lastLabyrinthCounter.damage-lastLabyrinthCounter.knightRegen)).toLocaleString(locale)}
            </>}
            {lastLabyrinthCounter.regen>0&&<> · {t("Monster HP recovered","Възстановен живот на чудовището")} +{Number(lastLabyrinthCounter.regen).toLocaleString(locale)}</>}
          </p>}
        </div>}

        </>}
        {labyrinthInside&&<>
        <p style={{color:"#cfbde9"}}>{t("Each victory awards a permanent HP bonus and one random colored crystal (yellow, blue, orange or purple). Battles start at full health.","Всяка победа дава постоянен бонус към живота и един случаен цветен кристал (жълт, син, оранжев или лилав). Битките започват с пълен живот.")}</p>
        {labyrinth.medicineFound?<p style={{color:"#f8b7d8",fontWeight:800}}>🧪 {t("You found Nova's medicine!","Откри лекарството за Nova!")}</p>:<>
          {labyrinthBattle?<div style={{display:"flex",gap:12,flexWrap:"wrap",marginBottom:12}}>
            <button type="button" disabled={labyrinthBusy} onClick={()=>labyrinthCombat("strike")} style={{padding:"14px 28px",fontWeight:900,fontSize:18,background:"#b65b18",color:"white",borderRadius:10}}>⚔️ {t("ATTACK","АТАКУВАЙ")} · {t("Round","Рунд")} {labyrinthBattle.round+1}</button>
            <button type="button" disabled={labyrinthBusy} onClick={()=>attackRepeatedly(10)} style={{padding:"14px 22px",fontWeight:900,background:"#91501c",color:"white",borderRadius:10}}>{t("10 attacks","10 атаки")}</button>
            <button type="button" disabled={labyrinthBusy} onClick={()=>attackRepeatedly(100,10)} style={{padding:"14px 22px",fontWeight:900,background:"#91501c",color:"white",borderRadius:10}}>{t("100 attacks","100 атаки")}</button>
            {labyrinthBattle.automaticId&&<button type="button" disabled={labyrinthBusy} onClick={()=>replayClearedLabyrinthRoom(labyrinthBattle.room,labyrinthBattle.automaticId)}>{t("Resume automatic battle","Продължи автоматичната битка")}</button>}
            {labyrinthBattle.combatVersion>=3&&<>
              <button type="button" disabled={labyrinthBusy||labyrinthBattle.criticalUsed} onClick={()=>labyrinthCombat("critical")} style={{padding:"14px 22px",fontWeight:900,background:"#c43c2e",color:"white",borderRadius:10}}>💥 {t("Critical Hit","Критичен удар")}{labyrinthBattle.criticalUsed?" ✓":""}</button>
              <button type="button" disabled={labyrinthBusy||labyrinthBattle.regenUsed} onClick={()=>labyrinthCombat("regen")} style={{padding:"14px 22px",fontWeight:900,background:"#2a8f5b",color:"white",borderRadius:10}}>💚 {t("Regeneration","Регенерация")}{labyrinthBattle.regenUsed?" ✓":""}</button>
            </>}

          </div>:labyrinth.finalDoors?.length?<div className="labyrinth-gate" style={{"--labyrinth-art":"url(/earth-map/labyrinth-gate.webp)"}}>
            <div style={{width:"100%"}}>
              <h3>{t("Choose one of the three doors.","Избери една от трите врати.","Выбери одну из трёх дверей.")}</h3>
              <p>{t("Free Helen to finish the Labyrinth. The other doors lead to monster battles.","Освободи Хелена, за да завършиш Лабиринта. Другите врати водят до битки с чудовища.","Освободи Елену, чтобы завершить Лабиринт. Другие двери ведут к битвам с чудовищами.")}</p>
              <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>
                {labyrinth.finalDoors.map(({id,name})=><button type="button" key={id} disabled={labyrinthBusy||(labyrinth.missionsToday>=labyrinth.missionsPerDay&&!labyrinth.bonusBattles)} onClick={()=>labyrinthCombat("start",300,id)} style={{minWidth:0,padding:"8px 4px",color:"#fff",background:"#17172b",border:"1px solid "+(id==="center"?"#e0af61":"#806c9f"),borderRadius:10,overflowWrap:"anywhere"}}>
                  <img src={"/labyrinth-monsters/floor-30-"+({left:1,center:3,right:2}[id])+".webp"} alt="" style={{width:"100%",height:"clamp(80px,20vw,180px)",objectFit:"cover",borderRadius:6}}/>
                  <strong>{id==="center"?t("Helen of Troy","Хелена от Троя","Елена Троянская"):label(name)}</strong>
                </button>)}
              </div>
            </div>
          </div>:<button type="button" disabled={labyrinthBusy||(labyrinth.missionsToday>=labyrinth.missionsPerDay&&!labyrinth.bonusBattles)} onClick={()=>labyrinthCombat("start")} style={{padding:"12px 24px",fontWeight:800,background:"#7452b1",color:"white",borderRadius:9}}>{t("Enter chamber and face monster","Влез в залата и се изправи срещу чудовището")}</button>}
          {labyrinthBattle&&<div style={{marginTop:12}}><p style={{color:"#e6cda7"}}>{t("You can leave this battle to replay an easier cleared room. The attempt is not refunded.","Можеш да напуснеш тази битка и да повториш по-лесна вече премината зала. Опитът не се връща.")}</p><button type="button" disabled={labyrinthBusy} onClick={()=>labyrinthCombat("retreat")} style={{padding:"9px 16px",background:"#6d4050",color:"white",borderRadius:8}}>{t("Leave battle","Напусни битката")}</button></div>}
          {labyrinth.room>1&&<div style={{marginTop:12}}>
            <label htmlFor="labyrinth-replay-room">{t("Repeat a cleared room","Преиграй премината зала")}: </label>
            <select id="labyrinth-replay-room" disabled={labyrinthBatchProgress!==null} defaultValue={Math.max(1,labyrinth.room-1)} onChange={e=>{e.currentTarget.dataset.room=e.target.value;}} style={{padding:7,background:"#28213b",color:"white"}}>
              {Array.from({length:Math.min(300,labyrinth.room-1)},(_,i)=><option key={i+1} value={i+1}>{Math.ceil((i+1)/10)}-{i%10+1}</option>)}
            </select>
            <button type="button" disabled={labyrinthBusy||!!labyrinthBattle||(labyrinth.missionsToday>=labyrinth.missionsPerDay&&!labyrinth.bonusBattles)} onClick={()=>labyrinthCombat("start",Number(document.getElementById("labyrinth-replay-room")?.value)||1)} style={{marginLeft:8,padding:"8px 14px"}}>{t("Manual battle","Ръчна битка")}</button>
            <button type="button" disabled={labyrinthBusy||(labyrinth.missionsToday>=labyrinth.missionsPerDay&&!labyrinth.bonusBattles)} onClick={()=>replayClearedLabyrinthRoom(Number(document.getElementById("labyrinth-replay-room")?.value)||1)} style={{marginLeft:8,padding:"8px 14px"}}>{t("Auto battle","Автоматична битка")}</button>
          </div>}
        </>}
        <p>💚 {labyrinth.dailyRewardClaimed?t("Today's green crystal collected.","Днешният зелен кристал е получен."):t("Your first battle today awards a green crystal.","Първата битка за деня носи зелен кристал.")}</p>
        {labyrinthBatchProgress!==null&&<p role="status">{t("Attacks completed","Изпълнени атаки")} · {labyrinthBatchProgress.completed}/{labyrinthBatchProgress.total}</p>}
        {labyrinthNotice&&<p role="status" style={{fontWeight:700,color:"#f2d58f"}}>{label(labyrinthNotice)}</p>}
        {(labyrinth.combatLog||[]).length>0&&<details><summary>{t("Last battle · turn-by-turn report","Последна битка · доклад по рундове")}</summary><div style={{maxHeight:260,overflowY:"auto"}}>{labyrinth.combatLog.map((entry,i)=><p key={i} style={{margin:"4px 0",fontSize:12}}>{(entry.round??entry.turn)!=null&&<>{t("Round","Рунд")} {entry.round??entry.turn} · </>}{entry.actor==="knight"?"Cyber Knight":t("Monster","Чудовище")}: {entry.action==="regen"
          ? <>{t("Regeneration","Регенерация")} +{Number(entry.heal).toLocaleString(locale)}</>
          : <>{entry.action==="critical"&&t("Critical Hit","Критичен удар")+" · "}−{entry.damage}{entry.actor==="monster"&&entry.netHpLost!=null&&<> · {t("Knight HP recovered","Възстановен живот на рицаря")} +{entry.knightRegen} · {t("Net HP lost","Нетна загуба на живот")} {entry.netHpLost}</>}</>} · 🛡️ {Number(entry.knightHp).toLocaleString(locale)} {t("HP","живот")} · 👾 {Number(entry.monsterHp).toLocaleString(locale)} {t("HP","живот")}</p>)}</div></details>}
      </>}
        </>}

      <h3>{t("Individual Labyrinth standings","Индивидуално класиране в Лабиринта")}</h3>
      <p style={{color:"#cfbde9",marginTop:0}}>{t("Solo event: every Cyber Knight competes independently. Rankings are based on the highest room reached, then permanent HP. Alliance points are not counted.","Индивидуално събитие: всеки Cyber Knight се състезава самостоятелно. Класирането е по най-далечна достигната зала, след това по трайно увеличения максимален живот. Алианс точки не се събират.")}</p>
      {(labyrinth?.rankings||[]).length?<div style={{overflowX:"auto"}}><table><thead><tr><th>#</th><th>{t("Player","Играч")}</th><th>{t("Chamber","Зала")}</th><th>{t("Permanent HP","Постоянен бонус към живота")}</th></tr></thead><tbody>{labyrinth.rankings.slice(0,20).map(row=><tr key={row.user_id}><td>{row.rank}</td><td>{row.username}</td><td>{Math.min(30,Math.ceil(row.combat_room/10))}-{(row.combat_room-1)%10+1}</td><td>+{row.combat_hp_bonus}</td></tr>)}</tbody></table></div>:<p>{t("No Cyber Knights yet.","Все още няма Cyber Knight.")}</p>}
    </section>

      </div>
    </div>,document.body)}
    {notice&&<p role="status">{label(notice)}</p>}
  </div>;
}

function Game() {
  const {locale,language, choose, t, label: localLabel} = useLanguage();
  const navigate=useNavigate();
  const [showUpgradeCenter, setShowUpgradeCenter] = useState(false);
  const [showBattleSimulator,setShowBattleSimulator]=useState(false);
  const [showPopup, setShowPopup] = useState(false);
  const [castleName, setCastleName] = useState("Headquarter");
  const [resources, setResources] = useState(null);
  const [utcClock,setUtcClock]=useState(()=>new Date().toISOString().slice(11,19));
  const [activeHelpCount,setActiveHelpCount]=useState(0);

  const [canChangeUsername,setCanChangeUsername]=useState(false);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [showInformation,setShowInformation]=useState(false);
  const [earthDefender,setEarthDefender]=useState(false);
  const [avatarVersion,setAvatarVersion]=useState(null);
  const [ownStaffTest,setOwnStaffTest]=useState(null);
  const [avatarId,setAvatarId]=useState(()=>sessionStorage.getItem("avatarId")||"pilot-m");
  const [showAvatarPicker,setShowAvatarPicker]=useState(false);
  const [avatarSaving,setAvatarSaving]=useState(false);
  const [avatarNotice,setAvatarNotice]=useState("");
  const [showCyberKnight, setShowCyberKnight] = useState(false);
  const [showQuests, setShowQuests] = useState(false);
  const [questTab,setQuestTab]=useState("main");
  const [showReports,setShowReports]=useState(false);
  const [reportsTab,setReportsTab]=useState("military");
  const [reportUnread,setReportUnread]=useState(null);
  const [hospitalWoundedCount,setHospitalWoundedCount]=useState(0);
  const [hospitalEntries,setHospitalEntries]=useState([]);
  const [alliedAttacks,setAlliedAttacks]=useState([]);
  const [attackClockOffset,setAttackClockOffset]=useState(0);
  const [shieldImpact,setShieldImpact]=useState(0);
  const reportRevision=useRef(0);
  const handleReportsRead=useCallback(summary=>{
    reportRevision.current++;
    setReportUnread(summary);
  },[]);
  const [showAlliance,setShowAlliance]=useState(false);
  const [allianceTab,setAllianceTab]=useState("members");
  const [showRankings,setShowRankings]=useState(false);
  const routeQuery=new URLSearchParams(useLocation().search);
  const fromVolcano=routeQuery.get("labyrinth")==="1";
  const [showEvents,setShowEvents]=useState(fromVolcano);
  const [openLabyrinthFromMission,setOpenLabyrinthFromMission]=useState(fromVolcano);
  const [showTalents,setShowTalents]=useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [marketMode,setMarketMode]=useState(()=>{
    const market=routeQuery.get("market");
    return market==="crystals"?"crystals":market==="1"?"resources":null;
  });
  const [showHospital,setShowHospital]=useState(()=>window.location.hash.includes("hospital=1"));
  const [messageRecipient,setMessageRecipient]=useState(null);
  const [supportTarget,setSupportTarget]=useState(null);
  const [playerMenu,setPlayerMenu]=useState(null);
  const [playerNotice,setPlayerNotice]=useState("");
  const [giftOpen,setGiftOpen]=useState(false);
  const [inviting,setInviting]=useState(false);

  const api=useMemo(()=> (process.env.REACT_APP_API_URL || (window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,""),[]);
  const notificationUserId=sessionStorage.getItem("userId");
  const [sideReward,setSideReward]=useState(null);
  const [eliteReward,setEliteReward]=useState(null);
  const [mainRewards,setMainRewards]=useState([]);
  const sideQuestEndpoint="/side-quests/"+encodeURIComponent(notificationUserId);
  const eliteQuestEndpoint="/elite-quests/"+encodeURIComponent(notificationUserId);
  const {unreadCount:eliteQuestUnread,markDisplayed:acknowledgeEliteRewards}=useNotificationReads(
    api,notificationUserId,eliteReward?[eliteReward]:[],"colonize-mars-pending-elite-quest-reads:"+notificationUserId,eliteQuestEndpoint+"/read");
  const {unreadCount:sideQuestUnread,markDisplayed:acknowledgeSideRewards}=useNotificationReads(
    api,notificationUserId,sideReward?[sideReward]:[],"colonize-mars-pending-side-quest-reads:"+notificationUserId,sideQuestEndpoint+"/read");
  useEffect(()=>{
    if(!notificationUserId)return;
    const controller=new AbortController();
    let revision=0;
    const refresh=()=>{
      const current=++revision;
      const options={headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store",signal:controller.signal};
      const read=async(path,apply)=>{
        try{
          const response=await fetch(api+path,options);
          if(!response.ok)return;
          const data=await response.json();
          if(!controller.signal.aborted&&current===revision)apply(data);
        }catch{}
      };
      void read(eliteQuestEndpoint+"/reward",({id})=>setEliteReward(id));
      void read(sideQuestEndpoint+"/reward",({id})=>setSideReward(id));
      void read("/tutorial/"+encodeURIComponent(notificationUserId)+"/rewards",({ids})=>setMainRewards(ids||[]));
    };
    void refresh();
    const timer=window.setInterval(refresh,10000);
    window.addEventListener("online",refresh);
    window.addEventListener("game-progress-updated",refresh);
    return ()=>{
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("online",refresh);
      window.removeEventListener("game-progress-updated",refresh);
    };
  },[api,notificationUserId,sideQuestEndpoint,eliteQuestEndpoint]);
  const {notifications,dismiss:dismissNotification,allianceUnreadIds,allianceUnread:allianceReceipts,pendingAllianceApplications,
    applyPendingAllianceApplications}=usePlayerNotifications(api,notificationUserId);
  const {unreadCount:allianceUnread,markDisplayed:markAllianceMessagesDisplayed,seen:seenAllianceReceipts}=useAllianceMessageReads(api,notificationUserId,allianceUnreadIds);
  const allianceBadge=allianceUnread;
  const unreadAllianceCategories=allianceReceipts.filter(receipt=>!seenAllianceReceipts.has(receipt.id));
  const [allianceMessageView,setAllianceMessageView]=useState("chat");
  const openAlliance=(tab="members",target=null)=>{
    setSupportTarget(target);
    if(tab==="messages")setAllianceMessageView(unreadAllianceCategories[0]?.category==="reports"?"reports":"chat");
    setAllianceTab(tab);
    setShowAlliance(true);
  };
  const toastNotifications=notifications.filter(item=>item.kind==="player_message"||item.kind==="game_message"||
    item.kind==="espionage_report"||item.kind==="side_quest_unlocked"||(item.kind?.startsWith("alliance_mine_")&&!isGatheringReportNotice(item)));
  const gatheringNotice=notifications.find(item=>isGatheringReportNotice(item)||item.kind==="trade_message");
  const reportBadge=reportUnread?.combat||0;
  const economyBadge=reportUnread?.economy||0;
  const messageNotifications=toastNotifications.filter(item=>["player_message","game_message"].includes(item.kind));
  const openReports=()=>{
    const tab=reportUnread?.unreadKeys?.some(key=>key.startsWith("scout:"))?"espionage":!reportBadge&&economyBadge?(reportUnread.unreadKeys.some(key=>key.startsWith("gathering:"))?"economy":"trade"):"military";
    setReportsTab(tab);
    setShowReports(true);
  };
  const toastNotice=toastNotifications.find(item=>!messageNotifications.includes(item))||toastNotifications[0];
  const activeNotice=notifications.find(item=>item.kind==="saturday_invasion_started") || toastNotice;
  const eventNotification=activeNotice?.kind==="saturday_invasion_started" ? activeNotice : null;
  const activeNoticeId=activeNotice?.id;
  const persistentMessage=activeNotice?.kind==="player_message"||activeNotice?.kind==="game_message";
  useEffect(()=>{
    if(activeNoticeId==null||persistentMessage)return;
    const timer=window.setTimeout(()=>dismissNotification(activeNoticeId),5000);
    return ()=>window.clearTimeout(timer);
  },[activeNoticeId,dismissNotification,persistentMessage]);
  useEffect(()=>{
    let active=true;
    const checkBuildVersion=async()=>{
      try{
        const response=await fetch(api+"/app-version",{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
        if(!response.ok)return;
        const data=await response.json();
        const version=String(data.version||"");
        if(!active||!version)return;
        const key="colonize-mars-build-version";
        const previous=sessionStorage.getItem(key);
        if(!previous){sessionStorage.setItem(key,version);return;}
        if(previous!==version&&document.visibilityState==="visible"){
          sessionStorage.setItem(key,version);
          window.location.reload();
        }
      }catch{}
    };
    const onVisible=()=>{if(document.visibilityState==="visible")checkBuildVersion();};
    checkBuildVersion();
    const timer=window.setInterval(checkBuildVersion,45000);
    document.addEventListener("visibilitychange",onVisible);
    return()=>{active=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",onVisible);};
  },[api]);
  useEffect(()=>{
    let active=true;
    let firstReport=true;
    const seenImpacts=new Set();
    const refreshAttackAlerts=async()=>{
      const revision=++reportRevision.current;
      try{
        const userId=sessionStorage.getItem("userId");
        await importLocalReportReads(api,userId).catch(()=>{});
        const requestedAt=Date.now();
        const response=await fetch(api+"/reports/"+encodeURIComponent(userId),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
        if(!response.ok)return;
        const data=await response.json();
        if(!active)return;
        if(Number.isFinite(data.serverTime))setAttackClockOffset(data.serverTime-(requestedAt+Date.now())/2);
        const attacks=[
          ...(data.incomingPlayerBattles||[]).map(attack=>({...attack,faction:"pvp"})),
          ...(data.orangeEmpireAttacks||[]).map(attack=>({...attack,faction:"orange"})),
        ];
        setAlliedAttacks(attacks);
        const impacts=data.shieldImpacts||[];
        if(!firstReport&&impacts.some(id=>!seenImpacts.has(id)))setShieldImpact(Date.now());
        for(const id of impacts)seenImpacts.add(id);
        firstReport=false;
        if(revision===reportRevision.current)setReportUnread(data.reportUnread);
      }catch{}
    };
    const refreshHospitalAlerts=async()=>{
      try{
        const userId=sessionStorage.getItem(`userId`);
        if(!userId)return;
        const response=await fetch(api+`/hospital/`+encodeURIComponent(userId),{headers:{Authorization:`Bearer `+sessionStorage.getItem(`authToken`)},cache:`no-store`});
        if(!response.ok)return;
        const data=await response.json();
        if(!active)return;
        const entries=data.entries||[];
        const activeIds=new Set(entries.map(entry=>String(entry.id)));
        const previouslyRead=readHospitalAlertIds(userId);
        const stillRead=[...previouslyRead].filter(id=>activeIds.has(id));
        saveHospitalAlertIds(userId,stillRead);
        const readIds=new Set(stillRead);
        const unread=entries.filter(entry=>!readIds.has(String(entry.id)));
        const count=unread.reduce((total,entry)=>total+Object.values(entry.wounded||{}).reduce((subtotal,value)=>subtotal+Math.max(0,Number(value)||0),0),0);
        setHospitalEntries(entries);
        setHospitalWoundedCount(count);
      }catch{}
    };
    refreshAttackAlerts();
    refreshHospitalAlerts();
    const timer=setInterval(()=>{refreshAttackAlerts();refreshHospitalAlerts();},10000);
    return()=>{active=false;clearInterval(timer);};
  },[api]);
  const saveAvatar=async nextAvatar=>{
    setAvatarSaving(true);setAvatarNotice("");
    try{
      const userId=sessionStorage.getItem("userId");
      const response=await fetch(api+"/profile/avatar",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},body:JSON.stringify({userId,avatarId:nextAvatar.id})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.message||"Unable to save avatar.");
      setAvatarId(data.avatarId);sessionStorage.setItem("avatarId",data.avatarId);
      setAvatarVersion(data.avatarVersion);
      setAvatarNotice(t("Avatar saved.","Аватарът е запазен."));
    }catch(error){setAvatarNotice(error.message||t("Unable to save avatar.","Аватарът не можа да бъде запазен."));}
    finally{setAvatarSaving(false);}
  };

  const saveAvatarImage=async file=>{
    if (file && file.size>5*1024*1024) {
      setAvatarNotice(t("Choose an image up to 5 MB.","Изберете изображение до 5 MB."));
      return;
    }
    setAvatarSaving(true);
    setAvatarNotice("");
    try {
      const response=await fetch(api+"/profile/"+encodeURIComponent(sessionStorage.getItem("userId"))+"/avatar-image",{
        method:file?"PUT":"DELETE",
        headers:{"Content-Type":"application/octet-stream",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:file || undefined
      });
      const data=await response.json();
      if (!response.ok) {
        const message={
          "avatar-size":t("Choose an image up to 5 MB.","Изберете изображение до 5 MB."),
          "avatar-format":t("Choose a JPG, PNG, or WebP image.","Изберете изображение във формат JPG, PNG или WebP."),
          "avatar-invalid":t("Choose a valid, still JPG, PNG, or WebP image up to 16 megapixels.","Изберете валидно статично JPG, PNG или WebP изображение до 16 мегапиксела."),
          "avatar-busy":t("Avatar uploads are busy. Try again shortly.","Качват се други аватари. Опитайте отново след малко."),
          "avatar-storage":t("Avatar uploads are unavailable on this server.","Качването на аватари не е достъпно на този сървър.")
        }[data.code];
        throw new Error(message || t("Unable to save avatar.","Аватарът не можа да бъде запазен."));
      }
      setAvatarVersion(data.avatarVersion);
      setAvatarId(data.avatarId);
      sessionStorage.setItem("avatarId",data.avatarId);
      setAvatarNotice(file?t("Avatar saved.","Аватарът е запазен."):t("Custom avatar removed.","Каченият аватар е премахнат."));
    } catch (error) { setAvatarNotice(error.message); }
    finally { setAvatarSaving(false); }
  };

  const playerAction=player=><button type="button" style={player.staffTest?{color:"#ff7770",fontWeight:700}:undefined} onClick={async ()=>{
    setPlayerMenu(player);
    setGiftOpen(false);
    setPlayerNotice("");
    const id=sessionStorage.getItem("userId");
    try{
      const response=await fetch(api+"/rankings/"+encodeURIComponent(id),{
        headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"
      });
      if(!response.ok)return;
      const data=await response.json();
      const selectedIndex=data.players.findIndex(entry=>entry.username===player.username);
      const selected=data.players[selectedIndex];
      const own=data.players.find(entry=>String(entry.id)===id);
      if(selected)setPlayerMenu(current=>current===player ? {
        ...selected,
        rank:selectedIndex+1,
        ally:!!own?.alliance && selected.alliance===own.alliance,
        canInvite:data.canInvite && !selected.alliance && String(selected.id)!==id
      } : current);
    }catch(_){}
  }}>{player.username}</button>;

  const showPlayerBase=()=>{
    sessionStorage.setItem("mapPlayerTarget",playerMenu.username);
    navigate("/map");
  };

  const invitePlayer=async()=>{
    setInviting(true);
    try{
      const response=await fetch(api+"/alliance/invite",{method:"POST",headers:{
        "Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")
      },body:JSON.stringify({userId:sessionStorage.getItem("userId"),targetId:playerMenu.id})});
      const result=await response.json();
      setPlayerNotice(result.message);
    }catch(error){setPlayerNotice(error.message);}finally{setInviting(false);}
  };

  const [questTarget,setQuestTarget]=useState(null);
  const [baseProgress,setBaseProgress]=useState(null);
  const onProgressChange = data => {setResources(data.resources);setBaseProgress(data);};

  const refreshActiveHelpCount=async()=>{
    const uid=sessionStorage.getItem("userId");
    if(!uid)return;
    try{
      const response=await fetch(api+"/alliance/"+encodeURIComponent(uid),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
      if(!response.ok)return;
      const state=await response.json();
      setActiveHelpCount((state.requests||[]).filter(request=>!request.helped&&String(request.requester_id)!==String(uid)).length);
    }catch(_){/* Keep the last known count during temporary connectivity interruptions. */}
  };

  const openQuestTarget = target => {
    setQuestTarget(target);
    setShowQuests(false);
    setShowUpgradeCenter(false);
    setShowPopup(true);
  };

  const openMissionDestination=target=>{
    if(!target)return;
    setShowQuests(false);
    if(target.map){navigate(target.map);return;}
    switch(target.panel){
      case "alliance": openAlliance(target.tab); break;
      case "avatar": setOptionsVisible(true);setShowAvatarPicker(true);break;
      case "equipment": setShowCyberKnight(true);break;
      case "labyrinth": setOpenLabyrinthFromMission(true);setShowEvents(true);break;
      case "hospital": setShowHospital(true);break;
      case "simulator": setShowBattleSimulator(true);break;
      case "upgrades": setShowUpgradeCenter(true);break;
      default: openQuestTarget(target);
    }
  };

  useEffect(() => {
    if (!sessionStorage.getItem("authToken")) { navigate("/",{replace:true}); return; }
    const savedResources = sessionStorage.getItem("resources");
    if (savedResources) {
      try { setResources(JSON.parse(savedResources)); } catch (_) {}
    }
    fetch(api+"/profile/"+encodeURIComponent(sessionStorage.getItem("userId")),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"})
      .then(response=>response.ok?response.json():null).then(profile=>{if(profile?.username)sessionStorage.setItem("username",profile.username);setCanChangeUsername(profile?.canChangeUsername===true);setEarthDefender(profile?.earthDefender===true);setOwnStaffTest(profile?.staffTest||null);setAvatarVersion(profile?.avatarVersion||null);if(profile?.avatarId){setAvatarId(profile.avatarId);sessionStorage.setItem("avatarId",profile.avatarId);}}).catch(()=>{});
    const saved = sessionStorage.getItem("castle");
    if (saved) {
      const castle = JSON.parse(saved);
      setCastleName(`Headquarter (${castle.x}:${castle.y})`);
    }
  }, [api,navigate]);

  useEffect(()=>{
    const updateClock=()=>setUtcClock(new Date().toISOString().slice(11,19));
    updateClock();
    const clockTimer=setInterval(updateClock,1000);
    refreshActiveHelpCount();
    const helpTimer=setInterval(refreshActiveHelpCount,15000);
    const onHelpUpdated=()=>refreshActiveHelpCount();
    window.addEventListener("alliance-help-updated",onHelpUpdated);
    return()=>{clearInterval(clockTimer);clearInterval(helpTimer);window.removeEventListener("alliance-help-updated",onHelpUpdated);};
  },[]);

  // Keep the HUD synchronized with the server even when the base panel is closed.
  // The server accrues mine production and persists it in SQLite on each read.
  useEffect(() => {
    const userId = sessionStorage.getItem("userId");
    if (!userId) return undefined;
    let active = true;
    let inFlight = false;
    const base = (process.env.REACT_APP_API_URL || (window.location.hostname === "localhost" ? "http://localhost:3001" : window.location.origin)).replace(new RegExp("/$"), "");
    const refresh = async () => {
      if (!active || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const token=sessionStorage.getItem("authToken");
        const response = await fetch(base + "/get-progress/" + encodeURIComponent(userId), {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store"
        });
        if (response.status===401&&active&&token===sessionStorage.getItem("authToken")) {
          sessionStorage.clear();
          navigate("/",{replace:true,state:{sessionExpired:true}});
          return;
        }
        if (!response.ok) return;
        const data = await response.json();
        const progress = data.gameProgress;
        if (active && progress?.resources) {
          setResources(progress.resources);
          setBaseProgress(progress);
          sessionStorage.setItem("resources", JSON.stringify(progress.resources));
          if (progress.structures) sessionStorage.setItem("structures", JSON.stringify(progress.structures));
        }
      } catch (_) {
        // Keep last known values during temporary connectivity interruptions.
      } finally { inFlight = false; }
    };
    const onVisible = () => { if (!document.hidden) refresh(); };
    const onUpdated = () => {
      try { setResources(JSON.parse(sessionStorage.getItem("resources") || "{}")); } catch (_) {}
    };
    refresh();
    const interval = setInterval(refresh, 2000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("game-progress-updated", onUpdated);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("game-progress-updated", onUpdated);
    };
  }, [navigate]);

  const logout = () => {
    const token=sessionStorage.getItem("authToken");
    if(token)void fetch(api+"/logout",{method:"POST",headers:{Authorization:"Bearer "+token},keepalive:true}).catch(()=>{});
    sessionStorage.clear();
    navigate("/",{replace:true});
  };

  const openBlueNotification=notification=>{
    dismissNotification(notification.id);
    if(notification?.kind==="espionage_report"){setReportsTab("espionage");setShowReports(true);}
    else if(notification?.kind==="trade_message"){setReportsTab("trade");setShowReports(true);}
    else if(isGatheringReportNotice(notification)){setReportsTab("economy");setShowReports(true);}
    else if(notification?.kind==="side_quest_unlocked"){setQuestTab("side");setShowQuests(true);}
    else if(notification?.kind.startsWith("alliance_mine_"))openAlliance("members");
    else setMessageRecipient("");
  };

  const attackBannerStorageKey="colonize-mars-dismissed-attack-banners:"+notificationUserId;
  const [dismissedAttackBanners,setDismissedAttackBanners]=useState(()=>readDismissedAttackBanners(attackBannerStorageKey));
  const visibleAttackBanners=alliedAttacks.filter(attack=>!dismissedAttackBanners.has(attackBannerKey(attack)));
  const dismissAttackBanner=attack=>{
    const next=new Set([...readDismissedAttackBanners(attackBannerStorageKey),...dismissedAttackBanners,attackBannerKey(attack)]);
    setDismissedAttackBanners(next);
    try { localStorage.setItem(attackBannerStorageKey,JSON.stringify([...next])); } catch {}
  };
  const questRewardCount=mainRewards.length+sideQuestUnread+eliteQuestUnread;

  return (
    <div className="game-container earth-chapter">
      <div className="top-resource-bar">
        <div>{t("Gold","Злато")}: {resources?.Gold ?? resources?.gold ?? "—"}</div>
        <div>{t("Iron","Желязо")}: {resources?.Iron ?? resources?.iron ?? "—"}</div>
        <div>{t("Water","Вода")}: {resources?.Water ?? resources?.water ?? "—"}</div>
        <div>{t("Solar","Слънчева енергия")}: {resources?.Solar ?? resources?.solar ?? "—"}</div>
      </div>

      <div className="castle-top-bar">
        <button className={"castle-name-btn"+(activeHelpCount>0?" has-building-help":"")} aria-label={activeHelpCount>0?t("Headquarters. "+activeHelpCount+" active construction help requests.","Щаб. "+activeHelpCount+" активни заявки за помощ.") :t("Headquarters","Щаб")} title={activeHelpCount>0?t(activeHelpCount+" active construction help requests","Активни заявки за строителна помощ: "+activeHelpCount):undefined} onClick={() => {setQuestTarget(null);setShowPopup(true);}}>
          {language==="ru"?castleName.replace("Headquarter",localLabel("Headquarter")):language === "bg" ? castleName.replace("Headquarter","Щаб") : castleName}
          {activeHelpCount>0&&<span className="hq-help-badge" aria-label={String(activeHelpCount)}>{activeHelpCount>9?"9+":activeHelpCount}</span>}
        </button>
        <div className="utc-clock" aria-label={t("Server time in UTC","Сървърно време UTC")}><span>{t("Server time","Сървърно време")}</span><strong>{utcClock} UTC</strong></div>
      </div>

      {visibleAttackBanners.length>0&&<aside aria-label={t("Incoming alliance attacks","Входящи атаки срещу алианса")}
        className="earth-incoming-attacks">
        {visibleAttackBanners.map(attack=><div key={attackBannerKey(attack)}>
          <div className="earth-incoming-attack-details">
            <button type="button" onClick={()=>{sessionStorage.setItem("mapReportTarget",JSON.stringify({x:attack.x,y:attack.y}));navigate("/map");}}>
              {incomingAttacker(attack,t)+" → "+attack.username+" · "+attack.x+":"+attack.y}
            </button>
            <IncomingAttackTiming arrival={attack.arrives_at} offset={attackClockOffset} population={attack.population}/>
          </div>
          <button type="button" className="earth-incoming-attack-dismiss"
            aria-label={t("Dismiss attack banner","Скрий лентата за атака")} onClick={()=>dismissAttackBanner(attack)}>×</button>
        </div>)}
      </aside>}

      <EarthBase progress={baseProgress} hospitalEntries={hospitalEntries} playerId={notificationUserId} shieldImpact={shieldImpact}
        onBuilding={building=>{setQuestTarget({building,tab:"structures"});setShowPopup(true);}}
        onHospital={()=>setShowHospital(true)}
        onHeadquarters={()=>{setQuestTarget(null);setShowPopup(true);}} />

      <div className="bottom-bar">
        <button onClick={() => setShowCyberKnight(true)}>{t("Cyber Knight","Cyber Knight")}</button>
        <button onClick={()=>setShowTalents(true)}>{t("Commander Protocols","Протоколи на командира")}</button>
        <button className={questRewardCount>0?"messages-nav-button messages-unread":""} onClick={()=>{
          if(!eliteQuestUnread&&sideQuestUnread)acknowledgeSideRewards([sideReward]);
          setQuestTab(eliteQuestUnread?"elite":sideQuestUnread?"side":"main");
          setShowQuests(true);
        }}>{t("Quests","Мисии")}{questRewardCount>0&&<span className="messages-badge"
          aria-label={t(`Unclaimed quest rewards: ${questRewardCount}`,`Неполучени награди за мисии: ${questRewardCount}`)}>{questRewardCount}</span>}</button>
        <button onClick={() => navigate("/map?campaign=1")}>{t("Campaign","Кампании")}{alliedAttacks.length>0&&<span className="reports-badge" title={t("Active incoming attacks","Активни входящи нападения")}>{alliedAttacks.length}</span>}</button>
        <button onClick={()=>{setOpenLabyrinthFromMission(false);setShowEvents(true);}}>
          {t("Events","Събития")}
        </button>
        <button onClick={()=>setMarketMode("resources")}>{t("Market","Пазар")}</button>
        <button type="button" className="mobile-crystal-market" onClick={()=>setMarketMode("crystals")}>{t("Crystal Market","Пазар за кристали","Рынок кристаллов")}</button>
        <button className={hospitalWoundedCount>0?"reports-nav-button reports-unread":""} onClick={()=>{
          const userId=sessionStorage.getItem("userId");
          saveHospitalAlertIds(userId,hospitalEntries.map(entry=>entry.id));
          setHospitalWoundedCount(0);
          setShowHospital(true);
        }}>{t("Hospital","Болница")}{hospitalWoundedCount>0&&<span className="reports-badge">{hospitalWoundedCount}</span>}</button>
        <button onClick={() => navigate("/map")}>{t("Map","Карта")}</button>
        <AllianceNavigation messageCount={allianceBadge} applicationCount={pendingAllianceApplications}
          openAlliance={tab=>openAlliance(tab||(allianceUnread?"messages":"members"))}/>
        <button onClick={()=>setShowRankings(true)}>{t("Rankings","Класиране")}</button>
        <button className={messageNotifications.length?"messages-nav-button messages-unread":""} onClick={()=>{setMessageRecipient("");for(const item of messageNotifications)dismissNotification(item.id);}}>{t("Messages","Съобщения")}{messageNotifications.length>0&&<span className="messages-badge">{messageNotifications.length}</span>}</button>
        <button className={reportBadge>0?"reports-nav-button reports-unread":""} onClick={openReports}>{t("Reports","Доклади")}{reportBadge>0&&<span className="reports-badge" title={t("Unread military and espionage reports","Непрочетени военни доклади и шпионажи")}>{reportBadge}</span>}{economyBadge>0&&<span className="reports-badge reports-badge-economy" title={t("Unread economic reports","Непрочетени икономически доклади")}>{economyBadge}</span>}</button>
        <button onClick={() => setShowInventory(true)}>{t("Inventory","Инвентар")}</button>
        <button aria-haspopup="dialog" onClick={() => setOptionsVisible(true)}>{t("Settings","Настройки")}</button>
      </div>

      {optionsVisible && (
        <SettingsDialog suspended={showInformation} onClose={()=>{setOptionsVisible(false);setShowAvatarPicker(false);}}>
          <label className="settings-row settings-language">
            <span>{t("Language","Език")}</span>
            <select value={language} onChange={event=>choose(event.target.value)}>
              <LanguageOptions />
            </select>
          </label>
          <button className="settings-row" type="button" aria-expanded={showAvatarPicker}
            aria-controls={showAvatarPicker?"settings-avatars":undefined}
            onClick={()=>{setShowAvatarPicker(value=>!value);setAvatarNotice("");}}>
            <span>{t("Player avatar","Аватар на играча")}</span>
            <PlayerAvatar player={{id:sessionStorage.getItem("userId"),avatarId,avatarVersion,staffTest:ownStaffTest}} size={32} />
          </button>
          {showAvatarPicker&&<section id="settings-avatars" className="settings-avatar-picker" aria-label={t("Choose an avatar","Избери аватар")}>
            <h3>{t("Choose your Mars avatar","Избери своя марсиански аватар")}</h3>
            <label>
              {avatarVersion?t("Change custom avatar","Смени качения аватар"):t("Upload avatar","Качи аватар")}
              <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                disabled={avatarSaving}
                onChange={event=>{
                  const file=event.target.files?.[0];
                  event.target.value="";
                  if(file)saveAvatarImage(file);
                }} />
            </label>
            <p>{t("JPG, PNG or WebP up to 5 MB. Images are cropped to a 256 × 256 square.","JPG, PNG или WebP до 5 MB. Изображенията се изрязват до квадрат 256 × 256.")}</p>
            {avatarVersion&&<button type="button" disabled={avatarSaving} onClick={()=>saveAvatarImage(null)}>
              {t("Remove custom avatar","Премахни качения аватар")}
            </button>}
            <h4>{avatarVersion?t("Choose a fallback avatar","Избери резервен аватар"):t("Choose a preset avatar","Избери готов аватар")}</h4>
            <div className="settings-avatar-grid">
              {AVATARS.map(avatar=><button key={avatar.id} type="button" disabled={avatarSaving} aria-pressed={avatarId===avatar.id}
                onClick={()=>saveAvatar(avatar)}>
                <span className="settings-avatar-icon" aria-hidden="true">{avatar.icon}</span>
                <span>{t(avatar.role,avatar.roleBg)}</span>
              </button>)}
            </div>
            {avatarNotice&&<p role="status">{localLabel(avatarNotice)}</p>}
          </section>}
          <button className="settings-row" type="button" onClick={()=>setShowInformation(true)}>
            <span>{t("Information","Информация")}</span><span aria-hidden="true">›</span>
          </button>
          <ChangeUsername api={api} eligible={canChangeUsername} onChanged={()=>setCanChangeUsername(false)} />
          {earthDefender&&<p>{t("Defender of the Earth","Защитник на Земята")}</p>}
          <button className="settings-row settings-logout" type="button" onClick={logout}>{t("Log Out","Изход")}</button>
        </SettingsDialog>
      )}

      {showPopup && !showUpgradeCenter && (
        <div className="popup">
          <div className="popup-header">
            <span>{t("BASE CONTROL PANEL","УПРАВЛЕНИЕ НА БАЗАТА")}</span>
            <button className="close-button" onClick={() => setShowPopup(false)}>
              X
            </button>
          </div>
          <div className="popup-content">
            
            <StructurePanel questTarget={questTarget} onProgressChange={onProgressChange} onOpenUpgrades={() => setShowUpgradeCenter(true)} onOpenSimulator={()=>setShowBattleSimulator(true)} />
          </div>
        </div>
      )}

      {showUpgradeCenter && (
        <div className="popup">
          <div className="popup-header">
            <span>{t("Upgrade Center","Център за подобрения")}</span>
            <button className="close-button" onClick={() => setShowUpgradeCenter(false)}>X</button>
          </div>
          <div className="popup-content">
            <StructurePanel upgradesOnly onProgressChange={onProgressChange} />
          </div>
        </div>
      )}

      {showInformation&&<InformationPanel onClose={()=>setShowInformation(false)} />}
      {showBattleSimulator&&<div className="popup" style={{zIndex:1004}}>
        <div className="popup-header"><span>{t("COMBAT SIMULATOR","БОЕН СИМУЛАТОР")}</span><button className="close-button" onClick={()=>setShowBattleSimulator(false)}>X</button></div>
        <div className="popup-content"><BattleSimulator/></div>
      </div>}
      {showCyberKnight && (
        <CyberKnightPanel onClose={() => setShowCyberKnight(false)} />
      )}

      {showHospital&&<div className="popup" style={{zIndex:1006}}><div className="popup-header"><span>{t("HOSPITAL","БОЛНИЦА")}</span><button className="close-button" onClick={()=>setShowHospital(false)}>X</button></div><div className="popup-content"><HospitalPanel/></div></div>}
      {marketMode&&<div className="popup" style={{zIndex:1005}}><div className="popup-header"><span>{t("INTERBASE MARKET","МЕЖДУБАЗОВ ПАЗАР")}</span><button className="close-button" onClick={()=>setMarketMode(null)}>X</button></div><div className="popup-content"><MarketPanel mode={marketMode} setMode={setMarketMode}/></div></div>}
      {showInventory && (
        <div className="popup">
          <div className="popup-header"><span>{t("INVENTORY","ИНВЕНТАР")}</span><button className="close-button" onClick={() => setShowInventory(false)}>X</button></div>
          <div className="popup-content"><Inventory onClose={() => setShowInventory(false)} /></div>
        </div>
      )}

      {showTalents&&<div className="popup"><div className="popup-header"><span>{t("COMMANDER PROTOCOLS","ПРОТОКОЛИ НА КОМАНДИРА")}</span><button className="close-button" onClick={()=>setShowTalents(false)}>X</button></div><div className="popup-content"><PlayerTalents/></div></div>}
      {showEvents&&<div className="popup" style={{zIndex:1004}}><div className="popup-header"><span>{t("EVENTS","СЪБИТИЯ")}</span><button className="close-button" onClick={()=>setShowEvents(false)}>X</button></div><div className="popup-content"><EventsPanel initialLabyrinth={openLabyrinthFromMission} onOpenInventory={()=>{setShowEvents(false);setShowInventory(true);}}/></div></div>}
      {showAlliance&&<div className={allianceTab==="messages"?"popup":"popup alliance-command-popup"}><div className="popup-header"><span>{t("ALLIANCE","АЛИАНС")}</span><button className="close-button" onClick={()=>setShowAlliance(false)}>X</button></div><div className="popup-content"><AlliancePanel key={supportTarget?.id || "alliance"} supportTarget={supportTarget} playerAction={playerAction} tab={allianceTab} setTab={setAllianceTab} markMessagesDisplayed={markAllianceMessagesDisplayed} unreadMessages={allianceBadge} initialMessageView={allianceMessageView} seenMessages={seenAllianceReceipts} onApplicationsResolved={applyPendingAllianceApplications}/></div></div>}
      {showRankings&&<div className="popup"><div className="popup-header"><span>{t("RANKINGS","КЛАСИРАНЕ")}</span><button className="close-button" onClick={()=>setShowRankings(false)}>X</button></div><div className="popup-content"><Rankings playerAction={playerAction}/></div></div>}
      {messageRecipient!==null&&<div className="popup" style={{zIndex:1002}}>
        <div className="popup-header"><span>{t("MESSAGES","СЪОБЩЕНИЯ")}</span><button className="close-button" onClick={()=>setMessageRecipient(null)}>X</button></div>
        <div className="popup-content"><MessagePanel key={messageRecipient} recipient={messageRecipient} playerAction={playerAction}/></div>
      </div>}
      {playerMenu&&<div className="popup" style={{zIndex:1003}}>
        <div className="popup-header"><span>{playerMenu.username}</span><button className="close-button" onClick={()=>setPlayerMenu(null)}>X</button></div>
        <div className="popup-content" style={{display:"flex",flexDirection:"column",gap:12,alignContent:"flex-start",padding:16,boxSizing:"border-box"}}>
          <section style={{display:"flex",alignItems:"center",gap:14,background:"#172c3d",border:"1px solid #547188",borderRadius:12,padding:16}}>
            <PlayerAvatar player={playerMenu} size={78} />
            <div><h2 style={{margin:"0 0 6px"}}>{t("Player profile","Профил на играча")}</h2><strong style={{fontSize:20,color:playerMenu.staffTest?"#ff7770":undefined}}>{playerMenu.username}</strong>{playerMenu.staffTest&&<div style={{color:"#a9edff"}}>🛡 {t("Permanent staff test shield","Постоянен администраторски щит")}</div>}{playerMenu.earthDefender&&<div>{t("Defender of the Earth","Защитник на Земята")}</div>}<div>{(()=>{const avatar=AVATARS.find(item=>item.id===playerMenu.avatarId)||AVATARS.find(item=>item.id==="pilot-m");return playerMenu.staffTest?t("Game administrator","Администратор на играта"):t(avatar.role,avatar.roleBg);})()}</div></div>
          </section>
          <div style={{display:"flex",gap:18,flexWrap:"wrap"}}>
            <span>{t("Alliance","Алианс")}: {playerMenu.alliance||"—"}</span>
            {Object.hasOwn(playerMenu,"lastSeenAt")&&<span>{t("Last active","Последна активност","Последняя активность")} · {playerMenu.lastSeenAt?new Date(playerMenu.lastSeenAt).toLocaleString(locale,{timeZone:"UTC"})+" UTC":t("No recorded activity","Няма записана активност","Нет записей об активности")}</span>}
            {Number.isFinite(Number(playerMenu.rank))&&<span>{t("Rank","Място")}: {Number(playerMenu.rank)}</span>}
            {Number.isFinite(Number(playerMenu.points))&&<span>{t("XP","Опит")}: {Number(playerMenu.points).toLocaleString(locale)}</span>}
          </div>
          <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
          <button onClick={showPlayerBase}>{t("View Base","Виж базата")}</button>
          <button disabled={playerMenu.username===sessionStorage.getItem("username")} onClick={()=>{setMessageRecipient(playerMenu.username);setPlayerMenu(null);}}>{t("Message","Съобщение")}</button>
          {playerMenu.ally&&playerMenu.id&&String(playerMenu.id)!==notificationUserId&&playerMenu.username!==sessionStorage.getItem("username")&&<button type="button" onClick={()=>navigate("/map?reinforce="+encodeURIComponent(playerMenu.id))}>{t("Support","Подкрепи")}</button>}
          <button disabled title={playerMenu.ally?"You cannot attack an ally.":"Player battles are not enabled yet."}>{t("Attack","Атака")}</button>
          <button disabled={!playerMenu.canInvite || inviting} onClick={invitePlayer}>{t("Invite to Alliance","Покани в алианса")}</button>
          <button type="button" disabled={!canSendResources(playerMenu,notificationUserId)} onClick={()=>{setGiftOpen(v=>!v);setPlayerNotice("");}}>{t("Send resources","Изпрати ресурси")}</button>
          {giftOpen&&<ResourceTransferForm key={playerMenu.id} recipient={playerMenu} api={api}
            cargoLimits={baseProgress?.cargoLimits} cargoDepotLevel={JSON.parse(sessionStorage.getItem("structures")||"{}")["Cargo Depot"]}
            onSent={notice=>{setGiftOpen(false);setPlayerNotice(notice);}}/>}
          {playerNotice&&<p role="status">{localLabel(playerNotice)}</p>}
          </div>
        </div>
      </div>}

      {eventNotification&&<div className="message-notification-alert event-start-alert" role="alert">
        <span aria-hidden="true">🚨</span>
        <span>{t("The Saturday Alien Invasion has started for your alliance:","Съботната извънземна инвазия започна за алианса:")} <strong>{eventNotification.allianceName}</strong> · {t("First attack arrives in 1 minute.","Първата атака пристига след 1 минута.")}</span>
        <button type="button" onClick={()=>{dismissNotification(eventNotification.id);setShowEvents(true);}}>{t("View event","Виж събитието")}</button>
        <button type="button" aria-label={t("Dismiss","Затвори")} onClick={()=>dismissNotification(eventNotification.id)}>×</button>
      </div>}
      {!eventNotification&&!toastNotifications.length&&gatheringNotice&&!showReports&&<div className="message-notification-alert">
        <span role="status">{gatheringNotice.kind==="trade_message"?t("A trade report is ready.","Има нов търговски доклад."):gatheringReportNoticeText(gatheringNotice,{t,label:localLabel,locale})}</span>
        <button type="button" onClick={()=>openBlueNotification(gatheringNotice)}>{t("View report","Виж доклада")}</button>
        <button type="button" aria-label={t("Dismiss","Затвори")} onClick={()=>dismissNotification(gatheringNotice.id)}>×</button>
      </div>}
      {!eventNotification&&toastNotifications.length>0&&<div className="message-notification-alert">
        <span aria-hidden="true">✉️</span>
        <span role="status">{toastNotice.kind==="espionage_report"?t("Your espionage report is ready.","Докладът ти от шпионаж е готов."):toastNotice.kind==="side_quest_unlocked"?t("A new side quest is available.","Отключена е нова странична мисия."):toastNotice.kind==="alliance_mine_started"?t("Your alliance placed a mine. Send an army to help construct it.","Алиансът ти постави мина. Изпрати армия, за да помогнеш със строежа."):toastNotice.kind==="alliance_mine_completed"?t("Alliance mine construction is complete. Gathering is open.","Алиансната мина е построена. Можеш да започнеш добив."):toastNotice.kind==="game_message"?t("New system message is available.","Имаш ново системно съобщение."):(toastNotice.allianceName?t("New message from your alliance leadership.","Ново съобщение от ръководството на алианса."):t("You have a new player message.","Имаш ново лично съобщение."))}</span>
        <button type="button" onClick={()=>openBlueNotification(toastNotice)}>{toastNotice.kind==="espionage_report"?t("View report","Виж доклада"):toastNotice.kind==="side_quest_unlocked"?t("View quests","Виж мисиите"):toastNotice.kind.startsWith("alliance_mine_")?t("View alliance","Виж алианса"):t("View messages","Виж съобщенията")}</button>
        <button type="button" aria-label={t("Dismiss","Затвори")} onClick={()=>dismissNotification(activeNoticeId)}>×</button>
      </div>}
      {showReports&&<ReportsPanel initialTab={reportsTab} onClose={()=>setShowReports(false)} onRead={handleReportsRead}/>}
      {showQuests && (
        <div className="popup">
          <div className="popup-header">
            <span>{t("QUESTS","МИСИИ")}</span>
            <button className="close-button" onClick={() => setShowQuests(false)}>
              X
            </button>
          </div>
          <div className="popup-content">
            <Quests onEliteRewardDisplayed={acknowledgeEliteRewards} onSideRewardDisplayed={acknowledgeSideRewards} initialTab={questTab} onShowBase={openQuestTarget} onShowMission={openMissionDestination} onOpenProtocols={() => {setShowQuests(false);setShowTalents(true);}} onOpenAlliance={() => {setShowQuests(false);openAlliance();}} />
          </div>
        </div>
      )}
    </div>
  );
}

export default Game;
