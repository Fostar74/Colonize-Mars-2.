import AlienDefenseDetails from "../shared/AlienDefenseDetails";
import BattleArmySummary from "../shared/BattleArmySummary";
import BattleKnights from "../shared/BattleKnights";
import BattleReplay from "../shared/BattleReplay";
import {alienUnitLabel} from "../shared/alienDisplay";
import DesertionReport from "../shared/DesertionReport";
import {battleEventText} from "../shared/localizedMessages";
import PlayerAvatar from "../shared/PlayerAvatar";
import ReportsPanel from "./ReportsPanel";
import usePlayerNotifications from "../utils/usePlayerNotifications";
import {touchesTile} from "../shared/mapSpacing";
import {castleMarkerSize,nearestMapMarker} from "../shared/mapHitTargets";
import {playerLevelFromXp,hasPvpLevelGap} from "../shared/playerTargeting";
import AllianceMineProgress from "./AllianceMineProgress";
import { useLanguage } from "../language";

// Colonize Mars Map.jsx with full formatting, mines, and alien bases

import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import hqIconFile from "../images/hq-icon.png";
import goldMineImg from "../images/mine-gold.png";
import ironMineImg from "../images/mine-iron.png";
import solarMineImg from "../images/mine-solar.png";
import waterMineImg from "../images/mine-water.png";
import alienBaseImg from "../images/alien-base.png";
import orangeEmpireBaseImg from "../images/orange-empire-base.png";
import orangeEmpireEmperorImg from "../images/orange-empire-emperor.png";
import goldMine3d from "../images/mine-gold-3d.png";
import ironMine3d from "../images/mine-iron-3d.png";
import waterMine3d from "../images/mine-water-3d.png";
import solarMine3d from "../images/mine-solar-3d.png";
import playerBaseImg from "../images/player-base-3d.png";
import allianceBase1 from "../images/alliance-base-1.png";
import allianceBase2 from "../images/alliance-base-2.png";
import allianceBase3 from "../images/alliance-base-3.png";
import allianceBase4 from "../images/alliance-base-4.png";
import unitEconomy from "../shared/unitEconomy";
import formations from "../shared/formations";
import alienBases from "../shared/alienBases";
import spaceStations from "../shared/spaceStations";
import earthMapBackground from "../images/3C5B6E22-97A8-422D-B54F-96E836796ABC.png";
const {units, marchLimit, cellsPerRow, defaultFormation, normalizeFormation}=formations;
const {armyPopulation,profileFor}=require("../shared/unitProfiles");
const allianceMineArtDirectory=(process.env.PUBLIC_URL||"").replace(/\/$/,"")+"/alliance-mines/";
const allianceMineArtKey=mine=>mine.resource+"-"+(mine.status==="construction"?"construction":"completed");
const unitPopulation=unit=>Number(profileFor(unit)?.population||1);
const selectArmyWithinPopulation=(available,limit)=>{
  let remaining=limit;const selected={};
  for(const unit of units){
    const cost=unitPopulation(unit);
    selected[unit]=Math.min(Math.floor(remaining/cost),Math.max(0,Number(available?.[unit])||0));
    remaining-=selected[unit]*cost;
  }
  return selected;
};

const formationTypes = {
  Ground: ["Ground", "Сухопътни", 1],
  Ranged: ["Ranger", "Далекобойни", 4],
  Mobile: ["Mobile", "Мобилни", 1],
  "Heavy Systems": ["Heavy System", "Тежки системи", 5],
  Elite: ["Elite", "Елитни", 2]
};
const formationUnitTypes = Object.fromEntries(Object.entries(unitEconomy.categories)
  .flatMap(([category, names]) => names.map(name => [name, [...formationTypes[category].slice(0, 2), profileFor(name)?.range ?? formationTypes[category][2]]])));
const formatDuration = milliseconds => {
  const total=Math.max(0,Math.ceil(Number(milliseconds||0)/1000));
  const hours=Math.floor(total/3600),minutes=Math.floor((total%3600)/60),seconds=total%60;
  return [hours,minutes,seconds].map(value=>String(value).padStart(2,"0")).join(":");
};


function FormationBoard({ rows, setRows }) {
  const { t, label } = useLanguage();
  const [selected, setSelected] = useState(null);
  const board = normalizeFormation(rows);
  const place = (unit, row, column) => {
    if (!units.includes(unit)) return;
    setRows(previous => {
      const next = normalizeFormation(previous);
      const occupant = units.find(name => next[name] === row && next.columns[name] === column);
      if (occupant === unit) return previous;
      if (occupant && next[unit]) {
        next[occupant] = next[unit];
        next.columns[occupant] = next.columns[unit];
      } else if (occupant) {
        delete next[occupant];
        delete next.columns[occupant];
      }
      next[unit] = row;
      next.columns[unit] = column;
      return next;
    });
    setSelected(null);
  };
  const tile = (unit) => {
    const [type, translatedType, range] = formationUnitTypes[unit];
    return <button key={unit} type="button" draggable
      aria-pressed={selected === unit}
      onClick={event => { event.stopPropagation(); setSelected(unit); }}
      onDragStart={event => event.dataTransfer.setData("text/plain", unit)}
      style={{ flex: "0 0 115px", overflowWrap: "anywhere", minHeight: 65, background: selected === unit ? "#29677f" : "#20384d", color: "#edf6ff", border: "1px solid #69a5c2", borderRadius: 5 }}>
      <strong>{label(unit)}</strong><br />
      <small>{t(type, translatedType)} · {t("Range","Обхват")} {range}</small>
    </button>;
  };

  return <div style={{ display: "grid", gap: 6, margin: "14px 0" }}>
    <div style={{ textAlign: "center", padding: 10, border: "2px solid #75e9ff", background: "repeating-linear-gradient(110deg,#103442 0 22px,#1c657a 22px 26px,#145068 26px 50px)" }}>
      <strong>{t("Plasma Wall","Плазмена стена")}</strong>
    </div>
    <div style={{ overflowX: "auto" }}>
      <div style={{ minWidth: 640, display: "grid", gridTemplateColumns: "64px repeat(7,minmax(0,1fr))", gap: 6, alignItems: "stretch" }}>
        {[1, 2, 3, 4].map(row => <React.Fragment key={row}>
          <strong style={{ alignSelf: "center" }}>{t("Row","Ред")} {row}</strong>
          {Array.from({ length: cellsPerRow }, (_, column) => {
            const unit = units.find(name => board[name] === row && board.columns[name] === column);
            return <div key={column} onDragOver={event => event.preventDefault()}
              onDrop={event => { event.preventDefault(); place(event.dataTransfer.getData("text/plain"), row, column); }}
              style={{ display: "grid", minHeight: 66, background: "#162a3a", border: "1px solid #65859a", borderRadius: 5 }}>
              {selected && selected !== unit
                ? <button type="button" onClick={() => place(selected, row, column)}
                    aria-label={t("Place in row","Постави на ред") + " " + row + ", " + t("cell","клетка") + " " + (column + 1)}>
                    {unit ? label(unit) : "+"}
                  </button>
                : unit ? tile(unit) : null}
            </div>;
          })}
        </React.Fragment>)}
      </div>
    </div>
    <p style={{ margin: "4px 0" }}>{t("Drag a unit into a cell, or select a unit and click a cell.","Плъзни войник в клетка или избери войник и натисни клетка.")}</p>
    <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6 }}>{units.filter(unit => !board[unit]).map(tile)}</div>
  </div>;
}

// Small, repeatable ground texture for close zoom. Purely visual; no map coordinates change.
function createEarthDetailTexture(){
  const texture=document.createElement("canvas");
  texture.width=512;texture.height=512;
  const brush=texture.getContext("2d");
  let seed=19761117;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<11000;i++){
    const x=random()*512,y=random()*512;
    const size=.4+random()*2.2;
    const light=random()>.5;
    brush.fillStyle=light?"rgba(241,247,190,0.12)":"rgba(17,46,28,0.13)";
    brush.fillRect(x,y,size,size*(.4+random()));
  }
  for(let i=0;i<1100;i++){
    const x=random()*512,y=random()*512;
    brush.strokeStyle=random()>.5?"rgba(245,250,210,0.11)":"rgba(15,54,36,0.12)";
    brush.lineWidth=.5+random()*.8;
    brush.beginPath();brush.moveTo(x,y);brush.lineTo(x+random()*7,y+random()*3);brush.stroke();
  }
  return texture;
}

function Map() {
  const navigate=useNavigate();
  const {locale, t, language, label: localLabel} = useLanguage();
  const [showEspionageReports,setShowEspionageReports]=useState(false);
  const notificationApi=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
  const {notifications,dismiss}=usePlayerNotifications(notificationApi,sessionStorage.getItem("userId"));
  const espionageNotice=notifications.find(item=>item.kind==="espionage_report");
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [zoom,setZoom] = useState(.39);
  const [terrainImage,setTerrainImage]=useState(null);
  const [allianceBaseIcons,setAllianceBaseIcons]=useState([]);
  const [earthDetailTexture]=useState(createEarthDetailTexture);
  useEffect(()=>{const img=new Image();img.onload=()=>setTerrainImage(img);img.src=earthMapBackground;},[]);
  const tileSize = 60 * zoom;
  const mapSize = 100;

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [marchDraft, setMarchDraft] = useState(null);
  const [mapMines,setMapMines]=useState([]);
  const [allianceMines,setAllianceMines]=useState([]);
  const [allianceMine,setAllianceMine]=useState(null);
  const [selectPlacementTile,setSelectPlacementTile]=useState(false);
  const [mineResource,setMineResource]=useState("Gold");
  const [allianceMineBusy,setAllianceMineBusy]=useState(false);
  const [allianceMineNotice,setAllianceMineNotice]=useState("");
  const [myMineCount,setMyMineCount]=useState(0);
  const [mineCapacity,setMineCapacity]=useState(4);
  const [mineRecallId,setMineRecallId]=useState(null);
  const [mineNotice,setMineNotice]=useState("");
  const [availableArmy, setAvailableArmy] = useState({});
  const [availableResources,setAvailableResources]=useState({});
  const [tradeAmounts,setTradeAmounts]=useState({Gold:0,Iron:0,Water:0,Solar:0});
  const [marchUnits, setMarchUnits] = useState({});
  const [knightAdded,setKnightAdded]=useState(false);
  const [formationRows,setFormationRows]=useState({});
  const [marchLoading, setMarchLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [marchSuccess, setMarchSuccess] = useState("");
  const [marchNotice, setMarchNotice] = useState("");
  const [stationBusy,setStationBusy]=useState(false);
  const [stationNotice,setStationNotice]=useState("");
  const [marchHistoryOpen, setMarchHistoryOpen] = useState(() => new URLSearchParams(window.location.hash.split("?")[1]).has("campaign"));
  const [campaignTab, setCampaignTab] = useState(() => {
    const requestedTab = new URLSearchParams(window.location.hash.split("?")[1]).get("campaignTab");
    return ["active", "formations"].includes(requestedTab) ? requestedTab : "active";
  });
  const [presetSlot,setPresetSlot]=useState(1);
  const [formationMode,setFormationMode]=useState("attack");
  const [marchFormationSlot,setMarchFormationSlot]=useState("");
  const [presetRows,setPresetRows]=useState({});
  const [presetName,setPresetName]=useState("");
  const [formationMessage,setFormationMessage]=useState("");
  const [formationBusy,setFormationBusy]=useState(false);
  const [clock,setClock]=useState(Date.now);
  const mothershipClockOffset=useRef(0);
  const [campaign, setCampaign] = useState({highestDefeated:0,nextLevel:1});
  const { search } = useLocation();
  const missionSearch = new URLSearchParams(search);
  const reconShortcut = missionSearch.has("recon");
  const questAlienLevel = missionSearch.get("questAlien");
  const questMine = missionSearch.has("questMine");
  const questShip = missionSearch.has("questShip");
  const questPlayers = missionSearch.has("questPlayers");
  const openedMission = useRef(null);
  const playerScoutMarches=(campaign.playerScoutMissions||[]);
  const scoutMarches = (campaign.scoutMissions || []).filter(mission =>
    campaignTab === "active" ? !mission.returned_at : mission.report || mission.returned_at);
  const alienMarches = (campaign.missions || []).filter(mission =>
    campaignTab === "active" ? !mission.returned_at : mission.result || mission.returned_at);
  const playerMarches = (campaign.playerMissions || []).filter(mission =>
    campaignTab === "active" ? !mission.returned_at : mission.result || mission.returned_at);
  const myGatheringMines=mapMines.filter(mine=>Number(mine.claimed_by)===Number(sessionStorage.getItem("userId")));
  const allianceMarch=allianceMine?.march;
  const selectedAllianceMine=selectedTarget?.type==="allianceMine"
    ? allianceMines.find(mine=>mine.id===selectedTarget.id) : null;
  const hasRoutes=!!allianceMarch || (campaign.scoutMissions||[]).some(m=>!m.returned_at) || (campaign.missions||[]).some(m=>m.target&&!m.returned_at) || (campaign.playerMissions||[]).some(m=>!m.returned_at) || !!campaign.supportRoutes?.length || mapMines.some(m=>m.claimed_by&&m.arrives_at>Date.now());
  useEffect(()=>{
    if(!marchHistoryOpen&&!hasRoutes)return;
    setClock(Date.now());
    const timer=setInterval(()=>setClock(Date.now()),250);
    return ()=>clearInterval(timer);
  },[marchHistoryOpen,hasRoutes]);
  const [castles, setCastles] = useState([]);
  const [orangeEmpireBases, setOrangeEmpireBases] = useState([]);
  const [incomingPlayerBattles,setIncomingPlayerBattles]=useState([]);
  const [orangeEmpireAttacks, setOrangeEmpireAttacks] = useState([]);
  const [orangeEmpireReports, setOrangeEmpireReports] = useState([]);
  const [mapError, setMapError] = useState("");
  const [selectedAlien, setSelectedAlien] = useState(null);
  const [viewCenter, setViewCenter] = useState({x:50,y:50});
  const [viewport, setViewport] = useState({width:1200,height:800});
  useEffect(()=>{
    const resize=()=>setViewport({width:Math.max(320,window.innerWidth),height:Math.max(320,window.innerHeight)});
    resize();window.addEventListener("resize",resize);return()=>window.removeEventListener("resize",resize);
  },[]);
  useEffect(() => {
    let cancelled = false;
    const loadBases = async () => {
      try {
        const base = (process.env.REACT_APP_API_URL || (window.location.hostname === "localhost" ? "http://localhost:3001" : window.location.origin)).replace(/\/$/, "");
        const token=sessionStorage.getItem("authToken");
        const response = await fetch(base + "/map/bases", { headers: { Authorization: "Bearer " + token } });
        if(response.status===401&&!cancelled&&token===sessionStorage.getItem("authToken")){
          sessionStorage.clear();
          navigate("/",{replace:true,state:{sessionExpired:Boolean(token)}});
          return;
        }
        if (!response.ok) throw new Error("Could not load player bases.");
        const data = await response.json();
        if (!cancelled) {
          const own = JSON.parse(sessionStorage.getItem("castle") || "null");
          const bases = Array.isArray(data.bases) ? data.bases : [];
          const accountId=sessionStorage.getItem("userId");
          const currentBase=bases.find(base=>String(base.user_id)===accountId);
          if(currentBase){
            sessionStorage.setItem("username",currentBase.username);
            sessionStorage.setItem("castle",JSON.stringify({...own,username:currentBase.username,x:currentBase.x,y:currentBase.y}));
          }
          setCastles(own && !currentBase && !bases.some(b => b.username === own.username) ? [...bases, own] : bases);
          const empireBases = data.orangeEmpireBases || [];
          setOrangeEmpireBases(empireBases);
          setOrangeEmpireAttacks(data.orangeEmpireAttacks || []);
          setIncomingPlayerBattles(data.incomingPlayerBattles||[]);
          setOrangeEmpireReports(data.orangeEmpireReports || []);
          setSelectedTarget(target=>{
            if (target?.type === "orangeEmpire") {
              const current = empireBases.find(base => base.id === target.id);
              return current ? {...current, type: "orangeEmpire"} : null;
            }
            if (target?.type === "mine") {
              const current = data.mines?.find(mine=>mine.id===target.id);
              return current ? {...current,type:"mine"} : null;
            }
            if(target?.type!=="castle")return target;
            const current=bases.find(base=>(target.user_id&&base.user_id===target.user_id)||
              (base.username===target.username&&base.x===target.x&&base.y===target.y));
            return current?{...current,type:"castle"}:target;
          });
          setMapMines(Array.isArray(data.mines)?data.mines:[]);
          setAllianceMines(data.allianceMines||[]);
          setAllianceMine(data.allianceMine||null);
          setMyMineCount(Number(data.activeMineCount)||0);
          setMineCapacity(Number(data.gatheringCapacity)||4);
          setMapError("");
        }
      } catch (error) { if (!cancelled) setMapError(error.message); }
    };
    const applyCampaign=data=>{
      if(data.mothershipEvent?.serverTime) mothershipClockOffset.current=data.mothershipEvent.serverTime-Date.now();
      setCampaign(data);
    };
    loadBases();
    fetch((process.env.REACT_APP_API_URL || window.location.origin).replace(/\/$/,"") + "/alien-campaign/" + sessionStorage.getItem("userId"), {headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")}}).then(r=>r.ok?r.json():null).then(d=>{if(d && !cancelled)applyCampaign(d)}).catch(()=>{});
    const timer = setInterval(()=>{loadBases();fetch((process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"")+"/alien-campaign/"+sessionStorage.getItem("userId"),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")}}).then(r=>r.ok?r.json():null).then(d=>{if(d&&!cancelled)applyCampaign(d)}).catch(()=>{});},10000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [navigate]);
  useEffect(()=>{
    const raw=sessionStorage.getItem("mapReportTarget");
    if(!raw)return;
    sessionStorage.removeItem("mapReportTarget");
    try{
      const target=JSON.parse(raw);
      if(Number.isInteger(target.x)&&Number.isInteger(target.y)&&target.x>=1&&target.x<=100&&target.y>=1&&target.y<=100){
        setViewCenter({x:target.x,y:target.y});
      }
    }catch{}
  },[]);
  const reportNavigation = useRef(Boolean(sessionStorage.getItem("mapReportTarget")));
  const mapPlayerTarget = useRef(sessionStorage.getItem("mapPlayerTarget"));
  useEffect(() => {
    if (reconShortcut) {
      mapPlayerTarget.current = null;
      sessionStorage.removeItem("mapPlayerTarget");
      return;
    }
    const username = mapPlayerTarget.current;
    const base = castles.find(c => c.username === username);
    if (base) {
      if (!sessionStorage.getItem("mapPlayerTarget")) return;
      sessionStorage.removeItem("mapPlayerTarget");
      setViewCenter({x:base.x,y:base.y});
    }
  }, [castles, reconShortcut]);
  const [hqIcon, setHqIcon] = useState(null);
  const [hoveredTitle, setHoveredTitle] = useState("");
  const [cursorCoord, setCursorCoord] = useState(null);
  const [mineIcons, setMineIcons] = useState({});
  const [allianceMineArtManifest,setAllianceMineArtManifest]=useState(null);
  const [allianceMineArt,setAllianceMineArt]=useState({});
  const allianceMineArtRequests=useRef({});
  const allianceMineArtKeys=[...new Set(allianceMines.map(allianceMineArtKey))].sort().join(",");
  const [alienIcon, setAlienIcon] = useState(null);
  const [empireIcons,setEmpireIcons]=useState({});
  useEffect(()=>{
    let active=true;
    const images=Object.entries({commander:orangeEmpireBaseImg,emperor:orangeEmpireEmperorImg}).map(([key,src])=>{
      const img=new Image();
      img.onload=()=>{if(active)setEmpireIcons(previous=>({...previous,[key]:img}));};
      img.src=src;
      return img;
    });
    return ()=>{active=false;images.forEach(img=>{img.onload=null;});};
  },[]);
  const [mapMenuOpen, setMapMenuOpen] = useState(true);
  const [alienSearchLevel, setAlienSearchLevel] = useState("");
  const [playerSearch,setPlayerSearch]=useState("");
  const [inactiveOnly,setInactiveOnly]=useState(false);
  const [mineSearchResource,setMineSearchResource]=useState("");

  // World coordinates are 1–100; each tile has a stable geographic location.
  // Reserve the central sector for the four alliance bases and Lv20.
  // Hide central deposits on the map without deleting active gathering records.
  const mineData = mapMines.filter(mine => Math.hypot(Number(mine.x)-50, Number(mine.y)-50) > 15);
  useEffect(()=>{
    if(openedMission.current===search)return;
    if(!questAlienLevel&&!questMine&&!questShip)return;
    const own=castles.find(base=>String(base.user_id)===sessionStorage.getItem("userId"))||
      castles.find(base=>base.username===sessionStorage.getItem("username"));
    if(!own)return;
    const nearest=items=>items.reduce((best,item)=>!best||
      Math.hypot(item.x-own.x,item.y-own.y)<Math.hypot(best.x-own.x,best.y-own.y)?item:best,null);
    const type=questShip?"mothership":questMine?"mine":"alien";
    const target=questShip?campaign.mothershipEvent?.coordinates:questMine?
      nearest(mapMines.filter(mine=>mine.amount>0&&!mine.claimed_by&&Math.hypot(mine.x-50,mine.y-50)>15)):
      nearest(alienBases.filter(base=>base.level===Number(questAlienLevel)));
    if(!target)return;
    openedMission.current=search;
    setViewCenter({x:target.x,y:target.y});
    setSelectedTarget({type,...target});
    setMarchDraft(null);
  },[search,questAlienLevel,questMine,questShip,castles,mapMines,campaign.mothershipEvent?.coordinates]);



  useEffect(() => {
    const gold = new Image();
    const iron = new Image();
    const solar = new Image();
    const water = new Image();
    const alien = new Image();

    gold.src = goldMine3d;
    iron.src = ironMine3d;
    solar.src = solarMine3d;
    water.src = waterMine3d;
    alien.src = alienBaseImg;

    const onLoad = () => {
      setMineIcons({
        gold: gold,
        iron: iron,
        solar: solar,
        water: water,
      });

      setAlienIcon(alien);
    };

    [gold, iron, solar, water, alien].forEach((img) => { img.onload = onLoad; });
  }, []);

  useEffect(()=>{
    let active=true;
    fetch(allianceMineArtDirectory+"manifest.json")
      .then(response=>response.ok?response.json():null)
      .then(manifest=>{if(active)setAllianceMineArtManifest(manifest);})
      .catch(()=>{});
    return ()=>{active=false;};
  },[]);

  useEffect(()=>{
    if(!allianceMineArtManifest||!allianceMineArtKeys)return;
    let active=true;
    const requests=allianceMineArtRequests.current;
    for(const key of allianceMineArtKeys.split(",")){
      const [resource,stage]=key.split("-");
      if(!Array.isArray(allianceMineArtManifest[stage])||!allianceMineArtManifest[stage].includes(resource))continue;
      if(!requests[key]){
        requests[key]=new Promise(resolve=>{
          const image=new Image();
          image.decoding="async";
          image.onload=()=>resolve(image);
          image.onerror=()=>resolve(null);
          image.src=allianceMineArtDirectory+key+".webp";
        });
      }
      requests[key].then(image=>{
        if(active&&image)setAllianceMineArt(current=>current[key]===image?current:{...current,[key]:image});
      });
    }
    return ()=>{active=false;};
  },[allianceMineArtKeys,allianceMineArtManifest]);

  useEffect(() => {
    const img = new Image();
    img.src = playerBaseImg;

    img.onload = () => {
      setHqIcon(img);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const images = [allianceBase1, allianceBase2, allianceBase3, allianceBase4].map(src => {
      const img = new Image();
      img.onload = () => { if (active) setAllianceBaseIcons(current => [...images]); };
      img.onerror = () => { if (active) setAllianceBaseIcons(current => [...images]); };
      img.src = src;
      return img;
    });
    return () => { active = false; images.forEach(img => { img.onload = null; img.onerror = null; }); };
  }, []);

  useEffect(() => {
    const savedCastleRaw = sessionStorage.getItem("castle");
    const username = sessionStorage.getItem("username");

    if (!username || !savedCastleRaw) {
      alert(localLabel("You are not logged in. Please login first."));
      window.location.href = "/#/";
      return;
    }

    try {
      const savedCastle = JSON.parse(savedCastleRaw);

      if (!savedCastle || !savedCastle.x || !savedCastle.y) throw new Error();

      setCastles(previous => previous.length ? previous : [savedCastle]);

      if (reconShortcut) {
        const distance = base => Math.hypot(base.x - savedCastle.x, base.y - savedCastle.y);
        const nearest = alienBases.filter(base => base.level === 1)
          .reduce((best, base) => !best || distance(base) < distance(best) ? base : best, null);
        if (nearest) {
          setViewCenter({ x: nearest.x, y: nearest.y });
          setSelectedAlien(nearest);
          setSelectedTarget({ type: "alien", ...nearest });
          setMarchDraft(null);
        }
      } else if (!mapPlayerTarget.current && !reportNavigation.current && !questAlienLevel && !questMine && !questShip) {
        setViewCenter({ x: savedCastle.x, y: savedCastle.y });
      }
    } catch {
      alert(localLabel("Invalid castle data. Please log in again."));
      window.location.href = "/#/";
    }
  }, [reconShortcut,localLabel,questAlienLevel,questMine,questShip]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Earth is a fixed, full-viewport decorative backdrop. Zoom and pan affect
    // world-space gameplay markers, never the image itself.
    if(terrainImage){
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality="high";
      const scale=Math.max(canvas.width/terrainImage.width,canvas.height/terrainImage.height);
      const width=terrainImage.width*scale,height=terrainImage.height*scale;
      ctx.drawImage(terrainImage,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
    }else{
      ctx.fillStyle="#173447";
      ctx.fillRect(0,0,canvas.width,canvas.height);
    }
    // Subtle coordinate lattice, visible mainly when zoomed in.
    if(tileSize>=16){
      ctx.strokeStyle="rgba(238,177,126,.14)";ctx.lineWidth=.7;
      for(let n=0;n<=100;n++){
        const x=offset.x+n*tileSize,y=offset.y+n*tileSize;
        if(x>=0&&x<=canvas.width){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke();}
        if(y>=0&&y<=canvas.height){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(canvas.width,y);ctx.stroke();}
      }
    }

    [...mineData,...allianceMines].forEach((mine) => {
      const px = (mine.x-1) * tileSize + offset.x;
      const py = (mine.y-1) * tileSize + offset.y;
      const artwork = mine.status && allianceMineArt[allianceMineArtKey(mine)];
      const icon = artwork || mineIcons[mine.resource];
      const markerSize = Math.max(78, tileSize * 1.85);
      const artScale=artwork?markerSize*1.75/Math.max(icon.naturalWidth,icon.naturalHeight):1;
      const height=artwork?icon.naturalHeight*artScale:markerSize;
      const width=artwork?icon.naturalWidth*artScale:markerSize;
      const sx = px + tileSize / 2;
      const sy = py + tileSize / 2;
      if (
        icon && icon.complete && icon.naturalWidth > 0 &&
        sx + width / 2 >= 0 &&
        sy + markerSize / 2 >= 0 &&
        sx - width / 2 < canvas.width &&
        sy + markerSize / 2 - height < canvas.height
      ) {
        ctx.drawImage(icon,sx-width/2,sy+markerSize/2-height,width,height);
        if (mine.status) {
          ctx.strokeStyle = mine.ally ? "#77efcd" : "#c6a4fa";
          ctx.lineWidth = 2;
          ctx.strokeRect(sx-tileSize/2,sy-tileSize/2,tileSize,tileSize);
        }
      }
    });

    orangeEmpireBases.forEach(base => {
      const sx = (base.x - 0.5) * tileSize + offset.x;
      const sy = (base.y - 0.5) * tileSize + offset.y;
      const radius = Math.max(8, tileSize * 0.42);
      const icon=empireIcons[base.emperor?"emperor":"commander"];
      const size=Math.max(104,tileSize*2.5)*(base.emperor?1.25:1);
      if(icon && icon.naturalWidth>0){
        const height=size*icon.naturalHeight/icon.naturalWidth;
        if(sx+size/2<0||sy+height/2<0||sx-size/2>canvas.width||sy-height/2>canvas.height)return;
        ctx.save();
        ctx.drawImage(icon,sx-size/2,sy-height/2,size,height);
        ctx.font="bold 16px Arial";ctx.textAlign="center";ctx.lineWidth=4;
        ctx.strokeStyle="rgba(0,0,0,.9)";ctx.fillStyle="#ffb260";
        const label=(base.emperor?t("Emperor","Император"):t("Commander","Командир")+" "+base.id)+" · Lv"+base.level;
        ctx.strokeText(label,sx,sy-height/2-5);ctx.fillText(label,sx,sy-height/2-5);
        ctx.restore();return;
      }
      if (sx + radius < 0 || sy + radius < 0 || sx - radius > canvas.width || sy - radius > canvas.height) return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#8e3c1a";
      ctx.strokeStyle = "#ffb260";
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff4e8";
      ctx.font = "bold " + Math.max(10, radius * 0.85) + "px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(base.level), sx, sy);
      ctx.restore();
    });

    alienBases.forEach((base) => {
      const px = (base.x-1) * tileSize + offset.x;
      const py = (base.y-1) * tileSize + offset.y;

      // Keep alien fortresses legible even at the default 39% map zoom.
      // Only the visual marker grows; its map position stays unchanged.
      const markerSize = Math.max(104, tileSize * 2.5);
      const sx = px + tileSize / 2;
      const sy = py + tileSize / 2;
      if (
        sx + markerSize / 2 >= 0 &&
        sy + markerSize / 2 >= 0 &&
        sx - markerSize / 2 < canvas.width &&
        sy - markerSize / 2 < canvas.height
      ) {
        ctx.save();
        if (alienIcon) ctx.drawImage(alienIcon, sx - markerSize / 2, sy - markerSize / 2, markerSize, markerSize);
        ctx.font = "bold 16px Arial";
        ctx.textAlign = "center";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(0,0,0,.9)";
        ctx.strokeText(`Lv${base.level}`, sx, sy - markerSize / 2 - 5);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`Lv${base.level}`, sx, sy - markerSize / 2 - 5);
        ctx.restore();
      }
    });

    (campaign.stations?.stations||spaceStations).forEach(station=>{
      const sx=(station.x-1)*tileSize+offset.x+tileSize/2;
      const sy=(station.y-1)*tileSize+offset.y+tileSize/2;
      const markerSize=Math.max(104,tileSize*2.5);
      if(sx+markerSize/2<0||sy+markerSize/2<0||sx-markerSize/2>canvas.width||sy-markerSize/2>canvas.height)return;
      const unlocked=!station.locked;
      const icon=allianceBaseIcons[Number(station.id)-1];
      ctx.save();
      if(icon?.complete && icon.naturalWidth>0){
        ctx.drawImage(icon,sx-markerSize/2,sy-markerSize/2,markerSize,markerSize);
      }else{
        ctx.strokeStyle=unlocked?"#7cffd2":"#9bb1c3";
        ctx.fillStyle=unlocked?"rgba(57,220,171,.22)":"rgba(150,177,198,.16)";
        ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(sx,sy,markerSize*.38,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      const label=station.allianceName || "СЪЮЗНИЧЕСКА БАЗА "+station.id;
      ctx.font="bold 13px Arial";
      ctx.textAlign="center";
      ctx.lineWidth=3;
      ctx.strokeStyle="rgba(0,0,0,.85)";
      ctx.fillStyle="#ffffff";
      ctx.strokeText(label,sx,sy+markerSize*.6);
      ctx.fillText(label,sx,sy+markerSize*.6);
      ctx.restore();
    });

    castles.forEach((c) => {
      // Preserve world coordinates while drawing a larger screen-space marker.
      const sx = (c.x-.5)*tileSize + offset.x;
      const sy = (c.y-.5)*tileSize + offset.y;
      const markerSize = castleMarkerSize(tileSize);
      if(sx+markerSize/2<0||sy+markerSize/2<0||sx-markerSize/2>canvas.width||sy-markerSize/2>canvas.height)return;
      const isOwn=c.username===sessionStorage.getItem("username");
      const abandoned=!!c.abandoned;
      ctx.save();
      const protectedUntil=Number(c.protected_until||c.protectedUntil||0);
      if(protectedUntil>Date.now()){
        ctx.fillStyle="rgba(135,225,255,0.20)";
        ctx.strokeStyle="rgba(194,246,255,0.95)";
        ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(sx,sy,markerSize*.62,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      ctx.beginPath();ctx.arc(sx,sy,markerSize*.54,0,Math.PI*2);
      ctx.fillStyle=isOwn?"rgba(22,92,79,.85)":"rgba(8,24,48,.8)";
      ctx.fill();
      ctx.strokeStyle=isOwn?"#67ffd0":"#a8d8ff";
      ctx.lineWidth=isOwn?3:2;ctx.stroke();
      if(hqIcon){
        ctx.drawImage(hqIcon,sx-markerSize/2,sy-markerSize/2,markerSize,markerSize);
        if(abandoned){
          ctx.fillStyle="rgba(115,115,115,.65)";
          ctx.beginPath();ctx.arc(sx,sy,markerSize*.54,0,Math.PI*2);ctx.fill();
        }
      }
      ctx.font=isOwn?"bold 15px Arial":"14px Arial";
      ctx.textAlign="center";
      ctx.lineWidth=3;ctx.strokeStyle="rgba(0,0,0,.9)";
      const name=`${isOwn?"★ ":""}${c.username} (${c.x}:${c.y})${abandoned?" · Необитаема":""}`;
      ctx.strokeText(name,sx,sy+markerSize*.8);
      ctx.fillStyle=isOwn?"#aaffdb":"white";
      ctx.fillText(name,sx,sy+markerSize*.8);
      ctx.restore();
    });
    const event=campaign.mothershipEvent;
    if(event?.active){
      const sx=(event.coordinates.x-1)*tileSize+offset.x+tileSize/2;
      const sy=(event.coordinates.y-1)*tileSize+offset.y+tileSize/2;
      ctx.save();ctx.beginPath();ctx.arc(sx,sy,tileSize*2.55,0,Math.PI*2);
      ctx.fillStyle="rgba(220,66,44,.35)";ctx.fill();ctx.strokeStyle="#ff6347";ctx.lineWidth=3;ctx.stroke();
      if(alienIcon)ctx.drawImage(alienIcon,sx-tileSize*1.74,sy-tileSize*1.74,tileSize*3.48,tileSize*3.48);
      ctx.fillStyle="#fff2c9";ctx.font="bold 13px Arial";ctx.textAlign="center";
      ctx.fillText(t("ALIEN COMMAND SHIP","КОМАНДНИЯТ КОРАБ НА ИЗВЪНЗЕМНИТЕ"),sx,sy+tileSize*1.05);ctx.restore();
    }
  }, [offset, castles, orangeEmpireBases, empireIcons, hqIcon, mineIcons, allianceMineArt, alienIcon, allianceBaseIcons, terrainImage, earthDetailTexture, zoom, campaign, mineData, allianceMines, t]);

  // All markers and the grid share one fixed world coordinate system.
  // The map is not draggable; only zoom and explicit coordinate navigation change the view.
  const centerMapOn = (x, y) => setViewCenter({x,y});
  const goToMyBase = () => {
    const username=sessionStorage.getItem("username");
    const own=castles.find(c=>c.username===username);
    if(own){centerMapOn(Number(own.x),Number(own.y));return;}
    try {
      const saved=JSON.parse(sessionStorage.getItem("castle")||"null");
      if(saved?.x&&saved?.y)centerMapOn(Number(saved.x),Number(saved.y));
    } catch {}
  };
  useEffect(() => {
    setOffset({x:viewport.width/2-(viewCenter.x-.5)*tileSize,y:viewport.height/2-(viewCenter.y-.5)*tileSize});
  }, [viewCenter, zoom, tileSize, viewport.width, viewport.height]);
  const startDrag=e=>{suppressClickRef.current=false;dragRef.current={x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture(e.pointerId);};
  const moveDrag=e=>{
    const d=dragRef.current;if(!d)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(Math.abs(dx)+Math.abs(dy)>2){d.moved=true;setOffset(o=>({x:o.x+dx,y:o.y+dy}));}
    d.x=e.clientX;d.y=e.clientY;
  };
  const endDrag=()=>{if(dragRef.current?.moved)suppressClickRef.current=true;dragRef.current=null;};

  const handleMouseMove = e => {
    const canvas=canvasRef.current;
    const rect=canvas.getBoundingClientRect();
    const mouseX=(e.clientX-rect.left)*canvas.width/rect.width;
    const mouseY=(e.clientY-rect.top)*canvas.height/rect.height;
    const x=Math.floor((mouseX-offset.x)/tileSize)+1;
    const y=Math.floor((mouseY-offset.y)/tileSize)+1;
    setCursorCoord(x>=1&&x<=100&&y>=1&&y<=100?{x,y}:null);
    const hovered=nearestMapMarker(castles,{x:mouseX,y:mouseY},offset,tileSize,castleMarkerSize(tileSize)*.54);
    setHoveredTitle(hovered?`${hovered.username} – ${t("Headquarters","Щаб")} (${hovered.x}:${hovered.y})`:"");
  };

  const handleMapClick = e => {
    if(suppressClickRef.current){suppressClickRef.current=false;return;}
    const canvas=canvasRef.current;
    const rect=canvas.getBoundingClientRect();
    const px=(e.clientX-rect.left)*canvas.width/rect.width;
    const py=(e.clientY-rect.top)*canvas.height/rect.height;
    const x=Math.floor((px-offset.x)/tileSize);
    const y=Math.floor((py-offset.y)/tileSize);
    if(x<0||x>=100||y<0||y>=100){setSelectedTarget(null);setSelectedAlien(null);return;}
    const pixel={x:px,y:py};
    const mothership=campaign.mothershipEvent;
    const markers=[
      ["allianceMine",allianceMines,0],
      ["castle",castles,castleMarkerSize(tileSize)*.54],
      ["orangeEmpire",orangeEmpireBases,Math.max(8,tileSize*.42)],
      ["mothership",mothership?.active?[mothership.coordinates]:[],tileSize*2.55],
      ["station",campaign.stations?.stations||spaceStations,Math.max(13,tileSize*.8)],
      ["mine",mineData,Math.max(13,tileSize*.8)],
      ["alien",alienBases,Math.max(13,tileSize*.8)]
    ];
    const exact=items=>items.find(item=>Number(item.x)===x+1&&Number(item.y)===y+1);
    let selection=null;
    for(const [type,items] of markers){
      const hit=exact(items);
      if(hit){selection={...hit,type};break;}
    }
    if(!selection&&!selectPlacementTile){
      let closest=Infinity;
      for(const [type,items,radius] of markers){
        if(!radius)continue;
        const hit=nearestMapMarker(items,pixel,offset,tileSize,radius);
        if(!hit)continue;
        const distance=Math.hypot((Number(hit.x)-.5)*tileSize+offset.x-px,(Number(hit.y)-.5)*tileSize+offset.y-py);
        if(distance<closest){
          closest=distance;
          selection={...hit,type};
        }
      }
    }
    if(selection?.type==="station")selection.stationId=selection.id;
    setSelectedAlien(selection?.type==="alien"?selection:null);
    setAllianceMineNotice("");
    setMarchDraft(null);
    setStationNotice("");
    setSelectedTarget(selection||{type:"field",x:x+1,y:y+1});
    if(selectPlacementTile)setSelectPlacementTile(false);
    setMarchNotice("");
  };
  const ownUsername=sessionStorage.getItem("username");
  const ownBase=castles.find(base=>base.username===ownUsername);
  const minePlacementBlocked=selectedTarget?.type==="field"&&allianceMine?.canPlace&&
    [castles,mapMines,allianceMines,orangeEmpireBases].some(objects=>objects.some(tile=>touchesTile(tile,selectedTarget.x,selectedTarget.y)));
  const levelGapBlocked=selectedTarget?.type==="castle"&&ownBase&&hasPvpLevelGap(
    playerLevelFromXp(ownBase.player_xp),playerLevelFromXp(selectedTarget.player_xp),selectedTarget.abandoned);
  const targetIsOwn=selectedTarget?.type==="castle"&&selectedTarget.username===ownUsername;
  const sameAllianceTarget=selectedTarget?.type==="castle"&&campaign.stations?.allianceId&&selectedTarget.alliance_id&&String(campaign.stations.allianceId)===String(selectedTarget.alliance_id);
  // Reinforcements are available only to verified members of the same alliance.
  const canSupport=Boolean(sameAllianceTarget);
  const openMarch = async (type, target, origin) => {
    setMarchNotice("");
    setMarchLoading(true);
    try {
      const base=(process.env.REACT_APP_API_URL || window.location.origin).replace(/\/$/,"");
      const response=await fetch(base+"/get-progress/"+sessionStorage.getItem("userId"),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")}});
      if(!response.ok) throw new Error("Could not load your army. Please log in again.");
      const data=await response.json();
      setAvailableArmy(data.gameProgress?.army || {});
      setAvailableResources(data.gameProgress?.resources || {});
        if(target?.type==="mothership"){
          setMarchUnits(selectArmyWithinPopulation(data.gameProgress?.army,marchLimit));
        }else if(type==="Espionage")setMarchUnits({"Rover Scout":Math.min(1,Number(data.gameProgress?.army?.["Rover Scout"]||0))});
        else setMarchUnits({});
      setTradeAmounts({Gold:0,Iron:0,Water:0,Solar:0});
      const firstAttackSlot=Object.keys(attackPresets)[0];
      setMarchFormationSlot(firstAttackSlot || "default");
      setFormationRows(firstAttackSlot ? attackPresets[firstAttackSlot] : defaultFormation());
      setKnightAdded(false);
      setMarchDraft({type,target,origin});
      } catch(err){setMarchNotice(err.message);} finally{setMarchLoading(false);}
  };
  const chooseAction = (type) => {
    if (!selectedTarget) return;
    setMarchNotice("");
    setMarchDraft(null);
    setMarchHistoryOpen(false);
    const home = castles.find(c => c.username === ownUsername);
    if (!home) {
      setMarchNotice("Your base could not be found. Refresh the map and try again.");
      return;
    }
    openMarch(type, selectedTarget, home);
  };
  const pvpDistance=marchDraft?.type==="Attack"&&marchDraft?.target?.type==="castle"
    ?Math.max(Math.abs(Number(marchDraft.origin.x)-Number(marchDraft.target.x)),Math.abs(Number(marchDraft.origin.y)-Number(marchDraft.target.y))):null;
  const pvpTravelSeconds=pvpDistance===null?null:Math.max(1,pvpDistance)*30;
  const pvpTravelLabel=pvpTravelSeconds===null?"":(Math.floor(pvpTravelSeconds/3600)>0?Math.floor(pvpTravelSeconds/3600)+" "+t("h","ч")+" ":"")+(Math.floor(pvpTravelSeconds%3600/60)>0?Math.floor(pvpTravelSeconds%3600/60)+" "+t("min","мин")+" ":"")+(pvpTravelSeconds%60>0?pvpTravelSeconds%60+" "+t("sec","сек"):"");
  const openOwnAllianceMine=()=>{
    const mine=allianceMines.find(tile=>tile.ally && tile.id===allianceMine?.active?.id);
    if(!mine)return;
    const target={type:"allianceMine",...mine};
    centerMapOn(mine.x,mine.y);
    setSelectedTarget(target);
    setMarchDraft(null);
    setMarchNotice("");
    setAllianceMineNotice("");
    setMarchHistoryOpen(false);
    if(allianceMarch)return;
    const home=castles.find(c=>c.username===ownUsername);
    if(home)openMarch(mine.status==="construction"?"Construct":"Gather",target,home);
    else setMarchNotice("Your base could not be found.");
  };

  const allianceMineAction = async (action, payload) => {
    const base=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
    const response=await fetch(base+"/alliance/mine/"+action,{
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
      body:JSON.stringify({userId:sessionStorage.getItem("userId"),...payload}),
    });
    const data=await response.json();
    if(!response.ok)throw Error(data.message||"Alliance mine action failed.");
    setAllianceMine(data.allianceMine);
    setAllianceMines(data.allianceMines);
    window.dispatchEvent(new Event("game-progress-updated"));
    return data;
  };
  const changeAllianceMine = async (action, target) => {
    setAllianceMineBusy(true);
    setAllianceMineNotice("");
    try {
      const data=await allianceMineAction(action,action==="place"
        ? {x:target.x,y:target.y,resource:mineResource} : {mineId:target.mineId||target.id});
      if(action==="place")setSelectedTarget({type:"allianceMine",...data.allianceMines.find(mine=>mine.id===data.allianceMine.active.id)});
      setAllianceMineNotice(action==="place"
        ? t("Mine site placed. Send troops to construct it.","Теренът е запазен. Изпрати войски за строеж.")
        : t("Your army returned to base.","Армията ти се върна в базата."));
    } catch(error) {
      setAllianceMineNotice(error.message);
    } finally {
      setAllianceMineBusy(false);
    }
  };
  const prepareMarch = async () => {
    setPreviewOpen(false);
    const isEspionage=marchDraft?.type==="Espionage"&&marchDraft?.target?.type==="castle";
    const isAlienAttack=marchDraft?.type==="Attack"&&marchDraft?.target?.type==="alien";
    const isMothershipAttack=marchDraft?.type==="Attack"&&marchDraft?.target?.type==="mothership";
    const isPlayerAttack=marchDraft?.type==="Attack"&&marchDraft?.target?.type==="castle"&&!targetIsOwn;
    const isSupport=marchDraft?.type==="Support"&&marchDraft?.target?.type==="castle"&&sameAllianceTarget;
    const isStationDefense=marchDraft?.type==="Defend"&&marchDraft?.target?.type==="station";
    const isGathering=marchDraft?.type==="Gather"&&marchDraft?.target?.type==="mine";
    const isAllianceMine=marchDraft?.target?.type==="allianceMine";
    if(!isEspionage&&selectedPopulation>marchLimit){setMarchNotice(t("A march can contain at most 50,000 population.","Походът може да включва най-много 50 000 популация."));return;}
    if((isAlienAttack||isMothershipAttack)&&!knightAdded){setMarchNotice("Add Cyber Knight before launching the attack.");return;}
    if(!isEspionage&&!isAlienAttack&&!isMothershipAttack&&!isPlayerAttack&&!isSupport&&!isStationDefense&&!isGathering&&!isAllianceMine){setMarchNotice("Choose an attackable target.");return;}
    const selected=Object.fromEntries(Object.entries(marchUnits).filter(([,n])=>n>0));
    if(!isEspionage&&!Object.keys(selected).length){setMarchNotice("Choose at least one unit.");return;}
    if(isEspionage&&(!Number.isSafeInteger(Number(marchUnits["Rover Scout"]))||Number(marchUnits["Rover Scout"])<1||Number(marchUnits["Rover Scout"])>Number(availableArmy["Rover Scout"]||0))){setMarchNotice(t("Select available Rover Scouts.","Избери налични разузнавателни роувъри."));return;}
    try{
      setMarchLoading(true);
      if(isAllianceMine){
        await allianceMineAction("march",{mineId:marchDraft.target.id,mode:marchDraft.type==="Construct"?"construction":"gathering",units:selected});
        setMarchSuccess(t("Alliance mine march dispatched.","Походът към алиансната мина е изпратен."));
        setMarchDraft(null);
        setSelectedTarget(null);
        return;
      }
      const base=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
      const formation=Object.entries(selected).map(([unit,count])=>({unit,count,row:formationRows[unit],column:formationRows.columns?.[unit]}));
      const payload=isEspionage ? {userId:sessionStorage.getItem("userId"),quantity:Number(marchUnits["Rover Scout"]),target:{username:marchDraft.target.username,x:marchDraft.target.x,y:marchDraft.target.y}}
        : isSupport
        ? {userId:Number(sessionStorage.getItem("userId")),recipientId:Number(marchDraft.target.user_id),units:selected,orangeEmpireAttackId:marchDraft.target.orangeEmpireAttackId,playerAttackId:marchDraft.target.playerAttackId}
        : isGathering
        ? {userId:sessionStorage.getItem("userId"),mineId:marchDraft.target.id,units:selected}
        : isAlienAttack
        ? {userId:sessionStorage.getItem("userId"),level:marchDraft.target.level,army:selected,formation,includeCyberKnight:knightAdded,target:{x:marchDraft.target.x,y:marchDraft.target.y}}
        : isMothershipAttack ? {userId:sessionStorage.getItem("userId"),army:selected,formation,includeCyberKnight:knightAdded}
        : isStationDefense ? {userId:sessionStorage.getItem("userId"),stationId:marchDraft.target.stationId,army:selected}
        : {userId:sessionStorage.getItem("userId"),army:selected,formation,includeCyberKnight:knightAdded,target:{username:marchDraft.target.username,x:marchDraft.target.x,y:marchDraft.target.y}};
      const endpoint=isEspionage?"/player-campaign/scout":isSupport?"/alliance/reinforce":isGathering?"/map/gathering":isMothershipAttack?"/mothership/attack":isAlienAttack?"/alien-campaign/attack":isStationDefense?"/alien-stations/defend":"/player-campaign/attack";
      const sendMarch=async body=>{
        const response=await fetch(base+endpoint,{
          method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},body:JSON.stringify(body)
        });
        return {response,data:await response.json()};
      };
      let {response,data}=await sendMarch(payload);
      if(isPlayerAttack&&!response.ok&&data.requiresProtectionConfirmation){
        const accepted=window.confirm(t(
          "WARNING: Attacking another player will permanently remove your 7-day beginner protection. Other players will be able to attack you. Do you want to proceed?",
          "ВНИМАНИЕ: Ако нападнеш друг играч, ще загубиш завинаги 7-дневната си защита. Другите играчи ще могат да те атакуват. Искаш ли да продължиш?"
        ));
        if(!accepted){setMarchNotice(t("Attack cancelled. Beginner protection remains active.","Атаката е отменена. Защитата ти остава активна."));return;}
        ({response,data}=await sendMarch({...payload,confirmProtectionLoss:true}));
      }
      if(!response.ok)throw Error(data.message||"Mission failed.");
      if(isEspionage){
        setCampaign(old=>({...old,playerScoutMissions:[{id:data.missionId,origin:data.origin,target:data.target,quantity:data.quantity,launched_at:data.launchedAt,arrives_at:data.arrivesAt,returns_at:data.returnsAt,report:null,returned_at:null},...(old.playerScoutMissions||[])]}));
        setMarchSuccess(t("Rover Scouts dispatched. Reconnaissance arrives in 60 seconds.","Разузнавачите са изпратени. Докладът ще е готов след 60 секунди."));
        window.dispatchEvent(new Event("game-progress-updated"));
      }else if(isSupport){
        const latest=await fetch(base+"/alien-campaign/"+sessionStorage.getItem("userId"),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
        if(latest.ok)setCampaign(await latest.json());
        setMarchSuccess(t("Reinforcements dispatched to your ally.","Подкрепленията са изпратени към съюзника.")+" "+t("Arrival in","Пристигат след")+" "+formatDuration(Number(data.arrivesAt)-Date.now())+".");
        window.dispatchEvent(new Event("game-progress-updated"));
      }else if(isGathering){
        setMapMines(data.mines||[]);
        setMyMineCount(Number(data.activeMineCount)||0);
        setMineCapacity(Number(data.gatheringCapacity)||mineCapacity);
        window.dispatchEvent(new Event("game-progress-updated"));
        const resource={gold:t("Gold","злато"),iron:t("Iron","желязо"),water:t("Water","вода"),solar:t("Solar","слънчева енергия")}[marchDraft.target.resource];
        setMarchSuccess(t("Gathering team sent. Mine output:","Походът за добив е изпратен. Добив на мината:")+" "+Number(data.rate).toLocaleString(locale)+" "+resource+" / "+t("hour","час"));
      }else if(isStationDefense){
        const latest=await fetch(base+"/alien-campaign/"+sessionStorage.getItem("userId"),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"});
        if(latest.ok)setCampaign(await latest.json());
        setMarchSuccess("Army is heading to defend the alliance station.");
      }else if(isMothershipAttack){
        mothershipClockOffset.current=data.launchedAt-Date.now();
        setClock(Date.now());
        setCampaign(old=>({...old,mothershipEvent:{...old.mothershipEvent,attacksRemaining:data.attacksRemaining,myAttacks:(old.mothershipEvent?.myAttacks||0)+1,attacks:[...(old.mothershipEvent?.attacks||[]),{id:data.attackId,user_id:sessionStorage.getItem("userId"),username:sessionStorage.getItem("username"),origin_x:data.origin.x,origin_y:data.origin.y,launched_at:data.launchedAt,arrives_at:data.arrivesAt,resolved_at:null,damage:0,xp:0}]}}));
        setMarchSuccess(t("Cyber Knight is heading to the Alien Command Ship. Your full army returns after the battle in 30 seconds and can be sent again.","Cyber Knight лети към командния кораб на извънземните. Цялата ти армия ще се върне след битката след 30 секунди и ще можеш да я изпратиш отново."));
      }else if(isAlienAttack){
        const [latestCampaign,latestProgress]=await Promise.all([
          fetch(base+"/alien-campaign/"+sessionStorage.getItem("userId"),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"}),
          fetch(base+"/get-progress/"+sessionStorage.getItem("userId"),{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"})
        ]);
        if(latestCampaign.ok)setCampaign(await latestCampaign.json());
        if(latestProgress.ok){const progress=await latestProgress.json();setAvailableArmy(progress.gameProgress?.army||{});}
        setMarchUnits({});
        window.dispatchEvent(new Event("game-progress-updated"));
        setMarchSuccess(t("Alien Base battle completed instantly. Surviving troops and Cyber Knight are ready for the next mission.","Битката с извънземната база приключи мигновено. Оцелелите войници и Cyber Knight са готови за следващата мисия."));
      }else{
        setCampaign(old=>({...old,playerMissions:[{
          id:data.missionId,attacker_name:marchDraft.origin.username,defender_name:marchDraft.target.username,
          arrives_at:data.arrivesAt,launched_at:data.launchedAt,target:data.target,origin:data.origin,units:selected,formation,incoming:false
        },...(old.playerMissions||[]).filter(m=>m.id!==data.missionId)]}));
        setMarchSuccess("Attack sent successfully. Track the march and its return in CAMPAIGNS.");
      }
      setSelectedTarget(null);
      setMarchDraft(null);
      setPreviewOpen(false);
    }catch(e){setMarchNotice(e.message);}finally{setMarchLoading(false);}
  };
  const recallMineArmy=async mine=>{
    setMineRecallId(Number(mine.id));setMineNotice("");
    try{
      const base=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
      const response=await fetch(base+"/map/gathering/recall",{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({userId:Number(sessionStorage.getItem("userId")),mineId:Number(mine.id)})
      });
      const data=await response.json();
      if(!response.ok)throw Error(data.message||"Could not recall the gathering army.");
      setMapMines(data.mines||[]);setMyMineCount(Number(data.activeMineCount)||0);setMineCapacity(Number(data.gatheringCapacity)||mineCapacity);
      setSelectedTarget(target=>target?.type==="mine"&&Number(target.id)===Number(mine.id)?{...target,...(data.mines||[]).find(item=>Number(item.id)===Number(mine.id))}:target);
      window.dispatchEvent(new Event("game-progress-updated"));
      setMineNotice(data.completed?t("Mine depleted. Your army and resources were returned automatically.","Мината се изчерпа. Армията и ресурсите бяха върнати автоматично."):t("Army recalled from the mine and returned to your base.","Армията е отзована от мината и върната в базата ти."));
    }catch(error){setMineNotice(error.message);}
    finally{setMineRecallId(null);}
  };
  const stationRequest=async(path,payload,successMessage)=>{
    setStationBusy(true);setStationNotice("");
    try{
      const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
      const headers={"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")};
      const response=await fetch(api+path,{method:"POST",headers,body:JSON.stringify({userId:Number(sessionStorage.getItem("userId")),...payload})});
      const result=await response.json();if(!response.ok)throw Error(result.message||"Station action failed.");
      const latest=await fetch(api+"/alien-campaign/"+sessionStorage.getItem("userId"),{headers:{Authorization:headers.Authorization},cache:"no-store"});
      if(latest.ok)setCampaign(await latest.json());
      setStationNotice(successMessage);
    }catch(error){setStationNotice(error.message);}finally{setStationBusy(false);}
  };
  const sendInterbaseTrade=async()=>{
    setMarchLoading(true);setMarchNotice("");
    try{
      const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
      const response=await fetch(api+"/player-campaign/trade",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},body:JSON.stringify({
        userId:sessionStorage.getItem("userId"),resources:tradeAmounts,target:{username:marchDraft.target.username,x:marchDraft.target.x,y:marchDraft.target.y}
      })});
      const data=await response.json();
      if(!response.ok)throw Error(data.message||"Trade failed.");
      setAvailableResources(data.remaining||{});setTradeAmounts({Gold:0,Iron:0,Water:0,Solar:0});
      setMarchNotice(t("Trade completed. ","Търговията приключи. ")+Object.entries(data.resources).filter(([,amount])=>amount>0).map(([resource,amount])=>`${amount.toLocaleString(locale)} ${localLabel(resource)}`).join(" · ")+" sent to "+data.target.username+".");
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch(error){setMarchNotice(error.message);}
    finally{setMarchLoading(false);}
  };
  const selectedTroops=Object.values(marchUnits).reduce((total,count)=>total+Number(count||0),0);
  const selectedPopulation=armyPopulation(marchUnits);
  const availableTroopCount=units.reduce((total,unit)=>total+Number(availableArmy[unit]||0),0);
  const setMarchUnitWithinLimit=(unit,requested)=>{
    setMarchUnits(old=>{
      const cost=unitPopulation(unit);
      const others=Object.entries(old).reduce((sum,[name,count])=>name===unit?sum:sum+Number(count||0)*unitPopulation(name),0);
      const maxByPopulation=Math.max(0,Math.floor((marchLimit-others)/cost));
      const amount=Math.max(0,Math.min(Number(availableArmy[unit]||0),maxByPopulation,Math.floor(Number(requested)||0)));
      return {...old,[unit]:amount};
    });
  };
  const addAllAvailableTroops=()=>setMarchUnits(selectArmyWithinPopulation(availableArmy,marchLimit));
  const selectedCargoCapacity=Object.entries(marchUnits).reduce((total,[unit,count])=>total+Number(count||0)*Number(unitEconomy.cargoCapacity?.[unit]||0),0);
  const previewRows=normalizeFormation(formationRows);
  const formationSettings=campaign.formations || {};
  const attackPresets=formationSettings.attackPresets || formationSettings.presets || {};
  const attackNames=formationSettings.attackNames || formationSettings.names || {};
  const defensePresets=formationSettings.defensePresets || {};
  const defenseNames=formationSettings.defenseNames || {};
  const saveFormation=async payload=>{
    setFormationBusy(true);
    setFormationMessage("");
    try{
      const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
      const response=await fetch(api+"/alien-campaign/formations",{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({userId:sessionStorage.getItem("userId"),...payload})
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.message || "Unable to save formation.");
      setCampaign(old=>({...old,formations:result}));
      if(payload.slot && payload.name) setPresetName(payload.name);
      setFormationMessage("Formation settings saved.");
    }catch(error){setFormationMessage(error.message);}
    finally{setFormationBusy(false);}
  };

  const goToCoordinates = () => {
    const x = Number(document.getElementById("xCoord").value);
    const y = Number(document.getElementById("yCoord").value);

    if (Number.isInteger(x) && Number.isInteger(y) && x >= 1 && x <= 100 && y >= 1 && y <= 100) {
      centerMapOn(x, y);
    } else {
      setMapError(t("Enter whole coordinates between 1 and 100.","Въведи цели координати между 1 и 100."));
    }
  };

  // Inactive bases are already classified by the server using the 7-day activity threshold.
  const playerMatches=castles.filter(base=>{
    if(inactiveOnly) return Boolean(base.abandoned);
    const query=playerSearch.trim().toLocaleLowerCase();
    return query.length>=3 && String(base.username||"").toLocaleLowerCase().includes(query);
  }).sort((a,b)=>String(a.username||"").localeCompare(String(b.username||"")));
  const selectSearchedPlayer=base=>{
    centerMapOn(Number(base.x),Number(base.y));
    setSelectedTarget({type:"castle",...base});
    setMarchDraft(null);
    if(!inactiveOnly) setPlayerSearch(base.username);
    setMapError("");
  };
  const searchByUsername=()=>{
    if(playerSearch.trim().length<3){setMapError(t("Enter at least 3 letters of a player name.","Въведи поне 3 букви от името на играч."));return;}
    if(playerMatches.length===1){selectSearchedPlayer(playerMatches[0]);return;}
    if(!playerMatches.length)setMapError(t("No matching players found.","Няма намерени играчи."));
  };
  const attackRoutes=[...(campaign.missions||[]),...(campaign.playerMissions||[]).map(m=>({...m,playerBattle:true}))]
    .filter(m=>m.target&&m.origin&&!m.returned_at).map(m=>({
      id:(m.playerBattle?"player-attack-":"attack-")+m.id,color:"#ff5252",from:m.result?(m.result.recalled?{x:Number(m.origin.x)+(Number(m.target.x)-Number(m.origin.x))*Math.max(0,Math.min(1,(m.resolved_at-m.launched_at)/Math.max(1,m.arrives_at-m.launched_at))),y:Number(m.origin.y)+(Number(m.target.y)-Number(m.origin.y))*Math.max(0,Math.min(1,(m.resolved_at-m.launched_at)/Math.max(1,m.arrives_at-m.launched_at)))}:m.target):m.origin,to:m.result?m.origin:m.target,
      start:m.result?m.resolved_at:m.launched_at,end:m.result?m.returns_at:m.arrives_at,
    }));
  const allianceAttacks=[
    ...incomingPlayerBattles.map(attack=>({...attack,faction:"pvp"})),
    ...orangeEmpireAttacks.map(attack=>({...attack,faction:"orange"})),
  ].filter(attack=>attack.arrives_at>clock);
  const allianceAttackRoutes=allianceAttacks.filter(attack=>attack.faction==="orange"||
    !(campaign.playerMissions||[]).some(mission=>mission.id===attack.id)).map(attack=>({
    id:attack.faction+"-incoming-"+attack.id,color:"#ff5252",
    from:{x:attack.origin_x,y:attack.origin_y},to:{x:attack.x,y:attack.y},
    start:attack.launched_at,end:attack.arrives_at,
  }));
  const supportRoutes=(campaign.supportRoutes||[]).flatMap(m=>{
    const sender=castles.find(base=>base.username===m.sender);
    const recipient=castles.find(base=>base.username===m.recipient);
    if(!sender||!recipient)return [];
    const duration=m.arrives_at-m.launched_at;
    const recallStart=m.recall_at-duration;
    if(m.recall_at){
      const fraction=Math.max(0,Math.min(1,(recallStart-m.launched_at)/duration));
      return [{id:"support-"+m.id,color:"#54b8ff",from:{x:sender.x+(recipient.x-sender.x)*fraction,y:sender.y+(recipient.y-sender.y)*fraction},
        to:sender,start:recallStart,end:m.recall_at}];
    }
    return [{id:"support-"+m.id,color:"#54b8ff",from:sender,to:recipient,start:m.launched_at,end:m.arrives_at}];
  });
  const scoutRoutes=[...(campaign.scoutMissions||[]),...(campaign.playerScoutMissions||[])].filter(m=>!m.returned_at).map(m=>({
    id:"scout-"+m.id,color:"#f7d34e",from:clock<m.arrives_at?m.origin:m.target,to:clock<m.arrives_at?m.target:m.origin,
    start:clock<m.arrives_at?m.launched_at:m.arrives_at,end:clock<m.arrives_at?m.arrives_at:m.returns_at,
  }));
  const invasionRoutes=(campaign.invasionRoutes||[]).map(m=>({
    id:"invasion-"+m.id,color:"#ff6b5e",level:m.level,targetName:m.targetName,from:{x:m.originX,y:m.originY},to:{x:m.targetX,y:m.targetY},start:m.launchedAt,end:m.arrivesAt
  }));
  const gatheringRoutes=mapMines.filter(m=>m.claimed_by&&Number(m.arrives_at)>clock).map(m=>({
    id:"gather-"+m.id,color:"#ffd166",from:{x:m.origin_x,y:m.origin_y},to:{x:m.x,y:m.y},start:m.launched_at,end:m.arrives_at
  }));
  if(allianceMarch?.arrives_at>clock)gatheringRoutes.push({
    id:"alliance-mine-"+allianceMarch.id,color:"#77efcd",
    from:{x:allianceMarch.origin_x,y:allianceMarch.origin_y},to:{x:allianceMarch.x,y:allianceMarch.y},
    start:allianceMarch.launched_at,end:allianceMarch.arrives_at,
  });
  const mothership = campaign.mothershipEvent;
  const mothershipClock=clock+mothershipClockOffset.current;
  const mothershipRoutes = (mothership?.attacks || [])
    .filter(attack => attack.resolved_at == null && attack.arrives_at > mothershipClock)
    .map(attack => ({
      id: "mothership-" + attack.id,
      userId: attack.user_id,
      color: "#ff5f44",
      from: {x: attack.origin_x, y: attack.origin_y},
      to: mothership.coordinates,
      start: attack.launched_at,
      end: attack.arrives_at,
      clock: mothershipClock,
    }));
  const routes=[...attackRoutes,...allianceAttackRoutes,...mothershipRoutes,...invasionRoutes,...supportRoutes,...scoutRoutes,...gatheringRoutes].filter(route=>route.end>(route.clock??clock));
  const myMothershipMarches = mothershipRoutes.filter(route =>
    String(route.userId) === sessionStorage.getItem("userId"));
  const screenPoint=point=>({x:(point.x-.5)*tileSize+offset.x,y:(point.y-.5)*tileSize+offset.y});

  return (
    <div
      style={{
        height: "100vh",
        backgroundColor: "#2d2d2d",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <canvas
        ref={canvasRef}
        width={viewport.width}
        height={viewport.height}
        style={{
          display: "block",
          cursor: dragRef.current ? "grabbing" : "grab",
          width:"100%",height:"100%",touchAction:"none",
          backgroundColor: "#6d3429",
        }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={handleMapClick}
        onMouseMove={handleMouseMove}
        title={hoveredTitle}
      />

      {!!routes.length && <svg aria-hidden="true" width="100%" height="100%" viewBox={`0 0 ${viewport.width} ${viewport.height}`}
        preserveAspectRatio="none" style={{position:"absolute",inset:0,pointerEvents:"none"}}>
        {routes.map(route=>{
          const from=screenPoint(route.from),to=screenPoint(route.to);
          const progress=Math.max(0,Math.min(1,((route.clock??clock)-route.start)/Math.max(1,route.end-route.start)));
          const x=from.x+(to.x-from.x)*progress,y=from.y+(to.y-from.y)*progress;
          return <g key={route.id}>
            {route.id.startsWith("invasion-")&&<title>{t("Alien Base Lv","Извънземна база ниво")} {route.level} → {route.targetName}</title>}
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={route.color} strokeWidth="3" strokeDasharray={route.id.startsWith("scout-")?"7 5":undefined}/>
            <circle cx={x} cy={y} r="6" fill={route.color} stroke="white" strokeWidth="2"/>
          </g>;
        })}
      </svg>}

      <div
        style={{
          position: "absolute",
          top: 20,
          left: 20,
          maxWidth: "calc(100% - 40px)",
          boxSizing: "border-box",
          maxHeight: "75%",
          overflowY: "auto",
          backgroundColor: "rgba(0,0,0,0.7)",
          padding: 12,
          borderRadius: 8,
          color: "white",
          zIndex: 10,
        }}
      >
        <div style={{display:"flex",justifyContent:"space-between",gap:8,marginBottom:mapMenuOpen?8:0}}>
          <button type="button" aria-label={mapMenuOpen?localLabel("Hide map menu"):localLabel("Show map menu")} aria-expanded={mapMenuOpen}
            aria-controls="map-menu-controls" onClick={()=>setMapMenuOpen(open=>!open)} style={{minWidth:44,minHeight:44}}>
            {mapMenuOpen ? "▲" : "▼"}
          </button>
      <button
        onClick={() => navigate("/game")}
        style={{
          padding: "10px 14px",
          backgroundColor: "#444",
          color: "white",
          fontWeight: "bold",
          border: "none",
          borderRadius: "5px",
          cursor: "pointer",
        }}
      >
        {t("GO BACK","НАЗАД")}
      </button>
        </div>
        <div id="map-menu-controls" hidden={!mapMenuOpen}>
        <div>{t("Alien campaign: defeated level","Извънземна кампания: победено ниво")} {campaign.highestDefeated}{t("/20 · Next: level","/20 · Следващо ниво")} {campaign.nextLevel} {t("· Attacks left:","· Оставащи атаки:")} {campaign.remaining??"—"}{t("/20 · Cyber Knight Lv","/20 · Cyber Knight ниво")} {campaign.knightLevel||1}</div>
        <div style={{fontSize:12}}>{t("Instant Alien Base battles · Daily reset: 00:00 UTC","Мигновени битки с извънземните · Нулиране в 00:00 UTC")}</div>
        <div style={{margin:"8px 0",display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
          <span>{t("Object zoom","Мащаб на обектите")}: {Math.round(zoom*100)}%</span>
          <button type="button" onClick={()=>setZoom(z=>Math.max(.15,Math.round((z-.15)*100)/100))}>−</button>
          <button type="button" onClick={()=>setZoom(z=>Math.min(1,Math.round((z+.15)*100)/100))}>+</button>
          <button type="button" onClick={()=>setZoom(1)}>100%</button>
        </div>
        {allianceMine?.canPlace&&<button type="button" aria-pressed={selectPlacementTile} onClick={()=>setSelectPlacementTile(active=>!active)}>
          {t("Select exact tile for alliance mine","Избери точен сектор за алиансна мина")}
        </button>}
        <button type="button" onClick={goToMyBase}>{t("My base","Моята база")}</button>
        {orangeEmpireBases.length > 0 && <details>
          <summary>{t("The Orange Empire", "Orange Empire")}</summary>
          {orangeEmpireBases.map(base => <button type="button" key={base.id} onClick={() => {
            centerMapOn(base.x, base.y);
            setMarchDraft(null);
            setSelectedTarget({...base, type: "orangeEmpire"});
          }}>
            {base.emperor ? t("Emperor", "Император") : t("Commander", "Командир") + " " + base.id}
            {" · "}{base.x}:{base.y}
          </button>)}
          {orangeEmpireReports.length > 0 && <h3>{t("Battle results","Резултати от битки")}</h3>}
          {orangeEmpireReports.map(({id,result,arrives_at}) => <div key={id}>
            {new Date(arrives_at).toLocaleString(locale)} · {result.cancelled ? t("Attack cancelled","Нападението е отменено")
              : result.victory ? t("Orange Empire victory","Победа за Orange Empire") : t("Attack repelled","Нападението е отблъснато")}
            <DesertionReport report={result.report} />
          </div>)}
        </details>}
        {allianceAttacks.length>0&&<section aria-label={t("Incoming attacks","Входящи нападения")} style={{border:"1px solid #ff6969",padding:9,color:"#ff9e9e",marginBlock:8}}>
          <strong>{t("Incoming attacks","Входящи нападения")}</strong>
          {allianceAttacks.map(attack=>{
            const ally=castles.find(base=>Number(base.user_id)===attack.player_id);
            const attacker=attack.faction==="orange"?(attack.commander_id===10?t("Emperor","Император"):t("Orange Empire commander","Командир на Orange Empire")+" "+attack.commander_id):attack.attacker;
            return <div key={attack.faction+attack.id} style={{display:"flex",gap:7,flexWrap:"wrap"}}>
              <button type="button" onClick={()=>centerMapOn(attack.x,attack.y)}>
                {attacker} → {attack.username} · {attack.x}:{attack.y} · {new Date(attack.arrives_at).toLocaleTimeString(locale)}
              </button>
              {ownBase&&ally&&ally.username!==ownUsername&&attack.attacker!==ownUsername&&!attack.station_id&&!attack.joined&&attack.support_count<3&&
                <button type="button" onClick={()=>{
                  const target={...ally,type:"castle",...(attack.faction==="orange"?{orangeEmpireAttackId:attack.id}:{playerAttackId:attack.id})};
                  setSelectedTarget(target);
                  openMarch("Support",target,ownBase);
                }}>{t("Reinforce","Изпрати подкрепление")}</button>}
            </div>;
          })}
        </section>}
        {mapError && <div role="alert">{localLabel(mapError)}</div>}
        <div>{t("Coordinates:","Координати:")} {cursorCoord ? `${cursorCoord.x}:${cursorCoord.y}` : localLabel("Move cursor over map")}</div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
          <input type="text" autoFocus={questPlayers} value={playerSearch} onChange={e=>{setPlayerSearch(e.target.value);setMapError("");}} placeholder={t("Player name (at least 3 letters)","Име на играч (поне 3 букви)")} aria-label={t("Search players","Търси играчи")} />
          <button type="button" onClick={searchByUsername}>{t("Search","Търси")}</button>
        </div>
        <label style={{display:"flex",alignItems:"center",gap:6,marginTop:5}}>
          <input type="checkbox" checked={inactiveOnly} onChange={event=>{setInactiveOnly(event.target.checked);setPlayerSearch("");setMapError("");}} />
          {t("Inactive players (offline 7+ days)","Неактивни играчи (офлайн над 7 дни)")}
        </label>
        {(inactiveOnly||playerSearch.trim().length>=3)&&<div style={{marginTop:5,maxHeight:170,overflowY:"auto",display:"flex",flexDirection:"column",gap:3}}>
          {playerMatches.length?playerMatches.map(base=><button type="button" key={base.username+":"+base.x+":"+base.y} onClick={()=>selectSearchedPlayer(base)} style={{textAlign:"left"}}>{base.username} · {base.x}:{base.y}{!inactiveOnly&&base.abandoned?" · "+t("Inactive","Неактивен"):""}</button>):<span>{t("No matching players found.","Няма намерени играчи.")}</span>}
        </div>}
        <div style={{marginTop:6}}>
          <input type="number" id="xCoord" placeholder="X (1–100)" style={{width:90}} />
          <input type="number" id="yCoord" placeholder="Y (1–100)" style={{width:90}} />
          <button onClick={goToCoordinates}>{t("Go to Coordinates","Към координатите")}</button>
        </div>
        <div style={{marginTop:6}}>
          <label>{t("Alien Base level","Ниво на извънземна база")}{" "}
            <select value={alienSearchLevel} onChange={event=>setAlienSearchLevel(event.target.value)}>
              <option value="">{t("Select level","Избери ниво")}</option>
              {Array.from({length:20},(_,index)=>index+1).map(level=><option key={level} value={level}>{level}</option>)}
            </select>
          </label>
          {alienSearchLevel && <div>
            {alienBases.filter(base=>base.level===Number(alienSearchLevel)).map(({x,y})=>(
              <button key={`${x}:${y}`} onClick={()=>centerMapOn(x,y)} aria-label={t(`Go to Alien Base level ${alienSearchLevel} at ${x}:${y}`,`Към извънземна база ниво ${alienSearchLevel} на ${x}:${y}`)}>
                {x}:{y}
              </button>
            ))}
          </div>}
          <div style={{marginTop:8}}>
            <label>{t("Find resource mines","Търси мини")}{" "}
              <select value={mineSearchResource} onChange={e=>setMineSearchResource(e.target.value)}>
                <option value="">{t("Select resource","Избери ресурс")}</option>
                <option value="gold">{t("Gold","Злато")}</option>
                <option value="iron">{t("Iron","Желязо")}</option>
                <option value="water">{t("Water","Вода")}</option>
                <option value="solar">{t("Solar","Слънчева енергия")}</option>
              </select>
            </label>{" "}
            {allianceMine?.isMember&&<button type="button" disabled={!allianceMine.active||marchLoading} onClick={openOwnAllianceMine}>
              {allianceMine.active?.status==="construction"
                ? t("Help build","Помогни за изграждането")
                : t("Gather from alliance mine","Събирай от алиансна мина")}
            </button>}
            {allianceMine?.isMember&&!allianceMine.active&&<p>{t("Your alliance has no active mine.","Алиансът ти няма активна мина.")}</p>}
            {mineSearchResource&&<div style={{display:"flex",gap:5,flexWrap:"wrap",maxHeight:140,overflowY:"auto",marginTop:6}}>
              {mineData.filter(m=>String(m.resource).toLowerCase()===mineSearchResource).map(m=><button type="button" key={m.id||m.x+":"+m.y} onClick={()=>{centerMapOn(Number(m.x),Number(m.y));setSelectedTarget({type:"mine",...m});setMarchDraft(null);}}>{m.x}:{m.y}</button>)}
              {!mineData.some(m=>String(m.resource).toLowerCase()===mineSearchResource)&&<p>{t("No mines found","Няма намерени мини")}</p>}
            </div>}
          </div>
        </div>
        </div>
      </div>
      {(selectedTarget || marchDraft) && <div style={{position:"absolute",inset:0,zIndex:25,background:"rgba(3,8,19,.72)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
        <div style={{background:"linear-gradient(135deg,#182c40,#0c1424)",border:"1px solid #5d8ca7",boxShadow:"0 16px 60px #000",borderRadius:12,color:"#f0f7ff",width:"min(920px,96vw)",maxHeight:"86vh",overflowY:"auto",padding:22}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
            <h2 style={{margin:0,color:"#9cdbff"}}>{marchDraft?localLabel("MARCH CONTROL"):localLabel("TARGET COMMAND")}</h2>
            <button onClick={()=>{setSelectedTarget(null);setMarchDraft(null);setMarchNotice("");}}>{t("✕ Close","✕ Затвори")}</button>
          </div>
          {selectedTarget?.type==="station"&&<section style={{padding:14,margin:"12px 0",background:"linear-gradient(135deg,#163a40,#0d202b)",border:"1px solid #4bd4ba",borderRadius:10}}>
            {(()=>{
              const status=campaign.stations||{};
              const station=status.stations?.find(item=>item.id===selectedTarget.stationId);
              if(station?.locked)return <>
                <h3 style={{color:"#83ffe0",marginTop:0}}>🛰️ {t("Alliance Space Station","Съюзна космическа база")} {selectedTarget.stationId}</h3>
                {status.canUnlock&&<button type="button" disabled={stationBusy} onClick={()=>stationRequest("/alien-stations/unlock",{stationId:selectedTarget.stationId},"")}>{t("Unlock Base","Отключи базата")}</button>}
              </>;
              const owner=station?.allianceName;
              const countdown=Math.max(0,Math.ceil((Number(station?.protectionUntil||0)-clock)/1000));
              const h=Math.floor(countdown/3600),mm=Math.floor((countdown%3600)/60),ss=countdown%60;
              const wallRemaining=Math.max(0,Math.ceil((Number(station?.plasmaWallCompletesAt||0)-clock)/1000));
              const spaceportRemaining=Math.max(0,Math.ceil((Number(station?.spaceportCompletesAt||0)-clock)/1000));
              const formatDuration=seconds=>Math.floor(seconds/86400)+"d "+Math.floor((seconds%86400)/3600)+"h "+String(Math.floor((seconds%3600)/60)).padStart(2,"0")+"m";
              const defense=status.myDefense;
              const isOwner=!!station?.allianceId&&station.allianceId===status.allianceId;
              const structureLabel=(value)=>value==="built"?t("Complete","Завършено"):value==="building"?t("Under construction","В строеж"):t("Not built","Не е построено");
              return <>
                <h3 style={{color:"#83ffe0",marginTop:0}}>🛰️ {t("Alliance Space Station","Съюзна космическа база")} {selectedTarget.stationId}</h3>
                {owner&&<div style={{padding:10,background:"#10222c",borderRadius:8,marginTop:10}}>
                  <h4 style={{margin:"4px 0"}}>{t("Station protection","Протекция на базата")}: {station?.protected&&countdown>0?t("Plasma shield active","Плазменият щит е активен"):t("Protection ended","Протекцията изтече")}{station?.protected&&countdown>0&&<span> · {h}h {String(mm).padStart(2,"0")}m {String(ss).padStart(2,"0")}s</span>}</h4>
                  {station?.protected&&<p>{t("Attacks and espionage against this station are blocked during the 24-hour shield.","Атаките и шпионажът срещу станцията са блокирани през 24-часовия щит.")}</p>}
                  <p>🧱 {t("Plasma Wall","Плазмена стена")} · {t("Level","Ниво")} {Number(station?.plasmaWallLevel||0)} / 20 · 💚 100 {t("per level","за ниво")} · 24h {t("per level","за ниво")} · {t("total","общо")} 💚 2,000</p>
                  {station?.plasmaWallStatus==="building"&&<p>{t("Building wall level","Строи се ниво на стената")} {Number(station?.plasmaWallLevel||0)+1} / 20 · {t("Time remaining","Оставащо време")}: {formatDuration(wallRemaining)}</p>}
                  {Number(station?.plasmaWallLevel||0)<20&&station?.plasmaWallStatus!=="building"&&status.allianceRole==="Leader"&&<button type="button" disabled={stationBusy} onClick={()=>stationRequest("/alien-stations/build",{kind:"plasma-wall"},t("Plasma Wall level construction started. It will take 24 hours.","Строежът на следващото ниво на плазмената стена започна. Ще отнеме 24 часа."))}>{t("Build next Plasma Wall level","Построй следващо ниво на плазмената стена")} · {Number(station?.plasmaWallLevel||0)+1}/20 · 💚 100</button>}
                  <p>🚀 {t("Spaceport","Космодрум")}: {station?.spaceportUnlocked?t("Unlocked","Отключен"):t("Locked until Plasma Wall level 20","Заключен до ниво 20 на плазмената стена")} · 💚 3,000 + 🔴 100 · 7 {t("days","дни")}</p>
                  {status.earthWinner && <p>{t("Earth chapter winner","Победител в глава Земя")} · {status.earthWinner.allianceName}</p>}
                  {station?.spaceportStatus==="building"&&<><p>{t("Spaceport construction","Строеж на космодрума")} · {t("Time remaining","Оставащо време")}: {formatDuration(spaceportRemaining)}</p><p style={{color:"#ffcf72"}}>{t("The station is exposed during construction. Keep alliance defenders stationed here against alien attacks and rival alliances.","По време на строежа станцията е уязвима. Дръжте гарнизон за защита от извънземни атаки и съперничещи алианси.")}</p></>}
                  {station?.spaceportUnlocked&&station?.spaceportStatus==="not_started"&&status.allianceRole==="Leader"&&<button type="button" disabled={stationBusy} onClick={()=>stationRequest("/alien-stations/build",{kind:"spaceport"},t("Spaceport construction started. It costs 3,000 green and 100 red crystals and will take seven days.","Строежът на космодрума започна. Струва 3 000 зелени и 100 червени кристала и ще отнеме седем дни."))}>{t("Start Spaceport construction","Започни строежа на космодрума")}</button>}
                  <h4>{t("Station defenders","Защитници на станцията")}</h4>
                  {(station?.defenders||[]).length===0?<p>{t("No armies assigned yet.","Все още няма изпратени армии.")}</p>:(station.defenders||[]).map(item=><p key={item.user_id}>{item.username} · {item.status==="travelling"?t("Marching","Походът пътува"):t("Garrison","Гарнизон")} · {Object.entries(item.army||{}).map(([unit,count])=>localLabel(unit)+": "+count).join(", ")}</p>)}
                  {isOwner&&!defense&&<button type="button" disabled={marchLoading} onClick={()=>{const home=castles.find(c=>c.username===ownUsername);if(home)openMarch("Defend",selectedTarget,home);else setStationNotice(t("Your base could not be found.","Базата ти не е намерена."));}}>{t("Send army to defend","Изпрати армия за защита")}</button>}
                  {isOwner&&defense&&<div><p>{t("Your army at this station","Твоята армия в станцията")}: {defense.status==="travelling"?t("on the way","на път"):t("in garrison","в гарнизона")}</p><button type="button" disabled={stationBusy} onClick={()=>stationRequest("/alien-stations/recall",{stationId:selectedTarget.stationId},t("Your army returned to base.","Армията се върна в базата ти."))}>{t("Recall army","Върни армията")}</button></div>}
                </div>}
                {stationNotice&&<p role="status">{localLabel(stationNotice)}</p>}
              </>;
            })()}
          </section>}          {selectedTarget?.type==="mothership"&&campaign.mothershipEvent&&<section style={{padding:12,margin:"10px 0",background:"#3b2632",border:"1px solid #cc684f",borderRadius:8}}>
            <strong>{t("The global event lasts 24 hours. Every player gets 10 attacks with up to 50,000 troops led by Cyber Knight. The full army returns immediately after each battle and can be reused. Each march arrives in 30 seconds. Each 1,000 damage counts as one alien population killed and grants 1 XP. The Alien Command Ship cannot be destroyed.","Глобалното събитие трае 24 часа. Всеки играч има 10 атаки с до 50 000 войници, водени от Cyber Knight. Цялата армия се връща веднага след всяка битка и може да бъде използвана отново. Походът пристига за 30 секунди. На всеки 1 000 щети се отчита една убита извънземна популация и се дава 1 опит. Командният кораб на извънземните не може да бъде унищожен.")}</strong>
            <p>{t("Top 10: 20 extra Cyber Knight missions and equipment with 3 bonuses; rank 1 gets 3 items, rank 2 gets 2.","Първите 10: 20 допълнителни мисии на Cyber Knight и екипировка с 3 бонуса; първият получава 3 предмета, вторият 2.")}</p>
            <div style={{marginTop:8}}>{t("Your attacks left:","Оставащи твои атаки:")} {campaign.mothershipEvent.attacksRemaining} · {t("Cyber Knight prestige:","Престиж на Cyber Knight:")} {campaign.mothershipEvent.prestige} · {t("Ship integrity:","Здравина на кораба:")} {Number(campaign.mothershipEvent.hp).toLocaleString(locale)}</div>
            <h3>{t("Global damage rankings","Глобално класиране по щети")}</h3>
            {(campaign.mothershipEvent.rankings||[]).map((row,index)=><div key={row.user_id}>{index+1}. {row.username} · {Number(row.damage).toLocaleString(locale)} {t("damage","щети")} · {row.attacks} {t("attacks","атаки")}</div>)}
            <details style={{marginTop:8}}><summary>{t("All attacks from all players","Всички атаки на играчите")}</summary>
              <div style={{maxHeight:180,overflowY:"auto"}}>{(campaign.mothershipEvent.attacks||[]).slice().reverse().map(attack=><div key={attack.id}>{attack.username} · {attack.origin_x}:{attack.origin_y} → 50:50 · {attack.resolved_at?Number(attack.damage).toLocaleString(locale)+" "+t("damage","щети")+" · "+Number(attack.xp||0).toLocaleString(locale)+" XP":t("en route","на път")}</div>)}</div>
            </details>
          </section>}
          {selectedTarget?.type === "orangeEmpire" && <section>
            <PlayerAvatar player={{...selectedTarget,npc:true}} size={78} />
            <h3>{t("The Orange Empire", "Orange Empire")}</h3>
            <p>{selectedTarget.emperor ? t("Emperor", "Император") : t("Commander", "Командир") + " " + selectedTarget.id}
              {" · "}{t("Level", "Ниво")} {selectedTarget.level}{" · "}{selectedTarget.x}:{selectedTarget.y}</p>
            <p>{selectedTarget.emperor ? t("Inferno Overlord","Inferno Overlord") : t("Inferno Knight","Inferno Knight")} · {t("Level", "Ниво")} {selectedTarget.knightLevel}</p>
          </section>}
          {selectedTarget?.type !== "orangeEmpire" && <p style={{color:"#c0d2e3"}}>{selectedTarget?.type==="alien"?t("Alien Stronghold · Level ","Извънземна крепост · Ниво ")+selectedTarget.level:selectedTarget?.type==="mothership"?t("Attack the Alien Command Ship · Global Event","Атака срещу командния кораб на извънземните · Глобално събитие"):selectedTarget?.type==="castle"?t("Player Base","База на играч")+" · "+selectedTarget.username:selectedTarget?.type==="mine"?({gold:t("Gold Mine","Златна мина"),iron:t("Iron Mine","Желязна мина"),water:t("Water Mine","Водна мина"),solar:t("Solar Mine","Соларна мина")}[selectedTarget.resource]||t("Resource Mine","Ресурсна мина")):selectedTarget?.type==="allianceMine"?localLabel("Alliance Mine"):localLabel("Open Sector")} {t("· Coordinates","· Координати")} {selectedTarget?.x}:{selectedTarget?.y}</p>}
          {selectedTarget?.type==="field"&&allianceMine?.canPlace&&!marchDraft&&<section>
            <label>{t("Mine resource","Ресурс на мината")}{" "}
              <select value={mineResource} onChange={event=>setMineResource(event.target.value)}>
                {["Gold","Iron","Water","Solar"].map(resource=><option key={resource} value={resource}>{localLabel(resource)}</option>)}
              </select>
            </label>{" "}
            <button type="button" disabled={allianceMineBusy||minePlacementBlocked} onClick={()=>changeAllianceMine("place",selectedTarget)}>{t("Place alliance mine","Постави алиансна мина")}</button>
            {minePlacementBlocked&&<p role="status">{localLabel("Leave at least one empty tile between bases and mines.")}</p>}
          </section>}
          {selectedTarget?.type==="allianceMine"&&<section>
            {!selectedAllianceMine ? <p>{t("This mine is depleted.","Мината е изчерпана.")}</p>
              : !selectedAllianceMine.ally ? <p>{selectedAllianceMine.npc ? t("The Orange Empire alliance mine","Алиансна мина на Orange Empire") : t("This mine belongs to another alliance.","Мината принадлежи на друг алианс.")}</p>
              : <>
                <p>{localLabel(allianceMine?.active?.resource||"")}</p>
                {selectedAllianceMine.status==="construction"
                  ? allianceMine?.active&&<AllianceMineProgress mine={allianceMine.active} goal={allianceMine.constructionGoal} march={allianceMarch}/>
                  : <p>{t("Shared resources remaining","Оставащи общи ресурси")} {allianceMine?.active?.amount?.toLocaleString()} · {t("2,000 per hour per player","2 000 на час за играч")}</p>}
                <p>{t("Armies at the mine are protected from attacks.","Армиите в мината са защитени от атаки.")}</p>
                {!marchDraft&&(!allianceMarch
                  ? <button type="button" disabled={marchLoading} onClick={()=>chooseAction(selectedAllianceMine.status==="construction"?"Construct":"Gather")}>{selectedAllianceMine.status==="construction"?t("Send construction army","Изпрати строителна армия"):t("Send gathering army","Изпрати армия за добив")}</button>
                  : <button type="button" disabled={allianceMineBusy} onClick={()=>changeAllianceMine("withdraw",allianceMarch)}>{t("Withdraw army","Изтегли армията")}</button>)}
              </>}
          </section>}
          {allianceMineNotice&&<p role="status">{localLabel(allianceMineNotice)}</p>}
          {selectedTarget?.type==="mine"&&<section style={{padding:12,margin:"10px 0",background:"#243449",border:"1px solid #6b8ca5",borderRadius:8}}>
            <strong>{t("Available resource","Наличен ресурс")}: {Number(selectedTarget.amount||0).toLocaleString(locale)} · {t("Gathering slots used","Заети места за добив")}: {myMineCount}/{mineCapacity}</strong>
            {(selectedTarget.claimed_by||selectedTarget.npc_claimed)
              ? <p>{t("This mine is already being gathered by","Тази мина вече се добива от")} {selectedTarget.npc_claimed?t("The Orange Empire","Orange Empire"):selectedTarget.owner||t("another player","друг играч")}.</p>
              : <p>{t("Fixed mine stock: 5,000. Base gathering rate: 1,000 per hour. A replacement mine appears at a random free location when this one is depleted.","Фиксиран запас: 5 000. Начална скорост: 1 000 на час. След изчерпване мината се появява на случайно свободно място.")}</p>}
            {Number(selectedTarget.claimed_by)===Number(sessionStorage.getItem("userId"))&&<button type="button" disabled={mineRecallId===Number(selectedTarget.id)} onClick={()=>recallMineArmy(selectedTarget)}>{mineRecallId===Number(selectedTarget.id)?t("Recalling…","Отзоваване…"):t("Recall army from mine","Отзови армията от мината")}</button>}
            {mineNotice&&<p role="status">{localLabel(mineNotice)}</p>}
          </section>}
          {selectedTarget?.type==="alien" && <div style={{padding:12,background:"#243449",border:"1px solid #58758e",borderRadius:8}}>
            <strong>{t("Alien garrison · Level","Извънземен гарнизон · Ниво")} {selectedTarget.level}</strong>
            {campaign.garrisons?.[selectedTarget.level] ? <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:6,marginTop:8}}>
              {Object.entries(campaign.garrisons[selectedTarget.level]).map(([unit,count])=><div key={unit}>{alienUnitLabel(unit,campaign.alienDefenses?.[selectedTarget.level]?.unitNames,language,localLabel)}: <strong>{count.toLocaleString(locale)}</strong></div>)}
              <div style={{gridColumn:"1 / -1",marginTop:6,fontWeight:"bold"}}>{t("Total defenders:","Общо защитници:")} {Object.values(campaign.garrisons[selectedTarget.level]).reduce((sum,n)=>sum+n,0).toLocaleString(locale)}</div>
            </div> : <p>{t("Loading fixed garrison data...","Зареждане на гарнизона…")}</p>}
            {campaign.alienDefenses?.[selectedTarget.level]&&<details>
              <summary>{t("Alien Base defenses","Защита на извънземната база")}</summary>
              <AlienDefenseDetails defense={campaign.alienDefenses[selectedTarget.level]} />
              <BattleKnights knights={{defender:campaign.alienDefenses[selectedTarget.level].knight}} alienUnitNames={campaign.alienDefenses[selectedTarget.level].unitNames} />
            </details>}
          </div>}
          {!marchDraft && !["station","allianceMine","orangeEmpire"].includes(selectedTarget?.type) && <div>
            <p>{t("Choose mission type:","Избери вид мисия:")}</p>
            <div style={{display:"flex",gap:10,flexWrap:"wrap",margin:"18px 0"}}>
              {(selectedTarget?.type==="alien"||selectedTarget?.type==="mothership"?["Attack"]:selectedTarget?.type==="mine"?["Gather"]:["Attack","Support","Espionage","Gather","Trade"]).map(type=>{
                const field=selectedTarget?.type==="field",own=targetIsOwn,alien=selectedTarget?.type==="alien";
                const mothership=selectedTarget?.type==="mothership";
                const shielded=(Number(selectedTarget?.protected_until||selectedTarget?.protectedUntil||0)>Date.now()||Number(selectedTarget?.beginner_protection_remaining_ms||0)>0);
                const blocked=(shielded||levelGapBlocked)&&(type==="Attack"||type==="Espionage");
                const allowed=!blocked&&(type==="Attack"?(alien||mothership||(selectedTarget?.type==="castle"&&!own&&!sameAllianceTarget)): type==="Support"?!field&&!alien&&!own&&canSupport:
                  type==="Espionage"?!field&&!own:
                  type==="Patrol"?field:
                  type==="Gather"?selectedTarget?.type==="mine"&&!selectedTarget?.claimed_by&&!selectedTarget?.npc_claimed:
                  type==="Trade"?!field&&!alien&&!own&&(campaign.tradeModuleLevel||0)>=3:
                  type==="Relocation"?field:false);
                return <button key={type} disabled={!allowed} onClick={()=>chooseAction(type)}
                  style={{padding:"12px 18px",background:allowed?(type==="Attack"?"#9e4437":"#205c78"):"#253441",color:allowed?"white":"#788796",border:"1px solid #50718b",borderRadius:7,cursor:allowed?"pointer":"not-allowed"}}>
                  {type==="Attack"?"⚔ ":type==="Espionage"?"◈ ":type==="Support"?"🛡 ":""}{localLabel(type)}
                </button>;
              })}
            </div>
            {selectedTarget?.type==="castle"&&!targetIsOwn&&(Number(selectedTarget?.protected_until||selectedTarget?.protectedUntil||0)>Date.now()||Number(selectedTarget?.beginner_protection_remaining_ms||0)>0)&&<p role="status" style={{color:"#c4f4ff",background:"rgba(41,117,145,.35)",padding:10,borderRadius:7}}>{t("This player has active protection (beginner protection or Plasma Shield). Attacks are blocked until it expires.","Този играч има активна защита (начална или плазмен щит). Атаките са блокирани до изтичането ѝ.")}</p>}
            {selectedTarget?.type==="castle"&&!!selectedTarget.abandoned&&<p role="status" style={{color:"#d1d1d1"}}>{t("Abandoned base — inactive for 7+ days. The PvP level difference limit does not apply.","Необитаема база — неактивна от поне 7 дни. Ограничението за разлика в нивата не важи.")}</p>}
            {levelGapBlocked&&<p role="status">{t("Attacks and espionage require a level difference of less than 6.","Атаката и шпионажът изискват разлика по-малка от 6 нива.")}</p>}
            {targetIsOwn && <p>{t("This is your own base. Choose another destination.","Това е твоята база. Избери друга цел.")}</p>}
            {sameAllianceTarget&&<p role="status">{t("You cannot attack a member of your alliance.","Не можеш да атакуваш член на своя алианс.")}</p>}
            {selectedTarget?.type==="castle"&&!targetIsOwn&&(campaign.tradeModuleLevel||0)<3 ? <p style={{fontSize:12,color:"#ffdc9c"}}>{t("Inter-base trade unlocks when your Cargo Depot reaches level 3.","Междубазовата търговия се отключва, когато Товарното депо достигне ниво 3.")}</p> : selectedTarget?.type==="alien" || selectedTarget?.type==="mothership" || (selectedTarget?.type==="castle"&&!targetIsOwn) ? <p style={{fontSize:12,color:"#b2c8d8"}}>{t("Select Attack to launch a combat mission.","Избери „Атака“, за да започнеш бойна мисия.")}</p> : <p style={{fontSize:12,color:"#b2c8d8"}}>{t("Unavailable mission types require their own gameplay systems. Select an available type to continue to troop selection from your only base.","Наличните мисии позволяват избор на войски от базата ти.")}</p>}
          </div>}
          {marchLoading && <p>{t("Loading your army...","Зареждане на армията…")}</p>}
          {marchDraft && <div>
            <h3>{localLabel(marchDraft.type)}: {marchDraft.origin.username} ({marchDraft.origin.x}:{marchDraft.origin.y}) → ({marchDraft.target.x}:{marchDraft.target.y})</h3>
            {marchDraft.type==="Trade" ? <div>
              <p>{t("Direct transfers have been replaced by the marketplace. Publish an offer from your base; the other player must accept it before resources move.","Директното изпращане е заменено с пазар. Публикувай оферта от базата си; другият играч трябва да я приеме, преди ресурсите да се преместят.")}</p>
              <button type="button" onClick={()=>navigate("/game?market=1")}>{t("Open marketplace","Отвори пазара")}</button>
              <button type="button" onClick={()=>setMarchDraft(null)}>{t("← Back to mission types","← Към видовете мисии")}</button>
            </div> : <>
            {marchDraft.type === "Attack" && (marchDraft.target.type === "alien"||marchDraft.target.type==="mothership"||marchDraft.target.type==="castle") && <>
            <p>{t("Cyber Knight leads this attack · Level","Cyber Knight води похода · Ниво")} {campaign.knightLevel || 1} {marchDraft.target.type==="castle"?t("(optional for PvP)","(по избор за PvP)"):t("(required)","(задължителен)")}</p>
            <button type="button" disabled={marchLoading || campaign.knightBusy} aria-pressed={knightAdded} onClick={()=>setKnightAdded(added=>!added)}>
              {knightAdded ? localLabel("Remove Cyber Knight") : localLabel("Add Cyber Knight")}
            </button>
            {campaign.knightBusy && <p>{t("Cyber Knight is on a mission and must return before launching another attack.","Cyber Knight трябва да се върне от текущата си мисия преди нова атака.")}</p>}
            </>}
            {marchDraft.type==="Espionage" ? <div style={{margin:"14px 0",padding:14,border:"1px solid #50718b",borderRadius:8}}>
              <h4>🔎 {t("Rover Scout — Espionage","Разузнавателен роувър — Шпионаж")}</h4>
              <p>{t("Available scouts","Налични разузнавачи")}: {Number(availableArmy["Rover Scout"]||0).toLocaleString(locale)}</p>
              <label>{t("Send scouts","Изпрати разузнавачи")}: <input type="number" min="1" max={Math.min(50000,Number(availableArmy["Rover Scout"]||0))} value={marchUnits["Rover Scout"]||0} onChange={e=>setMarchUnits({"Rover Scout":Math.max(0,Math.min(50000,Number(e.target.value)||0))})} /></label>
              <p>{t("Travel: 60 seconds to target, 60 seconds back. No battle or loot.","Пътуване: 60 секунди до целта и 60 обратно. Без битка и плячка.")}</p>
              <button disabled={marchLoading||!Number(marchUnits["Rover Scout"])||Number(marchUnits["Rover Scout"])>Number(availableArmy["Rover Scout"]||0)} onClick={prepareMarch}>{t("Send reconnaissance","Изпрати шпионаж")}</button>
              <button onClick={()=>setMarchDraft(null)}>{t("← Back to mission types","← Към видовете мисии")}</button>
            </div> : <>
            <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",margin:"10px 0"}}><p style={{margin:0}}>{marchDraft.target.type==="mothership"?t("Maximum force selected ·","Избрана е максималната армия ·"):t("Select troops from your base army ·","Избери войски от базата ·")} {selectedPopulation.toLocaleString(locale)} / {marchLimit.toLocaleString(locale)} {t("population","популация")} ({selectedTroops.toLocaleString(locale)} {t("troops","войници")})</p><button type="button" disabled={!availableTroopCount} title={t("Only troops currently available at your base can be selected. Wounded troops must first recover in the Hospital.","Могат да се изберат само наличните войници в базата. Ранените трябва първо да се възстановят в болницата.")} onClick={addAllAvailableTroops}>{availableTroopCount<=marchLimit?t("Add All Available","Добави всички налични"):t("Add up to 50,000","Добави до 50 000")}</button></div>{availableTroopCount>marchLimit&&<p style={{fontSize:12,color:"#b5c7d9"}}>{t("Troops are selected in list order up to 50,000 population.","Войниците се избират по реда в списъка до 50 000 популация.")}</p>}
            {marchDraft.type==="Attack" && marchDraft.target.type==="castle" && <p>{t("Estimated cargo capacity if the surviving army wins:","Очаквана товароносимост при победа на оцелялата армия:")} {selectedCargoCapacity.toLocaleString(locale)} {t("resources","ресурси")}</p>}
            {formationMessage&&<p role="status">{localLabel(formationMessage)}</p>}
            {!units.some(unit=>Number(availableArmy[unit]||0)>0) && <p>{t("No trained troops available. Train units at your base before preparing a march.","Няма обучени войски. Обучи единици в базата преди поход.")}</p>}
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:10}}>
              {units.map(unit=><label key={unit} style={{background:"#20384d",border:"1px solid #46637a",padding:10,borderRadius:8,display:"flex",flexDirection:"column",gap:6,opacity:Number(availableArmy[unit]||0)>0?1:.5}}>
                <strong>{localLabel(unit)}</strong>
                <span>{t("Available:","Налични:")} {Number(availableArmy[unit]||0)}</span>
                <span>{t("Cargo per unit:","Товароносимост на единица:")} {Number(unitEconomy.cargoCapacity?.[unit]||0)}</span>
                <span>{t("Population per unit:","Популация за войник:")} {unitPopulation(unit)} · {t("Can add:","Можеш да добавиш:")} {Math.max(0,Math.min(Number(availableArmy[unit]||0)-Number(marchUnits[unit]||0),Math.floor((marchLimit-selectedPopulation)/unitPopulation(unit))))}</span>
                <input type="number" min="0" max={Number(availableArmy[unit]||0)} disabled={!Number(availableArmy[unit]||0)} value={marchUnits[unit]||0}
                  onChange={e=>setMarchUnitWithinLimit(unit,e.target.value)}/>
                <button disabled={!Number(availableArmy[unit]||0)} onClick={()=>setMarchUnitWithinLimit(unit,Number(availableArmy[unit]||0))}>{t("MAX","МАКС.")}</button>

              </label>)}
            </div>
            {marchDraft.type==="Attack" && (marchDraft.target.type==="alien" || marchDraft.target.type==="castle" || marchDraft.target.type==="mothership") && <div style={{margin:"10px 0"}}>
              <strong>{t("Choose an attack formation","Избери формация за атака")}</strong>
              <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
                {marchDraft.target.type==="mothership" && <button type="button"
                  aria-pressed={marchFormationSlot==="default"}
                  onClick={()=>{setMarchFormationSlot("default");setFormationRows(defaultFormation());}}
                  style={{padding:"9px 14px",border:"1px solid #69a5c2",borderRadius:6,color:"#edf6ff",background:marchFormationSlot==="default"?"#26765e":"#20384d"}}>
                  {t("Standard attack","Стандартна атака")}
                </button>}
                {[1,2,3,4,5].map(slot=>{
                  const saved=attackPresets[slot];
                  return <button key={slot} type="button" disabled={!saved}
                    aria-pressed={String(slot)===marchFormationSlot}
                    onClick={()=>{
                      setMarchFormationSlot(String(slot));
                      setFormationRows(saved||{});
                    }}
                    style={{padding:"9px 14px",border:"1px solid #69a5c2",borderRadius:6,color:"#edf6ff",background:String(slot)===marchFormationSlot?"#26765e":"#20384d",opacity:saved?1:.5}}>
                    {attackNames[slot]||t("Attack formation","Формация за атака")+" "+slot}
                  </button>;
                })}
              </div>
              {!Object.keys(attackPresets).length && <p>{t("No saved attack formations yet. The standard attack layout is selected.","Още няма запазени формации за атака. Избрана е стандартната атака.")}</p>}
            </div>
            }
            <div style={{marginTop:14,display:"flex",gap:8,flexWrap:"wrap"}}>
              <button onClick={()=>setMarchUnits({})}>{t("Clear","Изчисти")}</button>
              {marchDraft.type!=="Gather"&&<button type="button" disabled={!selectedTroops || selectedPopulation>marchLimit} onClick={()=>setPreviewOpen(true)}>{t("Preview formation","Преглед на строя")}</button>}
              <button disabled={marchLoading || ((marchDraft.target.type==="alien"||marchDraft.target.type==="mothership") && (campaign.knightBusy || !knightAdded || (marchDraft.target.type==="alien"&&!marchFormationSlot))) || !selectedTroops || selectedPopulation>marchLimit} onClick={prepareMarch} style={{background:"#26765e",color:"white",padding:"10px 22px"}}>{marchDraft.type==="Construct"?t("Send construction army","Изпрати строителна армия"):marchDraft.type==="Gather"?t("Send gathering team","Изпрати поход за добив"):marchDraft.target.type==="mothership"?t("Attack Alien Command Ship (30 sec)","Атакувай командния кораб на извънземните (30 сек.)"):marchDraft.target.type==="alien"?t("Attack Alien Base","Атакувай извънземната база"):marchDraft.type==="Support"?t("Send reinforcements","Изпрати подкрепление"):marchDraft.target.type==="castle"?t("ATTACK","АТАКА"):t("Launch attack","Изпрати похода")}</button>
              <button onClick={()=>setMarchDraft(null)}>{t("← Back to mission types","← Към видовете мисии")}</button>
            </div>
            {selectedPopulation>marchLimit && <p role="alert">{t("Cyber Knight can command at most 50,000 troops.","Cyber Knight може да води най-много 50 000 войници.")}</p>}
            {pvpTravelSeconds!==null&&<p style={{margin:"8px 0",color:"#9cdbff",fontWeight:600}}>{t("Travel to player","Пътуване до играча")}: {pvpTravelLabel} · {pvpDistance} {t("map squares","квадратчета")}</p>}
            <p style={{fontSize:12,color:"#b5c7d9"}}>{marchDraft.target.type==="allianceMine"?t("Work starts on arrival. You can withdraw your army at any time.","Работата започва при пристигане. Можеш да изтеглиш армията по всяко време."):marchDraft.type==="Gather"?t("Selected troops are reserved until the mine is depleted, then they return to your base.","Избраните войски се отделят до изчерпване на мината, след което се връщат в базата."):t("Selected troops leave your base immediately and return after the mission.","Избраните войски напускат базата веднага и се връщат след мисията.")}</p>
            </>}
            </>}
          </div>}
          {marchNotice && <p role="status" style={{color:"#ffdc9c"}}>{localLabel(marchNotice)}</p>}
        </div>
      </div>}
      {previewOpen && marchDraft && <div role="dialog" aria-modal="true" aria-label={t("Formation preview","Преглед на строя")} style={{position:"fixed",inset:0,zIndex:55,background:"rgba(0,0,0,.86)",display:"grid",placeItems:"center",padding:16}}>
        <div style={{width:"min(980px,96vw)",maxHeight:"90vh",overflowY:"auto",background:"#e8dec1",color:"#211c16",border:"3px solid #76664b",borderRadius:10,padding:18,boxShadow:"0 12px 50px #000"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
            <div><h2 style={{margin:"0 0 4px"}}>{t("Attack formation preview","Преглед на бойната формация")}</h2><div>{marchDraft.target.username||t("Alien base","Извънземна база")} · {marchDraft.target.x}:{marchDraft.target.y}</div></div>
            <button type="button" aria-label={t("Close preview","Затвори прегледа")} onClick={()=>setPreviewOpen(false)}>✕</button>
          </div>
          <div style={{overflowX:"auto",marginTop:14}}><div style={{minWidth:640,display:"grid",gridTemplateColumns:"56px repeat(7,minmax(0,1fr))",gap:6}}>
            {[4,3,2,1].map(row=><React.Fragment key={row}><strong style={{alignSelf:"center",textAlign:"center"}}>{row}<br/>{t("ROW","РЕД")}</strong>{Array.from({length:7},(_,column)=>{
              const unit=units.find(name=>previewRows[name]===row&&previewRows.columns[name]===column);
              const count=unit?Number(marchUnits[unit]||0):0;
              return <div key={column} style={{minHeight:92,display:"flex",flexDirection:"column",justifyContent:"space-between",padding:6,background:"#f6f0df",border:"1px solid #9d8b6a",borderRadius:4,textAlign:"center"}}>
                {unit&&count>0&&<><strong style={{fontSize:12}}>{localLabel(unit)}</strong><small>{formationUnitTypes[unit]?.[1] ? t(formationUnitTypes[unit][0],formationUnitTypes[unit][1]) : ""} · {t("Range","Обхват")} {formationUnitTypes[unit]?.[2]}</small><b style={{background:"white",borderRadius:4,padding:3}}>{count.toLocaleString(locale)}</b></>}
              </div>;
            })}</React.Fragment>)}
          </div></div>
          <div style={{margin:"12px 0",padding:10,textAlign:"center",fontWeight:"bold",background:"#897452",color:"white"}}>{t("Target wall","Стена на целта")}</div>
          <p>{t("Troops in formation:","Войници във формацията:")} {selectedTroops.toLocaleString(locale)} · {t("Formation:","Формация:")} {marchFormationSlot==="default"?t("Standard attack","Стандартна атака"):attackNames[marchFormationSlot]||t("Attack formation","Формация за атака")+" "+marchFormationSlot}</p>
          <div style={{display:"flex",justifyContent:"flex-end",gap:8,flexWrap:"wrap"}}>
            <button type="button" onClick={()=>setPreviewOpen(false)}>{t("Back to army selection","Назад към избора на войници")}</button>
            <button type="button" disabled={marchLoading || ((marchDraft.target.type==="alien"||marchDraft.target.type==="mothership") && (campaign.knightBusy || !knightAdded || (marchDraft.target.type==="alien"&&!marchFormationSlot))) || !selectedTroops || selectedPopulation>marchLimit} onClick={prepareMarch} style={{background:"#26765e",color:"white",padding:"10px 22px"}}>{marchDraft.target.type==="mothership"?t("Attack Alien Command Ship (30 sec)","Атакувай командния кораб на извънземните (30 сек.)"):t("Send attack","Изпрати похода")}</button>
          </div>
        </div>
      </div>}
      {marchSuccess && <div role="dialog" aria-modal="true" aria-label={t("March sent","Походът е изпратен")} style={{position:"fixed",inset:0,zIndex:60,background:"rgba(0,0,0,.72)",display:"grid",placeItems:"center",padding:16}}>
        <div style={{width:"min(640px,94vw)",padding:28,textAlign:"center",background:"#f4efdf",color:"#181818",border:"3px solid #857450",borderRadius:10,boxShadow:"0 12px 50px #000"}}>
          <h2>{t("March sent successfully!","Походът е изпратен успешно!")}</h2><p>{localLabel(marchSuccess)}</p>
          <button type="button" onClick={()=>setMarchSuccess("")} style={{background:"#26765e",color:"white",padding:"10px 24px"}}>{t("Continue","Продължи")}</button>
        </div>
      </div>}
      <button type="button" onClick={()=>{setCampaignTab("active");setMarchHistoryOpen(true);}} style={{position:"absolute",right:18,bottom:22,zIndex:12,background:"#142b39",color:"#ccecff",border:"1px solid #64a9c9",padding:"12px 20px",borderRadius:8,cursor:"pointer"}}>{t("🚀 CAMPAIGNS","🚀 КАМПАНИИ")}</button>
      {marchHistoryOpen && <div style={{position:"absolute",inset:0,zIndex:40,background:"rgba(0,0,0,.76)",display:"grid",placeItems:"center",padding:16}}>
        <div style={{width:"min(850px,95vw)",maxHeight:"85vh",overflowY:"auto",padding:24,background:"#122334",color:"#edf6ff",border:"1px solid #69a5c2",borderRadius:12}}>
          <div style={{display:"flex",justifyContent:"space-between"}}><h2 style={{margin:0}}>{t("🚀 CAMPAIGNS","🚀 КАМПАНИИ")}</h2><button onClick={()=>setMarchHistoryOpen(false)}>{t("✕ Close","✕ Затвори")}</button></div>
          <nav aria-label={t("Campaign sections","Раздели на кампаниите")} style={{display:"flex",flexWrap:"wrap",gap:8,margin:"16px 0"}}>
            {[
              ["campaigns",t("Campaigns","Кампании")],
              ["formations",t("Formations","Формации")]
            ].map(([tab,label])=>{
              const active=tab==="formations"?campaignTab==="formations":campaignTab!=="formations";
              return <button key={tab} type="button" aria-pressed={active}
                style={{padding:"8px 14px",border:"1px solid #69a5c2",borderRadius:6,color:"#edf6ff",background:active?"#27657e":"#20384d"}}
                onClick={()=>{
                  if(tab==="formations"){
                    setPresetRows(attackPresets[presetSlot]||{});
                    setPresetName(attackNames[presetSlot]||"");
                    setFormationMode("attack");
                    setCampaignTab("formations");
                  }else if(campaignTab==="formations"){
                    setCampaignTab("active");
                  }
                }}>{label}</button>;
            })}
          </nav>
          {campaignTab!=="formations" && <nav aria-label={t("Campaign views","Изглед на кампаниите")} style={{display:"flex",gap:8,margin:"8px 0"}}>
            {[
              ["active",t("Active Marches","Активни походи")]
            ].map(([tab,label])=><button key={tab} type="button" aria-pressed={campaignTab===tab}
              style={{padding:"7px 12px",border:"1px solid #69a5c2",borderRadius:6,color:"#edf6ff",background:campaignTab===tab?"#27657e":"#20384d"}}
              onClick={()=>setCampaignTab(tab)}>{label}</button>)}
          </nav>}
          {campaignTab==="formations" ? <section>
            <div style={{display:"flex",gap:8,margin:"12px 0"}}>
              {["attack","defense"].map(mode=><button key={mode} type="button" aria-pressed={formationMode===mode}
                onClick={()=>{
                  setFormationMode(mode);
                  const nextPresets=mode==="defense"?defensePresets:attackPresets;
                  const nextNames=mode==="defense"?defenseNames:attackNames;
                  setPresetRows(nextPresets[presetSlot]||{});
                  setPresetName(nextNames[presetSlot]||"");
                }}
                style={{padding:"9px 16px",border:"1px solid #69a5c2",borderRadius:6,color:"#edf6ff",background:formationMode===mode?"#26765e":"#20384d"}}>
                {mode==="attack"?t("Attack formations","Формации за атака"):t("Defense formations","Формации за защита")}
              </button>)}
            </div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",margin:"12px 0"}}>
              {[1,2,3,4,5].map(slot=>{
                const saved=(formationMode==="defense"?defensePresets:attackPresets)[slot];
                const name=(formationMode==="defense"?defenseNames:attackNames)[slot];
                return <button key={slot} type="button" aria-pressed={presetSlot===slot}
                  onClick={()=>{
                    setPresetSlot(slot);
                    setPresetRows((formationMode==="defense"?defensePresets:attackPresets)[slot]||{});
                    setPresetName((formationMode==="defense"?defenseNames:attackNames)[slot]||"");
                  }}
                  style={{padding:"9px 12px",border:"1px solid #69a5c2",borderRadius:6,color:"#edf6ff",background:presetSlot===slot?"#27657e":"#20384d"}}>
                  {name||t("Formation","Формация")+" "+slot}{saved?"":t(" (empty)"," (празен)")}
                </button>;
              })}
            </div>
            <button type="button" onClick={()=>setPresetRows(defaultFormation(formationMode==="defense"))}>
              {formationMode==="defense"?t("Load default defense","Зареди стандартна защита"):t("Load default attack","Зареди стандартна атака")}
            </button>
            <label style={{display:"inline-flex",gap:8,alignItems:"center",margin:"12px 0"}}>{t("Formation name","Име на формацията")} <input value={presetName} maxLength={32} onChange={event=>setPresetName(event.target.value)} placeholder={t("e.g. Fast attack","например Бърза атака")} /></label>
            <FormationBoard key={formationMode+"-"+presetSlot} rows={presetRows} setRows={setPresetRows} />
            <div style={{position:"sticky",bottom:0,zIndex:5,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",padding:"12px 8px",background:"#122334",borderTop:"1px solid #69a5c2"}}>
              <strong>{units.filter(unit => presetRows[unit]).length} / {units.length} {t("troops placed","войници подредени")}</strong>
              <button type="button" disabled={formationBusy || !units.every(unit => presetRows[unit]) || !presetName.trim()}
                onClick={()=>saveFormation({mode:formationMode,slot:presetSlot,rows:presetRows,name:presetName.trim()})}
                style={{padding:"10px 20px",fontWeight:"bold",background:"#26765e",color:"white",border:"1px solid #8fe0a5",borderRadius:6,opacity:formationBusy || !units.every(unit => presetRows[unit]) || !presetName.trim() ? .7 : 1}}>
                {formationBusy ? t("Saving…","Запазване…") : t("Save Formation","Запази формацията")}
              </button>
            </div>
            {!units.every(unit => presetRows[unit]) && <p>{t("Place every troop in one of the 28 cells to save this formation.","Постави всички войници в някоя от 28-те клетки, за да запазиш формацията.")}</p>}
            <p><label>{t("Active defense formation","Активна отбранителна формация")}{" "}
              <select disabled={formationBusy} value={formationSettings.defenseSlot || 0} onChange={event=>saveFormation({defenseSlot:Number(event.target.value)})}>
                <option value={0}>{t("Default Defense","Стандартна защита")}</option>
                {Object.keys(defensePresets).map(slot=><option key={slot} value={slot}>{defenseNames[slot]||t("Defense formation","Формация за защита")+" "+slot}</option>)}
              </select>
            </label></p>
            <p>{t("The selected defense formation is used for future player battles. You can change it at any time.","Избраната формация за защита се използва в бъдещи битки с играчи. Можеш да я смениш по всяко време.")}</p>
            {formationMessage&&<p role="status">{localLabel(formationMessage)}</p>}
          </section> : <>
          {campaignTab==="active" && !scoutMarches.length && !alienMarches.length && !playerMarches.length && !myGatheringMines.length && !myMothershipMarches.length && !allianceMarch &&
            <p>{t("No active marches. Close this panel and select a target on the map to start a march.","Няма активни походи. Затвори панела и избери цел на картата, за да започнеш поход.")}</p>}
          {campaignTab==="active"&&(campaign.invasionRoutes||[]).length>0&&<section style={{margin:"14px 0",padding:12,border:"1px solid #9c5353",borderRadius:9,background:"rgba(78,25,30,.3)"}}>
            <h3>⚔️ {localLabel("Alien Invasion")} — {t("Incoming attacks against alliance members","Атаки срещу членовете на алианса")}</h3>
            {(campaign.invasionRoutes||[]).map(attack=><div key={attack.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap",padding:"9px 0",borderBottom:"1px solid #70545a"}}>
              <span>{t("Alien wave","Извънземна вълна")} {attack.level} · {t("Arrival in","Пристига след")} {formatDuration(Math.max(0,Number(attack.arrivesAt)-clock))}</span>
              <button type="button" onClick={()=>{
                const target=castles.find(base=>base.username===attack.targetName);
                centerMapOn(Number(attack.targetX),Number(attack.targetY));
                setMarchHistoryOpen(false);
                setMarchDraft(null);
                if(target)setSelectedTarget({type:"castle",...target});
                else setMapError(t("Ally base is not available on the map.","Базата на съюзника не е открита на картата."));
              }}>{attack.targetName} · {attack.targetX}:{attack.targetY} · 🛡 {t("Open base","Към базата")}</button>
            </div>)}
          </section>}
          {campaignTab==="active" && myMothershipMarches.length>0 && <section>
            <h3>{t("Alien Command Ship attacks","Атаки срещу командния кораб на извънземните")}</h3>
            {myMothershipMarches.map(march => <div key={march.id}>
              {march.from.x}:{march.from.y} → {march.to.x}:{march.to.y} · {t("Arrival","Пристигане")} · {formatDuration(march.end-mothershipClock)}
            </div>)}
          </section>}
          {campaignTab==="active"&&allianceMarch&&<section>
            <h3>{localLabel("Alliance Mine")} · {allianceMarch.x}:{allianceMarch.y}</h3>
            {clock<allianceMarch.arrives_at
              ? <p>{t("Arrival in","Пристига след")} {formatDuration(allianceMarch.arrives_at-clock)}</p>
              : allianceMarch.mode==="construction"
                ? <p>{t("Construction points earned","Спечелени строителни точки")} {(allianceMarch.work/3600000).toLocaleString(locale,{maximumFractionDigits:2})}</p>
                : <p>{t("Resources gathered","Добити ресурси")} {allianceMarch.gathered.toLocaleString(locale)} / {allianceMarch.capacity.toLocaleString(locale)} {localLabel(allianceMarch.resource)}</p>}
            <button type="button" disabled={allianceMineBusy} onClick={()=>changeAllianceMine("withdraw",allianceMarch)}>{t("Withdraw army","Изтегли армията")}</button>
          </section>}
          {campaignTab==="active"&&allianceMineNotice&&<p role="status">{localLabel(allianceMineNotice)}</p>}
          {campaignTab==="active"&&myGatheringMines.length>0&&<section>
            <h3>{t("Gathering","Събиране")}</h3>
            {myGatheringMines.map(mine=>{
              const travelling=clock<Number(mine.arrives_at);
              const seconds=travelling?Math.max(0,Math.ceil((Number(mine.arrives_at)-clock)/1000)):Math.ceil(Number(mine.amount||0)/Math.max(1,Number(mine.gathering_rate)||1000)*3600);
              const resource={gold:t("Gold","злато"),iron:t("Iron","желязо"),water:t("Water","вода"),solar:t("Solar","слънчева енергия")}[mine.resource];
              return <div key={mine.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",padding:"6px 0",borderBottom:"1px solid #536c80"}}>
                <span>{resource} · {mine.x}:{mine.y} · {travelling?t("Marching","Походът пътува"):t("Gathering","Събиране")} · {travelling?formatDuration(seconds*1000):Number(mine.amount||0).toLocaleString(locale)+" "+t("remaining","остават")} · {formatDuration(seconds*1000)}</span>
                <button type="button" disabled={mineRecallId===Number(mine.id)} onClick={()=>recallMineArmy(mine)}>{mineRecallId===Number(mine.id)?t("Recalling…","Отзоваване…"):t("Recall army","Отзови армията")}</button>
              </div>;
            })}
            {mineNotice&&<p role="status">{localLabel(mineNotice)}</p>}
          </section>}
          {(campaignTab==="reports" || scoutMarches.length>0 || playerScoutMarches.some(m=>!m.report)) && <h3>{t("Reconnaissance","Разузнаване")}</h3>}
          {playerScoutMarches.filter(m=>!m.report).map(m=><article key={"player-scout-"+m.id} style={{padding:12,margin:"8px 0",border:"1px solid #50718b",borderRadius:8}}>
            <strong>🔎 {t("Espionage against","Шпионаж срещу")} {m.target.username} · {m.target.x}:{m.target.y}</strong>
            <p>{t("Arriving in","Пристига след")} {formatDuration(m.arrives_at-clock)} · {m.quantity} × {localLabel("Rover Scout")}</p>
          </article>)}
          {scoutMarches.map(mission=>{
            const returning=clock>=mission.arrives_at;
            const remaining=Math.max(0,Math.ceil(((returning?mission.returns_at:mission.arrives_at)-clock)/1000));
            return <details key={mission.id}>
              <summary>{t("Scout mission","Разузнавателен поход")} #{mission.id} · {mission.target.x}:{mission.target.y} · {mission.quantity} × {localLabel("Rover Scout")} · {
                mission.returned_at ? t("Returned","Върнали се") : remaining===0 ? t("Updating…","Обновяване…") : `${returning?localLabel("Returning"):localLabel("Travelling")} · ${formatDuration(remaining*1000)}`
              }</summary>
              {mission.report ? <ul>{Object.entries(mission.report).map(([unit,count])=><li key={unit}>{alienUnitLabel(unit,mission.unitNames,language,localLabel)}: {count}</li>)}</ul>
                : <p>{t("Report available on arrival.","Докладът ще е достъпен при пристигане.")}</p>}
            </details>;
          })}
          {campaignTab==="reports" && !scoutMarches.length && !playerScoutMarches.length && <p>{t("No scout missions yet.","Все още няма разузнавателни походи.")}</p>}
          {(alienMarches.length>0) && <h3>{campaignTab==="reports" ? t("Alien Mission Reports","Доклади от извънземни мисии") : t("Alien Attacks","Атаки срещу извънземни")}</h3>}
        {alienMarches.map(m=><details key={m.id} style={{marginBottom:10,borderBottom:"1px solid #536c80",paddingBottom:8}}>
          <summary>{t("Mission #","Мисия №")}{m.id} {t("· Alien Lv","· Извънземна база ниво")} {m.level} · {m.result ? (m.result.victory?localLabel("VICTORY"):localLabel("DEFEAT")) : localLabel("Travelling")}{!m.returned_at && ` · ${m.result ? localLabel("Returning") : localLabel("Arrival")} · ${formatDuration((m.result ? m.returns_at : m.arrives_at)-clock)}` }</summary>
          {campaignTab==="active" ? (m.result
            ? <p><strong>{t("Survivors:","Оцелели:")}</strong> {Object.entries(m.result.survivors||{}).filter(([,count])=>Number(count)>0).map(([unit,count])=>`${localLabel(unit)}: ${Number(count).toLocaleString(locale)}`).join(", ")||"0"}</p>
            : <>{m.cyberKnightLevel&&<p>{t("Commander: Cyber Knight Lv","Командир: Cyber Knight ниво")} {m.cyberKnightLevel}</p>}{m.formation?.length?<ul>{m.formation.map(({unit,count,row},index)=><li key={index}>{count.toLocaleString(locale)} {localLabel(unit)} {t("· Row","· Ред")} {row}</li>)}</ul>:m.units&&<p>{t("Dispatched:","Изпратени:")} {Object.entries(m.units).map(([unit,count])=>`${count} ${localLabel(unit)}`).join(", ")}</p>}</>
          ) : <>
            {m.cyberKnightLevel&&<p>{t("Commander: Cyber Knight Lv","Командир: Cyber Knight ниво")} {m.cyberKnightLevel}</p>}
            {m.result&&<><p>{t("Rounds:","Рундове:")} {m.result.rounds} {t("· Remaining alien defenders:","· Оставащи извънземни защитници:")} {m.result.defendersRemaining}</p>
              <p>⭐ {t("Experience earned (XP):","Получен опит (XP):")} <strong>{m.result.xpEarned==null?t("Not recorded","Няма данни"):Number(m.result.xpEarned).toLocaleString(locale)}</strong></p>
              {m.result.equipmentReward&&<><p>🎁 {t("Cyber Knight gear received:","Получена екипировка за Cyber Knight:")} <strong>{t("Plasma","Плазмен")+" "+localLabel(m.result.equipmentReward.slot)}</strong> · {localLabel(m.result.equipmentReward.rarity)} · {"★".repeat(Number(m.result.equipmentReward.stars)||1)}</p>{(m.result.equipmentReward.effects||[]).length>0&&<ul>{m.result.equipmentReward.effects.map((effect,index)=><li key={index}>{effect.kind==="unitAttack"?t("Attack of","Атака на")+" "+localLabel(effect.target)+": +":effect.kind==="unitHealth"?t("Health of","Живот на")+" "+localLabel(effect.target)+": +":effect.kind==="enemyUnitAttack"?t("Enemy attack of","Атака на противниковия")+" "+localLabel(effect.target)+": −":effect.kind==="enemyUnitHealth"?t("Enemy health of","Живот на противниковия")+" "+localLabel(effect.target)+": −":effect.kind==="protocolBoost"?t("Combat protocol","Боен протокол")+" "+localLabel(effect.target)+": +":t("Opponent combat protocol","Противников боен протокол")+" "+localLabel(effect.target)+": −"}{Number(effect.value)||0}%</li>)}</ul>}</>}
              {m.result.reward&&<p>🎁 {t("Additional reward:","Допълнителна награда:")} {m.result.reward?.item?.name||(m.result.reward?.type==="crafting"?`${m.result.reward.amount} ${t("Universal Forge points","универсални точки за изковаване")}`:m.result.reward?.type==="resources"?`${m.result.reward.amount} ${t("of each resource","от всеки ресурс")}`:m.result.reward?.type==="army"?`${m.result.reward.amount} ${localLabel(m.result.reward.unit)}`:"—")}</p>}
              {m.result.greenCrystals>0&&<p>💚 {t("Green crystals earned:","Спечелени зелени кристали:")} {Number(m.result.greenCrystals).toLocaleString(locale)}</p>}
              {m.result.redCrystals>0&&<p>🔴 {t("Red crystals earned:","Спечелени червени кристали:")} {Number(m.result.redCrystals).toLocaleString(locale)}</p>}
              {m.result.wounded&&Object.keys(m.result.wounded).length>0&&<p>{t("Sent to hospital (30%)","Изпратени в болницата (30%)")}: {Object.entries(m.result.wounded).map(([unit,count])=>`${localLabel(unit)}: ${Number(count).toLocaleString(locale)}`).join(", ")}</p>}
              <p><strong>{t("Starting army:","Начална армия:")}</strong> {Object.entries(m.units||{}).filter(([,count])=>Number(count)>0).map(([unit,count])=>`${localLabel(unit)}: ${Number(count).toLocaleString(locale)}`).join(", ")}</p>
              <p><strong>{t("Losses:","Загуби:")}</strong> {Object.entries(m.units||{}).map(([unit,count])=>[unit,Math.max(0,Number(count)-Number(m.result.survivors?.[unit]||0))]).filter(([,count])=>count>0).map(([unit,count])=>`${localLabel(unit)}: ${count.toLocaleString(locale)}`).join(", ")||"0"}</p>
              <p><strong>{t("Survivors:","Оцелели:")}</strong> {Object.entries(m.result.survivors||{}).filter(([,count])=>Number(count)>0).map(([unit,count])=>`${localLabel(unit)}: ${Number(count).toLocaleString(locale)}`).join(", ")||"0"}</p>
              {m.result.alienDefense?<details>
                <summary>{t("Full report","Пълен доклад")}</summary>
                <AlienDefenseDetails defense={m.result.alienDefense} />
                <BattleKnights knights={m.result.knights} alienUnitNames={m.result.alienDefense.unitNames} />
                <BattleArmySummary result={m.result} />
                <BattleReplay result={m.result} />
              </details>:(m.result.report||[]).map(round=><details key={round.round}><summary>{t("Round","Рунд")} {round.round}</summary>{round.events.map((e,i)=><p key={i} style={{fontSize:12}}>{battleEventText(e,localLabel,t,undefined,locale)}</p>)}</details>)}
            </>}
          </>}
        </details>)}
        {playerMarches.length>0 && <h3>{campaignTab==="reports"?t("Player Battle Reports","Доклади от битки с играчи"):t("Player Attacks","Атаки срещу играчи")}</h3>}
        {playerMarches.map(m=>{
          const outcome=m.result
            ? m.incoming
              ? (m.result.recalled?t("Attack recalled before arrival","Атаката е върната преди пристигане"):m.result.shielded?t("Protection blocked attack","Протекцията спря атаката"):m.result.victory?t("Base lost","Базата е превзета"):t("Defense held","Защитата устоя"))
              : (m.result.recalled?t("Attack recalled before arrival","Атаката е върната преди пристигане"):m.result.shielded?t("Target protected","Целта е под протекция"):m.result.victory?t("Victory","Победа"):t("Defeat","Загуба"))
            : t("Travelling","На път");
          return <details key={"player-"+m.id} style={{marginBottom:10,borderBottom:"1px solid #536c80",paddingBottom:8}}>
            <summary>{m.incoming?t("Incoming attack from","Вражеска атака от")+" "+m.attacker_name:t("Attack on","Атака срещу")+" "+m.defender_name} · {m.target?.x}:{m.target?.y} · {outcome}{!m.returned_at&&` · ${m.result?t("Returning","Връщане"):t("Arrival","Пристигане")} · ${formatDuration((m.result?m.returns_at:m.arrives_at)-clock)}`}</summary>
            {campaignTab==="active"&&!m.incoming&&!m.result&&m.arrives_at>clock&&<button disabled={marchLoading} onClick={async event=>{
              event.preventDefault();event.stopPropagation();setMarchLoading(true);setMarchNotice("");
              try{
                const api=(process.env.REACT_APP_API_URL||window.location.origin).replace(/\/$/,"");
                const headers={"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")};
                const response=await fetch(api+"/player-missions/recall",{method:"POST",headers,body:JSON.stringify({userId:sessionStorage.getItem("userId"),missionId:m.id})});
                const result=await response.json();if(!response.ok)throw Error(result.message||"Recall failed.");
                const latest=await fetch(api+"/alien-campaign/"+sessionStorage.getItem("userId"),{headers:{Authorization:headers.Authorization},cache:"no-store"});
                if(latest.ok)setCampaign(await latest.json());
                setMarchNotice(t("March recalled; the army is returning.","Походът е върнат; армията се прибира."));
              }catch(error){setMarchNotice(error.message);}finally{setMarchLoading(false);}
            }}>{t("Recall attack","Върни атаката")}</button>}
            <p>{t("Sent troops:","Изпратени войници:")} {Object.entries(m.units||{}).map(([unit,count])=>`${count.toLocaleString(locale)} ${localLabel(unit)}`).join(", ")}</p>
            {m.formation?.length>0&&<ul>{m.formation.map((group,index)=><li key={index}>{group.count.toLocaleString(locale)} {localLabel(group.unit)} · {t("Row","Ред")} {group.row}</li>)}</ul>}
            {m.result&&<div>
              {m.result.shielded&&<p>{m.incoming?t("Your protection blocked this attack; the troops return safely.","Протекцията ти спря атаката; войските се връщат невредими."):t("The target’s protection blocked this attack; your troops return safely.","Протекцията на целта спря атаката; войските ти се връщат невредими.")}</p>}
              {m.result.recalled?<p>{t("The march was recalled before arrival. No battle took place; both armies remained unchanged.","Походът е върнат преди пристигане. Битка не е имало и двете армии са останали непокътнати.")}</p>:<p>{t("Rounds:","Рундове:")} {m.result.rounds} · {t("Attacker survivors:","Оцелели нападатели:")} {Object.values(m.result.survivors||{}).reduce((sum,count)=>sum+count,0).toLocaleString(locale)} · {t("Defender survivors:","Оцелели защитници:")} {Object.values(m.result.defenderSurvivors||{}).reduce((sum,count)=>sum+count,0).toLocaleString(locale)}</p>}
              <p>{m.incoming?t("Resources plundered by attacker:","Ресурси, отнети от нападателя:"):t("Loot carried back:","Плячка, която се връща:")} {Object.entries(m.result.loot||{}).filter(([,amount])=>Number(amount)>0).map(([resource,amount])=>String(amount.toLocaleString(locale))+" "+localLabel(resource)).join(", ")||t("None","Няма")} · {t("Cargo capacity:","Товароносимост:")} {Number(m.result.cargoCapacity||0).toLocaleString(locale)}</p>
              {(m.result.report||[]).map(round=><details key={round.round}><summary>{t("Round","Рунд")} {round.round}</summary>
                {round.events.map((event,index)=><p key={index} style={{fontSize:12}}>{battleEventText(event,localLabel,t,undefined,locale)}</p>)}
              </details>)}
            </div>}
          </details>;
        })}
        {campaignTab==="reports" && !alienMarches.length&&!playerMarches.length&&<p>{t("No battle reports yet.","Все още няма бойни доклади.")}</p>}
          </>}
        </div>
      </div>}
      {espionageNotice&&!showEspionageReports&&<div className="message-notification-alert">
        <span role="status">{t("Your espionage report is ready.","Докладът ти от шпионаж е готов.")}</span>
        <button type="button" onClick={()=>{dismiss(espionageNotice.id);setShowEspionageReports(true);}}>{t("View report","Виж доклада")}</button>
        <button type="button" aria-label={t("Dismiss","Затвори")} onClick={()=>dismiss(espionageNotice.id)}>×</button>
      </div>}
      {showEspionageReports&&<ReportsPanel initialTab="espionage" onClose={()=>setShowEspionageReports(false)}/>}
    </div>
  );
}

export default Map;
