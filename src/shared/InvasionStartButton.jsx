import {canManageAlliance} from "./alliancePermissions";
import React, {useCallback,useEffect,useState} from "react";
import {useLanguage} from "../language";

export const canLeadInvasion=canManageAlliance;

export default function InvasionStartButton({api,userId,headers,role,status,onRefresh,showAttempts=false}) {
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
    if(status!==undefined||(!showAttempts&&!canLeadInvasion(role)))return;
    const controller=new AbortController();
    const refresh=()=>refreshAllianceStatus(controller.signal).catch(()=>{
      if(!controller.signal.aborted)setStatusFailed(true);
    });
    void refresh();
    const timer=setInterval(refresh,10000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[refreshAllianceStatus,role,status,showAttempts]);

  const current=status===undefined?allianceStatus:status;
  const attempts=current?.alliance?.testAttempts;
  const leader=canLeadInvasion(role);
  if(!leader&&!attempts)return null;
  const allowed=leader&&!(status===undefined&&statusFailed)&&current?.alliance?.canStart===true;
  const reason=allowed?"":status===undefined&&statusFailed
    ? t("Invasion status is unavailable.","Състоянието на нашествието не е достъпно.")
    : attempts?.blocked?label("An invasion run is already in progress.")
      : attempts?.remaining===0?label("No invasion test attempts remain.")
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
        method:"POST",headers,body:JSON.stringify({userId:Number(userId),testAttempt:attempts?.remaining}),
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
    {attempts&&<p style={{margin:"6px 0"}}>{t("Remaining test attempts","Оставащи тестови опити")}: <strong>{attempts.remaining}/{attempts.total}</strong></p>}
    {leader&&<button type="button" disabled={busy||!allowed} onClick={start} style={{minHeight:40,maxWidth:"100%",whiteSpace:"normal"}}>
      {busy?t("Starting…","Стартиране…"):t("Start for my alliance","Стартирай за алианса")}
    </button>}
    {leader&&reason&&<p style={{margin:"6px 0"}}>{reason}</p>}
    {notice&&<p role="status" style={{margin:"6px 0"}}>{notice}</p>}
  </div>;
}
