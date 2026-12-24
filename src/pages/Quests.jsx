import marketProducts from "../shared/allianceMarket";
import QuestNavigation from "../shared/QuestNavigation";
import {unitRequirement} from "../shared/unitEconomy";
import { useLanguage } from "../language";
import React, { useState, useEffect } from "react";
import "./Quests.css";
import SideQuests from "./SideQuests";
import EliteQuests from "./EliteQuests";
import ActivityWheel from "./ActivityWheel";
import goldIcon from "../images/gold.png";
import ironIcon from "../images/iron.png";
import waterIcon from "../images/water.png";
import solarIcon from "../images/solar.png";

const Quests = ({ initialTab="main", onSideRewardDisplayed, onEliteRewardDisplayed, onShowBase, onOpenProtocols, onOpenAlliance, onShowMission }) => {
  const {locale, t , label: localLabel} = useLanguage();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loginRewards, setLoginRewards] = useState(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginMessage, setLoginMessage] = useState("");
  const [tutorial, setTutorial] = useState([]);
  const [structures, setStructures] = useState(() => { try { return JSON.parse(sessionStorage.getItem("structures") || "{}"); } catch { return {}; } });
  const [player,setPlayer]=useState({});
  const [claimError, setClaimError] = useState("");
  const [claimBusy, setClaimBusy] = useState(false);
  const base = (process.env.REACT_APP_API_URL || (window.location.hostname === "localhost" ? "http://localhost:3001" : window.location.origin)).replace(/\/$/, "");
  const userId = sessionStorage.getItem("userId");
  const headers = () => ({ "Content-Type": "application/json", Authorization: "Bearer " + sessionStorage.getItem("authToken") });
  const refresh = async () => {
    if (!userId) return;
    try {
      const response = await fetch(base + "/get-progress/" + encodeURIComponent(userId), { headers: headers() });
      if (!response.ok) return;
      const data = await response.json();
      const loginResponse = await fetch(base + "/daily-login/" + encodeURIComponent(userId), {headers:headers()});
      if(loginResponse.ok) setLoginRewards(await loginResponse.json());
      const tutorialResponse = await fetch(base + "/tutorial/" + encodeURIComponent(userId), {headers:headers()});
      if (tutorialResponse.ok) { const t=await tutorialResponse.json(); setTutorial(t.missions || []); }
      if (data.gameProgress) {
        setStructures(data.gameProgress.structures || {});
        setPlayer(data.gameProgress);
      }
    } catch (_) {}
  };
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener("game-progress-updated", refresh);
    return () => { clearInterval(timer); window.removeEventListener("game-progress-updated", refresh); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  const handleMainQuest = mission => {
    if (mission.kind === "formation") {
      window.location.hash = "/map?campaign=1&campaignTab=formations";
      return;
    }
    if (mission.kind === "simulation") {
      if(Number(structures["Combat Simulator"]||0)<1)onShowBase({building:"Combat Simulator"});
      else onShowMission?.({panel:"simulator"});
      return;
    }
    if (mission.kind === "trade") {
      if (Number(mission.tradeModuleLevel || 0) < mission.requiredLevel) onShowBase({ building: "Cargo Depot" });
      else window.location.hash = "/map";
      return;
    }
    if (mission.kind === "weaponry") {
      if (Number(mission.upgradeLabLevel || 0) < mission.requiredLevel) onShowBase({ building: "Upgrade Lab" });
      else onShowMission?.({panel:"upgrades"});
      return;
    }
    if (mission.kind === "protocols") {
      onOpenProtocols?.();
      return;
    }
    if (mission.kind === "alliance") {
      onOpenAlliance?.();
      return;
    }
    if (mission.kind === "recon") {
      window.location.hash = "/map?recon=1";
      return;
    }
    if (mission.kind === "mines") onShowBase({section:"Resources",building:mission.objectives?.find(item=>item.progress<item.target)?.name});
    else if (mission.kind === "building") onShowBase({ building: mission.building });
    else if (mission.kind === "army" && Number(structures["Training Center"] || 0) < 1) {
      onShowBase({ building: "Training Center" });
    } else if (mission.kind === "army" || mission.kind === "units") {
      const unit=mission.objectives?.find(item=>item.progress<item.target)?.name;
      const requirement=unit&&unitRequirement(unit);
      if(unit&&player.barracksReserve?.[unit]>0)onShowBase({tab:"units",reserve:true});
      else if(requirement&&Number(structures[requirement.building]||0)<requirement.level)onShowBase({building:requirement.building});
      else onShowBase({tab:"units",unit,reserve:!unit&&Object.values(player.barracksReserve||{}).some(count=>count>0)});
    }
  };

  const claimTutorial = async (missionId) => {
    setClaimBusy(true); setClaimError("");
    try {
      const response = await fetch(base + "/tutorial/claim", {
        method:"POST",headers:headers(),body:JSON.stringify({userId,missionId})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Cannot claim reward");
      // Rewards now go to Inventory; leave the base resource balance unchanged.
      window.dispatchEvent(new Event("game-progress-updated"));
      await refresh();
    } catch(error) { setClaimError(error.message); }
    finally { setClaimBusy(false); }
  };

  const renderMainQuests = () => (
    <div className="quest-section">
      <h3>{t("Tutorial Missions","Обучителни мисии")} ({tutorial.filter(m=>m.claimed).length}/{tutorial.length})</h3>
      {claimError && <p role="alert">{localLabel(claimError)}</p>}
      {tutorial.map(m => (
        <div className="quest-box" key={m.id} style={{opacity:m.unlocked?1:0.55}}>
          <div className="quest-title">{m.number}. {t(m.titleEn,m.title)}</div>
          <p>{t(m.descriptionEn,m.description)}</p>
          <div className="quest-progress">{m.claimed ? t("Completed — reward claimed","Завършена · наградата е взета") :
            !m.unlocked ? t("Locked — complete previous mission","Заключена · завърши предишната мисия") :
            !m.available ? t("Feature under development","В разработка") :
            m.completed ? t("Completed — collect your reward","Завършена · вземи наградата") :
            m.progress.toLocaleString(locale) + " / " + m.target.toLocaleString(locale)}</div>
          {m.objectives && m.available && !m.claimed && <div style={{fontSize:13,marginTop:8,lineHeight:1.7}}>
            {m.objectives.map(({name,progress,target})=><div key={name}>{progress>=target?"✓ ":"○ "}{localLabel(name)} · {m.kind==="mines"?t("Level","Ниво")+" ":""}{progress.toLocaleString(locale)} / {target.toLocaleString(locale)}</div>)}
          </div>}
          {m.kind==="trade" && m.available && !m.claimed && <div style={{fontSize:13,marginTop:8,lineHeight:1.7}}>
            <div>{Number(m.tradeModuleLevel||0)>=m.requiredLevel?"✓ ":"○ "}{t("Cargo Depot trade module", "Търговски модул на Товарното депо")}{t(": Level",": Ниво")} {Number(m.tradeModuleLevel||0)} / {m.requiredLevel}</div>
            <div>{m.tradeSent?"✓ ":"○ "}{t("Send one resource trade to another player", "Изпрати една сделка с ресурси към друг играч")}</div>
          </div>}
          {m.kind==="weaponry" && m.available && !m.claimed && <div style={{fontSize:13,marginTop:8,lineHeight:1.7}}>
            <div>{Number(m.upgradeLabLevel||0)>=m.requiredLevel?"✓ ":"○ "}{t("Upgrade Lab", "Лаборатория за подобрения")}{t(": Level",": Ниво")} {Number(m.upgradeLabLevel||0)} / {m.requiredLevel}</div>
            <div>{m.troopUpgradeDone?"✓ ":"○ "}{t("Complete one troop upgrade", "Завърши едно подобрение на войска")}</div>
          </div>}
          {m.kind==="protocols" && m.available && !m.claimed && <div style={{fontSize:13,marginTop:8,lineHeight:1.7}}>
            <div>{m.allocatedProtocols?"✓ ":"○ "}{t("Allocate at least one Commander Protocol", "Разпредели поне една точка в протоколите на командира")}</div>
          </div>}
          {m.kind==="alliance" && m.available && !m.claimed && <div style={{fontSize:13,marginTop:8,lineHeight:1.7}}>
            <div>{m.inAlliance?"✓ ":"○ "}{t("Create or join an alliance", "Създай алианс или се присъедини към съществуващ")}</div>
          </div>}
          <div className="quest-rewards">{t("Reward","Награда")}: {m.reward.toLocaleString(locale)} {t("each of Gold, Iron, Water and Solar + 100 Wheel Tokens","от всеки ресурс: злато, желязо, вода и слънчева енергия + 100 жетона")}</div>
          {m.claimed ? <button disabled>{t("Reward claimed","Наградата е взета")}</button> :
            !m.unlocked || !m.available ? <button disabled>{m.unlocked?t("Coming soon","Очаквайте скоро"):t("Locked","Заключена")}</button> :
            m.completed ? <button disabled={claimBusy} onClick={()=>claimTutorial(m.id)}>{t("Claim reward","Вземи наградата")}</button> :
            <QuestNavigation onClick={()=>handleMainQuest(m)} />}
        </div>
      ))}
    </div>
  );

  const renderSideQuests = () => <SideQuests player={player} onShowMission={onShowMission} onRewardDisplayed={onSideRewardDisplayed} />;

  const renderActivityRewards = () => <ActivityWheel />;

  const claimLoginReward = async () => {
    setLoginBusy(true); setLoginMessage("");
    try {
      const response=await fetch(base+"/daily-login/claim",{method:"POST",headers:headers(),body:JSON.stringify({userId})});
      const data=await response.json();
      if(!response.ok) throw new Error(data.message||"Could not claim reward");
      const collected=t("Day "+data.day+" reward collected!","Наградата за ден "+data.day+" е получена!","Награда за день "+data.day+" получена!");
      setLoginMessage(data.reward?.colors?collected+" "+loginRewardText(data.reward):collected);
      window.dispatchEvent(new Event("game-progress-updated"));
      await refresh();
    } catch(error) {setLoginMessage(error.message);}
    finally {setLoginBusy(false);}
  };
  const loginRewardText = reward => {
    const amount=reward.amount.toLocaleString(locale);
    if(reward.type==="resources")return amount+t(" each: Gold, Iron, Water, Solar"," от всеки ресурс: злато, желязо, вода и слънчева енергия");
    if(reward.type==="equipment")return amount+" × "+localLabel(reward.label)+" ("+localLabel(reward.item.rarity)+")";
    if(reward.type==="item")return amount+" × "+t(marketProducts[reward.key].label,marketProducts[reward.key].bg);
    if(reward.type==="crafting")return amount+" × "+t("Universal Forge","Универсална ковачница");
    if(reward.type==="crystals"){
      if(!reward.colors)return amount+" "+t("random crystals","кристала със случаен цвят","кристаллов случайного цвета");
      return [[reward.colors.green,t("Green crystals","Зелени кристали","Зелёные кристаллы")],
        [reward.colors.red,t("Red crystals","Червени кристали","Красные кристаллы")]]
        .filter(([count])=>count>0).map(([count,color])=>count.toLocaleString(locale)+" "+color).join(" · ");
    }
    return amount+" "+localLabel(reward.label);
  };
  const renderLoginRewards = () => (
    <div className="quest-section">
      <h3>{t("Daily Login Rewards","Дневни награди за вход")}</h3>
      <p>{t("One reward unlocks every UTC day. Missed rewards remain available to collect, even for new players.","Всеки UTC ден се отключва по една награда. Пропуснатите награди остават достъпни, включително за нови играчи.")}</p>
      {loginMessage && <p role="status">{localLabel(loginMessage)}</p>}
      {!loginRewards ? <p>{t("Loading daily rewards...","Зареждане на дневните награди…")}</p> : <>
        <p>{loginRewards.availableCount>0?<><strong>{t("Available rewards","Достъпни награди")}: {loginRewards.availableCount.toLocaleString(locale)}</strong> · {t("Day "+loginRewards.nextDay+" is ready to claim.","Наградата за ден "+loginRewards.nextDay+" е достъпна.")}</>:t("Today's reward collected. Come back tomorrow!","Днешната награда е взета. Върни се утре!")}</p>
        <div className="login-calendar">
          {loginRewards.days.map(d=>(
            <div key={d.day} className="login-day" style={{opacity:d.claimed?0.6:1,padding:10}}>
              <strong>{t("Day","Ден")} {d.day}</strong>
              <div>{loginRewardText(d.reward)}</div>
              <div>{d.claimed?localLabel("✓ Collected"):d.available?localLabel("Available"):t("Locked","Заключена")}</div>
              {d.day===loginRewards.nextDay&&d.available&&<button disabled={loginBusy} onClick={claimLoginReward}>{loginBusy?localLabel("Claiming..."):localLabel("Claim reward")}</button>}
            </div>
          ))}
        </div>
      </>}
    </div>
  );

  return (
    <div className="quests-container">
      <h2>{t("Quests","Мисии")}</h2>
      <div className="quest-tabs">
        <button onClick={() => setActiveTab("main")}>{t("Main Quests","Основни мисии")}</button>
        <button onClick={() => setActiveTab("side")}>{t("Side Quests","Странични мисии")}</button>
        <button className="elite-quest-tab" onClick={() => setActiveTab("elite")}>{t("Elite Quests","Елитни мисии","Элитные задания")}</button>
        <button onClick={() => setActiveTab("activity")}>{t("Activity Rewards","Награди за активност")}</button>
        <button onClick={() => setActiveTab("login")}>{t("Login Rewards","Дневни награди")}</button>
      </div>

      {activeTab === "main" && renderMainQuests()}
      {activeTab === "side" && renderSideQuests()}
      {activeTab === "elite" && <EliteQuests focusReward={initialTab==="elite"} onRewardDisplayed={onEliteRewardDisplayed} player={player} onShowMission={onShowMission} />}
      {activeTab === "activity" && renderActivityRewards()}
      {activeTab === "login" && renderLoginRewards()}
    </div>
  );
};

export default Quests;
