import React,{useEffect,useState} from "react";
import {useLanguage} from "../language";

export default function ReportShare({api,userId,type,id,forward=false}) {
  const {t,label,language}=useLanguage();
  const [open,setOpen]=useState(false);
  const [preview,setPreview]=useState(null);
  const [scope,setScope]=useState("alliance");
  const [query,setQuery]=useState("");
  const [recipient,setRecipient]=useState(null);
  const [matches,setMatches]=useState([]);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const headers=()=>({Authorization:"Bearer "+sessionStorage.getItem("authToken")});
  const lang=language==="bg"?"bg":"en";
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    setPreview(null);
    setNotice("");
    fetch(api+"/reports/share-preview/"+encodeURIComponent(userId)+"/"+type+"/"+id+"?language="+lang,
      {headers:headers(),cache:"no-store",signal:controller.signal})
      .then(async response=>{
        const data=await response.json();
        if(!response.ok)throw Error(data.message);
        setPreview(data);
      }).catch(error=>{if(!controller.signal.aborted)setNotice(label(error.message));});
    return ()=>controller.abort();
  },[api,id,lang,label,open,type,userId]);
  useEffect(()=>{
    setMatches([]);
    if(!open||scope!=="private"||recipient||query.trim().length<3)return;
    const controller=new AbortController();
    fetch(api+"/reports/recipients/"+encodeURIComponent(userId)+"?q="+encodeURIComponent(query.trim()),
      {headers:headers(),signal:controller.signal})
      .then(response=>response.ok?response.json():{players:[]})
      .then(data=>{if(!controller.signal.aborted)setMatches(data.players);}).catch(()=>{});
    return ()=>controller.abort();
  },[api,open,query,recipient,scope,userId]);

  const copy=async()=>{
    try{
      await navigator.clipboard.writeText(preview.text);
      setNotice(t("Report copied.","Докладът е копиран."));
    }catch{
      setNotice(t("Select and copy the report text below.","Маркирай и копирай текста от полето."));
    }
  };
  const share=async()=>{
    try{await navigator.share({text:preview.text});}
    catch(error){if(error.name!=="AbortError")await copy();}
  };
  const destination=scope==="alliance"?preview?.alliance:recipient;
  const send=async()=>{
    if(!destination||busy)return;
    const name=scope==="alliance"?destination.name:destination.username;
    if(!window.confirm(t("Send this report to ","Да се изпрати ли този доклад до ")+name+"?"))return;
    setBusy(true);
    setNotice("");
    try{
      const response=await fetch(api+"/reports/share",{method:"POST",headers:{...headers(),"Content-Type":"application/json"},
        body:JSON.stringify({userId:Number(userId),reportType:type,reportId:id,scope,recipient:recipient?.username,
          destinationId:destination.id,language:lang})});
      const data=await response.json();
      if(!response.ok)throw Error(data.message);
      setNotice(t("Report shared successfully.","Докладът е споделен успешно."));
    }catch(error){setNotice(label(error.message));}
    finally{setBusy(false);}
  };
  return <div style={{marginBlock:8,minWidth:0}}>
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{forward?t("Forward","Препрати"):t("Share report","Сподели доклада")}</button>
    {open&&<div style={{display:"grid",gap:8,marginTop:8,minWidth:0}}>
      {notice&&<p role="status">{notice}</p>}
      {!preview&&!notice&&<p>{t("Loading report…","Докладът се зарежда…")}</p>}
      {preview&&<>
        {forward?<details><summary>{t("Text preview","Текстов преглед")}</summary><textarea aria-label={t("Report preview","Преглед на доклада")} readOnly value={preview.text} rows={9}
          style={{width:"100%",boxSizing:"border-box",resize:"vertical"}} onFocus={event=>event.currentTarget.select()}/></details>:<textarea aria-label={t("Report preview","Преглед на доклада")} readOnly value={preview.text} rows={9}
          style={{width:"100%",boxSizing:"border-box",resize:"vertical"}} onFocus={event=>event.currentTarget.select()}/>}
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button type="button" onClick={copy}>{t("Copy report","Копирай доклада")}</button>
          {typeof navigator.share==="function"&&<button type="button" onClick={share}>{t("Device share","Сподели чрез устройството")}</button>}
        </div>
        <label>{t("Share with","Сподели с")}{" "}
          <select value={scope} onChange={event=>{setScope(event.target.value);setRecipient(null);setQuery("");}}>
            <option value="alliance">{t("Alliance","Алианс")}</option><option value="private">{t("Player","Играч")}</option>
          </select>
        </label>
        {scope==="alliance"&&<p>{preview.alliance?.name||t("Join an alliance to share reports.","Присъедини се към алианс, за да споделяш доклади.")}</p>}
        {scope==="private"&&<>
          <input aria-label={t("Player name","Име на играч")} placeholder={t("At least 3 letters","Поне 3 букви")}
            value={query} onChange={event=>{setQuery(event.target.value);setRecipient(null);}}/>
          <div>{matches.map(player=><button type="button" key={player.id} onClick={()=>{setRecipient(player);setQuery(player.username);}}>{player.username}</button>)}</div>
        </>}
        <button type="button" disabled={!destination||busy} onClick={send}>{t("Send report","Изпрати доклада")}</button>
      </>}
    </div>}
  </div>;
}
