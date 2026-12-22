import AlienBattleRewards from "../shared/AlienBattleRewards";
import {AlienBattleItemReport,AlienBattleItemSelection} from "../shared/AlienBattleItems";
import FormationBoard from "../shared/FormationBoard";
import UnitArtwork from "../shared/UnitArtwork";
import {unitPopulation} from "../shared/campaignArmy";
import {armyPopulation} from "../shared/unitProfiles";
import AlienDefenseDetails from "../shared/AlienDefenseDetails";
import BattleArmySummary from "../shared/BattleArmySummary";
import BattleKnights from "../shared/BattleKnights";
import BattleReplay from "../shared/BattleReplay";
import {alienUnitLabel} from "../shared/alienDisplay";
import React,{useEffect,useState} from "react";
import {useLanguage} from "../language";
import formations from "../shared/formations";
import unitEconomy from "../shared/unitEconomy";

const units=Object.values(unitEconomy.categories).flat();
const {marchLimit,defaultFormation,normalizeFormation}=formations;

export default function BattleSimulator(){
  const {locale,t,label,language}=useLanguage();
  const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
  const userId=sessionStorage.getItem("userId");
  const headers=()=>({"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")});
  const [army,setArmy]=useState({});
  const [structures,setStructures]=useState({});
  const [campaign,setCampaign]=useState(null);
  const [level,setLevel]=useState(1);
  const [mode,setMode]=useState("current");
  const [battleItems,setBattleItems]=useState({});
  const [currentArmy,setCurrentArmy]=useState({});
  const [customArmy,setCustomArmy]=useState({});
  const [customRows,setCustomRows]=useState(null);
  const custom=mode==="custom";
  const selected=custom?customArmy:currentArmy;
  const setSelected=custom?setCustomArmy:setCurrentArmy;
  const [formationSlot,setFormationSlot]=useState("default");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [result,setResult]=useState(null);
  const [simulationInfo,setSimulationInfo]=useState(null);

  useEffect(()=>{
    let active=true;
    Promise.all([
      fetch(api+"/get-progress/"+encodeURIComponent(userId),{headers:headers(),cache:"no-store"}),
      fetch(api+"/alien-campaign/"+encodeURIComponent(userId),{headers:headers(),cache:"no-store"})
    ]).then(async([progressResponse,campaignResponse])=>{
      const progress=await progressResponse.json();
      const data=await campaignResponse.json();
      if(!progressResponse.ok)throw Error(progress.message||"Could not load your army.");
      if(!campaignResponse.ok)throw Error(data.message||"Could not load alien bases.");
      if(!active)return;
      setArmy(progress.gameProgress?.army||{});
      setStructures(progress.gameProgress?.structures||{});
      setCampaign(data);
      const saved=data.formations?.attackPresets||data.formations?.presets||{};
      const first=Object.keys(saved)[0];
      if(first)setFormationSlot(String(first));
    }).catch(error=>{if(active)setNotice(error.message);});
    return()=>{active=false;};
  },[]);

  const saved=campaign?.formations?.attackPresets||campaign?.formations?.presets||{};
  const names=campaign?.formations?.attackNames||campaign?.formations?.names||{};
  const preset=normalizeFormation(saved[formationSlot]||defaultFormation());
  const rows=custom&&customRows?customRows:preset;
  const total=armyPopulation(selected);
  const garrison=campaign?.garrisons?.[level]||{};
  const defense=campaign?.alienDefenses?.[level];
  const previewBoard=[4,3,2,1].map(row=>({
    row,
    units:Array.from({length:7},(_,column)=>{
      const unit=units.find(name=>rows[name]===row&&rows.columns[name]===column);
      return unit&&Number(selected[unit]||0)>0?{unit,count:Number(selected[unit])}:null;
    })
  }));

  const setQuantity=(unit,value)=>{
    const cost=unitPopulation(unit);
    const max=custom?marchLimit:Number(army[unit]||0);
    const count=Number(value);
    if(!Number.isSafeInteger(count)||count<0)return;
    setSelected(previous=>{
      const currentTotal=armyPopulation(previous);
      const allowed=Math.max(0,Math.floor((marchLimit-currentTotal)/cost)+(previous[unit]||0));
      return {...previous,[unit]:Math.min(max,allowed,count)};
    });
  };
  const selectUpToLimit=()=>{
    let remaining=marchLimit;
    const next={};
    for(const unit of units){
      const cost=unitPopulation(unit);
      next[unit]=Math.min(Math.floor(remaining/cost),Number(army[unit]||0));
      remaining-=next[unit]*cost;
    }
    setSelected(next);
  };
  const runSimulation=async()=>{
    setBusy(true);setNotice("");setResult(null);
    try{
      const formation=units.filter(unit=>Number(selected[unit]||0)>0).map(unit=>({unit,count:Number(selected[unit]),row:rows[unit]||1,column:rows.columns[unit]}));
      const response=await fetch(api+"/battle-simulator/simulate",{method:"POST",headers:headers(),body:JSON.stringify({userId,level:Number(level),army:selected,formation,mode,battleItems})});
      const data=await response.json();
      if(!response.ok)throw Error(data.message||"Simulation failed.");
      setResult(data.result);
      setSimulationInfo(data);
    }catch(error){setNotice(error.message);}
    finally{setBusy(false);}
  };

  return <div style={{color:"#edf6ff",padding:12}}>
    <h2 style={{marginTop:0}}>{t("Tactical Battle Simulator","Тактически боен симулатор")}</h2>
    <p>{t("Choose an alien base and use your current army or create a custom test army. Simulations never consume troops or grant battle rewards.","Избери извънземна база и използвай текущата си армия или създай тестова. Симулацията не отнема войници и не дава бойни награди.")}</p>
    {notice&&<p role="alert" style={{color:"#ffbd9b"}}>{label(notice)}</p>}
    {!campaign?<p>{t("Loading simulator...","Зареждане на симулатора…")}</p>:<>
      <label>{t("Army mode","Режим на армията")}{" "}
        <select value={mode} disabled={busy} onChange={event=>{setMode(event.target.value);setResult(null);setSimulationInfo(null);setNotice("");}}>
          <option value="current">{t("Current army","Текуща армия")}</option>
          <option value="custom">{t("Custom test army","Тестова армия")}</option>
        </select>
      </label>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"center",margin:"12px 0"}}>
        <label>{t("Alien base level","Ниво на извънземната база")}{" "}
          <select value={level} onChange={event=>{setLevel(Number(event.target.value));setResult(null);}}>
            {Array.from({length:20},(_,index)=>index+1).map(item=><option key={item} value={item}>{t("Level","Ниво")} {item}</option>)}
          </select>
        </label>
        <label>{t("Attack formation","Формация за атака")}{" "}
          <select value={formationSlot} onChange={event=>{setFormationSlot(event.target.value);setCustomRows(null);}}>
            <option value="default">{t("Default attack","Стандартна атака")}</option>
            {Object.keys(saved).map(slot=><option key={slot} value={slot}>{names[slot]||t("Attack formation","Формация за атака")+" "+slot}</option>)}
          </select>
        </label>
      </div>
      <section style={{padding:10,marginBottom:12,border:"1px solid #52758b",borderRadius:8,background:"#172a3a"}}>
        <strong>{t("Alien garrison","Извънземен гарнизон")} · {t("Level","Ниво")} {level}</strong>
        <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:6}}>
          {Object.entries(garrison).map(([unit,count])=><span key={unit}>{alienUnitLabel(unit,defense?.unitNames,language,label)}: {Number(count).toLocaleString(locale)}</span>)}
          <strong>{t("Total","Общо")}: {Object.values(garrison).reduce((sum,count)=>sum+Number(count||0),0).toLocaleString(locale)}</strong>
        </div>
        {defense&&<details>
          <summary>{t("Alien Base defenses","Защита на извънземната база")}</summary>
          <AlienDefenseDetails defense={defense} />
          <BattleKnights knights={{defender:defense.knight}} alienUnitNames={defense.unitNames} />
        </details>}
      </section>
      <p>{t("Selected population:","Избрана популация:")} {total.toLocaleString(locale)} / {marchLimit.toLocaleString(locale)}</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(185px,100%),1fr))",gap:8}}>
        {units.filter(unit=>custom||Number(army[unit]||0)>0).map(unit=><label key={unit} style={{display:"grid",gap:5,padding:9,background:"#20384d",border:"1px solid #46637a",borderRadius:6}}>
          <UnitArtwork unit={unit} size={52} />
          <strong>{label(unit)}</strong>
          {custom?<small>{t("Population per unit","Популация на единица")} · {unitPopulation(unit)}</small>:
            <small>{t("Available:","Налични:")} {Number(army[unit]).toLocaleString(locale)}</small>}
          <input type="number" min="0" step="1" max={custom?Math.floor(marchLimit/unitPopulation(unit)):Number(army[unit])} value={selected[unit]||0} disabled={busy}
            onChange={event=>setQuantity(unit,event.target.value)}/>
        </label>)}
      </div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",margin:"12px 0"}}>
        {!custom&&<button type="button" disabled={busy} onClick={selectUpToLimit}>{t("Select up to 50,000 population","Избери до 50 000 популация")}</button>}
        <button type="button" disabled={busy} onClick={()=>setSelected({})}>{t("Clear","Изчисти")}</button>
      </div>
      {custom&&<details>
        <summary>{t("Arrange test formation","Подреди тестовата формация")}</summary>
        <FormationBoard key={formationSlot} rows={rows} setRows={update=>setCustomRows(previous=>update(previous||preset))} />
      </details>}
      <h3>{t("Formation preview · Row 4 is the rear","Преглед на формацията · ред 4 е най-отзад")}</h3>
      <div style={{overflowX:"auto"}}><div style={{minWidth:620,display:"grid",gridTemplateColumns:"52px repeat(7,minmax(0,1fr))",gap:5}}>
        {previewBoard.map(({row,units:rowUnits})=><React.Fragment key={row}><strong style={{alignSelf:"center",textAlign:"center"}}>{row}<br/>{t("ROW","РЕД")}</strong>
          {rowUnits.map((entry,column)=><div key={column} style={{minHeight:62,padding:5,background:"#e9dfc5",color:"#211c16",border:"1px solid #897b60",borderRadius:4,textAlign:"center",fontSize:12}}>
            {entry&&<><strong>{label(entry.unit)}</strong><br/><b>{entry.count.toLocaleString(locale)}</b></>}
          </div>)}
        </React.Fragment>)}
      </div></div>
      <div style={{margin:"10px 0",padding:8,textAlign:"center",fontWeight:"bold",background:"#25465a"}}>{t("Plasma Wall / Target","Плазмена стена / цел")}</div>
      <AlienBattleItemSelection selection={battleItems} onChange={setBattleItems} disabled={busy} preview/>
      <button type="button" disabled={busy||!total||total>marchLimit||Number(structures["Combat Simulator"]||0)<1} onClick={runSimulation}
        style={{padding:"10px 18px",background:"#28734f",color:"#fff",fontWeight:"bold",borderRadius:6}}>
        {busy?t("Simulating…","Симулация…"):t("Run simulation","Проведи симулация")}
      </button>
      {Number(structures["Combat Simulator"]||0)<1&&<p>{t("Build the Combat Simulator to level 1 in Base Management first.","Първо построй Бойния симулатор до ниво 1 в Управление на базата.")}</p>}
      {simulationInfo&&<p role="status">{t("Simulation complete. Your troops were returned unchanged.","Симулацията приключи. Войниците са запазени без промяна.")} · {t("Simulation","Симулация")} #{simulationInfo.simulationId}</p>}
      {result&&<section style={{padding:12,marginTop:12,border:"1px solid #4f7991",borderRadius:8,background:"#102333"}}>
        <h3>{result.victory?t("Estimated victory","Прогнозна победа"):t("Estimated defeat","Прогнозно поражение")} · {t("Rounds","Рундове")} {result.rounds}</h3>
        <p>{t("Your surviving troops in this simulation:","Твои оцелели войници в симулацията:")} {Object.values(result.survivors||{}).reduce((sum,count)=>sum+Number(count||0),0).toLocaleString(locale)} · {t("Alien defenders remaining:","Оставащи извънземни защитници:")} {result.defendersRemaining}</p>
<AlienBattleRewards result={result}/>        <AlienBattleItemReport result={result}/>
        <AlienDefenseDetails defense={result.alienDefense} />
        <BattleKnights knights={result.knights} alienUnitNames={result.alienDefense?.unitNames} />
        <BattleArmySummary result={result} />
        <BattleReplay result={result} />
      </section>}
    </>}
  </div>;
}
