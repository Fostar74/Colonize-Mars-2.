import React,{useEffect,useRef,useState} from "react";
import {useLanguage} from "../language";
import {costs,defenders,stats,trainingHours,defenseBonus} from "../shared/genesis";
import "./GenesisPanel.css";

const errorLabels={
  "Choose a GENESIS defender.":["Избери защитник на GENESIS.","Выберите защитника GENESIS."],
  "You already own a GENESIS defender.":["Вече имаш защитник на GENESIS.","У вас уже есть защитник GENESIS."],
  "Defeat Alien Base level 20 first.":["Първо победи извънземна база ниво 20.","Сначала победите инопланетную базу 20-го уровня."],
  "A personal red crystal is required.":["Нужен е личен червен кристал.","Нужен личный красный кристалл."],
  "Not enough resources to train a GENESIS defender.":["Недостатъчно ресурси за обучение на защитник.","Недостаточно ресурсов для обучения защитника."]
};

export default function GenesisPanel({api,userId,resources,onBack}) {
  const {locale,t,label} = useLanguage();
  const heading = useRef(null);
  useEffect(()=>{heading.current?.focus();},[]);
  const [plan,setPlan] = useState(null);
  const [selected,setSelected] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [observedAt,setObservedAt]=useState(Date.now);
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{
    const timer=window.setInterval(()=>setClock(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[]);
  const [refresh,setRefresh] = useState(0);
  const endpoint = api+"/genesis/plan/"+encodeURIComponent(userId);
  useEffect(()=>{
    const controller = new AbortController();
    fetch(endpoint,{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store",signal:controller.signal})
      .then(response=>{if(!response.ok)throw Error();return response.json();})
      .then(data=>{setPlan(data);setSelected(data.defender);setObservedAt(Date.now());setError("");})
      .catch(()=>{if(!controller.signal.aborted)setError("unavailable");});
    return ()=>controller.abort();
  },[endpoint,refresh]);

  async function submit(train) {
    if(train&&!window.confirm(t(
      "Pay the listed resources and one personal red crystal to start training?",
      "Да платим ли посочените ресурси и един личен червен кристал, за да започне обучението?",
      "Потратить указанные ресурсы и личный красный кристалл, чтобы начать обучение?")))return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(train?endpoint.replace("/genesis/plan/","/genesis/train/"):endpoint,{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({defender:selected})
      });
      const data=await response.json();
      if(!response.ok)throw Error(data.message||"unavailable");
      setPlan(data);
      setObservedAt(Date.now());
      if(train)window.dispatchEvent(new Event("game-progress-updated"));
    } catch(error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const number = value => Number(value).toLocaleString(locale);
  const balance=plan?.resources??resources;
  const lacksResources=Object.entries(costs).some(([key,cost])=>key!=="red"&&!(balance?.[key]>=cost));
  const missing=[
    !plan?.qualified&&"Defeat Alien Base level 20 first.",
    !(plan?.redBalance>=costs.red)&&"A personal red crystal is required.",
    lacksResources&&"Not enough resources to train a GENESIS defender."
  ].filter(Boolean);
  const remaining=Math.max(0,Math.ceil(((plan?.owned?.completesAt??0)-(plan?.serverTime??0)-Math.max(0,clock-observedAt))/1000));
  const duration=[Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(value=>String(value).padStart(2,"0")).join(":");
  const categoryNames={
    Ground:t("Infantry","Пехота","Пехота"),
    Ranged:t("Ranged units","Стрелкови единици","Стрелковые подразделения"),
    Mobile:t("Mobile units","Мобилни единици","Мобильные подразделения"),
    "Heavy Systems":t("Heavy Systems","Тежки системи","Тяжёлые системы")
  };
  return <section className="genesis-panel" aria-labelledby="genesis-title">
    <header className="genesis-header">
      <button type="button" onClick={onBack}>← {t("Structures","Сгради")}</button>
      <h2 id="genesis-title" ref={heading} tabIndex={-1}>GENESIS</h2>
      <p>{t("Special defenders for the alliance base","Специални защитници на алиансовата база")}</p>
      <p className="genesis-status">{t("Training is available before base placement.","Обучението е достъпно преди поставянето на базата.","Обучение доступно до размещения базы.")}</p>
    </header>
    <fieldset className="genesis-choices" disabled={!plan||busy}>
      <legend>{t("Choose a GENESIS defender","Избери защитник на GENESIS")}</legend>
      <div className="genesis-grid">
        {Object.entries(defenders).map(([id,defender])=><label className="genesis-choice" key={id} data-defender={id}>
          <img src={(process.env.PUBLIC_URL||"")+"/genesis/"+id+".webp"} alt="" width="520" height="520" loading="lazy" decoding="async"/>
          <span className="genesis-choice-info">
            <span className="genesis-choice-title">
              <input type="radio" name="genesis-defender" checked={selected===id} onChange={()=>setSelected(id)}/>
              <strong>{defender.name}</strong>
            </span>
            <span>{categoryNames[defender.category]} · +{defenseBonus}% {t("allied health at the alliance base","живот на съюзниците в алиансовата база","к здоровью союзников на базе альянса")}</span>
            {plan?.inAlliance&&<small>{t("Alliance plans","Планове в алианса")} · {number(plan.counts[id])}</small>}
          </span>
        </label>)}
      </div>
    </fieldset>
    <div className="genesis-panels">
      <section>
        <h3>{t("Base stats","Базови показатели")}</h3>
        <dl>
          <div><dt>{t("Health","Живот")}</dt><dd>{number(stats.health)}</dd></div>
          <div><dt>{t("Attack","Атака")}</dt><dd>{number(stats.attack)}</dd></div>
          <div><dt>{t("Range","Обхват")}</dt><dd>{number(stats.range)}</dd></div>
        </dl>
        <p>{t("Training time","Време за обучение","Время обучения")} · {trainingHours} {t("hours","часа","часа")}</p>
        {plan?.owned&&<p role="status">{defenders[plan.owned.defender].name} · {remaining>0
          ? t("Training","В обучение","Обучается")+" · "+duration
          : t("Ready in reserve","Готов в резерва","Готов в резерве")}</p>}
      </section>
      <section>
        <h3>{t("Creation or replacement cost","Цена за създаване или замяна")}</h3>
        <dl>{Object.entries(costs).map(([resource,value])=>{
          const available = resource==="red" ? plan?.redBalance : balance?.[resource];
          return <div key={resource}>
            <dt>{resource==="red"?t("Red crystal","Червен кристал"):label(resource)}</dt>
            <dd>{number(value)}{Number.isFinite(available)&&<small>{t("Available","Налично")} {number(available)}</small>}</dd>
          </div>;
        })}</dl>
      </section>
    </div>
    <section>
      <h3>{t("Alliance base slots","Слотове в алиансовата база","Места на базе альянса")}</h3>
      <ul>{Object.entries(defenders).map(([id,unit])=><li key={id}>{unit.name} · {plan?.slots[id]
        ?t("Occupied","Зает","Занято"):t("Vacant","Свободен","Свободно")}</li>)}</ul>
      <p>{t("Deployment requires a placed alliance base.","За разполагане е нужна поставена алиансова база.","Для размещения нужна построенная база альянса.")}</p>
      <button type="button" disabled>{t("Deploy defender","Разположи защитник","Разместить защитника")}</button>
    </section>
    <footer className="genesis-footer">
      <button type="button" disabled={!plan||!selected||!!plan.owned||missing.length>0||busy} onClick={()=>submit(true)}>
        {t("Start training","Започни обучение","Начать обучение")}
      </button>
      {plan&&!plan.owned&&missing.length>0&&<ul>{missing.map(message=><li key={message}>{t(message,...errorLabels[message])}</li>)}</ul>}
      <button type="button" disabled={!plan||!selected||selected===plan.defender||busy} onClick={()=>submit(false)}>
        {t("Save defender plan","Запази плана за защитник")}
      </button>
      {plan?.defender&&<p role="status">{t("Saved plan","Запазен план")} · {defenders[plan.defender].name}</p>}
      {error&&<p role="alert">{errorLabels[error]?t(error,...errorLabels[error]):t("GENESIS is unavailable. Try again.","GENESIS е недостъпен. Опитай отново.","GENESIS недоступен. Повторите попытку.")}{" "}
        {!plan&&<button type="button" onClick={()=>setRefresh(value=>value+1)}>{t("Retry","Опитай отново")}</button>}</p>}
    </footer>
  </section>;
}
