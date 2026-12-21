import React,{useState} from "react";
import {useLanguage} from "../language";
import {cargoDepotLimits} from "./unitEconomy";

const emptyAmounts={Gold:"",Iron:"",Water:"",Solar:""};
const resourceNames={Gold:"Злато",Iron:"Желязо",Water:"Вода",Solar:"Слънчева енергия"};

export function canSendResources(recipient,userId){
  const id=Number(recipient?.id);
  return !recipient?.npc&&Number.isSafeInteger(id)&&id>0&&id!==Number(userId);
}

export default function ResourceTransferForm({recipient,cargoDepotLevel,cargoLimits,api,onSent}){
  const {t,locale,label}=useLanguage();
  const [amounts,setAmounts]=useState(emptyAmounts);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const userId=Number(sessionStorage.getItem("userId"));
  const limits=cargoLimits??cargoDepotLimits(cargoDepotLevel);
  const total=Object.values(amounts).reduce((sum,value)=>sum+(Number(value)||0),0);

  async function send(event){
    event.preventDefault();
    if(busy||!canSendResources(recipient,userId))return;
    const resources=Object.fromEntries(Object.entries(amounts).map(([key,value])=>[key,Number(value)]));
    if(!Object.values(resources).every(value=>Number.isSafeInteger(value)&&value>=0)||total<1||total>limits.transaction){
      setNotice(t("Enter a whole amount within your Cargo Depot capacity.","Въведи цяло количество в рамките на капацитета на Товарното депо."));
      return;
    }
    setBusy(true);
    setNotice("");
    try{
      const response=await fetch(api+"/players/send-resources",{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({userId,recipientId:Number(recipient.id),resources})
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.message||"Resource transfer failed.");
      const confirmation=t("Resources sent! Daily remaining: ","Ресурсите са изпратени! Оставащ дневен лимит: ")+Number(result.dailyRemaining).toLocaleString(locale);
      setAmounts(emptyAmounts);
      setNotice(confirmation);
      onSent?.(confirmation);
      window.dispatchEvent(new Event("game-progress-updated"));
    }catch(error){
      setNotice(error.message);
    }finally{
      setBusy(false);
    }
  }

  if(!canSendResources(recipient,userId))return null;
  return <form onSubmit={send} style={{width:"100%",minWidth:0,boxSizing:"border-box",padding:12,border:"1px solid #5b8297",borderRadius:8}}>
    <strong>{t("Send resources to","Изпрати ресурси на")} {recipient.username}</strong>
    <p>{t("Daily transfer limit","Дневен лимит за изпращане на ресурси")}: {limits.daily.toLocaleString(locale)} · 00:00 UTC</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
      {Object.keys(emptyAmounts).map(key=><label key={key}>{t(key,resourceNames[key])}<input type="number" min="0" max={limits.transaction} step="1" value={amounts[key]} onChange={event=>setAmounts(old=>({...old,[key]:event.target.value}))} style={{display:"block",width:"100%",boxSizing:"border-box"}}/></label>)}
    </div>
    <p>{t("Total","Общо")}: {total.toLocaleString(locale)} / {limits.transaction.toLocaleString(locale)}</p>
    <button type="submit" disabled={busy}>{busy?t("Sending...","Изпращане..."):t("Confirm transfer","Потвърди изпращането")}</button>
    {notice&&<p role="status">{label(notice)}</p>}
  </form>;
}
