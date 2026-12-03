import SharedBattleReport from "../shared/SharedBattleReport";
import PlayerAvatar from "../shared/PlayerAvatar";
import React, {useEffect,useState} from "react";
import {localizedMessageBody} from "../shared/localizedMessages";
import {useLanguage} from "../language";

const legacyReport=message=>/^(?:⚔️ +)?(?:Battle report|Alien base report|Orange Empire report|Alien Invasion|Боен доклад|Доклад за извънземна база|Доклад за Orange Empire|Извънземно нашествие) (?:\/|#)/i.test(message.body);
const messageCategory=message=>message.messageType==="alliance_broadcast"||message.replyTo?"mass":(message.hasBattleReport||legacyReport(message))?"reports":"chat";

export default function AllianceMessages({api,markDisplayed,playerAction,canBroadcast,initialView="chat",seen}) {
  const {t,language,label:localLabel}=useLanguage();
  const [messages,setMessages]=useState([]);
  const [view,setView]=useState(initialView);
  const [thread,setThread]=useState(null);
  const [body,setBody]=useState("");
  const [loading,setLoading]=useState(true);
  const [sending,setSending]=useState(false);
  const [loadError,setLoadError]=useState("");
  const [sendError,setSendError]=useState("");
  const [revision,setRevision]=useState(0);
  const userId=encodeURIComponent(sessionStorage.getItem("userId"));
  const isUnread=message=>message.unreadId!=null&&!seen?.has(message.unreadId);
  const channel=messages.filter(message=>messageCategory(message)===view);
  const root=view==="mass"?channel.find(message=>message.id===thread):null;
  const visible=view==="mass"?channel.filter(message=>thread!==null&&(message.id===thread||message.replyTo===thread)):channel;
  const displayed=visible.filter(isUnread).map(message=>message.unreadId).join(",");

  useEffect(()=>{
    let active=true,requesting=false;
    const refresh=async()=>{
      if(requesting||document.hidden)return;
      requesting=true;
      try{
        const response=await fetch(api+"/alliance/messages/"+userId,{
          headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store"
        });
        const result=await response.json();
        if(!active)return;
        if(!response.ok){
          if(response.status===401||response.status===403)setMessages([]);
          throw new Error(result.message);
        }
        setMessages(result.messages);
        setLoadError("");
      }catch(error){
        if(active)setLoadError(error.message);
      }finally{
        requesting=false;
        if(active)setLoading(false);
      }
    };
    void refresh();
    const timer=window.setInterval(refresh,5000);
    window.addEventListener("online",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      active=false;
      window.clearInterval(timer);
      window.removeEventListener("online",refresh);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[api,userId,revision]);

  useEffect(()=>{
    if(!document.hidden&&displayed)markDisplayed?.(displayed.split(",").map(Number));
  },[displayed,markDisplayed]);

  function changeView(next,nextThread=null){
    setView(next);
    setThread(nextThread);
    setBody("");
    setSendError("");
  }

  const send=async event=>{
    event.preventDefault();
    if(sending||!body.trim())return;
    setSending(true);
    setSendError("");
    try{
      const scope=view==="mass"&&!root?"broadcast":"alliance";
      const response=await fetch(api+"/messages/"+scope+"/"+userId,{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({body,replyTo:root?.id})
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.message);
      setBody("");
      setRevision(current=>current+1);
    }catch(error){setSendError(error.message);}
    finally{setSending(false);}
  };

  const badge=count=>count>0&&<span className="messages-badge">{count}</span>;
  const canSend=view==="chat"||(view==="mass"&&(root?root.delivered:!thread&&canBroadcast));
  return <section style={{background:"linear-gradient(145deg,#10283b,#152033)",border:"1px solid #35556d",borderRadius:14,padding:12,color:"#eaf5ff"}}>
    <h3>{t("Alliance Messages","Съобщения на алианса")}</h3>
    <div role="group" aria-label={t("Alliance message categories","Категории съобщения")} style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:8}}>
      {[["chat",t("Chat","Чат")],["mass",t("Mass Messages","Масови съобщения")],["reports",t("Shared reports","Споделени доклади")]].map(([key,label])=>
        <button key={key} type="button" aria-pressed={view===key} onClick={()=>changeView(key)} style={{background:view===key?"#257f8e":"#20384d",color:"white"}}>
          {label}{badge(messages.filter(message=>messageCategory(message)===key&&isUnread(message)).length)}
        </button>)}
    </div>
    {view==="mass"&&thread&&<button type="button" onClick={()=>changeView("mass")}>{t("Back to mass messages","Към масовите съобщения")}</button>}
    {view==="mass"&&!thread&&channel.filter(message=>!message.replyTo).map(message=><button type="button" key={message.id}
      onClick={()=>changeView("mass",message.id)} style={{display:"block",maxWidth:"100%",overflowWrap:"anywhere",margin:"8px 0",textAlign:"left"}}>
      {message.sender} · {message.body.slice(0,120)}{badge(channel.filter(row=>(row.id===message.id||row.replyTo===message.id)&&isUnread(row)).length)}
    </button>)}
    {canSend&&<form onSubmit={send} style={{display:"grid",gap:8,margin:"12px 0 18px",padding:12,background:"#20394e",borderRadius:12}}>
      <label htmlFor="alliance-message-body">{root?t("Reply to sender","Отговори на подателя"):t("Message to all alliance members","Съобщение до всички членове на алианса")}</label>
      <textarea id="alliance-message-body" required rows={3} maxLength={500} value={body} onChange={event=>setBody(event.target.value)}
        style={{width:"100%",boxSizing:"border-box",padding:10,fontSize:16}}/>
      <button disabled={sending||!body.trim()}>{t("Send ↗","Изпрати ↗")}</button>
      {sendError&&<p role="alert">{localLabel(sendError)}</p>}
    </form>}
    {loadError&&<p role="alert">{localLabel(loadError)}</p>}
    {loading&&<p>{t("Loading messages…","Зареждане на съобщенията…")}</p>}
    {!loading&&!loadError&&!channel.length&&<p>{t("No messages yet.","Все още няма съобщения.")}</p>}
    {visible.map(message=><article key={message.id} style={{padding:12,margin:"8px 0",borderRadius:14,background:String(message.senderId)===userId?"#174b69":"#20354a",border:"1px solid #385a72",overflowWrap:"anywhere"}}>
      <PlayerAvatar player={{id:message.senderId,avatarId:message.senderAvatarId,avatarVersion:message.senderAvatarVersion}} size={34} />{" "}<strong>{playerAction?playerAction({id:message.senderId,username:message.sender,avatarId:message.senderAvatarId,avatarVersion:message.senderAvatarVersion}):message.sender}</strong>
      {" · "}<time dateTime={new Date(message.sentAt).toISOString()}>{new Date(message.sentAt).toLocaleString(language)}</time>
      {message.hasBattleReport||legacyReport(message)
        ? <><p>{localizedMessageBody(message.body,message.messageType,language,localLabel).split("\n").slice(0,3).join(" · ")}</p>
          {!!message.hasBattleReport&&<SharedBattleReport messageId={message.id} api={api}/>}
          <details><summary>{t("Original message","Оригинално съобщение")}</summary>
            <div style={{whiteSpace:"pre-wrap"}}>{localizedMessageBody(message.body,message.messageType,language,localLabel)}</div>
          </details></>
        : <div style={{whiteSpace:"pre-wrap",marginTop:8}}>{localizedMessageBody(message.body,message.messageType,language,localLabel)}</div>}

    </article>)}
  </section>;
}
