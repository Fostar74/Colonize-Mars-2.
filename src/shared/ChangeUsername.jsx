import React,{useRef,useState} from "react";
import {useLanguage} from "../language";
import {gamingUsername,usernameMessage} from "./playerUsername";

export default function ChangeUsername({api,eligible,onChanged,onCancel,consumeItem=false}) {
  const {t,label}=useLanguage();
  const [open,setOpen]=useState(consumeItem);
  const [name,setName]=useState("");
  const [confirming,setConfirming]=useState(false);
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const [notice,setNotice]=useState(null);
  if(!eligible&&!notice)return null;

  async function submit(event) {
    event.preventDefault();
    if(pending.current)return;
    const username=gamingUsername(name);
    if(!username){setNotice({error:usernameMessage});return;}
    if(!confirming){setConfirming(true);setNotice(null);return;}
    pending.current=true;
    setBusy(true);
    try {
      const response=await fetch(api+(consumeItem?"/inventory/use-item":"/profile/username"),{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({userId:sessionStorage.getItem("userId"),username,confirmed:true,...(consumeItem?{item:"rename_commander",amount:1}:{})}),
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.message);
      sessionStorage.setItem("username",result.username);
      const castle=JSON.parse(sessionStorage.getItem("castle")||"null");
      if(castle)sessionStorage.setItem("castle",JSON.stringify({...castle,username:result.username}));
      setOpen(false);
      setNotice({success:true});
      onChanged(result);
      window.dispatchEvent(new Event("game-progress-updated"));
    } catch(error) {
      setNotice({error:error.message||"Unable to change your username."});
      setConfirming(false);
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }

  return <section>
    {!consumeItem&&<h3>{t("Profile","Профил")}</h3>}
    {eligible&&!open&&<button type="button" onClick={()=>setOpen(true)}>
      {t("Change username","Промяна на потребителското име")}
    </button>}
    {eligible&&open&&<form onSubmit={submit}>
      <p>{consumeItem?t("One item is used after you confirm a valid new username.","Един предмет се използва след потвърждение на валидно ново име."):t("You can change your public username once for free. You can still log in with your registered email.","Можете да промените публичното си потребителско име веднъж безплатно. Ще можете да влизате с регистрирания си имейл.")}</p>
      <label>{t("New gaming username","Ново игрово име")}{" "}
        <input value={name} required autoComplete="off" disabled={confirming||busy} onChange={event=>setName(event.target.value)} />
      </label>
      {confirming&&<p>{t("Confirm your new public username","Потвърдете новото си публично име")} · <strong>{gamingUsername(name)}</strong></p>}
      <button disabled={busy} type="submit">{confirming?t("Confirm change","Потвърди промяната"):t("Review change","Прегледай промяната")}</button>{" "}
      <button disabled={busy} type="button" onClick={()=>{setConfirming(false);setOpen(false);setNotice(null);onCancel?.();}}>
        {t("Cancel","Отказ")}
      </button>
    </form>}
    {notice&&<p role={notice.error?"alert":"status"}>{notice.error?label(notice.error):t("Username changed.","Потребителското име е променено.")}</p>}
  </section>;
}
