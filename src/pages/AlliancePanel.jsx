import {forgeConversionRate,maxForgeConversion} from "../shared/forgeConversion";
import {assignableAllianceRoles,canManageAlliance,canManageMember,canAssignAllianceRole} from "../shared/alliancePermissions";
import InvasionStartButton, {canLeadInvasion} from "../shared/InvasionStartButton";
import PlayerAvatar from "../shared/PlayerAvatar";
import AllianceMessages from "./AllianceMessages";
import AllianceMineProgress from "./AllianceMineProgress";
import marketProducts from "../shared/allianceMarket";
import { useNavigate } from "react-router-dom";
import AllianceResearch from "./AllianceResearch";
import { useLanguage } from "../language";
import LinkifiedText from "../shared/LinkifiedText";
import "./AllianceVisual.css";
import React,{useEffect,useState,useCallback,useRef} from "react";
const artPath=(name)=>process.env.PUBLIC_URL+"/alliance-art/"+name+".webp";
const sectionArt={members:"members",applications:"applications",research:"research",market:"market",mine:"mine",reinforcements:"members"};
const resources=["Gold","Iron","Water","Solar"];

function AllianceScene({art,children}){
  if(!art)return children;
  return <div className="alliance-scene">
    <div className="alliance-scene-content">{children}</div>
    <div className="alliance-scene-art" aria-hidden="true"><img src={artPath(art)} alt="" decoding="async"/></div>
  </div>;
}

function MarketArt({name,alt=""}){
  return <img className="alliance-market-art" src={artPath(name)} alt={alt} width="64" height="64" loading="lazy"/>;
}

const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
const getUserId=()=>sessionStorage.getItem("userId");
const headers=()=>({"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")});
function CrystalDonationHistory({data,greenLabel,redLabel,utc}) {
  const {t,locale}=useLanguage();
  const [older,setOlder]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const page=older??data;
  async function loadOlder(){
    setLoading(true);
    setError(false);
    try {
      const response=await fetch(api+"/alliance/"+encodeURIComponent(getUserId())+"/crystal-donations?before="+page.next,{headers:headers(),cache:"no-store"});
      if(!response.ok)throw Error("Donation history unavailable");
      const result=await response.json();
      if(result.allianceId!==data.allianceId)throw Error("Alliance changed");
      setOlder(result);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  return <section>
    <h4>{t("Recorded crystal donations by player","Записани дарения на кристали по играчи")}</h4>
    <p>{t("Totals and history cover donations recorded since tracking began. Earlier donations are included in the bank balance where applicable, with no individual records.","Сумите и историята обхващат даренията след началото на проследяването. По-ранните дарения са отразени в баланса на хазната, когато е приложимо, без индивидуални записи.")}</p>
    {data.totals.length===0?<p>{t("No crystal donations recorded yet.","Все още няма записани дарения на кристали.")}</p>:
      <div style={{overflowX:"auto"}}><table aria-label={t("Crystal donation totals","Общо дарени кристали")}>
        <thead><tr><th>{t("Player","Играч")}</th><th>{greenLabel}</th><th>{redLabel}</th></tr></thead>
        <tbody>{data.totals.map(row=><tr key={row.userId}><th scope="row">{row.username}</th>
          <td>{row.green.toLocaleString(locale)}</td><td>{row.red.toLocaleString(locale)}</td></tr>)}</tbody>
      </table></div>}
    {page.history.length>0&&<details>
      <summary>{t("Crystal donation history","История на даренията на кристали")}</summary>
      <div style={{overflowX:"auto"}}><table>
        <thead><tr><th>{t("Player","Играч")}</th><th>{t("Crystal type","Вид кристали")}</th>
          <th>{t("Amount","Количество")}</th><th>{t("Date and time (UTC)","Дата и час (UTC)")}</th></tr></thead>
        <tbody>{page.history.map(row=><tr key={row.id}><th scope="row">{row.username}</th>
          <td>{row.kind==="green"?greenLabel:redLabel}</td><td>{row.amount.toLocaleString(locale)}</td>
          <td><time dateTime={new Date(row.at).toISOString()}>{utc(row.at)}</time></td></tr>)}</tbody>
      </table></div>
      {page.next&&<button type="button" disabled={loading} onClick={loadOlder}>{t("Older donations","По-стари дарения")}</button>}
      {older&&<button type="button" disabled={loading} onClick={()=>{setOlder(null);setError(false);}}>{t("Latest donations","Последни дарения")}</button>}
      {error&&<p role="alert">{t("Donation history could not be loaded.","Историята на даренията не можа да се зареди.")}</p>}
    </details>}
  </section>;
}

export function AllianceNavigation({messageCount,applicationCount,openAlliance}) {
  const {locale,t}=useLanguage();
  const count=applicationCount.toLocaleString(locale);
  const applicationLabel=t("Pending membership applications","Чакащи кандидатури за членство")+" ("+count+")";
  return <div className="alliance-navigation">
    <button type="button" className="messages-nav-button" onClick={()=>openAlliance()}>
      {t("Alliance","Алианс")}{messageCount>0&&<span className="messages-badge">{messageCount}</span>}
    </button>
    {applicationCount>0&&<button type="button" className="alliance-applications-button" title={applicationLabel}
      aria-label={applicationLabel} onClick={()=>openAlliance("applications")}>
      <span className="messages-badge">{count}</span>
    </button>}
  </div>;
}

export default function AlliancePanel({supportTarget,playerAction,tab,setTab,markMessagesDisplayed,unreadMessages=0,initialMessageView,seenMessages,onApplicationsResolved}){
  const {locale, t , label: localLabel} = useLanguage();
  const navigate=useNavigate();
 const clock=Date.now();
 const playerName=player=>playerAction ? playerAction(player) : player.username;
 const [activityOrder,setActivityOrder]=useState("default");
 const members=state=>[...(state.members||[])].sort((first,second)=>activityOrder==="default"?0:
   activityOrder==="recent"?(second.activity?.lastSeenAt??-1)-(first.activity?.lastSeenAt??-1):
     (first.activity?.lastSeenAt??Infinity)-(second.activity?.lastSeenAt??Infinity)||0);
 const utc=value=>new Date(value).toLocaleString(locale,{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"})+" UTC";
 const elapsed=value=>{
   const minutes=Math.max(0,Math.floor((Date.now()-value)/60000));
   if(minutes===0)return t("Just now","Току-що");
   const relative=new Intl.RelativeTimeFormat(locale);
   if(minutes>=1440)return relative.format(-Math.floor(minutes/1440),"day");
   if(minutes>=60)return relative.format(-Math.floor(minutes/60),"hour");
   return relative.format(-minutes,"minute");
 };
 const [donationAmount,setDonationAmount]=useState(100);
 const [reinforceRecipient,setReinforceRecipient]=useState(supportTarget?.id || "");
 const [loadError,setLoadError]=useState(""),[state,setState]=useState(null),[name,setName]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[description,setDescription]=useState("");
 const [exchangeFrom,setExchangeFrom]=useState("Gold"),[exchangeTo,setExchangeTo]=useState("Iron"),[exchangeAmount,setExchangeAmount]=useState("100");
 const [crystalKind,setCrystalKind]=useState("green"),[crystalAmount,setCrystalAmount]=useState("");
 const [forgeAmount,setForgeAmount]=useState("");
 const [forgeNotice,setForgeNotice]=useState("");
 const forgeRequest=useRef(null);
 const stateRevision=useRef(0);
 const refresh=useCallback(async()=>{const revision=++stateRevision.current;try{if(!getUserId()||!sessionStorage.getItem("authToken"))throw Error("Session missing. Please log in again.");const r=await fetch(api+"/alliance/"+encodeURIComponent(getUserId()),{headers:headers(),cache:"no-store"});const d=await r.json().catch(()=>null);if(!r.ok)throw Error((d&&d.message)||(r.status===401?"Session expired. Please log in again.":"Alliance unavailable (HTTP "+r.status+")."));if(revision===stateRevision.current){setState(d);setLoadError("");}}catch(e){if(revision===stateRevision.current)setLoadError(e.message);}},[]);
 useEffect(()=>{refresh();const t=setInterval(refresh,10000);return()=>clearInterval(t);},[refresh]);
 useEffect(()=>{if(state?.alliance)setDescription(state.alliance.description||"");},[state?.alliance?.id,state?.alliance?.description]);
 const action=async(path,extra={})=>{setBusy(true);setMessage("");try{const r=await fetch(api+"/alliance/"+path,{method:"POST",headers:headers(),body:JSON.stringify({userId:getUserId(),...extra})});const d=await r.json();if(!r.ok)throw Error(d.message||"Action failed");setMessage(d.message||(path==="help"?"Construction accelerated! +1 wheel token.":path==="request-help"?"Alliance help requested.":path==="market/buy"?"Purchase added to your Inventory.":"Success!"));if(path==="application"){stateRevision.current++;setState(d);setLoadError("");onApplicationsResolved?.(d.pendingAllianceApplications);}else await refresh();}catch(e){setMessage(e.message);}finally{setBusy(false);}};
 const forgeBalance=Number(state?.universalForgePoints||0);
 const forgeMaximum=Math.min(forgeBalance,maxForgeConversion,Math.floor((Number.MAX_SAFE_INTEGER-Number(state?.economy?.points||0))/forgeConversionRate));
 const forgeQuantity=Number(forgeAmount);
 const validForgeQuantity=Number.isSafeInteger(forgeQuantity)&&forgeQuantity>0&&forgeQuantity<=forgeMaximum;
 const convertForge=async event=>{
   event.preventDefault();
   if(busy||!validForgeQuantity||forgeRequest.current?.pending)return;
   if(forgeRequest.current?.amount!==forgeQuantity)forgeRequest.current={amount:forgeQuantity,id:crypto.randomUUID()};
   const request=forgeRequest.current;
   request.pending=true;
   setBusy(true);
   setForgeNotice("");
   try{
     const response=await fetch(api+"/alliance/market/forge-conversion",{method:"POST",headers:headers(),
       body:JSON.stringify({userId:getUserId(),amount:request.amount,requestId:request.id})});
     const data=await response.json();
     if(!response.ok)throw Error(data.message);
     setForgeNotice(data.alreadyConverted
       ?t("Conversion already completed.","Обмяната вече е извършена.","Обмен уже выполнен.")
       :t("Forge Points converted.","Ковашките точки са обменени.","Очки кузницы обменены."));
     forgeRequest.current=null;
     setForgeAmount("");
     await refresh();
     window.dispatchEvent(new Event("game-progress-updated"));
   }catch(error){setForgeNotice(localLabel(error.message));}
   finally{request.pending=false;setBusy(false);}
 };
 const recallAllArmies=async(mineId)=>{
   if(busy||!window.confirm(t("Recall all armies currently gathering at this alliance mine?","Да върнем ли всички армии, които добиват в тази алиансна мина?")))return;
   setBusy(true);
   setMessage("");
   try{
     const response=await fetch(api+"/alliance/mine/recall-all",{method:"POST",headers:headers(),
       body:JSON.stringify({userId:getUserId(),mineId,confirmed:true})});
     const result=await response.json();
     if(!response.ok)throw Error(result.message);
     setMessage(result.recalled
       ? t("Gathering armies recalled.","Армиите от добива са върнати.")
       : t("No armies are currently gathering.","В момента няма армии на добив."));
     await refresh();
     window.dispatchEvent(new Event("game-progress-updated"));
   }catch(error){setMessage(error.message);}
   finally{setBusy(false);}
 };
 const donateCrystals=async()=>{setBusy(true);setMessage("");try{const r=await fetch(api+"/alien-stations/donate",{method:"POST",headers:headers(),body:JSON.stringify({userId:getUserId(),kind:crystalKind,amount:Number(crystalAmount)})});const d=await r.json();if(!r.ok)throw Error(d.message||"Donation failed");setCrystalAmount("");setMessage(t("Crystals donated to the alliance.","Кристалите са дарени на алианса."));await refresh();}catch(e){setMessage(e.message);}finally{setBusy(false);}};
 const greenCrystalsLabel=t("Green crystals","Зелени кристали");
 const redCrystalsLabel=t("Red crystals","Червени кристали");
 const visual=tab!=="messages";
 return <div className={visual?"alliance-visual":undefined} style={{color:"#eef6ff",padding:15,minWidth:0}}>
  <h2>{t("Alliance Command","Командване на алианса")}</h2>
  {message&&<p role="status">{localLabel(message)}</p>}
  {loadError&&<div role="alert" style={{padding:12,background:"#49332d",borderRadius:8}}>{localLabel(loadError)} <button onClick={refresh}>{t("Retry","Опитай пак")}</button></div>}
  {!state?<p>{loadError?t("Alliance data could not be loaded.","Данните за алианса не можаха да се заредят."):localLabel("Loading…")}</p>:!state.alliance?<AllianceScene art={visual?"command":null}><div>
   {!!state.invitations?.length && <section>
    <h3>{t("Alliance Invitations","Покани за алианс")}</h3>
    {state.invitations.map(invite=><p key={invite.id}>
      <strong>{invite.name}</strong>{" "}
      <button disabled={busy} onClick={()=>action("invite/respond",{allianceId:invite.id,accept:true})}>{t("Accept","Приеми")}</button>{" "}
      <button disabled={busy} onClick={()=>action("invite/respond",{allianceId:invite.id,accept:false})}>{t("Decline","Откажи")}</button>
    </p>)}
   </section>}
   <h3>{t("Create Alliance","Създай алианс")}</h3>
   <p>{t("Choose a unique name for your new alliance.","Избери уникално име за новия алианс.")}</p>
   <input aria-label={localLabel("New alliance name")} placeholder={localLabel("New alliance name")} maxLength={32} value={name} onChange={e=>setName(e.target.value)} style={{padding:9,maxWidth:"100%"}}/>
   <div style={{marginTop:10}}><button disabled={busy||name.trim().length<3} onClick={()=>action("create",{name:name.trim()})}>{t("Create Alliance","Създай алианс")}</button></div>
   <p style={{marginTop:20}}>{t("To join an existing alliance, open","За да се присъединиш, отвори")} <strong>{t("Rankings → Alliances","Класиране → Алианси")}</strong> {t("and click Apply to Join beside its name. No typing or search required.","и натисни бутона за кандидатстване до името му.")}</p>
  </div></AllianceScene>:<div>
   <AllianceScene art={visual?"command":null}>
   <h3 className={visual?"alliance-name":undefined}>🛡 {state.alliance.name}</h3>
   <p>{t("Members / capacity","Членове / капацитет")} <strong>{(state.members||[]).length}/{state.alliance.capacity??10}</strong></p>
   {(canLeadInvasion(state.alliance.role)||state.alliance.name.toUpperCase()==="NOVA LEGION")&&<section aria-label={localLabel("Alien Invasion")}>
     <strong>{localLabel("Alien Invasion")}</strong>
     <InvasionStartButton api={api} userId={getUserId()} headers={headers()} role={state.alliance.role} showAttempts={state.alliance.name.toUpperCase()==="NOVA LEGION"}/>
   </section>}
   <section style={{margin:"12px 0",padding:12,border:"1px solid #47758e",borderRadius:8,background:"#142637"}}>
    <h4 style={{marginTop:0}}>{t("Alliance profile","Профил на алианса")}</h4>
    {state.alliance.description?<p style={{overflowWrap:"anywhere"}}><LinkifiedText text={state.alliance.descriptionBg?t(state.alliance.description,state.alliance.descriptionBg):state.alliance.description}/></p>:<p>{t("The alliance has not added a profile message yet.","Алиансът все още няма представяне.")}</p>}
    {!state.alliance.officialAdministration&&canManageAlliance(state.alliance.role)&&<>
     <label style={{display:"block",marginBottom:8}}>{t("Public message for other players","Публично съобщение за останалите играчи")}
      <textarea aria-label={localLabel("Alliance profile message")} maxLength={600} rows={4} value={description} onChange={e=>setDescription(e.target.value)} style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:6,padding:9}} placeholder={localLabel("Describe your alliance and invite players to join")}/>
     </label>
     <button type="button" disabled={busy||description===(state.alliance.description||"")} onClick={()=>action("description",{description})}>{t("Save profile message","Запази представянето")}</button>
     <small style={{marginLeft:8}}>{description.length}/600</small>
    </>}
   </section>
   </AllianceScene>
   <div className={visual?"alliance-visual-nav":undefined} style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
    {Object.entries({members:"Members",applications:"Applications",research:"Alliance Research",market:"Donation & Market",mine:"Alliance Mine",messages:"Messages"}).map(([key,label])=>
      <button key={key} aria-pressed={visual?tab===key:undefined} onClick={()=>setTab(key)} style={{background:tab===key?"#257f8e":"#20384d",color:"white",padding:9,borderRadius:6}}>{key==="messages"?t("Messages","Съобщения"):localLabel(label)}{key==="messages"&&unreadMessages>0&&<span className="messages-badge">{unreadMessages}</span>}</button>)}
   </div>
   <AllianceScene art={sectionArt[tab]}>
   {tab==="messages"&&<AllianceMessages key={state.alliance.id} api={api}
     markDisplayed={markMessagesDisplayed} playerAction={playerAction} initialView={initialMessageView} seen={seenMessages}/>}
   {tab==="members"&&<div className="alliance-members">
    <button onClick={()=>setTab("reinforcements")}>{t("Reinforcements","Подкрепления")} ({state.reinforcements?.length||0})</button>
    <h3>{t("Alliance Members (","Членове на алианса (")}{(state.members||[]).length})</h3>
    {canManageAlliance(state.alliance.role)&&<label>{t("Sort members","Подреди членовете")} <select value={activityOrder} onChange={event=>setActivityOrder(event.target.value)}>
      <option value="default">{t("By role","По роля")}</option><option value="recent">{t("Most recently active","Последно активни")}</option><option value="oldest">{t("Least recently active","Най-отдавна активни")}</option>
    </select> · {t("Online means authenticated activity in the last 5 minutes.","„На линия“ означава активност с вход през последните 5 минути.")}</label>}
    <div className="alliance-members-table"><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}>
     <thead><tr><th>{t("Player","Играч")}</th><th>{t("Role","Роля")}</th>{canManageAlliance(state.alliance.role)&&<th>{t("Activity","Активност")}</th>}<th>{t("Actions","Действия")}</th></tr></thead>
     <tbody>{members(state).map(m=><tr key={m.id} style={{borderTop:"1px solid #416177"}}>
      <td data-column={t("Player","Играч")} style={{padding:8}}><PlayerAvatar player={m} size={30} /> {playerName({...m,ally:true})}{String(m.id)===String(getUserId())?localLabel(" (You)"):""}</td>
      <td data-column={t("Role","Роля")}>{localLabel(m.role)}</td>
      {canManageAlliance(state.alliance.role)&&<td data-column={t("Activity","Активност")} style={{padding:"6px"}}>
        {m.activity?.lastSeenAt==null?t("No recorded activity","Няма записана активност"):<>
          <strong>{m.activity.online?t("Online","На линия"):t("Offline","Извън линия")}</strong><br/>
          {utc(m.activity.lastSeenAt)}<br/>{elapsed(m.activity.lastSeenAt)}
        </>}
        {m.activity?.lastLoginAt!=null&&<small style={{display:"block"}}>{t("Last login","Последен вход")} · {utc(m.activity.lastLoginAt)}</small>}
      </td>}
      <td data-column={t("Actions","Действия")} style={{padding:8}}>
       {String(m.id)!==String(getUserId())&&<button type="button" onClick={()=>navigate("/map?reinforce="+encodeURIComponent(m.id))}>{t("Support","Подкрепи")}</button>}
       {canManageMember(state.alliance.role,m.role)&&<select aria-label={t("Role for ","Роля на ")+m.username} value={m.role} onChange={e=>action("role",{targetId:m.id,role:e.target.value})} disabled={busy}>
        {assignableAllianceRoles.filter(role=>canAssignAllianceRole(state.alliance.role,m.role,role)).map(role=><option key={role} value={role}>{localLabel(role)}</option>)}
       </select>}
       {state.alliance.role==="Leader"&&m.role!=="Leader"&&<button disabled={busy} onClick={()=>{if(window.confirm(t("Transfer leadership to ","Предай лидерството на ")+m.username+"?"))action("transfer",{targetId:m.id});}}>{t("Transfer Leader","Предай лидерството")}</button>}
       {String(m.id)===String(getUserId())&&<button disabled={busy} onClick={()=>{const isLastLeader=m.role==="Leader"&&(state.members||[]).length===1;const prompt=m.role==="Leader"?(isLastLeader?"Leave and disband this alliance? It will be removed from the rankings.":"Leave this alliance? Leadership will pass automatically to another member."):"Leave this alliance?";if(window.confirm(localLabel(prompt)))action("leave",{targetId:m.id});}}>{t("Leave","Напусни")}</button>}
       {String(m.id)!==String(getUserId())&&canManageMember(state.alliance.role,m.role)&&<button disabled={busy} onClick={()=>{if(window.confirm(t("Remove "+m.username+"?","Да бъде ли отстранен "+m.username+"?")))action("leave",{targetId:m.id});}}>{t("Remove","Премахни")}</button>}
      </td>
     </tr>)}</tbody>
    </table></div>
    {state.alliance.role==="Leader"&&<p style={{fontSize:12}}>{(state.members||[]).length>1?t("If you leave, leadership passes automatically to another member.","Ако напуснеш, лидерството ще премине автоматично към друг член."):t("If you are the last member, leaving disbands the alliance.","Ако си последният член, напускането разпуска алианса.")}</p>}
   </div>}
   {tab==="applications"&&<div>
    <h3>{t("Alliance Applications","Кандидатури за алианса")} ({(state.applications||[]).length})</h3>
    {!["Leader","Co-Leader","Diplomat"].includes(state.alliance.role)
      ? <p>{t("Only alliance officers can review applications.","Само ръководството може да преглежда кандидатури.")}</p>
      : !(state.applications||[]).length
        ? <p className="alliance-empty">{t("There are no pending applications.","Няма чакащи кандидатури.")}</p>
        : <div style={{display:"grid",gap:10}}>
          {(state.applications||[]).map(app=><div key={app.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",padding:12,border:"1px solid #416177",borderRadius:8,background:"#142637"}}>
            <div><strong>{playerName({...app,ally:false})}</strong><div style={{fontSize:12,opacity:.8}}>{app.applied_at?new Date(app.applied_at).toLocaleString(locale):""}</div></div>
            <div style={{display:"flex",gap:8}}>
              <button disabled={busy} onClick={()=>action("application",{targetId:app.id,accept:true})}>{t("Accept","Приеми")}</button>
              <button disabled={busy} onClick={()=>action("application",{targetId:app.id,accept:false})}>{t("Decline","Откажи")}</button>
            </div>
          </div>)}
        </div>}
   </div>}
   {tab==="research"&&<AllianceResearch economy={state.economy} role={state.alliance.role} busy={busy}
     start={kind=>action("bonus/upgrade",{kind})}/>}
   {tab==="mine"&&state.allianceMine&&<section>
    <h4>{t("Alliance mines","Алиансови мини")} · {state.allianceMine.mines?.length||0}/{state.allianceMine.limit||2}</h4>
    {state.allianceMine.mines?.map(mine=><article key={mine.id}>
      <p>{localLabel(mine.resource)} · {mine.x}:{mine.y}</p>
      {mine.status==="construction"
        ? <AllianceMineProgress mine={mine} goal={state.allianceMine.constructionGoal}
            march={state.allianceMine.marches?.find(march=>march.mineId===mine.id)}/>
        : <p>{t("Shared resources remaining","Оставащи общи ресурси")} {mine.amount.toLocaleString(locale)} · {t("2,000 per hour per player","2 000 на час за играч")}</p>}
      <button type="button" onClick={()=>{
        sessionStorage.setItem("mapReportTarget",JSON.stringify({x:mine.x,y:mine.y}));
        navigate("/map");
      }}>{t("Open map","Отвори картата")}</button>
      {mine.canRecallAll&&<button type="button" disabled={busy} onClick={()=>recallAllArmies(mine.id)}>
        {t("Recall all armies","Върни всички армии")}
      </button>}
    </article>)}
    {state.allianceMine.mines?.length===0&&<p>{t("Your alliance has no active mine.","Алиансът ти няма активна мина.")}</p>}
    {state.allianceMine.canPlace&&<>
      <p>{t("Select an empty map tile to place an alliance mine.","Избери свободно поле на картата, за да поставиш алиансна мина.")}</p>
      <button type="button" onClick={()=>navigate("/map")}>{t("Place alliance mine","Постави алиансна мина")}</button>
    </>}
    <h4>{t("Total construction contributions","Общ принос към строежите")}</h4>
    {state.allianceMine.contributions.length ? <ul>{state.allianceMine.contributions.map(member=><li key={member.id}>
      {member.username} · {member.points.toLocaleString(locale,{maximumFractionDigits:2})} {t("points","точки")}
    </li>)}</ul> : <p>{t("No contributions yet.","Все още няма принос.")}</p>}
   </section>}
   {tab==="market"&&<div>
    <h3>{t("Alliance Donation & Market","Дарения и пазар")}</h3>
    <h4>{t("Alliance Space Base Crystals","Кристали за космическата база")}</h4>
    <div className="alliance-crystal-balances">
      {[["crystalBank",t("Alliance bank","В хазната на алианса")],["crystals",t("Your balance","Твоят баланс")]].map(([key,caption])=><div key={key}>
        <strong>{caption}</strong>
        <span><MarketArt name="crystal-green" alt={greenCrystalsLabel}/>{Number(state[key]?.green||0).toLocaleString(locale)}</span>
        <span><MarketArt name="crystal-red" alt={redCrystalsLabel}/>{Number(state[key]?.red||0).toLocaleString(locale)}</span>
      </div>)}
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
      <select value={crystalKind} onChange={e=>setCrystalKind(e.target.value)}><option value="green">💚 {greenCrystalsLabel}</option><option value="red">🔴 {redCrystalsLabel}</option></select>
      <input aria-label={localLabel("Crystal donation amount")} type="number" min="1" step="1" value={crystalAmount} onChange={e=>setCrystalAmount(e.target.value)} placeholder={localLabel("Amount")}/>
      <button type="button" disabled={busy||!Number.isSafeInteger(Number(crystalAmount))||Number(crystalAmount)<1} onClick={donateCrystals}>{t("Donate to Alliance","Дари на алианса")}</button>
    </div>
    {state.crystalDonations&&<CrystalDonationHistory key={state.alliance.id} data={state.crystalDonations}
      greenLabel={greenCrystalsLabel} redLabel={redCrystalsLabel} utc={utc}/>}
    <p>{t("Alliance Points:","Алианс точки:")} <strong>{Number(state.economy?.points||0).toLocaleString(locale,{maximumFractionDigits:2})}</strong> {t("· Donations left today (resets at 00:00 UTC):","· Оставащи дарения днес (нулиране в 00:00 UTC):")} {state.economy?.donationsRemaining??20}/20</p>
    <label>{t("Donation amount","Сума за дарение")} <select value={donationAmount} disabled={busy} onChange={event=>setDonationAmount(Number(event.target.value))}>
      {[100,1000].map(amount=><option key={amount} value={amount}>{amount.toLocaleString(locale)}</option>)}
    </select></label> · +{donationAmount.toLocaleString(locale)} {t("Alliance Points","Алианс точки")}
    <div className="alliance-resource-actions">{resources.map(resource=><button key={resource} disabled={busy||!state.economy?.donationsRemaining} style={{margin:4}} onClick={()=>action("donate",{resource,amount:donationAmount})}><MarketArt name={"resource-"+resource.toLowerCase()}/>{t("Donate","Дари")} {localLabel(resource)}</button>)}</div>
    <h4>{t("Alliance Treasury","Хазна на алианса")}</h4>
    <p>{Object.entries(state.economy?.treasury||{}).map(([k,n])=>localLabel(k)+": "+Number(n).toLocaleString(locale)).join(" · ")}</p>
    <h4>{t("Resource Smelting & Exchange","Претопяване и обмен на ресурси")}</h4>
    <p>{t("80% becomes your selected resource; 20% is donated to the alliance treasury in the original resource.","80% се превръщат в избрания ресурс; 20% от изходния ресурс се даряват в хазната на алианса.")}</p>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
      <select aria-label={t("Resource to smelt","Ресурс за претопяване")} value={exchangeFrom} onChange={e=>setExchangeFrom(e.target.value)}>{["Gold","Iron","Water","Solar"].map(k=><option key={k} value={k}>{localLabel(k)}</option>)}</select>
      <span>→</span>
      <select aria-label={t("Desired resource","Желан ресурс")} value={exchangeTo} onChange={e=>setExchangeTo(e.target.value)}>{["Gold","Iron","Water","Solar"].map(k=><option key={k} value={k}>{localLabel(k)}</option>)}</select>
      <input aria-label={t("Amount to exchange","Количество за обмен")} type="number" min="5" step="5" value={exchangeAmount} onChange={e=>setExchangeAmount(e.target.value)} style={{width:110}}/>
      <button type="button" disabled={busy||exchangeFrom===exchangeTo||!Number.isSafeInteger(Number(exchangeAmount))||Number(exchangeAmount)<5||Number(exchangeAmount)%5!==0} onClick={()=>action("market/exchange",{from:exchangeFrom,to:exchangeTo,amount:Number(exchangeAmount)})}>{t("Smelt & Exchange","Претопи и обмени")}</button>
    </div>
    {Number.isSafeInteger(Number(exchangeAmount))&&Number(exchangeAmount)>0&&Number(exchangeAmount)%5===0&&<p>{t("You receive","Получаваш")}: {Number(exchangeAmount)*0.8} {localLabel(exchangeTo)} · {t("Alliance donation","Дарение за алианса")}: {Number(exchangeAmount)*0.2} {localLabel(exchangeFrom)}</p>}
    <h4>{t("Alliance Market","Пазар на алианса")}</h4>
    <form className="alliance-card" onSubmit={convertForge}>
      <h5>{t("Convert Universal Forge Points","Обмени универсални ковашки точки","Обмен универсальных очков кузницы")}</h5>
      <p>{t("Available Universal Forge Points","Налични универсални ковашки точки","Доступные универсальные очки кузницы")} · {forgeBalance.toLocaleString(locale)}</p>
      <p>{t("1 Universal Forge Point = 10 Alliance Points","1 универсална ковашка точка = 10 алианс точки","1 универсальное очко кузницы = 10 очков альянса")}</p>
      <label>{t("Quantity","Количество","Количество")} <input type="number" min="1" max={forgeMaximum} step="1"
        inputMode="numeric" value={forgeAmount} disabled={busy} onChange={event=>setForgeAmount(event.target.value)}/></label>
      <button type="button" disabled={busy||forgeMaximum<1} onClick={()=>setForgeAmount(String(forgeMaximum))}>{t("MAX","МАКС","МАКС")}</button>
      <p>{t("Alliance Points to receive","Ще получиш алианс точки","Вы получите очки альянса")} · <strong>{(validForgeQuantity?forgeQuantity*forgeConversionRate:0).toLocaleString(locale)}</strong></p>
      <button type="submit" disabled={busy||!validForgeQuantity}>{t("Confirm conversion","Потвърди обмяната","Подтвердить обмен")}</button>
      {forgeNotice&&<p role="status">{forgeNotice}</p>}
    </form>
    <div className="alliance-market-grid">{Object.entries(marketProducts).map(([item,{label,bg,ru,cost}])=><article className="alliance-market-card" key={item}>
      <MarketArt name={"market-"+(item==="rename_commander"?"protocol_reset":item==="alien_double_reward"?"alien_attempt":item==="fortress_attempt"?"labyrinth_attempt":item.startsWith("hospital_")?"health":item==="vip"?"protection":item)}/>
      <strong>{t(label,bg,ru)}</strong>
      {item==="fortress_attempt"&&<span>{t("Missed attempts available","Пропуснати опити за възстановяване","Доступно пропущенных попыток")} · {state.economy?.fortressRecoverable??0}</span>}
      {item==="vip"&&<>
        <span>{state.economy?.vipExpiresAt>clock?t("Active until","Активен до","Активен до")+" "+new Date(state.economy.vipExpiresAt).toISOString().replace("T"," ").slice(0,16)+" UTC":t("Inactive","Неактивен","Неактивен")}</span>
        {state.economy?.vipExpiresAt>clock&&<span>{Math.ceil((state.economy.vipExpiresAt-clock)/3600000)} {t("hours left","часа остават","ч. осталось")}</span>}
        <span>{t("4 construction slots · 3 upgrade slots · +10% PvE attack and health · +20% march speed · Player activity · 2× protected resources, daily trading limit and PvP loot capacity","4 слота за строеж · 3 за подобрения · +10% атака и живот в PvE · +20% скорост на похода · Активност на играчите · 2× защита на ресурси, дневен лимит за търговия и капацитет за PvP плячка","4 слота строительства · 3 слота улучшений · +10% атаки и здоровья в PvE · +20% скорости марша · Активность игроков · 2× защита ресурсов, дневной лимит торговли и вместимость добычи в PvP")}</span>
      </>}
      <span>{cost.toLocaleString(locale)} {t("AP","АТ")}</span>
      <button disabled={busy||(state.economy?.points||0)<cost||(item==="fortress_attempt"&&!state.economy?.fortressRecoverable)} onClick={()=>action("market/buy",{item})}>{localLabel("Buy")}</button>
    </article>)}</div>
    <p style={{fontSize:12}}>{t("Activate items from Inventory or select Double Alien Base Reward when sending an Alien Base attack. For production and external gathering, only the strongest active bonus applies.","Активирай предметите от инвентара или избери двойната награда при изпращане на атака срещу извънземна база. За производството и добива от външни мини действа само най-силният активен бонус.")}</p>
    {(state.economy?.buffs||[]).filter(buff=>Object.hasOwn(marketProducts,buff.kind)).map(buff=><p key={buff.kind}>
      {t(marketProducts[buff.kind].label,marketProducts[buff.kind].bg)} {t("active until","активен до")} {new Date(buff.expires_at).toLocaleString(locale)}
    </p>)}
   </div>}
   {tab==="reinforcements"&&<div>
    <h3>{t("Alliance Reinforcements","Подкрепления на алианса")}</h3>
    <p>{t("Dispatch troops to an ally, then recall them when ready. Troops are reserved from your active army until they return.","Изпрати войски на съюзник и ги отзови при нужда. Войските се отделят от активната армия, докато се върнат.")}</p>
    <label>{t("Recipient","Получател")} <select value={reinforceRecipient} onChange={e=>setReinforceRecipient(e.target.value)}>
      <option value="">{t("Choose member","Избери съюзник")}</option>
      {(state.members||[]).filter(m=>String(m.id)!==String(getUserId())).map(m=><option key={m.id} value={m.id}>{m.username}</option>)}
    </select></label>
    <button type="button" disabled={!reinforceRecipient} onClick={()=>navigate("/map?reinforce="+encodeURIComponent(reinforceRecipient))}>
      {t("Reinforce","Подкрепи")}
    </button>
    <button type="button" onClick={()=>navigate("/map?campaign=1")}>{t("Open campaigns","Отвори кампаниите")}</button>
    <p style={{fontSize:12}}>{t("A base can receive up to three allied armies, including armies in transit. Stationed troops fight alongside the home army. Reinforcements sent to a player defending invasion waves arrive in 30 seconds.","Една база може да приеме до три съюзнически армии, включително тези на път. Пристигналите войски се бият заедно с домашната армия. Подкрепленията към играч, който отблъсква вълни от нашествието, пристигат за 30 секунди.")}</p>
    {(state.reinforcements||[]).map(m=><div key={m.id} style={{padding:10,border:"1px solid #47758e",margin:"8px 0",borderRadius:6}}>
      <strong>{playerName({id:m.sender_id,username:m.sender,ally:true})} → {playerName({id:m.recipient_id,username:m.recipient,ally:true})}</strong> · {Object.entries(m.units).map(([u,n])=>Number(n).toLocaleString(locale)+" "+localLabel(u)).join(", ")}
      <p>{m.recall_at?localLabel("Returning"):Date.now()<m.arrives_at?localLabel("Travelling"):localLabel("Stationed")} {t("· Arrival","· Пристигане")} {new Date(m.arrives_at).toLocaleString(locale)}</p>
      {String(m.sender_id)===String(getUserId())&&!m.recall_at&&<button disabled={busy} onClick={()=>action("recall",{missionId:m.id})}>{t("Recall Troops","Отзови войските")}</button>}
    </div>)}
    {!(state.reinforcements||[]).length&&<p>{t("No active reinforcements.","Няма активни подкрепления.")}</p>}
   </div>}
   </AllianceScene>

  </div>}
 </div>;
}
