import GenesisPanel from "./GenesisPanel";
import UnitArtwork from "../shared/UnitArtwork";
import {buildingArtwork, structureTypes} from "./EarthBase";
import { useLanguage } from "../language";
// Final StructurePanel.jsx with internal tab buttons restored
import React, { useState, useEffect, useRef } from "react";
import "./StructurePanel.css";
import unitEconomy from "../shared/unitEconomy";
import {unitCombatStats, unitUpgradeMaxLevel, profileFor} from "../shared/unitProfiles";
import {heavyUnitProfiles} from "../shared/heavyUnitProfiles";
import goldIcon from "../images/gold.png";
import ironIcon from "../images/iron.png";
import waterIcon from "../images/water.png";
import solarIcon from "../images/solar.png";
const {crystalColors,synthesisCost} = require("../shared/mineSynthesis");
const {unitPrice,upgradePrice,upgradeDuration,unitRequirement,buildingMaxLevel,buildingRequirements,buildingDuration,buildingPrice,defenseGridLevels,unitTrainingDuration,unitUpgradeDetails} = unitEconomy;

// These profiles start at the base stat, before the first purchased upgrade.
function displayedUpgradeLevel(unit, level) {
  const countsFromBase = unitCategories.Elite.includes(unit) || heavyUnitProfiles.some(profile => profile.name === unit);
  return countsFromBase ? Math.min(10, level - 1) : level;
}

const unitCategories = {
  Ground: ["Explorer Trooper", "Exo-Soldier", "Plasma Bladesman", "Nano Shieldman"],
  Ranged: ["Railgunner", "Pulse Sniper", "Drone Operator"],
  Mobile: ["Rover Scout", "Hoverbike Rider", "Mech Walker", "Hover Drone Rider"],
  "Heavy Systems": ["Demolition Bot", "Missile Carrier", "Particle Blaster", "Orbital Strike Beacon"],
  Elite: ["AI General", "Gene Warrior"]
};

function StructurePanel({ upgradesOnly = false, onOpenUpgrades, onOpenSimulator, onProgressChange, questTarget }) {
  const {locale, t , label: localLabel} = useLanguage();
  const questDestination = useRef(null);
  const focusedQuest = useRef(null);
  const pendingMobilizations = useRef(new Map());
  const [activeTab, setActiveTab] = useState(upgradesOnly ? "upgrades" : "structures");
  const [structures, setStructures] = useState(() => { try { return JSON.parse(sessionStorage.getItem("structures") || "{}"); } catch { return {}; } });
  const [resources, setResources] = useState(() => { try { return JSON.parse(sessionStorage.getItem("resources") || "{}"); } catch { return {}; } });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [game, setGame] = useState({});
  const [clock, setClock] = useState(Date.now());
  const [allianceHelpMessage,setAllianceHelpMessage]=useState("");
  const [allianceHelpBusy,setAllianceHelpBusy]=useState(false);
  const [allianceHelpRequests,setAllianceHelpRequests]=useState([]);
  const base = (process.env.REACT_APP_API_URL || (window.location.hostname === "localhost" ? "http://localhost:3001" : window.location.origin)).replace(/\/$/, "");
  const userId = sessionStorage.getItem("userId");
  const apply = (data) => {
    const progress = data.gameProgress || data;
    if (progress.resources) {
      setResources(progress.resources);
      sessionStorage.setItem("resources", JSON.stringify(progress.resources));
    }
    if (progress.structures) {
      setStructures(progress.structures);
      sessionStorage.setItem("structures", JSON.stringify(progress.structures));
    }
    setGame(progress);
    window.dispatchEvent(new Event("game-progress-updated"));
    if (onProgressChange) onProgressChange(progress);
  };
  const request = async (path, payload) => {
    const response = await fetch(base + path, {
      method: payload ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + sessionStorage.getItem("authToken") },
      ...(payload ? { body: JSON.stringify({ userId, ...payload }) } : {})
    });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.message || "Action failed"),{status:response.status});
    return data;
  };
  const refreshAllianceHelp = async () => {
    try {
      const response=await fetch(base+"/alliance/"+encodeURIComponent(userId),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
      const data=await response.json();
      if(response.ok)setAllianceHelpRequests(data.requests||[]);
    } catch (_) {}
  };
  const eligibleAllianceHelp=allianceHelpRequests.filter(item=>!item.helped&&String(item.requester_id)!==String(userId));
  const helpAlliance=async()=>{
    if(!eligibleAllianceHelp.length)return;
    setAllianceHelpBusy(true);setAllianceHelpMessage("");
    let helped=0,failed=0;
    for(const item of eligibleAllianceHelp){
      try {
        const response=await fetch(base+"/alliance/help",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},body:JSON.stringify({userId,requestId:item.id})});
        if(response.ok)helped++;else failed++;
      } catch (_) { failed++; }
    }
    setAllianceHelpMessage(`Helped ${helped} alliance job(s)${failed?`; ${failed} failed`:""}.`);
    await refreshAllianceHelp();
    window.dispatchEvent(new Event("alliance-help-updated"));
    setAllianceHelpBusy(false);
  };
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!userId) return;
      try {
        const data = await request("/get-progress/" + encodeURIComponent(userId));
        if (active) apply(data);
        if (active) await refreshAllianceHelp();
      } catch (e) { if (active) setError(e.message); }
    };
    refresh();
    const interval = setInterval(refresh, 5000);
    const ticker = setInterval(() => setClock(Date.now()), 1000);
    return () => { active = false; clearInterval(interval); clearInterval(ticker); };
  // Refresh is scoped to the mounted panel, not each render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  const act = async (path, payload, label) => {
    setBusy(label); setError("");
    const key=path==="/barracks/mobilize"?JSON.stringify(payload):null;
    if(key&&!pendingMobilizations.current.has(key))pendingMobilizations.current.set(key,crypto.randomUUID());
    try {
      const data=await request(path,key?{...payload,requestId:pendingMobilizations.current.get(key)}:payload);
      if(key)pendingMobilizations.current.delete(key);
      apply(data);
    }catch(e){
      if(key&&e.status>=400&&e.status<500)pendingMobilizations.current.delete(key);
      setError(e.message);
    }
    finally { setBusy(""); }
  };
  useEffect(()=>{
    if(!allianceHelpMessage)return;
    const timer=setTimeout(()=>setAllianceHelpMessage(""),5000);
    return ()=>clearTimeout(timer);
  },[allianceHelpMessage]);
  const requestBuildingHelp=async()=>{
    setAllianceHelpBusy(true);setAllianceHelpMessage("");
    try{
      await request("/alliance/request-help",{kind:"all"});
      setAllianceHelpMessage(t("Help requested for eligible jobs.","Поискана е помощ за допустимите задачи."));
      await refreshAllianceHelp();
      window.dispatchEvent(new Event("alliance-help-updated"));
    }catch(e){setAllianceHelpMessage(e.message);}
    finally{setAllianceHelpBusy(false);}
  };
  const upgrade = name => act("/upgrade-building", { name }, name);
  const remaining = job => job ? Math.max(0, Math.ceil((job.endsAt - clock) / 1000)) : 0;
  const [unitTab, setUnitTab] = useState("Ground");
  const [upgradeSlot, setUpgradeSlot] = useState(null);
  const [upgradeCategory, setUpgradeCategory] = useState("Ground");
  const [trainAmounts, setTrainAmounts] = useState({});

  const baseTrainTime = unit => unitTrainingDuration(unit);

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const calculateMaxTrainable = (unit) => {
    const limits = Object.entries(unitPrice(unit)).map(([key, price]) => Math.floor((Number(resources[key]) || 0) / price));
    return Math.max(0, Math.min(...limits));
  };

  const handlePresetClick = (unit, fraction) => {
    const max = calculateMaxTrainable(unit);
    setTrainAmounts((prev) => ({
      ...prev,
      [unit]: Math.floor(max * fraction)
    }));
  };

  const [expandedSections, setExpandedSections] = useState({ Resources: true });
  const questSection = questTarget?.section ?? Object.keys(structureTypes)
    .find(section => structureTypes[section].includes(questTarget?.building));

  const questUnitCategory=Object.keys(unitCategories).find(category=>unitCategories[category].includes(questTarget?.unit));
  useEffect(() => {
    if (!questTarget) return;
    if(questUnitCategory)setUnitTab(questUnitCategory);
    setActiveTab(questTarget.tab || "structures");
    setExpandedSections(questSection ? { [questSection]: true } : {});
  }, [questTarget, questSection, questUnitCategory]);

  useEffect(() => {
    if (!questTarget || focusedQuest.current === questTarget || !questDestination.current) return;
    if (activeTab !== (questTarget.tab || "structures")) return;
    if (questSection && !expandedSections[questSection]) return;
    if (questUnitCategory && unitTab !== questUnitCategory) return;
    questDestination.current.scrollIntoView?.({ block: "start" });
    focusedQuest.current = questTarget;
  }, [questTarget, questSection, activeTab, expandedSections, unitTab, questUnitCategory]);

  const renderStructures = () => (
    <>
      <h2 style={{ textAlign: "center" }}>{t("Structures","Сгради")}</h2>
      {error && <p role="alert" style={{color:"#ff7777"}}>{localLabel(error)}</p>}
      {!questTarget && <p style={{textAlign:"center",opacity:.8}}>{t("Build your resource facilities first. Upgrade all four to level 3.","Първо построй ресурсните съоръжения. Надстрой и четирите до ниво 3.")}</p>}
      <p style={{textAlign:"center"}}>
        {t("Production per hour:","Производство на час:")} {["Gold", "Iron", "Water", "Solar"].map(resource =>
          `${localLabel(resource)} ${(game.productionPerHour?.[resource] ?? 0).toLocaleString(locale, {maximumFractionDigits: 1})}`
        ).join(" · ")}
      </p>
      <p>{t("Construction:","Строеж:")} {game.buildingJob ? localLabel(game.buildingJob.name) + t(" (level "," (ниво ") + game.buildingJob.level + ", " + formatTime(remaining(game.buildingJob)) + ")" : t("Idle","Няма")} {t("· Queue:","· Опашка:")} {(game.buildingQueue|| (game.queuedBuildingJob?[game.queuedBuildingJob]:[])).length}/2</p>{(game.buildingQueue|| (game.queuedBuildingJob?[game.queuedBuildingJob]:[])).map((job,index)=><p key={"building-queue-"+index} style={{margin:"4px 0 4px 18px"}}>{index+2}. {localLabel(job.name)}{t(" (level "," (ниво ")}{job.level})</p>)}
      <div style={{padding:12,margin:"12px 0",border:"1px solid #4b96ac",borderRadius:8,background:"#183449"}}>
        <strong>{t("🤝 Alliance Help — Buildings and Upgrades","🤝 Помощ от алианса — строежи и подобрения")}</strong>
        <p>{game.buildingJob ? <>{t("Ask your alliance to speed up","Поискай от алианса да ускори")} {localLabel(game.buildingJob.name)} {t("(Level","(Ниво")} {game.buildingJob.level}{t("). Each member can reduce the remaining construction time by 1 minute or 1%, whichever is greater, and earn 1 token.","). Всеки член може да намали оставащото време с 1 минута или 1%, което е повече, и да спечели 1 жетон.")}</> : t("Start a building or unit upgrade to request help. You can help alliance members at any time.","Започни строеж или подобрение на войска, за да поискаш помощ. Можеш да помагаш на членовете на алианса по всяко време.")}</p>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button className="upgrade-btn" disabled={allianceHelpBusy||!(game.buildingJob?.endsAt>clock||(game.upgradeJobs||[]).some(job=>job?.endsAt>clock))} onClick={requestBuildingHelp}>{allianceHelpBusy?localLabel("Sending..."):t("Request Alliance Help","Поискай помощ от алианса")}</button>
          <button type="button" disabled={allianceHelpBusy||!eligibleAllianceHelp.length} onClick={helpAlliance}
            style={{background:eligibleAllianceHelp.length?"#bd3030":"#777",color:"#fff",border:"1px solid "+(eligibleAllianceHelp.length?"#ef7777":"#999"),borderRadius:5,padding:"8px 12px",fontWeight:"bold",cursor:eligibleAllianceHelp.length?"pointer":"not-allowed"}}>
            {allianceHelpBusy?localLabel("Helping..."):t("Help Alliance","Помогни на алианса")}{eligibleAllianceHelp.length?` (${eligibleAllianceHelp.length})`:""}
          </button>
        </div>
        {eligibleAllianceHelp.length>0&&<ul style={{margin:"10px 0 0",paddingLeft:20}}>
          {eligibleAllianceHelp.map(item=><li key={item.id}>{item.username} — {localLabel(item.building_name)} ({t("Level","Ниво")} {item.building_level})</li>)}
        </ul>}
        {allianceHelpMessage&&<p role="status">{localLabel(allianceHelpMessage)}</p>}
      </div>
      {Object.entries(structureTypes).map(([section, buildings]) => (
        <section key={section} ref={questSection === section && !questTarget?.building ? questDestination : null} style={{marginBottom:16}}>
          <button type="button" onClick={() => setExpandedSections(prev => ({...prev,[section]:!prev[section]}))}
            style={{width:"100%",textAlign:"left",padding:"12px 16px",background:"#333",color:"#fff",border:"1px solid #555",cursor:"pointer",fontWeight:"bold"}}>
            {expandedSections[section] ? "▾" : "▸"} {localLabel(section)} {section === "Resources" ? t("— start here","— започни тук") : ""}
          </button>
          {expandedSections[section] && <div className="building-grid">
            {section === "Order" && <div className="building" style={{padding:14}}>
              <h4 style={{margin:"6px 0"}}>{t("Information", "Информация")}</h4>
              <p>{t(
                "Order level 1 unlocks AI General training. Level 3 unlocks Gene Warrior training.",
                "Орденът отключва обучението на Генерал с ИИ на ниво 1 и на Генетичен воин на ниво 3."
              )}</p>
              <ul>
                <li><strong>{localLabel("AI General")}</strong> · {t(
                  "+0.1% army attack per deployed unit, up to +5% with 50 units.",
                  "+0,1% атака за цялата армия за всяка участваща единица, до +5% при 50 единици."
                )}</li>
                <li><strong>{localLabel("Gene Warrior")}</strong> · {t(
                  "+0.1% army health per deployed unit, up to +5% with 50 units.",
                  "+0,1% живот за цялата армия за всяка участваща единица, до +5% при 50 единици."
                )}</li>
              </ul>
              {Number(structures.Order || 0) >= 1 && <button className="upgrade-btn" onClick={() => {
                setUnitTab("Elite");
                setActiveTab("units");
              }}>{t("Train special units","Тренирай специални единици")}</button>}
            </div>}
            {buildings.map(name => {
              const level = Number(structures[name] || 0);
              const maxLevel = buildingMaxLevel(name);
              const queuedBuildings = game.buildingQueue || (game.queuedBuildingJob ? [game.queuedBuildingJob] : []);
              const queuedLevels = queuedBuildings.filter(job => job.name === name).length;
              const queueFull = !!game.buildingJob && queuedBuildings.length >= (game.vipExpiresAt>clock?3:2);
              const next = level + (game.buildingJob?.name === name ? 1 : 0) + queuedLevels + 1;
              const cost = buildingPrice(name, next, game.allianceBonuses?.discount);
              const crystalsPerColor = synthesisCost(name,level+1);
              const affordableCrystals = crystalColors.every(color => Number(game.labyrinthCrystals?.[color] || 0) >= crystalsPerColor);
              const affordable = !!cost && Object.entries(cost).every(([key,amount]) => Number(resources[key] || 0) >= amount);
              const requirements = Object.entries(buildingRequirements(name, next));
              const meetsRequirements = requirements.every(([building, minimum]) => {
                const prerequisiteLevel = building === name ? next - 1 : Number(structures[building] || 0);
                return prerequisiteLevel >= minimum;
              });
              const wallStats = name === "Defense Grid" ? defenseGridLevels[level] : null;
              return <div key={name} ref={questTarget?.building === name ? questDestination : null} className="building building-card">
                <img className="building-card-art" src={buildingArtwork[name]} alt="" width={112} height={88} loading="lazy" decoding="async" />
                <h4 style={{margin:"6px 0"}}>{localLabel(name)}</h4>
                <div>{t("Level","Ниво")} {level} / {maxLevel}</div>
                {wallStats && <p>{t("Attack","Атака")}: {wallStats.attack} · {t("Health","Живот")}: {wallStats.health}</p>}
                {requirements.length > 0 && <p>
                  {t("Requirements","Изисквания")}: {requirements.map(([building, minimum]) => localLabel(building) + " " + minimum).join(" · ")}
                </p>}
                {name === "Defense Grid" && cost && <p>
                  {t("Construction time","Време за строеж")}: {formatTime(Math.ceil(buildingDuration(name, next, game.allianceBonuses?.speed) / 1000))}
                </p>}
                {name === "Cargo Depot" && <div style={{marginTop:6,padding:8,borderRadius:6,background:level>=3?"#173e32":"#263746",border:"1px solid #57846f"}}>
                  <strong>{t("Trading Module","Търговски модул")} · {t("Level","Ниво")} {Math.min(3,level)} / 3</strong>
                  <div style={{fontSize:12,marginTop:3}}>{level>=3?t("Inter-base trading unlocked · capacity 15,000 per trade","Междубазовата търговия е отключена · капацитет 15 000 на сделка"):t("Upgrade the Cargo Depot to develop this module and unlock inter-base trade at level 3.","Надграждай Товарното депо, за да развиеш модула и отключиш търговията между бази на ниво 3.")}</div>
                </div>}
                {name === "Bio-Lab" && <button type="button" className="upgrade-btn" onClick={()=>setActiveTab("genesis")}>
                  {t("Open GENESIS planning","Отвори планирането в GENESIS")}
                </button>}
                {name === "Upgrade Lab" && level > 0 && <button onClick={onOpenUpgrades}>{t("Upgrade Center","Център за подобрения")}</button>}
                {name === "Combat Simulator" && <button type="button" disabled={level < 1} onClick={onOpenSimulator} style={{marginTop:6}}>
                  {level < 1 ? t("Build level 1 to unlock","Построй ниво 1 за отключване") : t("Open Combat Simulator","Отвори бойния симулатор")}
                </button>}
                {game.buildingJob?.name === name && <div>{t("Construction:","Строеж:")} {formatTime(remaining(game.buildingJob))}</div>}
                {game.queuedBuildingJob?.name === name && <div>{t("Queued: Level","На опашката: ниво")} {game.queuedBuildingJob.level}</div>}
                {cost && <p style={{fontSize:13,opacity:.85,margin:"8px 0"}}>{t("Next:","Следващо:")} {cost.Gold} {t("Gold ·","злато ·")} {cost.Iron} {t("Iron ·","желязо ·")} {cost.Water} {t("Water ·","вода ·")} {cost.Solar} {t("Solar","слънчева енергия")}</p>}
                {crystalsPerColor ? <>
                  <p>{t("Instant crystal synthesis","Незабавен кристален синтез")} · {t("Level","Ниво")} {level+1}</p>
                  <ul>{crystalColors.map(color => <li key={color}>{localLabel(color)} · {Number(game.labyrinthCrystals?.[color] || 0)} / {crystalsPerColor}</li>)}</ul>
                  <button className="upgrade-btn" disabled={!!busy || !affordableCrystals}
                    onClick={() => act("/mines/synthesize",{name,targetLevel:level+1},name)}>
                    {t("Synthesize","Синтезирай")}
                  </button>
                </> : <button className="upgrade-btn" disabled={!!busy || queueFull || !affordable || !meetsRequirements} onClick={() => upgrade(name)}>
                  {busy === name ? t("Starting...","Започва…") : queueFull ? localLabel("Queue full") : next > maxLevel ? localLabel("Max level") : !cost ? t("Level unavailable","Нивото още не е достъпно") : !meetsRequirements ? t("Building requirements are not met","Изискванията за строеж не са изпълнени") : game.buildingJob ? queuedBuildings.length ? t("Queue as third","Добави трети строеж") : localLabel("Queue as second") : !affordable ? localLabel("Not enough resources") : level === 0 ? localLabel("Build") : localLabel("Upgrade")}
                </button>}
              </div>;
            })}
          </div>}
        </section>
      ))}
    </>
  );

  const renderUnits = () => (
    <>
      <h2 style={{ textAlign: "center" }}>{t("Army Units","Военни единици")}</h2>
      <section ref={questTarget?.reserve ? questDestination : null} style={{padding:12,marginBottom:14,border:"1px solid #478da4",borderRadius:8}}>
        <strong>{t("Barracks Reserve — trained troops awaiting mobilization","Казармен резерв · обучени войски, чакащи мобилизация")}</strong>
        <p>{t("Completed training goes to reserve, not directly into your active army.","Обучените войски се прибират в резерва до мобилизация.")}</p>
        {Object.entries(game.barracksReserve||{}).filter(([,n])=>Number(n)>0).map(([unit,n])=><div key={unit} style={{display:"flex",gap:12,alignItems:"center",margin:"6px 0"}}>
          <span>{localLabel(unit)}: {n}</span>
          <button disabled={!!busy} onClick={()=>act("/barracks/mobilize",{unit,amount:n},"mobilize-"+unit)}>{t("Mobilize","Мобилизирай")}</button>
        </div>)}
        {!Object.values(game.barracksReserve||{}).some(n=>Number(n)>0)&&<p>{t("Reserve empty.","Резервът е празен.")}</p>}
        <button disabled={!!busy||!Object.values(game.barracksReserve||{}).some(n=>Number(n)>0)} onClick={()=>act("/barracks/mobilize",{unit:"ALL"},"mobilize-all")}>{t("Mobilize All","Мобилизирай всички")}</button>
      </section>
      {error && <p role="alert" style={{color:"#ff7777"}}>{localLabel(error)}</p>}
      <div className="subtab-buttons">
        {Object.keys(unitCategories).map((cat) => (
          <button key={cat} onClick={() => setUnitTab(cat)}>{localLabel(cat)}</button>
        ))}
      </div>
      <section style={{padding:10,border:"1px solid #587c91",borderRadius:8,marginBottom:12}}>
        <strong>{localLabel(unitTab)} {t("training groups:","групи за обучение:")} {(game.trainingQueues?.[unitTab]||[]).length}/5</strong>
        {(game.trainingQueues?.[unitTab]||[]).map((job,index)=><div key={index}>
          {index+1}. {job.quantity} × {localLabel(job.unit)} — {index===0?localLabel("Training"):localLabel("Queued")} · {index===0?formatTime(remaining(job)):t("Starts ","Започва в ")+new Date(job.startsAt).toLocaleTimeString(locale)}
          <button type="button" disabled={!!busy} style={{marginLeft:8}} onClick={()=>{
            if(window.confirm(t("Cancel this training group? 90% will be refunded. The remaining 10% goes to your alliance if you have one, otherwise it is lost.","Отказ от обучението? 90% се връщат. Останалите 10% отиват в алианса, ако имате такъв, иначе се губят.")))
              act("/cancel-training-group",{category:unitTab,index},`cancel-training-${unitTab}-${index}`);
          }}>{t("Cancel (90% refund)","Отказ (90% обратно)")}</button>
        </div>)}
        {!(game.trainingQueues?.[unitTab]||[]).length&&<p>{t("No training groups in this category.","Няма групи в тази категория.")}</p>}
        <p>{t("Each category runs independently. Up to five groups are trained sequentially per category.","Категориите се обучават независимо. Във всяка се редят до пет групи.")}</p>
      </section>
      <div className="unit-grid">
        {unitCategories[unitTab].map((unit) => {
          const qty = Number(trainAmounts[unit]) || 0;
          const totalTime = baseTrainTime(unit) * qty;
          const price = unitPrice(unit);
          const requirement = unitRequirement(unit);
          const unlocked = Number(structures[requirement.building] || 0) >= requirement.level;
          const timeDisplay = formatTime(totalTime);
          const eliteStats = unitTab === "Elite" ? unitCombatStats(unit, game.unitUpgrades?.[unit]) : null;

          return (
            <div key={unit} ref={questTarget?.unit === unit ? questDestination : null} className="unit-card" style={{filter:unlocked?"none":"grayscale(1)",opacity:unlocked?1:0.62,border:unlocked?"1px solid #40a7b9":"1px solid #777",transition:"filter .25s, opacity .25s, border-color .25s"}}>
              <UnitArtwork unit={unit} size={72}/>
              <h4>{localLabel(unit)}{unit==="Rover Scout"&&<span style={{display:"inline-block",marginLeft:8,padding:"3px 8px",borderRadius:6,background:"#205c78",color:"#fff",fontSize:12}}>🔎 {t("Espionage unit","Разузнавач · за шпионаж")}</span>}</h4>
              <p style={{margin:"6px 0",fontWeight:700,color:"#aee8ff"}}>👥 {t("Population per unit:","Популация за 1 войник:")} {Number(profileFor(unit)?.population??1)}</p>
              {qty>0&&<p style={{margin:"4px 0",color:"#c8d8e5"}}>{t("Population for selected quantity:","Популация за избраното количество:")} {(qty*Number(profileFor(unit)?.population??1)).toLocaleString(locale)}</p>}
              {eliteStats && <>
                <p>{t("Attack against ground troops","Атака срещу сухопътни войски")}: {eliteStats.attack.infantry} · {t("Health","Живот")}: {eliteStats.health}</p>
                <p>{t("Recommended formation position: row 4, out of wall range. You can choose any row.","Препоръчителна позиция във формацията: 4-ти ред, извън обсега на стената. Можеш да избереш всеки ред.")}</p>
              </>}
              {unlocked && <p style={{color:"#79dfad",fontWeight:"bold"}}>{t("Unlocked · Ready to train","Отключена · готова за обучение")}</p>}
              {!unlocked && <p style={{color:"#ffbb77"}}>{t("Locked: Requires","Заключена: изисква")} {localLabel(requirement.building)} {t("level","ниво")} {requirement.level}</p>}
              <div className="train-slider">
                <button disabled={!unlocked} onClick={() => handlePresetClick(unit, 0)}>–</button>
                <button onClick={() => handlePresetClick(unit, 0.25)}>1/4</button>
                <button onClick={() => handlePresetClick(unit, 0.5)}>1/2</button>
                <button onClick={() => handlePresetClick(unit, 0.75)}>3/4</button>
                <button onClick={() => handlePresetClick(unit, 1)}>{t("+ MAX","+ МАКС.")}</button>
              </div>
              <label>{t("Quantity:","Количество:")} <input type="number" disabled={!unlocked} min="0" max="10000" value={qty} onChange={e => setTrainAmounts(prev => ({...prev, [unit]:Math.max(0,Math.min(10000,Math.floor(Number(e.target.value)||0)))}))} style={{width:90,color:"#111"}} /></label>
              <p>{t("Train Time:","Време за обучение:")} {timeDisplay}</p>
              {(game.trainingQueues?.[unitTab]||[]).filter(job=>job.unit===unit).length>0 && <p>{t("Groups queued:","Групи на опашката:")} {(game.trainingQueues?.[unitTab]||[]).filter(job=>job.unit===unit).length}</p>}
              <p>{t("Owned:","Налични:")} {Number(game.army?.[unit] || 0)}</p>
              <div className="resource-row">
                <div className="resource-cost"><img src={goldIcon} alt={localLabel("Gold")} /><span>{price.Gold}</span></div>
                <div className="resource-cost"><img src={ironIcon} alt={localLabel("Iron")} /><span>{price.Iron}</span></div>
                <div className="resource-cost"><img src={waterIcon} alt={localLabel("Water")} /><span>{price.Water}</span></div>
                <div className="resource-cost"><img src={solarIcon} alt={localLabel("Solar")} /><span>{price.Solar}</span></div>
              </div>
              <button style={{ marginTop: 10 }} disabled={!unlocked || !qty || qty > calculateMaxTrainable(unit) || !!busy || (game.trainingQueues?.[unitTab]||[]).length>=5} onClick={() => act("/train-units", {unit, quantity:qty}, unit)}>
                {!unlocked ? localLabel("Locked") : (game.trainingQueues?.[unitTab]||[]).length>=5 ? t("Category queue full","Опашката е пълна") : t("Train","Обучи")}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );

  const describeUpgradeBonus = bonus => {
    if (typeof bonus === "number") return t("Health", "Живот") + ": +" + bonus;
    if (!Array.isArray(bonus)) return null;
    const targets = [
      t("Ground units", "Сухопътни"),
      t("Mobile units", "Мобилни"),
      t("Ranged units", "Стрелкови"),
      t("Defense Grid", "Отбранителна мрежа"),
      t("Heavy Systems", "Тежки системи")
    ];
    return bonus
      .map((value, index) => value ? targets[index] + ": +" + value : null)
      .filter(Boolean)
      .join(" · ");
  };

  const renderUpgrades = () => (
    <>
      {error && <p role="alert" style={{color:"#ff7777"}}>{localLabel(error)}</p>}
      <div className="upgrade-slots">
        {Array.from({length:game.vipExpiresAt>clock||game.upgradeJobs?.[2]?3:2},(_,slot)=>{
          const job = game.upgradeJobs?.[slot];
          const selectable = !job && slot===(game.upgradeJobs||[]).filter(Boolean).length && slot<(game.vipExpiresAt>clock?3:2);
          const status = job
            ? `${localLabel(job.unit)} · ${job.stat === "attack" ? localLabel("Attack") : localLabel("Health / Defense")} · ${t("Level","Ниво")} ${displayedUpgradeLevel(job.unit, job.level)} · ${job.endsAt == null ? t("Queued","На опашка") : formatTime(remaining(job))}`
            : t("Empty","Свободен");
          return <div key={slot} style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <button className="upgrade-slot" disabled={!selectable}
              aria-pressed={upgradeSlot === slot && selectable} onClick={()=>setUpgradeSlot(slot)}>
              {t("Slot","Слот")} {slot+1} · {status}
            </button>
            {job && <button type="button" disabled={!!busy} onClick={()=>{
              if(window.confirm(t("Cancel this upgrade? 90% will be refunded. The remaining 10% goes to your alliance if you have one, otherwise it is lost.","Отказ от подобрението? 90% се връщат. Останалите 10% отиват в алианса, ако имате такъв, иначе се губят.")))
                act("/cancel-unit-upgrade",{slot},`cancel-upgrade-${slot}`);
            }}>{t("Cancel — 90% refund","Отказ — 90% обратно")}</button>}
          </div>;
        })}
      </div>
      {upgradeSlot === (game.upgradeJobs||[]).filter(Boolean).length && upgradeSlot<(game.vipExpiresAt>clock?3:2) && !game.upgradeJobs?.[upgradeSlot] && <div className="upgrade-window">
        <h4>{t("Choose Unit Category","Избери категория войски")}</h4>
        <div className="subtab-buttons">
          {Object.keys(unitCategories).map(cat=><button key={cat} onClick={()=>setUpgradeCategory(cat)}>{localLabel(cat)}</button>)}
        </div>
        {upgradeCategory === "Elite" && <table>
          <caption>{t("AI General and Gene Warrior upgrades","Подобрения на Генерал с ИИ и Генетичен воин")}</caption>
          <thead><tr>
            <th scope="col">{t("Level","Ниво")}</th>
            <th scope="col">{localLabel("AI General")} · {t("Ground attack / health","Атака срещу сухопътни / живот")}</th>
            <th scope="col">{localLabel("Gene Warrior")} · {t("Ground attack / health","Атака срещу сухопътни / живот")}</th>
          </tr></thead>
          <tbody>
            {Array.from({length:unitUpgradeMaxLevel("AI General","attack")}, (_, index) => {
              const level = index + 1;
              const general = unitCombatStats("AI General", {attack:level,defense:level});
              const warrior = unitCombatStats("Gene Warrior", {attack:level,defense:level});
              return <tr key={level}>
                <th scope="row">{index === 0 ? t("Base","Базови") : index}</th>
                <td>{general.attack.infantry} / {general.health}</td>
                <td>{warrior.attack.infantry} / {warrior.health}</td>
              </tr>;
            })}
          </tbody>
        </table>}
        <div className="unit-grid">
          {unitCategories[upgradeCategory].map(unit=>(
            <div key={unit} className="unit-card">
              <h4>{localLabel(unit)}</h4>
              {["attack","defense"].map(stat=>{
                const level=Number(game.unitUpgrades?.[unit]?.[stat] ?? 1);
                const maxLevel=unitUpgradeMaxLevel(unit,stat);
                const special=unitUpgradeDetails(unit,stat,level,game.allianceBonuses?.discount,game.allianceBonuses?.speed);
                const cost=special?.cost||upgradePrice(level, game.allianceBonuses?.discount);
                const duration=special?.durationMs||upgradeDuration(level, game.allianceBonuses?.speed);
                const eliteStats = upgradeCategory === "Elite" ? unitCombatStats(unit, game.unitUpgrades?.[unit]) : null;
                const bonus = eliteStats && stat === "attack" && special?.bonus
                  ? t("All targets","Всички цели") + ": +" + special.bonus[0]
                  : describeUpgradeBonus(special?.bonus);
                const affordable=Object.entries(cost).every(([key,value])=>Number(resources[key]||0)>=value);
                return <div key={stat} style={{marginBottom:12}}>
                  <p>{stat==="attack"?localLabel("Attack"):localLabel("Health / Defense")} {t("Level:","Ниво:")} {displayedUpgradeLevel(unit, level)}
                    {eliteStats && <> · {stat === "attack" ? eliteStats.attack.infantry : eliteStats.health}</>}
                  </p>
                  {level<maxLevel&&<p>{t("Next level","Следващо ниво")} {displayedUpgradeLevel(unit, level+1)}: {Object.entries(cost).map(([resource,amount])=>`${amount.toLocaleString(locale)} ${localLabel(resource)}`).join(" + ")} · {formatTime(Math.ceil(duration/1000))}</p>}
                  {level<maxLevel&&bonus&&<p>{t("Bonus over base stats", "Бонус спрямо базовите показатели")}: {bonus}</p>}
                  <button disabled={!!busy || level>=maxLevel || !affordable || !!game.upgradeJobs?.[upgradeSlot] || (game.upgradeJobs||[]).some(j=>j?.unit===unit&&j?.stat===stat)}
                    onClick={()=>act("/upgrade-unit",{unit,stat,slot:upgradeSlot},unit+" "+stat)}>
                    {level>=maxLevel?localLabel("MAX LEVEL"):stat==="attack"?localLabel("Upgrade Attack"):localLabel("Upgrade Health / Defense")}
                  </button>
                </div>;
              })}
            </div>
          ))}
        </div>
      </div>}
    </>
  );

  return (
    <div style={{ color: "white", padding: "10px" }}>
      {!upgradesOnly && <div className="subtab-buttons">
        <button onClick={() => setActiveTab("structures")}>{t("Structures","Сгради")}</button>
        <button onClick={() => setActiveTab("units")}>{t("Units","Войски")}</button>
        <button onClick={onOpenUpgrades}>{t("Upgrades","Подобрения")}</button>
      </div>}
      <div className="building-tab" ref={questTarget?.tab === "units" && !questTarget.unit && !questTarget.reserve ? questDestination : null}>
        {activeTab === "structures" && renderStructures()}
        {activeTab === "genesis" && <GenesisPanel api={base} userId={userId} resources={resources} onBack={()=>setActiveTab("structures")}/>}
        {activeTab === "units" && renderUnits()}
        {activeTab === "upgrades" && renderUpgrades()}
      </div>
    </div>
  );
}

export default StructurePanel;
