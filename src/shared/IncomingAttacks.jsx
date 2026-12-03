import React,{useEffect,useState} from "react";
import {useLanguage} from "../language";

export function IncomingAttackTiming({arrival,offset=0,population}) {
  const {t,locale}=useLanguage();
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const seconds=Math.max(0,Math.ceil((arrival-clock-offset)/1000));
  const countdown=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(value=>String(value).padStart(2,"0")).join(":");
  return <span style={{overflowWrap:"anywhere"}}>
    {population!=null&&<><strong>{t("Population","Популация")} {Number(population).toLocaleString(locale)}</strong>{" · "}</>}
    {seconds>0?t("Arrives in","Пристига след")+" "+countdown:t("Awaiting battle result","Изчаква се резултатът от битката")}
    {" · "}{t("Arrival","Пристигане")}{" "}
    <time dateTime={new Date(arrival).toISOString()}>{new Date(arrival).toLocaleString(locale,{timeZone:"UTC",dateStyle:"short",timeStyle:"medium"})} UTC</time>
  </span>;
}

export function incomingAttacker(attack,t) {
  if(attack.faction!=="orange")return attack.attacker;
  return attack.commander_id===10?t("Orange Empire Emperor","Императорът на Orange Empire"):
    t("Orange Empire commander","Командир на Orange Empire")+" "+attack.commander_id;
}
