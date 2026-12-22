import {keys as alienBattleItemKeys} from "../shared/alienBattleItems";
import {isBulkConsumable} from "../shared/inventoryActivation";
import marketProducts from "../shared/allianceMarket";
import ChangeUsername from "../shared/ChangeUsername";
import { useLanguage } from "../language";
import React,{useEffect,useState,useCallback,useRef} from "react";
import unitEconomy from "../shared/unitEconomy";
import goldIcon from "../images/gold.png";
import ironIcon from "../images/iron.png";
import waterIcon from "../images/water.png";
import solarIcon from "../images/solar.png";
import marketItemIcon from "../images/hq-icon.png";
const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
const names=["Gold","Iron","Water","Solar"];
const headers=()=>({Authorization:"Bearer "+sessionStorage.getItem("authToken")});
const resourceIcons={Gold:goldIcon,Iron:ironIcon,Water:waterIcon,Solar:solarIcon};
const marketItems=[
  {id:"rename_commander",label:marketProducts.rename_commander.label,bulgarianLabel:marketProducts.rename_commander.bg,icon:marketItemIcon},
  {id:"protocol_reset",label:"Protocol Reset",description:"Refunds all allocated Commander Protocol points. You can use it after active combat missions end.",bulgarianLabel:"Нулиране на протоколите",bulgarianDescription:"Възстановява всички разпределени точки за командирски протоколи. Можеш да го използваш след края на активните бойни мисии.",icon:marketItemIcon},
  {id:"landing",label:"Mars Landing Token (1 token)",description:"Adds one Mars Landing Token to your account.",bulgarianLabel:"Жетон за кацане на Марс (1 жетон)",bulgarianDescription:"Добавя жетон за кацане на Марс към акаунта ти.",icon:marketItemIcon},
  {id:"landing_pack",label:marketProducts.landing_pack.label,bulgarianLabel:marketProducts.landing_pack.bg,
    description:"Adds 50 Mars Landing Tokens per pack to your account.",bulgarianDescription:"Добавя 50 жетона за кацане на Марс за всеки активиран пакет.",icon:marketItemIcon},
  {id:"attack",label:"Army Attack +10% (1h)",description:"Increases army attack for one hour.",bulgarianLabel:"Атака на армията +10% (1 ч.)",bulgarianDescription:"Увеличава атаката на армията за един час.",icon:marketItemIcon},
  {id:"health",label:"Army Health +10% (1h)",description:"Increases army health for one hour.",bulgarianLabel:"Живот на армията +10% (1 ч.)",bulgarianDescription:"Увеличава живота на армията за един час.",icon:marketItemIcon},
  {id:"protection",label:"Plasma Shield (24h)",description:"Surrounds your base with a protective plasma bubble for 24 hours.",bulgarianLabel:"Плазмен щит (24 ч.)",bulgarianDescription:"Обгръща базата ти със защитен плазмен балон за 24 часа.",icon:marketItemIcon},
  {id:"alien_double_reward",label:marketProducts.alien_double_reward.label,bulgarianLabel:marketProducts.alien_double_reward.bg,icon:marketItemIcon,
    description:"Select it when sending an Alien Base attack. One item doubles all earned rewards and is consumed even on defeat.",
    bulgarianDescription:"Избери го при изпращане на атака срещу извънземна база. Един предмет удвоява всички спечелени награди и се изразходва дори при загуба."},
  ...alienBattleItemKeys.map(id=>({
    id,label:marketProducts[id].label,bulgarianLabel:marketProducts[id].bg,russianLabel:marketProducts[id].ru,
    icon:(process.env.PUBLIC_URL||"")+"/alliance-art/market-"+id+".webp",
    description:"Select this item when sending an Alien Base attack.",
    bulgarianDescription:"Избери предмета при изпращане на атака срещу извънземна база.",
    russianDescription:"Выберите предмет при отправке атаки на базу пришельцев.",
  })),
  ...Object.entries(marketProducts).filter(([,item])=>item.effect).map(([id,item])=>({
    id,label:item.label,bulgarianLabel:item.bg,russianLabel:item.ru,icon:marketItemIcon,
    description:item.hours?"Reduces active hospital treatment time.":item.percent
      ? "Lasts eight hours. Only the strongest active bonus for this activity applies."
      : "Adds one attempt after the regular daily attempts are used. Normal access requirements still apply.",
    bulgarianDescription:item.hours?"Намалява времето за активно лечение в болницата.":item.percent
      ? "Действа осем часа. За тази дейност важи само най-силният активен бонус."
      : "Добавя един опит след изчерпване на дневните опити. Условията за достъп остават в сила."
  }))
];
export default function Inventory(){
  const {locale, t , label: localLabel} = useLanguage();
  const [tab,setTab]=useState("resources");
  const [reserve,setReserve]=useState(null);
  const [progress,setProgress]=useState(null);
  const [amounts,setAmounts]=useState({});
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [selectedItem,setSelectedItem]=useState(null);
  const [itemAmount,setItemAmount]=useState("1");
  const pendingActivation=useRef(null);
  const activating=useRef(false);
  const userId=sessionStorage.getItem("userId");
  const refresh=useCallback(async()=>{
    if(!userId)return;
    try{
      const requestHeaders=headers();
      const [a,b]=await Promise.all([fetch(api+"/inventory/"+encodeURIComponent(userId),{headers:requestHeaders,cache:"no-store"}),fetch(api+"/get-progress/"+encodeURIComponent(userId),{headers:requestHeaders,cache:"no-store"})]);
      if(!a.ok||!b.ok)throw Error("Unable to load inventory.");
      setReserve(await a.json());setProgress((await b.json()).gameProgress);
    }catch(e){setMessage(e.message);}
  },[userId]);
  useEffect(()=>{refresh();window.addEventListener("game-progress-updated",refresh);return()=>window.removeEventListener("game-progress-updated",refresh);},[refresh]);
  const withdraw=async(kind,name,available)=>{
    const amount=Number(amounts[kind+name]||0);
    if(!Number.isSafeInteger(amount)||amount<1||amount>available){setMessage("Enter a valid amount within your reserve.");return;}
    setBusy(true);setMessage("");
    try{
      const r=await fetch(api+"/inventory/withdraw",{method:"POST",headers:{...headers(),"Content-Type":"application/json"},body:JSON.stringify({userId,kind,name,amount})});
      const d=await r.json();if(!r.ok)throw Error(d.message||"Withdrawal failed.");
      setReserve(d.inventory);setProgress(p=>({...p,resources:d.resources,army:d.army}));
      sessionStorage.setItem("resources",JSON.stringify(d.resources));
      window.dispatchEvent(new Event("game-progress-updated"));
      setAmounts(p=>({...p,[kind+name]:""}));setMessage(amount+" "+name+" transferred to your base.");
    }catch(e){setMessage(e.message);}finally{setBusy(false);}
  };
  const activateItem=async(item,amount)=>{
    if(activating.current)return;
    activating.current=true;
    if(pendingActivation.current?.item!==item||pendingActivation.current?.amount!==amount){
      pendingActivation.current={item,amount,requestId:crypto.randomUUID()};
    }
    setBusy(true);setMessage("");
    try{
      const {requestId}=pendingActivation.current;
      const r=await fetch(api+"/inventory/use-item",{method:"POST",headers:{...headers(),"Content-Type":"application/json"},body:JSON.stringify({userId,item,amount,requestId})});
      const d=await r.json();
      if(r.ok||r.status>=400&&r.status<500)pendingActivation.current=null;
      if(!r.ok){
        if(r.status===400)await refresh();
        throw Error(d.message||"Item could not be used.");
      }
      setReserve(d.inventory);setSelectedItem(null);setItemAmount("1");
      setMessage(d.alreadyActivated?t("This activation was already completed.","Това активиране вече е изпълнено."):t("Items activated","Активирани предмети","Предметов активировано")+" · "+amount.toLocaleString(locale));
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch(e){setMessage(e.message);}finally{activating.current=false;setBusy(false);}
  };
  const itemCount=id=>Number(id==="fortress_attempt"?reserve?.fortressItems:reserve?.items?.[id])||0;
  const card={padding:12,border:"1px solid #4a6c83",background:"#172c40",borderRadius:8};
  const button={padding:"8px 12px",background:"#205c78",border:"1px solid #668ba3",borderRadius:6,color:"white",cursor:"pointer"};
  const rows=tab==="resources"?names:Object.values(unitEconomy.categories).flat().filter(n=>Number(reserve?.army?.[n]||0)>0);
  return <div style={{color:"white"}}>
    <p>{t("Inventory is your separate emergency reserve. Building, training and combat use only resources and troops already in your base.","Инвентарът е отделен резерв. Строежът, обучението и битките използват само ресурсите и войските в базата.")}</p>
    <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16}}>
      {["resources","army","items","boosters"].map(tabKey=><button key={tabKey} style={{...button,background:tab===tabKey?"#26765e":"#20384d"}} onClick={()=>setTab(tabKey)}>{tabKey==="resources"?localLabel("Resources"):tabKey==="army"?localLabel("Army"):tabKey==="items"?t("Market Items","Предмети от пазара"):localLabel("Boosters")}</button>)}
    </div>
    {message&&<p role="status">{localLabel(message)}</p>}
    {!reserve&&<p>{t("Loading inventory...","Зареждане на инвентара…")}</p>}
    {reserve&&(tab==="resources"||tab==="army")&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:10}}>
      {rows.map(name=>{
        const kind=tab;const count=Number(reserve[kind]?.[name]||0);
        return <div key={name} style={card}><img src={resourceIcons[name]} alt="" width="42" height="42" style={{objectFit:"contain",verticalAlign:"middle",marginRight:8}}/><strong>{localLabel(name)}</strong>
          <p>{t("In inventory:","В инвентара:")} <b>{count.toLocaleString(locale)}</b></p>
          <p>{t("In base:","В базата:")} {Number((kind==="resources"?progress?.resources:progress?.army)?.[name]||0).toLocaleString(locale)}</p>
          <div style={{display:"flex",gap:6}}>
            <input aria-label={"Withdraw "+name} type="number" min="1" max={count} value={amounts[kind+name]||""} onChange={e=>setAmounts(v=>({...v,[kind+name]:e.target.value}))} style={{width:85}}/>
            <button disabled={busy||count<1} style={button} onClick={()=>withdraw(kind,name,count)}>{t("Withdraw","Изтегли")}</button>
            <button disabled={busy||count<1} style={button} onClick={()=>setAmounts(v=>({...v,[kind+name]:String(count)}))}>{t("Max","Макс.")}</button>
          </div>
        </div>;
      })}
      {!rows.length&&<p>{t("No reserve troops. Troops earned as rewards will appear here.","Няма резервни войски. Тук се появяват войските от награди.")}</p>}
    </div>}
    {reserve&&tab==="items"&&<div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:10}}>
        {marketItems.filter(item=>item.id!=="landing"||Number(reserve.items?.landing)>0).map(item=>{const count=itemCount(item.id),selected=selectedItem===item.id;return <div role="button" tabIndex={0} key={item.id} onClick={()=>{setSelectedItem(item.id);setItemAmount("1");}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedItem(item.id);setItemAmount("1");}}} aria-pressed={selected} style={{...card,textAlign:"left",color:"white",cursor:"pointer",border:selected?"2px solid #83e6ff":"1px solid #4a6c83",opacity:count?1:.65}}>
          <img src={item.icon} alt="" width="64" height="64" style={{objectFit:"contain",display:"block",margin:"0 auto 8px"}}/>
          <strong>{t(item.label,item.bulgarianLabel,item.russianLabel)}</strong>
          <p style={{marginBottom:0}}>{t("In inventory:","В инвентара:")} <b>{count.toLocaleString(locale)}</b></p>
        </div>})}
      </div>
      {reserve.extraAttempts&&<p>
        {t("Extra Labyrinth battles","Допълнителни битки в Лабиринта","Дополнительные бои в Лабиринте")} · {reserve.extraAttempts.labyrinth.toLocaleString(locale)}
        {" / "}{t("Recovered Fortress attempts","Възстановени опити в Крепостта","Восстановленные попытки в крепости")} · {reserve.extraAttempts.fortress.toLocaleString(locale)}
      </p>}
      {!marketItems.some(item=>itemCount(item.id)>0)&&<p>{t("No alliance market items in inventory.","Нямаш предмети от алиансния пазар в инвентара.")}</p>}
      {selectedItem&&(()=>{const item=marketItems.find(entry=>entry.id===selectedItem),count=itemCount(selectedItem);if(!item||count<1)return null;
        if(item.id==="alien_double_reward"||alienBattleItemKeys.includes(item.id))return <section style={{...card,marginTop:14}}>
          <h3>{t(item.label,item.bulgarianLabel,item.russianLabel)}</h3>
          <p>{t(item.description,item.bulgarianDescription,item.russianDescription)}</p>
        </section>;
        if(item.id==="rename_commander")return <section style={{...card,marginTop:14,border:"1px solid #83e6ff"}}>
          <h3>{t(item.label,item.bulgarianLabel,item.russianLabel)}</h3>
          <ChangeUsername api={api} eligible consumeItem onCancel={()=>setSelectedItem(null)} onChanged={result=>{
            setReserve(result.inventory);setSelectedItem(null);setMessage(t("Username changed.","Потребителското име е променено."));
          }}/>
        </section>;
        const amount=Number(itemAmount),bulk=isBulkConsumable(item.id);
        const maximum=Math.min(count,reserve.activationLimits?.[item.id]??count,bulk?(item.id==="alien_attempt"?Infinity:10000):1);
        return <section style={{...card,marginTop:14,border:"1px solid #83e6ff"}}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <img src={item.icon} alt="" width="72" height="72" style={{objectFit:"contain"}}/>
          <div><h3 style={{margin:"0 0 6px"}}>{t(item.label,item.bulgarianLabel,item.russianLabel)}</h3><div>{t(item.description,item.bulgarianDescription,item.russianDescription)}</div></div>
        </div>
        {bulk&&maximum>0&&<fieldset disabled={busy} style={{margin:"14px 0 0",padding:0,border:0,minWidth:0}}>
          <legend>{t("How many items do you want to activate?","Колко предмета искаш да активираш?")}</legend>
          <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:6,marginTop:6}}>
            <button type="button" style={button} aria-label={t("Decrease quantity","Намали количеството")} disabled={amount<=1} onClick={()=>setItemAmount(String(Math.max(1,Math.min(maximum,Math.floor(amount)||1)-1)))}>−</button>
            <input aria-label={t("Activation quantity","Количество за активиране")} type="number" inputMode="numeric" min="1" max={maximum} step="1" onBlur={()=>setItemAmount(String(Math.max(1,Math.min(maximum,Math.floor(amount)||1))))} value={itemAmount} onChange={event=>{const value=event.target.value;setItemAmount(Number(value)>maximum?String(maximum):value);}} style={{width:"5rem",maxWidth:"100%",padding:8,boxSizing:"border-box"}}/>
            <button type="button" style={button} aria-label={t("Increase quantity","Увеличи количеството")} disabled={amount>=maximum} onClick={()=>setItemAmount(String(Math.min(maximum,Math.max(1,(Math.floor(amount)||0)+1))))}>+</button>
            <button type="button" style={button} onClick={()=>setItemAmount(String(maximum))}>{t("MAX","МАКС.")}</button>
          </div>
        </fieldset>}
        <p>{t("Available:","Налични:")} {count.toLocaleString(locale)} · {t("Eligible now","Могат да се активират сега","Доступно для активации сейчас")} {maximum.toLocaleString(locale)}</p>
        {bulk&&maximum>0&&Number.isSafeInteger(amount)&&amount>=1&&amount<=maximum&&<p>
          {t("Selected","Избрани","Выбрано")} {amount.toLocaleString(locale)} · {t("Stock after activation","Наличност след активиране","Остаток после активации")} {(count-amount).toLocaleString(locale)}
        </p>}
        <button type="button" disabled={busy||!Number.isSafeInteger(amount)||amount<1||amount>maximum} style={button} onClick={()=>activateItem(selectedItem,amount)}>{t("Confirm and activate","Потвърди и активирай")}</button>
      </section>})()}
    </div>}
    {reserve&&tab==="boosters"&&<div style={card}>
      <strong>{t("Universal Forge","Универсални точки за изковаване")}</strong>
      <p>{t("In inventory:","В инвентара:")} <b>{Number(reserve.boosters?.universalForge || 0).toLocaleString(locale)}</b></p>
      <p>{t("Use these points to upgrade any equipment slot in Cyber Knight. Slot points are spent first.","Използвай ги за подобрения на екипировката на Cyber Knight. Първо се харчат точките за слота.")}</p>
    </div>}
  </div>;
}
