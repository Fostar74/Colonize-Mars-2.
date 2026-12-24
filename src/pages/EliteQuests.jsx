import React,{useEffect,useRef,useState} from "react";
import {useLanguage} from "../language";
import QuestNavigation from "../shared/QuestNavigation";
import {sideQuestDestination} from "../shared/questDestination";

const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
const colorNames={
  green:["Green","Зелен","Зелёный"],red:["Red","Червен","Красный"],
  yellow:["Yellow","Жълт","Жёлтый"],blue:["Blue","Син","Синий"],
  orange:["Orange","Оранжев","Оранжевый"],purple:["Purple","Лилав","Фиолетовый"]
};

export default function EliteQuests({player,onShowMission,onRewardDisplayed,focusReward}){
  const {t,locale}=useLanguage();
  const userId=sessionStorage.getItem("userId");
  const headers=()=>({"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")});
  const [state,setState]=useState(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const [color,setColor]=useState("yellow"),[amount,setAmount]=useState("1");
  const revision=useRef(0),pending=useRef(false),conversionRequest=useRef(null),activeCard=useRef(null),scrollNext=useRef(false);
  const fmt=n=>Number(n).toLocaleString(locale);
  useEffect(()=>{
    let active=true,loading=false;
    const refresh=async()=>{
      if(loading||pending.current)return;
      loading=true;const before=revision.current;
      try{
        const response=await fetch(api+"/elite-quests/"+encodeURIComponent(userId),{headers:headers(),cache:"no-store"});
        if(response.ok){const data=await response.json();if(active&&before===revision.current&&!pending.current)setState(data);}
        else if(active)setNotice(t("Could not load elite quests.","Елитните мисии не се заредиха.","Не удалось загрузить элитные задания."));
      }catch{if(active)setNotice(t("Could not load elite quests.","Елитните мисии не се заредиха.","Не удалось загрузить элитные задания."));}
      finally{loading=false;}
    };
    refresh();
    const timer=setInterval(refresh,5000);
    window.addEventListener("game-progress-updated",refresh);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("game-progress-updated",refresh);};
  // Only the authenticated player determines the data subscription.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[userId]);
  const current=state?.missions?.find(q=>q.status==="active"||q.status==="complete");
  const readyId=current?.status==="complete"?current.id:null;
  const initialRewardScrolled=useRef(false);
  useEffect(()=>{
    if(!readyId)return;
    if(focusReward&&!initialRewardScrolled.current){
      activeCard.current?.scrollIntoView?.({block:"nearest"});
      initialRewardScrolled.current=true;
    }
    onRewardDisplayed?.([readyId]);
  },[readyId,focusReward,onRewardDisplayed]);
  useEffect(()=>{
    if(scrollNext.current){scrollNext.current=false;activeCard.current?.scrollIntoView?.({block:"nearest"});}
  },[current?.id]);
  const post=async(path,body,message)=>{
    if(pending.current)return;
    pending.current=true;setBusy(true);setNotice("");revision.current++;
    try{
      const response=await fetch(api+"/elite-quests/"+path,{method:"POST",headers:headers(),body:JSON.stringify({userId,...body})});
      const data=await response.json();
      if(!response.ok)throw Error(data.message);
      scrollNext.current=path==="claim";
      if(path==="convert-crystals")conversionRequest.current=null;
      setState(data);setNotice(message);
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch{setNotice(t("Action could not be completed. Refresh or try again.","Действието не бе завършено. Обнови или опитай отново.","Не удалось выполнить действие. Обновите страницу или повторите попытку."));}
    finally{pending.current=false;setBusy(false);}
  };
  const objective=q=>{
    const n=fmt(q.target);
    switch(q.kind){
      case "alienVictory":return t("Defeat level 20 Alien Base "+n+" times.","Победи извънземна база ниво 20 "+n+" пъти.","Победи базу пришельцев 20-го уровня "+n+" раз.");
      case "labyrinthFloor":return t("Unlock Underground Labyrinth floor "+n+".","Отключи етаж "+n+" на Подземния лабиринт.","Открой этаж "+n+" Подземного лабиринта.");
      case "population":return t("Reach "+n+" military population in your base.","Достигни "+n+" военна популация в базата.","Достигни "+n+" военного населения на базе.");
      case "heal":return t("Heal and manually mobilize "+n+" individual soldiers from the hospital.","Излекувай и мобилизирай ръчно "+n+" отделни войници от болницата.","Вылечи и вручную мобилизуй "+n+" отдельных бойцов из госпиталя.");
      case "mothership":return t("Deal "+n+" cumulative damage to the Alien Command Ship across one or more events.","Нанеси общо "+n+" щети на Командния кораб на извънземните в едно или повече събития.","Нанеси суммарно "+n+" урона командному кораблю пришельцев за одно или несколько событий.");
      case "fortress":return t("Win "+n+" Hidden Fortress battles.","Спечели "+n+" битки в Скритата крепост.","Выиграй "+n+" битв в Скрытой крепости.");
      default:return "";
    }
  };
  const reward=([kind,amount])=>{
    const n=fmt(amount);
    const labels={
      hospital:t("hours of hospital speedups","часа болнични ускорители","часов ускорения лечения"),
      green:t("green crystals","зелени кристала","зелёных кристаллов"),
      random:t("random crystals (yellow, blue, orange, purple)","случайни кристала (жълти, сини, оранжеви, лилави)","случайных кристаллов (жёлтые, синие, оранжевые, фиолетовые)"),
      white:t("universal white crystals","универсални бели кристала","универсальных белых кристаллов"),
      resources:t("of each resource (Gold, Iron, Water, Solar)","от всеки ресурс (злато, желязо, вода, слънчева енергия)","каждого ресурса (золото, железо, вода, солнечная энергия)"),
      alliance:t("alliance points","алианс точки","очков альянса")
    };
    return <span key={kind}>{kind==="white"&&<span className="elite-white-crystal" aria-hidden="true">◆ </span>}{n} {labels[kind]}</span>;
  };
  const balance=state?.universalCrystals||0;
  const quantity=Number(amount),canConvert=!busy&&Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=balance;
  const convert=()=>{
    if(!canConvert)return;
    if(!conversionRequest.current||conversionRequest.current.color!==color||conversionRequest.current.amount!==quantity)
      conversionRequest.current={color,amount:quantity,requestId:window.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2)};
    post("convert-crystals",conversionRequest.current,t("Crystals exchanged.","Кристалите са обменени.","Кристаллы обменены."));
  };
  const claimed=state?.missions?.filter(q=>q.status==="claimed")||[];
  return <section className="quest-section side-quests elite-quests">
    <h3>{t("Elite Quests · Road to Mars","Елитни мисии · Пътят към Марс","Элитные задания · Путь на Марс")}</h3>
    {notice&&<p role="status">{notice}</p>}
    {!state?<p>{t("Loading…","Зареждане…","Загрузка…")}</p>:!state.unlocked?
      <p>🔒 {t("Claim all 34 side quest rewards to unlock elite quests.","Вземи наградите от всички 34 странични мисии, за да отключиш елитните мисии.","Получи награды за все 34 побочных задания, чтобы открыть элитные задания.")}</p>:<>
      <p>{t("Completed","Завършени","Выполнено")}: {claimed.length} / {state.missions.length}</p>
      {balance>0&&<div className="quest-box elite-converter">
        <h4 className="quest-title"><span className="elite-white-crystal" aria-hidden="true">◆</span> {t("Universal white crystals","Универсални бели кристали","Универсальные белые кристаллы")}: {fmt(balance)}</h4>
        <p>{t("Exchange 1 white crystal for 1 crystal of your chosen color.","Обмени 1 бял кристал за 1 кристал в избран цвят.","Обменяй 1 белый кристалл на 1 кристалл выбранного цвета.")}</p>
        <div className="quest-actions">
          <select aria-label={t("Crystal color","Цвят на кристала","Цвет кристалла")} value={color} disabled={busy} onChange={e=>setColor(e.target.value)}>
            {Object.entries(colorNames).map(([key,names])=><option key={key} value={key}>{t(...names)}</option>)}
          </select>
          <input aria-label={t("Quantity","Количество","Количество")} type="number" min="1" max={balance} step="1" value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/>
          <button disabled={busy} onClick={()=>setAmount(String(balance))}>MAX</button>
          <button disabled={!canConvert} onClick={convert}>{t("Exchange","Обмени","Обменять")} {canConvert?fmt(quantity):""}</button>
        </div>
      </div>}
      <ol className="side-quest-list">
        {current&&<li ref={activeCard} className="quest-box side-quest-active" aria-current="step">
          <h4 className="quest-title">{t("Elite mission","Елитна мисия","Элитное задание")} {current.id}</h4>
          <p>{objective(current)}</p>
          <div className="quest-progress">{fmt(current.progress)} / {fmt(current.target)}</div>
          <progress aria-label={t("Mission progress","Напредък на мисията","Прогресс задания")} value={current.progress} max={current.target}/>
          <div className="quest-rewards"><strong>{t("Reward","Награда","Награда")}</strong>{current.rewards.map(reward)}</div>
          <div className="quest-actions">{current.status==="complete"?
            <button disabled={busy} onClick={()=>post("claim",{missionId:current.id},t("Reward collected.","Наградата е взета.","Награда получена."))}>{t("Claim reward","Вземи наградата","Получить награду")}</button>:
            <QuestNavigation onClick={()=>onShowMission?.(current.kind==="fortress"?{map:"/hidden-fortress"}:sideQuestDestination(current,player))}/>}
          </div>
        </li>}
        {claimed.map(q=><li key={q.id} className="quest-box side-quest-claimed"><strong>{q.id}. {objective(q)}</strong><span>{t("Reward claimed","Наградата е взета","Награда получена")}</span></li>)}
        {state.missions.filter(q=>q.status==="locked").map(q=><li key={q.id} className="quest-box side-quest-locked">🔒 {t("Mission","Мисия","Задание")} {q.id}</li>)}
      </ol>
      {!current&&<p>{t("All 16 available elite quests are complete. More missions will be added later.","Всички 16 достъпни елитни мисии са завършени. Останалите ще бъдат добавени по-късно.","Все 16 доступных элитных заданий выполнены. Остальные будут добавлены позже.")}</p>}
    </>}
  </section>;
}
