import React, {useCallback,useEffect,useState} from "react";
import {useLanguage} from "../language";

export const canLeadInvasion=role=>role==="Leader"||role==="Co-Leader";

export default function InvasionStartButton({api,userId,headers,role,status,onRefresh}) {
  const {t,label}=useLanguage();
  const [allianceStatus,setAllianceStatus]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [statusFailed,setStatusFailed]=useState(false);
  const authorization=headers?.Authorization;
  const refreshAllianceStatus=useCallback(async signal=>{
    const response=await fetch(api+"/events/"+encodeURIComponent(userId),{headers:{Authorization:authorization},cache:"no-store",signal});
    if(!response.ok)throw Error("Events unavailable.");
    const result=await response.json();
    setAllianceStatus(result.saturdayInvasion);
    setStatusFailed(false);
  },[api,userId,authorization]);
  useEffect(()=>{
    if(status!==undefined||!canLeadInvasion(role))return;
    const controller=new AbortController();
    const refresh=()=>refreshAllianceStatus(controller.signal).catch(()=>{
      if(!controller.signal.aborted)setStatusFailed(true);
    });
    void refresh();
    const timer=setInterval(refresh,10000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[refreshAllianceStatus,role,status]);

  if(!canLeadInvasion(role))return null;
  const current=status===undefined?allianceStatus:status;
  const allowed=!(status===undefined&&statusFailed)&&current?.alliance?.canStart===true;
  const reason=allowed?"":status===undefined&&statusFailed
    ? t("Invasion status is unavailable.","Състоянието на нашествието не е достъпно.")
    : !current?t("Checking invasion status…","Проверка на състоянието на нашествието…")
      : !current.active?label("The Saturday invasion can only be started on Saturday (UTC).")
        : current.alliance?.run?label("Your alliance has already started this Saturday's invasion.")
          : t("The alliance cannot start the invasion right now.","Алиансът не може да стартира нашествието в момента.");
  const start=async()=>{
    if(busy||!allowed)return;
    setBusy(true);
    setNotice("");
    try{
      const response=await fetch(api+"/events/saturday-invasion/start",{
        method:"POST",headers,body:JSON.stringify({userId:Number(userId)}),
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.message||"The event could not be started.");
      setNotice(t("Event started for your alliance.","Събитието е стартирано за алианса."));
    }catch(error){setNotice(label(error.message));}
    finally{
      try{
        if(onRefresh)await onRefresh();
        else await refreshAllianceStatus();
      }catch{
        if(status===undefined)setStatusFailed(true);
      }
      setBusy(false);
    }
  };
  return <div style={{marginTop:8}}>
    <button type="button" disabled={busy||!allowed} onClick={start} style={{minHeight:40,maxWidth:"100%",whiteSpace:"normal"}}>
      {busy?t("Starting…","Стартиране…"):t("Start for my alliance","Стартирай за алианса")}
    </button>
    {reason&&<p style={{margin:"6px 0"}}>{reason}</p>}
    {notice&&<p role="status" style={{margin:"6px 0"}}>{notice}</p>}
  </div>;
}
