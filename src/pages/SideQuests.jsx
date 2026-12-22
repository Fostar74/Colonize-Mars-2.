import QuestNavigation from "../shared/QuestNavigation";
import {sideQuestDestination} from "../shared/questDestination";
import React, {useEffect,useRef,useState} from "react";
import {useLanguage} from "../language";

const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
export default function SideQuests({onRewardDisplayed,onShowMission,player}){
  const {locale,language,t,label}=useLanguage();
  const [missions,setMissions]=useState(null);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const activeCard=useRef(null);
  const scrollNext=useRef(false);
  const claimRevision=useRef(0);
  const userId=sessionStorage.getItem("userId");
  const headers={"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")};
  useEffect(()=>{
    let active=true,loading=false;
    const refresh=async()=>{
      if(loading)return;
      loading=true;
      const revision=claimRevision.current;
      try{
        const response=await fetch(api+"/side-quests/"+encodeURIComponent(userId),{
          headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"
        });
        if(response.ok&&active){const data=await response.json();if(active&&revision===claimRevision.current)setMissions(data.missions);}
      }catch{}finally{loading=false;}
    };
    refresh();
    const timer=setInterval(refresh,5000);
    window.addEventListener("game-progress-updated",refresh);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("game-progress-updated",refresh);};
  },[userId]);

  const claim=async missionId=>{
    setBusy(true);setNotice("");
    try{
      const response=await fetch(api+"/side-quests/claim",{method:"POST",headers,body:JSON.stringify({userId,missionId})});
      const data=await response.json();
      if(!response.ok)throw Error(data.message);
      claimRevision.current++;
      scrollNext.current=true;
      setMissions(data.missions);
      window.dispatchEvent(new Event("game-progress-updated"));
      setNotice(t("Reward collected.","Наградата е взета."));
    }catch(error){setNotice(label(error.message));}
    finally{setBusy(false);}
  };

  const available=missions?.filter(quest=>quest.status==="active"||quest.status==="complete")||[];
  const currentMission=available[0];
  const readyId=currentMission?.status==="complete"?currentMission.id:null;
  useEffect(()=>{
    if(readyId)onRewardDisplayed?.([readyId]);
  },[onRewardDisplayed,readyId]);
  useEffect(()=>{
    if(!scrollNext.current)return;
    scrollNext.current=false;
    const reducedMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    activeCard.current?.scrollIntoView?.({block:"nearest",behavior:reducedMotion?"instant":"smooth"});
  },[currentMission?.id]);

  const condition=quest=>{
    const {kind,detail}=quest;
    const target=quest.target.toLocaleString(locale);
    const descriptions={
      train:t("Train and manually mobilize "+target+" "+label(detail)+". Only units mobilized from training during this mission count.","Обучи и мобилизирай ръчно "+target+" "+label(detail)+". Зачитат се войските от обучение, мобилизирани по време на тази мисия."),
      mine:t("Before departing for the Red Planet, secure expedition supplies. Every unit brings us closer to the stars. Personally deplete one external mine.","Преди да отпътуваш към Червената планета, осигури запаси за експедицията. Всяка единица ни приближава до звездите. Изчерпай лично една външна мина."),
      alienAttack:t("Attack alien base level "+detail+". Victory is optional.","Атакувай извънземна база ниво "+detail+". Победата е по избор."),
      alienVictory:t("Defeat alien base level "+detail+".","Победи извънземна база ниво "+detail+"."),
      spy:t("Complete an espionage mission against an eligible player.","Завърши шпионска мисия срещу допустим играч."),
      donate:t("Make "+target+" alliance resource donations.","Направи "+target+" дарения на ресурси за алианса."),
      avatar:t("Change your avatar.","Промени аватара си."),
      mothership:t("Participate in the Alien Command Ship event.","Участвай в събитието „Команден кораб на извънземните“."),
      labyrinthStart:t("Begin a battle in the Underground Labyrinth.","Започни битка в Подземния лабиринт."),
      equipment:t("Equip "+target+" Cyber Knight items of level "+detail+" or higher.","Екипирай "+target+" предмета на Cyber Knight на ниво "+detail+" или по-високо."),
      path:t("Choose your path with your first eligible dispatch. Send reinforcements to an ally as Defender or launch PvP as Conqueror.","Избери път с първия си допустим поход. Изпрати подкрепления на съюзник като Защитник или атакувай играч като Завоевател."),
      knight:t("Reach Cyber Knight level "+target+".","Достигни ниво "+target+" на Cyber Knight."),
      labyrinthFloor:t("Clear floor "+target+" of the Underground Labyrinth.","Премини етаж "+target+" на Подземния лабиринт."),
      population:t("Grow a small military base into a powerful army that protects humanity’s future. Reach "+target+" military population in base. Mars awaits.","Превърни малката военна база в мощна армия, която защитава бъдещето на човечеството. Достигни "+target+" военна популация в базата. Марс те очаква."),
      heal:t("A true commander cares for wounded soldiers. Heal and manually mobilize "+target+" individual troops from the field hospital.","Истинският командир се грижи за ранените войници. Излекувай и мобилизирай ръчно "+target+" отделни войници от полевата болница."),
    };
    return descriptions[kind];
  };

  const reward=([kind,name,amount,count])=>{
    if(kind==="items")return amount+" × "+({attack:t("+10% attack for 1 hour","+10% атака за 1 час"),health:t("+10% defense for 1 hour","+10% защита за 1 час"),hospital_1h:t("Hospital speedup (1h)","Ускорител за болницата (1 ч.)","Ускорение лечения (1 ч.)"),protection:t("24h attack and espionage protection","24 ч. защита от атаки и шпионаж")}[name]);
    if(kind==="allResources")return amount.toLocaleString(locale)+" "+t("of each resource","от всеки ресурс","каждого ресурса");
    if(kind==="forge")return amount+" "+t("Universal Forge","Универсални ковашки точки");
    if(kind==="missions")return amount+" "+t("extra Alien Base missions","допълнителни мисии срещу извънземни бази");
    if(kind==="equipment"){
      const slots={BOOTS:t("boots","ботуши"),GLOVES:t("gloves","ръкавици"),WEAPON:t("weapon","оръжие"),HELMET:t("helmet","шлем"),SHIELD:t("shield","щит"),ARMOR:t("armor","броня")};
      return count+" × "+(slots[name]||t("random equipment","случайна екипировка"))+" · "+amount+"★ · "+amount+" "+t("random bonuses per item","случайни бонуса на предмет");
    }
    return amount.toLocaleString(locale)+" "+label(name);
  };
  const pathName=path=>path==="defender"?t("Defender","Защитник"):t("Conqueror","Завоевател");
  const completed=missions?.filter(quest=>quest.status==="claimed")||[];
  const locked=missions?.filter(quest=>quest.status==="locked")||[];
  const visibleLocked=4;
  const overallLabel=t("Overall progress","Общ напредък");
  return <section className="quest-section side-quests">
    <h3>{t("Side Quests","Странични мисии")}</h3>
    <p>{t("Prepare Earth’s expedition to Mars. Claim each reward to unlock the next mission.","Подготви експедицията от Земята до Марс. Вземи всяка награда, за да отключиш следващата мисия.")}</p>
    {notice&&<p role="status">{label(notice)}</p>}
    {missions===null?<p>{t("Loading side quests…","Зареждане на страничните мисии…")}</p>:<>
      <div className="quest-box side-quest-overall">
        <strong>{overallLabel} · {completed.length} / {missions.length}</strong>
        <progress aria-label={overallLabel} value={completed.length} max={missions.length} />
      </div>
      <ol className="side-quest-list">
        {completed.map(quest=><li key={quest.id} className="quest-box side-quest-claimed">
          <strong className="quest-title">{t(quest.title.en,quest.title.bg)}</strong>
          <span>{t("Reward claimed","Наградата е взета")}</span>
        </li>)}
        {available.map((quest,index)=><li key={quest.id} ref={index===0?activeCard:null} className="quest-box side-quest-active" aria-current="step">
          <h4 className="quest-title">{t(quest.title.en,quest.title.bg)}</h4>
          {quest.story&&<p>{quest.story[language]}</p>}
          <p><strong>{t("Objective","Цел")}</strong> · {condition(quest)}</p>
          <div className="quest-progress">{quest.progress.toLocaleString(locale)} / {quest.target.toLocaleString(locale)}</div>
          <progress aria-label={t("Mission progress","Напредък на мисията")} value={quest.progress} max={quest.target} />
          <div className="quest-rewards">
            <strong>{t("Reward","Награда")}</strong>
            {quest.choices
              ? Object.entries(quest.choices).filter(([path])=>!quest.path||path===quest.path)
                  .map(([path,rewards])=><p key={path}>{pathName(path)} · {rewards.map(reward).join(" · ")}</p>)
              : <p>{quest.rewards.map(reward).join(" · ")}</p>}
          </div>
          <div className="quest-actions">
            {quest.status==="complete" ? <button type="button" disabled={busy} onClick={()=>claim(quest.id)}>
              {t("Claim reward","Вземи наградата")}
            </button> : <>
              <QuestNavigation onClick={()=>onShowMission?.(sideQuestDestination(quest,player))} />
              {quest.kind==="path"&&!quest.path&&<button type="button" onClick={()=>onShowMission?.(sideQuestDestination({...quest,path:"conqueror"},player))}>
                {t("Find a PvP target","Намери цел за PvP")}
              </button>}
            </>}
          </div>
        </li>)}
        {locked.slice(0,visibleLocked).map(quest=><li key={quest.id} className="quest-box side-quest-locked">
          <span aria-hidden="true">🔒</span> {t("Mission","Мисия")} {quest.id} · <span>{t("Locked","Заключена")}</span>
        </li>)}
      </ol>
      {locked.length>visibleLocked&&<p className="side-quest-remaining">
        {locked.length-visibleLocked} {t("more locked missions","други заключени мисии")}
      </p>}
    </>}
  </section>;
}
