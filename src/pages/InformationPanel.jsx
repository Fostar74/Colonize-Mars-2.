import "./InformationPanel.css";
import {ImperialRallyRules} from "../shared/ColonyExpansionRules";
import {crystalColors,synthesisCost} from "../shared/mineSynthesis";
import allianceArt from "../images/alliance-base-1.png";
import knightArt from "../images/cyber-knight-continues.jpg";
import campaignArt from "../images/alien-base.png";
import empireArt from "../images/orange-empire-base.png";
import GameFAQ from "../shared/GameFAQ";
import OrangeEmpireRules from "../shared/OrangeEmpireRules";
import UnitArtwork from "../shared/UnitArtwork";
import React,{useRef,useState} from "react";
import {useLanguage} from "../language";
import {buildingNames,buildingGuide} from "../shared/buildingGuide";
import {baseProductionPerHour,unitUpgradeLabReduction,defenseGridLevels,unitTrainingDuration,upgradePrice,upgradeDuration} from "../shared/unitEconomy";
import {explorerTrooper,nanoShieldman,exoSoldier,plasmaBladesman,railgunner,pulseSniper,droneOperator,eliteUnitProfiles,unitCombatStats,unitUpgradeMaxLevel} from "../shared/unitProfiles";
import {roverScout,hoverbikeRider,mechWalker,hoverDroneRider} from "../shared/mobileUnitProfiles";
import {demolitionBot,missileCarrier,particleBlaster,orbitalStrikeBeacon} from "../shared/heavyUnitProfiles";

const homeSections=[
 {id:"faq",en:"FAQ",bg:"FAQ"},
 {id:"more",en:"More",bg:"Още"},
 {id:"buildings",en:"Buildings",bg:"Сгради"},
 {id:"units",en:"Units and Upgrades",bg:"Единици и Подобрения"},
 {id:"skills",en:"Commander Protocols",bg:"Протоколи на командира"},
 {id:"alliances",en:"Alliances",bg:"Алианси"},
 {id:"knight",en:"Cyber Knight",bg:"Cyber Knight"},
 {id:"campaigns",en:"Campaigns",bg:"Кампании"},
 {id:"orange-empire",en:"Orange Empire",bg:"Orange Empire"}
];
const infantryCategories=[
 {id:"ground",en:"Ground",bg:"Сухопътни"},
 {id:"ranged",en:"Ranged",bg:"Стрелкови"},
 {id:"mobile",en:"Mobile",bg:"Мобилни"},
 {id:"heavy",en:"Heavy Systems",bg:"Тежки системи"},
 {id:"elite",en:"Elite",bg:"Елитни"}
];
const baseArt = name => (process.env.PUBLIC_URL || "") + "/earth-base/" + name + ".webp";
const categoryArtwork = {
 faq:baseArt("command"),more:baseArt("launch"),buildings:baseArt("gold"),units:baseArt("training"),
 skills:baseArt("upgrade"),alliances:allianceArt,knight:knightArt,campaigns:campaignArt,"orange-empire":empireArt
};
const commanderProtocols=[
 {en:"Hyperdrive Navigation",bg:"Хипердвигателна навигация",effectEn:"Army speed",effectBg:"Скорост на армията",khanEn:"Scout",khanBg:"Скаут",values:[20,40,60]},
 {en:"Quantum Logistics",bg:"Квантова логистика",effectEn:"Resource production",effectBg:"Производство на ресурси",khanEn:"Finance",khanBg:"Финанси",values:[10,20,30]},
 {en:"Deep Core Extraction",bg:"Дълбочинен добив",effectEn:"Mine production",effectBg:"Производство на мините",khanEn:"Miner",khanBg:"Миньор",values:[20,50,100]},
 {en:"Precision Targeting",bg:"Прецизно прицелване",effectEn:"Ranged unit attack",effectBg:"Атака на стрелковите единици",khanEn:"Archer",khanBg:"Стрелец",values:[20,40,60]},
 {en:"Nano Armor Systems",bg:"Системи за наноброня",effectEn:"Unit health",effectBg:"Живот на единиците",khanEn:"Defender",khanBg:"Защитник",values:[10,20,30]},
 {en:"Combat Augmentation",bg:"Бойно усилване",effectEn:"Infantry attack and health",effectBg:"Атака и живот на пехотата",khanEn:"Warrior (infantry attack)",khanBg:"Воин (атака на пехотата)",values:[10,25,40]},
 {en:"Neural Command",bg:"Невронно командване",effectEn:"Enemy desertion per round",effectBg:"Противниково дезертьорство на рунд",values:[2,4,6]},
 {en:"Probability Matrix",bg:"Матрица на вероятностите",effectEn:"Evasion",effectBg:"Избягване",khanEn:"Luck",khanBg:"Късмет",values:[5,10,15]},
 {en:"Nano Regeneration",bg:"Нанорегенерация",effectEn:"Recovery",effectBg:"Възстановяване",khanEn:"Healer",khanBg:"Лечител",values:[5,10,15]},
 {en:"Assault Mobility",bg:"Щурмова мобилност",effectEn:"Mobile unit attack",effectBg:"Атака на мобилните единици",khanEn:"Cavalryman",khanBg:"Кавалерист",values:[10,25,40]},
 {en:"Siege Engineering",bg:"Обсадно инженерство",effectEn:"Siege unit attack",effectBg:"Атака на обсадните единици",khanEn:"Siege",khanBg:"Обсада",values:[10,20,30]},
 {en:"Neural Learning Matrix",bg:"Невронна матрица за обучение",effectEn:"Experience gain",effectBg:"Опит",khanEn:"Education",khanBg:"Образование",values:[10,20,30]},
 {en:"Accelerated Training",bg:"Ускорено обучение",effectEn:"Training speed",effectBg:"Скорост на обучение",khanEn:"Overseer",khanBg:"Надзирател",values:[10,20,30]}
];

export default function InformationPanel({onClose}){
 const {locale,t,label}=useLanguage();
 const [page,setPage]=useState("home");
 const content=useRef(null);
 const [guideBuilding,setGuideBuilding]=useState("Gold Synthesizer");
 const [guideLevel,setGuideLevel]=useState(1);
 const guide=buildingGuide(guideBuilding,guideLevel);
 const wallStats=defenseGridLevels[guideLevel];
 const [selectedProtocol,setSelectedProtocol]=useState(null);
 const res=["Gold","Iron","Water","Solar"],atk=[t("Ground troops","Сухопътни войски"),t("Mobile troops","Мобилни войски"),t("Ranged troops","Стрелкови войски"),t("Walls","Стени"),t("Heavy systems","Тежки системи")];
 const protocolBySkill={
  Defender:["Nano Armor Systems","Системи за наноброня"],
  Warrior:["Combat Augmentation","Бойно усилване"],
  Archer:["Precision Targeting","Прецизно прицелване"],
  Cavalrist:["Assault Mobility","Щурмова мобилност"],
  Siege:["Siege Engineering","Обсадно инженерство"]
 };
 const affectedProtocols=u=>{
  const protocols=(u.skills||[]).map(skill=>protocolBySkill[skill]).filter(Boolean);
  const en=protocols.map(([name])=>name);
  const bg=protocols.map(([,name])=>name);
  return t(
   "The statistics of this unit are affected by the following Commander Protocols: "+en.join(" and ")+".",
   "Статистиките ѝ биват повлияни от следните Протоколи на командира: "+bg.join(" и ")+"."
  );
 };
 const time=s=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,"0")).join(":");
 const cost=r=>res.map((k,i)=>label(k)+": "+r.cost[i].toLocaleString(locale)).join(" · ");
 const combatStatsTable=u=>{
  const combatStats=[
   [t("Attack against infantry","Атака срещу сухопътни"),u.attack.infantry],
   [t("Attack against mobile units","Атака срещу мобилни"),u.attack.mobile],
   [t("Attack against ranged units","Атака срещу стрелкови"),u.attack.ranged],
   [t("Attack against walls","Атака срещу Отбранителна мрежа"),u.wallAttack??0],
   [t("Attack against siege units","Атака срещу тежки системи"),u.attack.artillery],
   [t("Health","Живот"),u.health],
   [t("Range","Обхват"),u.range]
  ];
  const statCell={padding:"7px 10px",border:"1px solid #54758a"};
  return <table style={{width:"100%",maxWidth:440,borderCollapse:"collapse",background:"#172432"}}>
    <caption style={{textAlign:"left",fontWeight:700,paddingBottom:6}}>{t("Combat statistics","Бойни статистики")}</caption>
    <tbody>{combatStats.map(([name,value])=><tr key={name}>
     <th scope="row" style={{...statCell,textAlign:"left",fontWeight:"normal"}}>{name}</th>
     <td style={{...statCell,textAlign:"right"}}>{value}</td>
    </tr>)}</tbody>
   </table>;
 };
 const unit=(u,bg,desc)=>{
  return <article key={u.name} style={{padding:14,border:"1px solid #54758a",borderRadius:10,marginBottom:14}}>
   <h2><UnitArtwork unit={u.name} size={80}/> {t(u.name,bg)}</h2><p>{t("Infantry · 1 population · Training Center level "+u.requirement.level,"Пехота · 1 население · Учебен център ниво "+u.requirement.level)} · {t("Speed","Скорост")}: {u.speed} · {t("Cargo","Товар")}: {u.cargo}</p>
   <p>{t(desc[0],desc[1])}</p><p>{affectedProtocols(u)}</p>
   {combatStatsTable(u)}
   <p>{t("Training cost:","Цена за обучение:")} {res.map(k=>label(k)+": "+u.price[k]).join(" · ")} · {t("Time:","Време:")} {time(u.trainingSeconds)}</p>
   {["attackUpgrades","healthUpgrades"].map(kind=><section key={kind}><h3>{kind==="attackUpgrades"?t("Attack upgrades","Подобрения на атаката"):t("Health upgrades","Подобрения на живота")}</h3><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",background:"#172432"}}><thead><tr>{(kind==="attackUpgrades"?[t("Level","Ниво"),...atk,t("Cost","Цена"),t("Time","Време")]:[t("Level","Ниво"),t("Health increase","Увеличение на живота"),t("Cost","Цена"),t("Time","Време")]).map(x=><th key={x} style={{padding:7,border:"1px solid #54758a"}}>{x}</th>)}</tr></thead><tbody>{u[kind].map((r,i)=><tr key={i}>{(kind==="attackUpgrades"?[i+1,...r.values.map(v=>"+"+v),cost(r),time(r.seconds)]:[i+1,"+"+r.value,cost(r),time(r.seconds)]).map((v,j)=><td key={j} style={{padding:7,border:"1px solid #54758a",whiteSpace:"nowrap"}}>{v}</td>)}</tr>)}</tbody></table></div></section>)}
  </article>;
 };
 const rangedUnit=(u,bg,desc)=>{
  const cost=r=>res.map((k,i)=>label(k)+": "+r.cost[i].toLocaleString(locale)).join(" · ");
  const factory=u.requirement.building==="Drone Factory"?t("Drone Factory","Фабрика за дронове"):u.requirement.building;
  return <article key={u.name} style={{padding:14,border:"1px solid #54758a",borderRadius:10,marginBottom:14}}>
   <h2><UnitArtwork unit={u.name} size={80}/> {t(u.name,bg)}</h2>
   <p>{t("Ranged · 1 population · "+factory+" level "+u.requirement.level,"Стрелкова единица · 1 население · "+factory+" ниво "+u.requirement.level)} · {t("Speed","Скорост")}: {u.speed} · {t("Cargo","Товар")}: {u.cargo}</p>
   <p>{t(desc[0],desc[1])}</p>
   <p>{affectedProtocols(u)}</p>
   {combatStatsTable(u)}
   <p>{t("Training cost:","Цена за обучение:")} {res.map(k=>label(k)+": "+u.price[k]).join(" · ")} · {t("Time:","Време:")} {time(u.trainingSeconds)}</p>
   {["attackUpgrades","healthUpgrades"].map(kind=><section key={kind}><h3>{kind==="attackUpgrades"?t("Attack upgrades","Подобрения на атаката"):t("Health upgrades","Подобрения на живота")}</h3><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",background:"#172432"}}><thead><tr>{(kind==="attackUpgrades"?[t("Level","Ниво"),t("Infantry","Пехота"),t("Mobile","Мобилни"),t("Ranged","Стрелци"),t("Wall","Стена"),t("Siege","Обсада"),t("Cost","Цена"),t("Time","Време")]:[t("Level","Ниво"),t("Health increase","Увеличение на живота"),t("Cost","Цена"),t("Time","Време")]).map(x=><th key={x} style={{padding:7,border:"1px solid #54758a"}}>{x}</th>)}</tr></thead><tbody>{u[kind].slice(0,10).map((r,i)=><tr key={i}>{(kind==="attackUpgrades"?[i+1,...r.values.map(v=>"+"+v),cost(r),time(r.seconds)]:[i+1,"+"+r.value,cost(r),time(r.seconds)]).map((v,j)=><td key={j} style={{padding:7,border:"1px solid #54758a",whiteSpace:"nowrap"}}>{v}</td>)}</tr>)}</tbody></table></div></section>)}
  </article>;
 };
 const heavyUnitDetails=(unit,description,attackColumns)=>(
  <>
   <p>{t(...description)}</p>
   <p>{affectedProtocols(unit)}</p>
   <p>{t("Speed","Скорост")}: {unit.speed} · {t("Cargo","Товар")}: {unit.cargo} · {t("Population","Население")}: {unit.population}</p>
   <p>{t("Drone Factory level","Фабрика за дронове, ниво")} {unit.requirement.level} · {t("Training time","Време за обучение")}: {time(unit.trainingSeconds)}</p>
   <p>{t("Training cost","Цена за обучение")}: {res.map(k=>label(k)+": "+unit.price[k]).join(" · ")}</p>
   {[["attackUpgrades",t("Attack upgrades","Подобрения на атаката"),attackColumns.map(({label})=>label)],
     ["healthUpgrades",t("Health upgrades","Защитни подобрения"),[t("Health increase","Увеличение на живота")]]].map(([kind,title,bonusLabels])=>(
    <section key={kind}>
     <h4>{title}</h4>
     <div style={{overflowX:"auto"}}>
      <table style={{width:"100%",borderCollapse:"collapse",background:"#172432"}}>
       <thead><tr>{[t("Level","Ниво"),...bonusLabels,t("Cost","Цена"),t("Time","Време")].map(heading=><th key={heading} scope="col" style={{padding:7,border:"1px solid #54758a"}}>{heading}</th>)}</tr></thead>
       <tbody>{unit[kind].map((row,index)=>(
        <tr key={index}>
         {[index+1,...(kind==="attackUpgrades"?attackColumns.map(({index})=>"+"+row.values[index]):["+"+row.value]),cost(row),time(row.seconds)].map((value,column)=><td key={column} style={{padding:7,border:"1px solid #54758a",whiteSpace:"nowrap"}}>{value}</td>)}
        </tr>
       ))}</tbody>
      </table>
     </div>
    </section>
   ))}
  </>
 );
 const eliteUnit=unit=>{
  const trainingCost=Object.entries(unit.price).map(([resource,value])=>label(resource)+" "+value.toLocaleString(locale)).join(" · ");
  const headings=[t("Level","Ниво"),atk[0],atk[1],atk[2],t("Defense Grid","Отбранителна мрежа"),atk[4],t("Health","Живот")];
  return <article key={unit.name} style={{marginBottom:24}}>
   <h3><UnitArtwork unit={unit.name} size={80}/> {label(unit.name)}</h3>
   <p>{t("Population","Популация")}: {unit.population} · {t("Range","Обхват")}: {unit.range} · {t("Cargo","Товар")}: {unit.cargo}</p>
   <p>{label(unit.requirement.building)} · {t("Level","Ниво")} {unit.requirement.level} · {t("Training time","Време за обучение")}: {time(unitTrainingDuration(unit))}</p>
   <p>{t("Training cost","Цена за обучение")}: {trainingCost}</p>
   <div style={{overflowX:"auto"}}>
    <table style={{width:"100%",borderCollapse:"collapse",background:"#172432"}}>
     <caption>{t("Combat stats by upgrade level","Бойни показатели по ниво на подобрение")}</caption>
     <thead><tr>{[...headings,t("Cost per upgrade","Цена за едно подобрение"),t("Time per upgrade","Време за едно подобрение")].map(heading=>
      <th key={heading} scope="col" style={{padding:7,border:"1px solid #54758a"}}>{heading}</th>
     )}</tr></thead>
     <tbody>{Array.from({length:unitUpgradeMaxLevel(unit.name,"attack")},(_,index)=>{
      const level=index+1;
      const {attack,wallAttack,health}=unitCombatStats(unit.name,{attack:level,defense:level});
      const price=index?Object.entries(upgradePrice(index)).map(([resource,value])=>label(resource)+" "+value.toLocaleString(locale)).join(" · "):"—";
      const duration=index?time(Math.ceil(upgradeDuration(index)/1000)):"—";
      return <tr key={level}>
       <th scope="row" style={{padding:7,border:"1px solid #54758a"}}>{index||t("Base","Базови")}</th>
       {[attack.infantry,attack.mobile,attack.ranged,wallAttack,attack.artillery,health,price,duration].map((value,column)=>
        <td key={column} style={{padding:7,border:"1px solid #54758a",whiteSpace:"nowrap"}}>{value}</td>
       )}
      </tr>;
     })}</tbody>
    </table>
   </div>
  </article>;
 };
 const wallUpgradeColumn={index:3,label:t("Attack against the Defense Grid","Атака срещу Отбранителната мрежа")};
 const demolitionBotDetails=heavyUnitDetails(demolitionBot,["Available to all factions. Attacks only the Defense Grid. It is the fastest Heavy System and has the most health. Recommended position: first row.","Достъпен за всички нации. Атакува само Отбранителната мрежа. Това е най-бързата тежка система и има най-много живот. Препоръчителна позиция: първи ред."],[wallUpgradeColumn]);
 const allAttackUpgradeColumns=[
  {index:0,label:t("Ground","Сухопътни")},
  {index:1,label:t("Mobile","Мобилни")},
  {index:2,label:t("Ranged","Стрелкови")},
  wallUpgradeColumn,
  {index:4,label:t("Heavy Systems","Тежки системи")}
 ];
 const missileCarrierDetails=heavyUnitDetails(missileCarrier,[
  "Available to all factions. Deals equal damage to ground, mobile, ranged, and heavy units. Place it behind the front row.",
  "Достъпен за всички нации. Нанася еднакви щети срещу сухопътни, мобилни, стрелкови и тежки единици. Поставяйте го зад предния ред."
 ],[
  {index:0,label:t("Attack against troops","Атака срещу войски")},wallUpgradeColumn
 ]);
 const heavyUnit=(unit,bg,details)=><article key={unit.name} style={{padding:14,border:"1px solid #54758a",borderRadius:10,marginBottom:14}}>
   <h3><UnitArtwork unit={unit.name} size={80}/> {t(unit.name,bg)}</h3>
   {combatStatsTable(unit)}
   {details}
  </article>;
 const mobileUnit=(u,bg,desc)=>{
  const building=t("Battle Simulator","Боен симулатор");
  return <article key={u.name} style={{padding:14,border:"1px solid #54758a",borderRadius:10,marginBottom:14}}>
   <h2><UnitArtwork unit={u.name} size={80}/> {t(u.name,bg)}</h2>
   <p>{t("Mobile unit · "+u.population+" population · "+building+" level "+u.requirement.level,"Мобилна единица · "+u.population+" население · "+building+" ниво "+u.requirement.level)} · {t("Speed","Скорост")}: {u.speed} · {t("Cargo","Товар")}: {u.cargo}</p>
   <p>{t(desc[0],desc[1])}</p><p>{affectedProtocols(u)}</p>
   {combatStatsTable(u)}
   <p>{t("Training cost:","Цена за обучение:")} {res.map(k=>label(k)+": "+u.price[k]).join(" · ")} · {t("Time:","Време:")} {time(u.trainingSeconds)}</p>
   {["attackUpgrades","healthUpgrades"].map(kind=><section key={kind}><h3>{kind==="attackUpgrades"?t("Attack upgrades","Подобрения на атаката"):t("Health upgrades","Подобрения на живота")}</h3><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",background:"#172432"}}><thead><tr>{(kind==="attackUpgrades"?[t("Level","Ниво"),t("Infantry","Пехота"),t("Mobile","Мобилни"),t("Ranged","Стрелци"),t("Wall","Стена"),t("Siege","Обсада"),t("Cost","Цена"),t("Time","Време")]:[t("Level","Ниво"),t("Health increase","Увеличение на живота"),t("Cost","Цена"),t("Time","Време")]).map(x=><th key={x} style={{padding:7,border:"1px solid #54758a"}}>{x}</th>)}</tr></thead><tbody>{u[kind].slice(0,10).map((r,i)=><tr key={i}>{(kind==="attackUpgrades"?[i+1,...r.values.map(v=>"+"+v),cost(r),time(r.seconds)]:[i+1,"+"+r.value,cost(r),time(r.seconds)]).map((v,j)=><td key={j} style={{padding:7,border:"1px solid #54758a",whiteSpace:"nowrap"}}>{v}</td>)}</tr>)}</tbody></table></div></section>)}
  </article>;
 };
 const home=page==="home";
 const section=homeSections.find(s=>s.id===page);
 const category=infantryCategories.find(c=>c.id===page);
 const neuralCommand=selectedProtocol==="Neural Command";
 const combatAugmentation=selectedProtocol==="Combat Augmentation";
 const precisionTargeting=selectedProtocol==="Precision Targeting";
 const assaultMobility=selectedProtocol==="Assault Mobility";
 const hyperdriveNavigation=selectedProtocol==="Hyperdrive Navigation";
 const quantumLogistics=selectedProtocol==="Quantum Logistics";
 const nanoRegeneration=selectedProtocol==="Nano Regeneration";
 const siegeEngineering=selectedProtocol==="Siege Engineering";
 const probabilityMatrix=selectedProtocol==="Probability Matrix";
 const neuralLearningMatrix=selectedProtocol==="Neural Learning Matrix";
 const acceleratedTraining=selectedProtocol==="Accelerated Training";
 const deepCoreExtraction=selectedProtocol==="Deep Core Extraction";
 const nanoArmorSystems=selectedProtocol==="Nano Armor Systems";
 let crumbs=[];
 if(section)crumbs.push({id:section.id,en:section.en,bg:section.bg});
 if(selectedProtocol){const selected=commanderProtocols.find(item=>item.en===selectedProtocol);crumbs.push({id:"protocol-detail",en:selected?.en||selectedProtocol,bg:selected?.bg||selectedProtocol});}
 if(page==="infantry"||category){
  crumbs.push({id:"units",en:"Units and Upgrades",bg:"Единици и Подобрения"});
  if(page==="infantry")crumbs.push({id:"infantry",en:"Infantry",bg:"Пехота"});
  if(category)crumbs.push(category);
 }
 const breadcrumb=(crumb,index)=><React.Fragment key={crumb.id}>{index>0&&<span aria-hidden="true" style={{opacity:.65,padding:"0 7px"}}>/</span>}<button onClick={()=>{if(crumb.id==="protocol-detail"){setPage("skills");}else{setSelectedProtocol(null);setPage(crumb.id);}}} style={{background:"none",border:0,color:"#bcd9e8",padding:"4px 0",cursor:"pointer",fontSize:14}}>{t(crumb.en,crumb.bg)}</button></React.Fragment>;
 const cardGrid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12};
 const categoryProtocols={
  mobile:["The statistics of the Rover Scout, Hoverbike Rider and Hover Drone Rider are affected by the following Commander Protocols: Nano Armor Systems and Assault Mobility. The statistics of the Mech Walker are affected by the following Commander Protocols: Nano Armor Systems and Precision Targeting.","Статистиките на Разузнавателния роувър, Пилота на ховърбайк и Пилота на ховърдрон биват повлияни от следните Протоколи на командира: Системи за наноброня и Щурмова мобилност. Статистиките на Бойния мех биват повлияни от следните Протоколи на командира: Системи за наноброня и Прецизно прицелване."],
  heavy:["The statistics of siege units are affected by the following Commander Protocols: Nano Armor Systems and Siege Engineering.","Статистиките на обсадните единици биват повлияни от следните Протоколи на командира: Системи за наноброня и Обсадно инженерство."],
 };

 const title=t("GAME INFORMATION","ИНФОРМАЦИЯ ЗА ИГРАТА");
 return <div className="popup information-panel" style={{zIndex:1007}}>
  <div className="popup-header" style={{gap:16}}>
   {home?<span>{title}</span>:<button type="button" onClick={()=>{
    setSelectedProtocol(null);
    setPage("home");
    content.current.scrollTop=0;
   }} style={{background:"none",border:0,color:"#bcefff",font:"inherit",padding:0,textAlign:"left",cursor:"pointer"}}>
    <span aria-hidden="true">← </span>{title}
   </button>}
   <button type="button" className="close-button" aria-label={t("Close","Затвори")} onClick={onClose}>X</button>
  </div>
  <div className="popup-content" ref={content}><div className="information-content">
  {!home&&<nav className="information-nav" aria-label={t("Information categories","Раздели на информацията")}>
    {homeSections.map(item=><button key={item.id} type="button" aria-current={section?.id===item.id?"page":undefined}
      onClick={()=>{setSelectedProtocol(null);setPage(item.id);content.current.scrollTop=0;}}>{t(item.en,item.bg)}</button>)}
  </nav>}
  {crumbs.length>0&&<nav aria-label={t("Help navigation","Навигация в помощта")} style={{display:"flex",flexWrap:"wrap",alignItems:"center",marginBottom:14}}>{crumbs.map(breadcrumb)}</nav>}
  {home&&<>
   <div className="information-categories">{homeSections.map(item=><button key={item.id} type="button" onClick={()=>setPage(item.id)} className="information-category">
    <img src={categoryArtwork[item.id]} alt="" loading="lazy"/>
    <span>{t(item.en,item.bg)}</span>
   </button>)}</div>
  </>}
  {section?.id==="faq"&&<GameFAQ cardGrid={cardGrid} />}
  {section?.id==="buildings"&&<>
   <h2>{t("Buildings","Сгради")}</h2>
   <section style={{padding:14,border:"1px solid #54758a",borderRadius:10,background:"#172432",marginBottom:12}}>
    <label>{t("Building","Сграда")}{" "}
      <select value={guideBuilding} onChange={event=>{setGuideBuilding(event.target.value);setGuideLevel(1);}}>
        {buildingNames.map(name=><option key={name} value={name}>{label(name)}</option>)}
      </select>
    </label>
    <h3>{label(guideBuilding)} · {t("Maximum level","Максимално ниво")} {guide.maxLevel}</h3>
    <img src={(process.env.PUBLIC_URL||"")+"/earth-base/"+guide.art+".webp"} alt="" loading="lazy" style={{width:"min(160px,100%)",display:"block"}} />
    {guide.purpose&&<p>{t(...guide.purpose)}</p>}
    <label>{t("Choose level","Избери ниво")}{" "}
      <select value={guideLevel} onChange={event=>setGuideLevel(Number(event.target.value))}>
        {Array.from({length:guide.maxLevel},(_,index)=>index+1).map(level=><option key={level}>{level}</option>)}
      </select>
    </label>
    {guideBuilding==="Defense Grid"?<>
    <p>{t(
     "The wall is essential to the safety of your base. Upgrading it increases its Health and Attack, which helps especially when your opponent lacks enough Heavy Systems to breach it quickly. The table below shows the building's main statistics.",
     "Стената е задължителна за безопасността на базата ви. Подобряването ѝ увеличава Живота и Атаката ѝ, което е особено полезно, когато противникът няма достатъчно тежки системи, за да я преодолее бързо. В таблицата по-долу са показани важните показатели на сградата."
    )}</p>
    <table style={{width:"100%",maxWidth:480,marginTop:12,textAlign:"left"}}>
     <tbody>
      <tr>
       <th scope="row">{t("Requirements","Изисквания")}</th>
       <td>{Object.entries(guide.requirements).map(([building,level])=><div key={building}>{label(building)} · {t("Level","Ниво")} {level}</div>)}</td>
      </tr>
      {Object.entries(guide.cost).map(([resource,amount])=><tr key={resource}>
       <th scope="row">{label(resource)}</th><td>{amount.toLocaleString(locale)}</td>
      </tr>)}
      <tr><th scope="row">{t("Construction time","Време за строеж")}</th><td>{time(guide.durationMs / 1000)}</td></tr>
      <tr><th scope="row">{t("Attack","Атака")}</th><td>{wallStats.attack.toLocaleString(locale)}</td></tr>
      <tr><th scope="row">{t("Health","Живот")}</th><td>{wallStats.health.toLocaleString(locale)}</td></tr>

     </tbody>
    </table>
    </>:<>
      <dl>
        <dt>{t("Base cost","Базова цена")}</dt><dd>{guide.cost
          ? Object.entries(guide.cost).map(([resource,amount])=>label(resource)+" "+amount.toLocaleString(locale)).join(" · ")
          : crystalColors.map(color=>label(color)+" "+synthesisCost(guideBuilding,guideLevel)).join(" · ")}</dd>
        <dt>{t("Base construction time","Базово време за строеж")}</dt><dd>{guide.cost?time(guide.durationMs/1000):t("Instant crystal synthesis","Незабавен кристален синтез")}</dd>
        <dt>{t("Requirements","Изисквания")}</dt><dd>{Object.entries(guide.requirements).map(([name,level])=>label(name)+" "+level).join(" · ")||t("No extra prerequisites","Няма допълнителни изисквания")}</dd>
        {guide.resource&&<><dt>{t("Base hourly production","Базов добив на час")}</dt><dd>{baseProductionPerHour(guideLevel).toLocaleString(locale)} {label(guide.resource)}</dd></>}
        {guideBuilding==="Upgrade Lab"&&<><dt>{t("Upgrade time reduction","Намаление на времето за подобрение")}</dt><dd>{unitUpgradeLabReduction(guideLevel).toLocaleString(locale)}%</dd></>}
        {guide.cargo&&<><dt>{t("Transaction capacity","Капацитет на сделка")}</dt><dd>{guide.cargo.transaction.toLocaleString(locale)}</dd><dt>{t("Daily transfer limit","Дневен лимит за изпращане на ресурси")}</dt><dd>{guide.cargo.daily.toLocaleString(locale)}</dd></>}
        {guide.units.length>0&&<><dt>{t("Units unlocked at this level","Единици, отключени на това ниво")}</dt><dd>{guide.units.map(label).join(" · ")}</dd></>}
        {!guide.units.length&&["Training Center","Vehicle Bay","Drone Factory","Order","Combat Simulator"].includes(guideBuilding)&&!(guideBuilding==="Combat Simulator"&&guideLevel===1)&&<dd>{t("No new unit unlock at this level.","На това ниво няма отключване на нова единица.")}</dd>}
      </dl>
    </>}
   </section>
  </>}
  {section?.id==="units"&&<>
   <h2>{t("Units and Upgrades","Единици и Подобрения")}</h2>
   <div style={cardGrid}>
    <button onClick={()=>setPage("ground")} className="information-category"><span style={{fontSize:44}} aria-hidden="true">⚔</span><span>{t("Ground","Сухопътни")}</span></button>
    {infantryCategories.filter(item=>item.id!=="ground").map(item=><button key={item.id} onClick={()=>setPage(item.id)} className="information-category">
     <span style={{fontSize:38}} aria-hidden="true">{item.id==="ground"?"🛡":item.id==="ranged"?"⌖":item.id==="mobile"?"🚀":item.id==="heavy"?"⚙":"✦"}</span>
     <span>{t(item.en,item.bg)}</span>
    </button>)}
   </div>
  </>}
  {page==="ground"&&<>
   <h2>{t("Ground","Сухопътни")}</h2>
   {unit(explorerTrooper,"Войник изследовател",["Infantry unit with the strongest attack against ground and ranged units. Best placed in the first row.","Пехотна единица с най-силна атака срещу сухопътни и стрелкови единици. Най-добре се поставя на първи ред."])}
   {unit(nanoShieldman,"Нано щитоносец",["Fastest infantry unit. Strongest against mobile and heavy systems. Range 2 allows placement in row 1 or 2.","Най-бързата пехотна единица. Най-силна срещу мобилни и тежки системи. Обхват 2 позволява разполагане на първи или втори ред."])}
   {unit(exoSoldier,"Екзовойник",["Infantry unit with equal attack against all unit groups and the highest health among infantry. Best placed in the first row.","Пехотна единица с еднаква атака срещу всички групи и най-много живот сред пехотата. Най-добре се поставя на първи ред."])}
   {unit(plasmaBladesman,"Плазмен мечоносец",["Infantry unit with the strongest attack against heavy systems. Best placed in the first row.","Пехотна единица с най-силна атака срещу тежки системи. Най-добре се поставя на първи ред."])}
  </>}
  {category?.id==="ranged"&&<><h2>{t("Ranged","Стрелкови")}</h2>
   {rangedUnit(railgunner,"Релсов стрелец",["Ranged unit with the strongest attack against infantry and the highest health in its category. Keep it behind the front line.","Стрелкова единица с най-силна атака срещу пехота и най-много здраве в категорията. Дръжте я зад предната линия."])}
   {rangedUnit(pulseSniper,"Импулсен снайперист",["Ranged unit with the strongest attack against ranged units. Keep it behind the front line.","Стрелкова единица с най-силна атака срещу стрелци. Дръжте я зад предната линия."])}
   {rangedUnit(droneOperator,"Оператор на дрон",["Ranged unit with the strongest attack against mobile units. It is the fastest ranged unit and has the longest range in its category. Keep it behind the front line.","Стрелкова единица с най-силна атака срещу мобилни единици. Тя е най-бързата стрелкова единица и има най-голям обхват в категорията. Дръжте я зад предната линия."])}
  </>}
  {category?.id==="mobile"&&<><h2>{t("Mobile","Мобилни")}</h2>
   {mobileUnit(roverScout,"Разузнавателен роувър",["Mobile unit with the strongest attack against ranged and siege units. Its range of 2 allows it to be placed in the first or second row.","Мобилна единица с най-силна атака срещу стрелкови единици и обсадни машини. Обхватът ѝ от 2 позволява да бъде поставена на първи или втори ред."])}
   {mobileUnit(hoverbikeRider,"Пилот на ховърбайк",["Mobile unit with the strongest attack against ranged units. It also has strong health and attack against infantry, so it is best placed in the first row.","Мобилна единица с най-силна атака срещу стрелкови единици. Тя разполага и с достатъчно здраве и атака срещу пехотата, затова е най-добре да бъде поставена на първи ред."])}
   {mobileUnit(mechWalker,"Боен мех",["Mobile unit with the strongest attack against siege units. Its range of 4 means it should not be placed in the front rows.","Мобилна единица с най-силна атака срещу обсадни машини. Обхватът ѝ от 4 означава, че не трябва да бъде поставяна на предни позиции."])}
   {mobileUnit(hoverDroneRider,"Пилот на ховърдрон",["Mobile unit with the strongest attack against siege units. It has the highest health among mobile units and is the slowest of its group. Its attacks against all units and high health make it the backbone of an army in later stages. Best placed in the first row.","Мобилна единица с най-силна атака срещу обсадни машини. Тя има най-много здраве сред мобилните единици и е най-бавната в групата. Атаката ѝ срещу всички единици и високото ѝ здраве я правят гръбнак на армията в по-късните етапи. Най-добре е да бъде поставена на първи ред."])}
  </>}
  {category?.id==="heavy"&&<>
   <h2>{t("Heavy Systems","Тежки системи")}</h2>
   <p>{t(categoryProtocols.heavy[0],categoryProtocols.heavy[1])}</p>
   {heavyUnit(demolitionBot,"Бот за разрушаване",demolitionBotDetails)}
   {heavyUnit(missileCarrier,"Ракетоносец",missileCarrierDetails)}
   {heavyUnit(particleBlaster,label(particleBlaster.name),heavyUnitDetails(particleBlaster,[
    "Available to all factions. It is strongest against ground and ranged units. Place it behind the front row.",
    "Достъпно за всички нации. Най-силно е срещу сухопътни и стрелкови единици. Поставяйте го зад предния ред."
   ],allAttackUpgradeColumns))}
   {heavyUnit(orbitalStrikeBeacon,label(orbitalStrikeBeacon.name),heavyUnitDetails(orbitalStrikeBeacon,[
    "Available to all factions. It is strongest against mobile units and heavy systems. Place it behind the front row.",
    "Достъпен за всички нации. Най-силен е срещу мобилни единици и тежки системи. Поставяйте го зад предния ред."
   ],allAttackUpgradeColumns))}
  </>}
  {category?.id==="elite"&&<><h2>{t(category.en,category.bg)}</h2>{eliteUnitProfiles.map(eliteUnit)}</>}
  {section?.id==="skills"&&(nanoArmorSystems?<>
   <h2>{t("Nano Armor Systems","Системи за наноброня")}</h2>
   <p>{t("Longer-lasting units have a better chance to hold the battlefield and help secure victory. Nano Armor Systems strengthens the durability of your entire force.", "Колкото по-дълго единиците ви издържат на бойното поле, толкова по-голям е шансът да победите. Системите за наноброня повишават издръжливостта на цялата ви армия.")}</p>
   <p>{t("The protocol adds its percentage bonus to the health of every unit, across all groups.", "Протоколът добавя процентния си бонус към живота на всички ваши единици от всички групи.")}</p>
   <p>{t("Example: a Hover Drone Rider has 420 base health. At Elite level, Nano Armor Systems adds 30%, raising its health to 546 (420 + 30% × 420).", "Пример: Пилотът на ховърдрон има базов живот 420. При елитно ниво Системи за наноброня добавя 30% и го повишава до 546 (420 + 30% × 420).")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 20%","Напреднала: 20%")}</li><li>{t("Elite: 30%","Елитна: 30%")}</li></ul>
  </>:probabilityMatrix?<>
   <h2>{t("Probability Matrix","Матрица на вероятностите")}</h2>
   <p>{t("Probability Matrix gives your units a chance to avoid incoming damage, helping reduce losses and keep your army on the battlefield.","Матрицата на вероятностите дава шанс на единиците ви да избегнат част от входящите щети, което намалява загубите и помага на армията да остане на бойното поле.")}</p>
   <p>{t("For each incoming enemy volley, a random percentage of its damage is avoided. The result ranges from five percentage points below the protocol's maximum to that maximum. For example, at Elite level 10–15% of a volley is avoided; against 100 units, that is equivalent to 10–15 units avoiding the strike.","При всеки вражески залп се избягва случаен процент от щетите. Стойността е между пет процентни пункта под максимума на протокола и самия максимум. Например при елитно ниво се избягват 10–15% от залпа; при удар по 100 единици това е равностойно на 10–15 единици, избегнали удара.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 5%","Начална: 5%")}</li><li>{t("Advanced: 10%","Напреднала: 10%")}</li><li>{t("Elite: 15%","Елитна: 15%")}</li></ul>
  </>:neuralLearningMatrix?<>
   <h2>{t("Neural Learning Matrix","Невронна матрица за обучение")}</h2>
   <p>{t("Player rankings reflect the experience earned through game progress. Neural Learning Matrix increases experience gained from battles, troop training, unit upgrades and building construction.","Класирането на играчите отразява натрупания опит от развитието им в играта. Невронната матрица за обучение увеличава опита от битки, обучение на войски, подобрения на единици и строеж на сгради.")}</p>
   <p>{t("The protocol adds its percentage bonus to each experience award. For example, a 2,115 XP reward becomes 2,326 XP with the Initiate 10% bonus (rounded down).","Протоколът добавя процентния си бонус към всяка награда за опит. Например награда от 2 115 ОП става 2 326 ОП при началния бонус от 10% (закръгля се надолу).")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 20%","Напреднала: 20%")}</li><li>{t("Elite: 30%","Елитна: 30%")}</li></ul>
  </>:acceleratedTraining?<>
   <h2>{t("Accelerated Training","Ускорено обучение")}</h2>
   <p>{t("As your forces grow, you may need to train many units quickly, especially after a battle. Accelerated Training reduces the time required to train units in your queues.","С разрастването на армията може да се наложи да обучавате много единици бързо, особено след битка. Ускореното обучение намалява времето за обучение на единиците в опашките ви.")}</p>
   <p>{t("The protocol reduces training duration by its tier percentage. For example, a unit that takes 10 minutes to train takes 8 minutes with the Advanced 20% bonus.","Протоколът съкращава времето за обучение с процента за съответната степен. Например единица, която се обучава 10 минути, ще се обучава 8 минути при напредналия бонус от 20%.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 20%","Напреднала: 20%")}</li><li>{t("Elite: 30%","Елитна: 30%")}</li></ul>
  </>:deepCoreExtraction?<>
   <h2>{t("Deep Core Extraction","Дълбочинен добив")}</h2>
   <p>{t("Resource gathering expeditions can leave your forces occupied and exposed. Deep Core Extraction boosts your base's resource production, helping you gather resources without sending troops away from your defenses.","Експедициите за добив могат да ангажират войските ви и да ги оставят уязвими. Дълбочинният добив увеличава производството на ресурси в базата и помага да събирате повече, без да изпращате войници далеч от отбраната си.")}</p>
   <p>{t("In Colonize Mars, the protocol increases hourly production from all resource structures: Gold Synthesizer, Iron Driller, Water Extractor and Solar Array. For example, a structure producing 500 resources per hour produces 1,000 with the Elite 100% bonus.","В Colonize Mars протоколът увеличава почасовото производство на всички ресурсни сгради: Златен синтезатор, Железен сондаж, Водоизвличащ модул и Слънчев масив. Например сграда с добив 500 ресурса на час ще произвежда 1 000 при елитния бонус от 100%.")}</p>
   <p>{t("This version does not have independently controlled mine sites, so the protocol currently affects production from your base resource structures.","В тази версия няма отделни независими мини за превземане, затова протоколът засега влияе върху производството от ресурсните сгради в базата ви.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 20%","Начална: 20%")}</li><li>{t("Advanced: 50%","Напреднала: 50%")}</li><li>{t("Elite: 100%","Елитна: 100%")}</li></ul>
  </>:hyperdriveNavigation?<>
   <h2>{t("Hyperdrive Navigation","Хипердвигателна навигация")}</h2>
   <p>{t("Time is a key factor in every campaign. Hyperdrive Navigation increases army movement speed, helping units reach destinations sooner and improving your response time.","Времето е решаващ фактор във всяка кампания. Хипердвигателната навигация увеличава скоростта на придвижване на армията и помага на единиците да достигат целите си по-бързо и да реагират навреме.")}</p>
   <p>{t("The protocol increases movement speed for all units. Travel time is calculated from the improved speed: a one-minute trip takes 37.5 seconds with the Elite 60% speed bonus.","Протоколът увеличава скоростта на всички единици. Времето за път се изчислява според подобрената скорост: пътуване от една минута отнема 37,5 секунди при елитния бонус от 60%.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 20%","Начална: 20%")}</li><li>{t("Advanced: 40%","Напреднала: 40%")}</li><li>{t("Elite: 60%","Елитна: 60%")}</li></ul>
  </>:quantumLogistics?<>
   <h2>{t("Quantum Logistics","Квантова логистика")}</h2>
   <p>{t("A strong army and a growing base depend on a reliable economy. Resources are needed to construct buildings, upgrade units and train troops. Quantum Logistics is especially useful early in the game, when every resource helps.","Силната армия и развиващата се база зависят от надеждна икономика. Ресурсите са нужни за строеж на сгради, подобрения и обучение на войски. Квантовата логистика е особено полезна в началото, когато всеки ресурс помага.")}</p>
   <p>{t("The protocol increases production from every resource building: Gold Synthesizer, Iron Driller, Water Extractor and Solar Array. For example, 1,000 resources per hour become 1,300 with the Elite 30% bonus.","Протоколът увеличава добива от всички ресурсни сгради: Златен синтезатор, Железен сондаж, Водоизвличащ модул и Слънчев масив. Например добив от 1 000 ресурса на час става 1 300 при елитния бонус от 30%.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 20%","Напреднала: 20%")}</li><li>{t("Elite: 30%","Елитна: 30%")}</li></ul>
  </>:nanoRegeneration?<>
   <h2>{t("Nano Regeneration","Нанорегенерация")}</h2>
   <p>{t("Nano Regeneration can restore eligible casualties at the end of each round. Fractional recovery accumulates separately for each group.","Нанорегенерацията може да възстанови допустими загуби в края на всеки рунд. Дробният остатък се натрупва отделно за всяка група.")}</p>
   <p>{t("Regeneration normally uses the difference between the group’s strength at the start of the round after desertion and its strength after firing. If that starting count is not recorded for a defending group, regeneration uses its original deployed count minus deserters to calculate eligible losses.","Обикновено регенерацията се изчислява върху разликата между броя на бойците в групата в началото на рунда след дезертьорството и броя след стрелбата. Ако началният брой не е записан за защитна група, допустимите загуби се изчисляват спрямо първоначално разгърнатия брой без дезертьорите.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 5%","Начална: 5%")}</li><li>{t("Advanced: 10%","Напреднала: 10%")}</li><li>{t("Elite: 15%","Елитна: 15%")}</li></ul>
  </>:siegeEngineering?<>
   <h2>{t("Siege Engineering","Обсадно инженерство")}</h2>
   <p>{t("Siege forces deliver powerful attacks against fortified positions and support your army from a distance. Their slower movement makes careful planning important.","Обсадните сили нанасят мощни удари по укрепени позиции и подкрепят армията от разстояние. По-бавното им придвижване прави доброто планиране важно.")}</p>
   <p>{t("Siege Engineering increases the attack of every unit in the Siege group against all unit types. For example, a siege unit with 180 base attack gains 30% at Elite level, raising its attack to 234 (180 + 30% × 180).","Обсадното инженерство увеличава атаката на всички единици от група Обсада срещу всички видове единици. Например обсадна единица с базова атака 180 получава 30% при елитно ниво и атаката ѝ става 234 (180 + 30% × 180).")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 20%","Напреднала: 20%")}</li><li>{t("Elite: 30%","Елитна: 30%")}</li></ul>
  </>:assaultMobility?<>
   <h2>{t("Assault Mobility","Щурмова мобилност")}</h2>
   <p>{t("Mobile units are fast and durable, making them effective at breaking through enemy lines and reaching vulnerable targets. The attack protocol depends on the unit: most use Assault Mobility, while the Mech Walker uses Precision Targeting.","Мобилните единици са бързи и издръжливи. Те могат бързо да пробият вражеската линия и да достигнат уязвимите цели. Протоколът за атака зависи от единицата: повечето използват Щурмова мобилност, а Бойният мех — Прецизно прицелване.")}</p>
   <p>{t("Assault Mobility increases the attack of the Rover Scout, Hoverbike Rider and Hover Drone Rider. The Mech Walker receives the Precision Targeting attack bonus.","Щурмовата мобилност увеличава атаката на Разузнавателния роувър, Пилота на ховърбайк и Пилота на ховърдрон. Бойният мех получава бонус към атаката от Прецизно прицелване.")}</p>
   <p>{t("The protocol adds its percentage bonus to the base attack of the Rover Scout, Hoverbike Rider and Hover Drone Rider against every unit type. The Mech Walker’s attack is improved by Precision Targeting.","Протоколът добавя бонуса си към базовата атака на Разузнавателния роувър, Пилота на ховърбайк и Пилота на ховърдрон срещу всички видове единици. Атаката на Бойния мех се подобрява чрез Прецизно прицелване.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 25%","Напреднала: 25%")}</li><li>{t("Elite: 40%","Елитна: 40%")}</li></ul>
  </>:precisionTargeting?<>
   <h2>{t("Precision Targeting","Прецизно прицелване")}</h2>
   <p>{t("Ranged units are an important part of a balanced army. They can strike enemies from a distance before they reach your lines. Keep them behind Ground and Mobile units so they are protected from enemy attacks.","Стрелковите единици са важна част от балансираната армия. Те могат да атакуват врага от разстояние, преди да достигне редиците ви. Дръжте ги зад сухопътните и мобилните единици, за да бъдат защитени от противниковите атаки.")}</p>
   <p>{t("Precision Targeting increases the attack of all units in the Ranged group. The listed percentage is added to each unit’s base attack against every unit type.","Прецизно прицелване увеличава атаката на всички единици от група Стрелкови. Посоченият процент се добавя към базовата им атака срещу всички видове единици.")}</p>
   <p>{t("Example: if a ranged unit has 45 base attack against Ground units, Elite Precision Targeting adds 60%, increasing it to 72 (45 + 60% × 45). The same bonus applies to its attack against every other unit type.","Пример: ако стрелкова единица има базова атака 45 срещу сухопътни единици, елитното Прецизно прицелване добавя 60% и я повишава до 72 (45 + 60% × 45). Същият бонус важи и за атаката ѝ срещу всички останали видове единици.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 20%","Начална: 20%")}</li><li>{t("Advanced: 40%","Напреднала: 40%")}</li><li>{t("Elite: 60%","Елитна: 60%")}</li></ul>
  </>:combatAugmentation?<><h2>{t("Combat Augmentation","Бойно усилване")}</h2>
   <p>{t("Infantry is the backbone of an army. These fighters combine solid attack and health with low population cost, and can be decisive in battle. Place them in the front rows to keep aggressive enemies away from your ranged units. Combat Augmentation is especially useful if you rely on infantry.","Пехотата е гръбнакът на армията. Тези бойци съчетават добра атака и живот с ниска цена на население и могат да бъдат решаващи в битка. Поставяйте ги на предните редове, за да държат агресивните противници далеч от стрелковите ви единици. Бойно усилване е особено полезно, ако разчитате на пехота.")}</p>
   <p>{t("The protocol adds the listed percentage to both the attack and health of all your infantry units. In the current game, it applies to all units in the Infantry group.","Протоколът добавя посочения процент към атаката и живота на всички ваши пехотни единици. В текущата версия на играта той важи за всички единици от група Пехота.")}</p>
   <p>{t("Example: Exo-Soldier has 80 base health. At Elite level, Combat Augmentation adds 40%, raising its health to 112 (80 + 40% × 80). Its base attack against cavalry is 40; the same bonus raises it to 56 (40 + 40% × 40).","Пример: Базовото живот на Екзовойника е 80. При елитно ниво Бойно усилване добавя 40% и повишава живота му до 112 (80 + 40% × 80). Базовата атака на Екзовойника срещу мобилни единици е 40; същият бонус я повишава до 56 (40 + 40% × 40).")}</p>
   <p>{t("Some special units in Colonize Mars also receive this protocol bonus. Those units are not part of the current roster.","В Colonize Mars някои специални единици също получават бонус от този протокол. Те не са част от текущия набор от войски.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 10%","Начална: 10%")}</li><li>{t("Advanced: 25%","Напреднала: 25%")}</li><li>{t("Elite: 40%","Елитна: 40%")}</li></ul>
  </>:neuralCommand?<><h2>{t("Neural Command","Невронно командване")}</h2>
   <p>{t("At the start of every round, the weaker side loses active troops equal to the difference between the sides’ effective Neural Command percentages. Equal bonuses cancel. Boots and opposing gloves adjust the effective bonus in percentage points. When reinforcements are present, each side uses the strongest effective bonus among commanders whose troops are still fighting.","В началото на всеки рунд част от действащите войски на по-слабата страна се оттеглят според разликата в ефективните проценти на Невронно командване. Равните бонуси се неутрализират. Ботушите и противниковите ръкавици променят ефективния бонус в процентни пункта. При подкрепления всяка страна използва най-силния ефективен бонус сред командирите, чиито войски още се сражават.")}</p>
   <p>{t("For example, Elite 6% against Initiate 2% means 4% of the weaker side’s remaining active troops leave that round. The game rounds down to whole troops for each owner. Deserters return alive after combat and do not count as casualties, hospital wounds, regeneration, combat XP or loot capacity.","Например елитна степен с 6% срещу начална с 2% означава, че 4% от оставащите действащи войски на по-слабата страна се оттеглят през рунда. Броят се закръгля надолу до цели единици за всеки собственик. Дезертьорите се връщат живи след битката и не се броят за загуби, ранени, регенерация, боен опит или товароносимост за плячка.")}</p>
   <h3>{t("Protocol bonuses","Бонуси на протокола")}</h3><ul><li>{t("Initiate: 2%","Начална: 2%")}</li><li>{t("Advanced: 4%","Напреднала: 4%")}</li><li>{t("Elite: 6%","Елитна: 6%")}</li></ul>
  </>:<><h2>{t(section.en,section.bg)}</h2><p style={{padding:14,background:"#172432",border:"1px solid #54758a",borderRadius:10}}>{t("Allocate Protocol Points (PP) to improve commander protocols. Each protocol has three tiers: Initiate, Advanced and Elite. Their bonuses are listed below in tier order.","Разпределяй точки за протоколи (ТП), за да подобряваш протоколите на командира. Всеки протокол има три степени: начална, напреднала и елитна. Бонусите по-долу са подредени по степени.")}<br/>{t("Upgrade costs: Initiate 1 PP · Advanced 2 PP · Elite 3 PP.","Цена за подобрение: Начална 1 ТП · Напреднала 2 ТП · Елитна 3 ТП.")}</p><div style={cardGrid}>{commanderProtocols.map(item=><article key={item.en} style={{padding:14,background:"#172432",border:"1px solid #54758a",borderRadius:10}}>{["Neural Command","Combat Augmentation","Precision Targeting","Assault Mobility","Nano Armor Systems","Hyperdrive Navigation","Quantum Logistics","Nano Regeneration","Siege Engineering","Probability Matrix","Neural Learning Matrix","Accelerated Training","Deep Core Extraction"].includes(item.en)?<button onClick={()=>setSelectedProtocol(item.en)} style={{display:"block",width:"100%",padding:0,textAlign:"left",color:"inherit",background:"none",border:0,cursor:"pointer"}}><h3 style={{marginTop:0,textDecoration:"underline"}}>{t(item.en,item.bg)}</h3></button>:<h3 style={{marginTop:0}}>{t(item.en,item.bg)}</h3>}<p>{t(item.effectEn,item.effectBg)} · {t("bonus","бонус")}</p><p><strong>{t("Tier bonuses","Бонуси по степени")}:</strong> {item.values.map(v=>v+"%").join(" / ")}</p><p style={{opacity:.8,fontSize:13}}>{t("Initiate / Advanced / Elite","Начална / Напреднала / Елитна")}</p></article>)}</div></>)}{page==="orange-empire"&&<article style={{padding:16,border:"1px solid #e77d25",borderRadius:10,background:"#172432"}}><h2 style={{color:"#ff9a45"}}>🟠 {label("The Orange Empire")}</h2><ImperialRallyRules /><h3>{t("A new alien civilization","Нова извънземна цивилизация")}</h3><p>{t("Ten autonomous alien commanders will inhabit Mars, develop their bases, economy, armies, Cyber Knights and commander protocols. Their level ceiling will be five levels above the human maximum. Their heavily defended bases will be extremely difficult to conquer early in the game.","Десет автономни извънземни командири ще населяват Марс и ще развиват своите бази, икономика, армии, Cyber Knight и протоколи. Максималното им ниво ще бъде с пет нива над човешкия максимум. В началото техните силно защитени бази ще бъдат изключително трудни за превземане.")}</p><OrangeEmpireRules /><h3>{t("The Emperor and the Space Base","Императорът и Космическата база")}</h3><p>{t("Once Space Base construction begins, alliance bases become strategic targets. Humanity must cooperate to defend its future.","При започване на строежа на Космическата база алиансовите бази ще се превърнат в стратегически цели. Човечеството трябва да се обедини, за да защити бъдещето си.")}</p><p>{t("Details may change during development and balancing.","Подробностите могат да се променят по време на разработката и балансирането.")}</p></article>}{section&&section.id!=="faq"&&section.id!=="orange-empire"&&section.id!=="units"&&section.id!=="skills"&&section.id!=="buildings"&&<><h2>{t(section.en,section.bg)}</h2><p style={{padding:14,background:"#172432",border:"1px solid #54758a",borderRadius:10}}>{section.id==="knight"?t("Cyber Knight information will be added later.","Информацията за Cyber Knight ще бъде добавена по-късно."):section.id==="campaigns"?t("Campaign types and details will be added here later.","Тук по-късно ще добавим видовете кампании и подробности за тях."):t("Information for this section will be added later.","Информацията за този раздел ще бъде добавена по-късно.")}</p></>}
  </div></div>
 </div>;
}
