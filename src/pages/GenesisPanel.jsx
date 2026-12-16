import React,{useEffect,useRef,useState} from "react";
import {useLanguage} from "../language";
import {costs,defenders,stats} from "../shared/genesis";
import "./GenesisPanel.css";

const summaries = {
  predator:["Specializes against infantry.","Специалист срещу пехота."],
  behemoth:["Specializes against armored units. Eligible targets are pending approval.","Специалист срещу бронирани единици. Допустимите цели предстои да бъдат одобрени."],
  phantom:["Specializes against ranged units.","Специалист срещу стрелкови единици."],
  sentinel:["Specialization pending approval.","Специализацията предстои да бъде одобрена."]
};

export default function GenesisPanel({api,userId,resources,onBack}) {
  const {locale,t,label} = useLanguage();
  const heading = useRef(null);
  useEffect(()=>{heading.current?.focus();},[]);
  const [plan,setPlan] = useState(null);
  const [selected,setSelected] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const endpoint = api+"/genesis/plan/"+encodeURIComponent(userId);
  useEffect(()=>{
    const controller = new AbortController();
    fetch(endpoint,{headers:{Authorization:"Bearer "+sessionStorage.getItem("authToken")},cache:"no-store",signal:controller.signal})
      .then(response=>{if(!response.ok)throw Error();return response.json();})
      .then(data=>{setPlan(data);setSelected(data.defender);setError(false);})
      .catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[endpoint,refresh]);

  async function save() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch(endpoint,{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
        body:JSON.stringify({defender:selected})
      });
      if(!response.ok)throw Error();
      setPlan(await response.json());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const number = value => Number(value).toLocaleString(locale);
  return <section className="genesis-panel" aria-labelledby="genesis-title">
    <header className="genesis-header">
      <button type="button" onClick={onBack}>← {t("Structures","Сгради")}</button>
      <h2 id="genesis-title" ref={heading} tabIndex={-1}>GENESIS</h2>
      <p>{t("Special defenders for the alliance base","Специални защитници на алиансовата база")}</p>
      <p className="genesis-status">{t("Planning only. Creation and deployment are inactive.","Режим на планиране. Създаването и разполагането са изключени.")}</p>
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
            <span>{t(...summaries[id])}</span>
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
        {plan&&<p>{plan.timing==="instant"
          ? t("Alliance base placed. Creation and replacement are planned to be instant after activation.","Алиансовата база е поставена. След активиране създаването и замяната са предвидени да бъдат незабавни.")
          : t("Alliance base pending. Future defenders unlock when the base is placed.","Алиансовата база предстои. Бъдещите защитници се отключват след поставянето ѝ.")}</p>}
      </section>
      <section>
        <h3>{t("Creation or replacement cost","Цена за създаване или замяна")}</h3>
        <dl>{Object.entries(costs).map(([resource,value])=>{
          const balance = resource==="red" ? plan?.redBalance : resources?.[resource];
          return <div key={resource}>
            <dt>{resource==="red"?t("Red crystal","Червен кристал"):label(resource)}</dt>
            <dd>{number(value)}{Number.isFinite(balance)&&<small>{t("Available","Налично")} {number(balance)}</small>}</dd>
          </div>;
        })}</dl>
      </section>
    </div>
    <footer className="genesis-footer">
      <button type="button" disabled={!plan||!selected||selected===plan.defender||busy} onClick={save}>
        {t("Save defender plan","Запази плана за защитник")}
      </button>
      {plan?.defender&&<p role="status">{t("Saved plan","Запазен план")} · {defenders[plan.defender].name}</p>}
      {error&&<p role="alert">{t("GENESIS planning is unavailable. Try again.","Планирането в GENESIS е недостъпно. Опитай отново.")}{" "}
        {!plan&&<button type="button" onClick={()=>setRefresh(value=>value+1)}>{t("Retry","Опитай отново")}</button>}</p>}
    </footer>
  </section>;
}
