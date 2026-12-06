import React from "react";
import {useLanguage} from "../language";
import {CampaignUnits,CampaignFormation} from "./CampaignArmy.jsx";
import {campaignCargo} from "./campaignArmy";
import {armyPopulation,legacyCombatProfileVersion} from "./unitProfiles";

export default function CampaignList({entries,slots,recalling,onRecall,formatDuration}) {
  const {t,locale,label}=useLanguage();
  const types={
    reinforcement:t("Reinforcements","Подкрепления"),
    player:t("Player attack","Атака срещу играч"),
    alien:t("Alien Base attack","Атака срещу извънземна база"),
    ship:t("Alien Command Ship attack","Атака срещу командния кораб на извънземните"),
    mine:t("External mine","Външна мина"),
    allianceMine:t("Alliance mine","Алиансна мина"),
    scout:t("Reconnaissance","Разузнаване"),
  };
  const statuses={
    travelling:t("Travelling","На път"),
    supporting:t("Travelling to support","Пътува за подкрепа"),
    stationed:t("Stationed at allied base","Разположена в съюзническата база"),
    returning:t("Returning home","Прибира се в базата"),
    gathering:t("Gathering","Събира ресурси"),
    construction:t("Building alliance mine","Строи алиансна мина"),
  };
  const location=place=>[place?.username,place?.x!=null&&place?.y!=null?`${place.x}:${place.y}`:null].filter(Boolean).join(" · ")||t("Unavailable","Няма данни");
  const amount=value=>Number(value||0).toLocaleString(locale);

  return <section className="campaign-list">
    {slots!=null&&<p>{t("Occupied reinforcement slots","Заети места за подкрепления")} <strong>{slots} / 3</strong></p>}
    {!entries.length&&<p>{t("No active campaigns.","Няма активни кампании.")}</p>}
    {entries.map(entry=><article key={entry.key} className="campaign-entry">
      <strong>{types[entry.type]} · {statuses[entry.status]}</strong>
      <p>{location(entry.origin)} → {location(entry.destination)}</p>
      {entry.remaining!=null&&<p>{t("Travel time remaining","Оставащо време за пътуване")} · {formatDuration(Math.max(0,entry.remaining))}</p>}
      {entry.gatheringRemaining!=null&&<p>⛏ {t("Gathering time remaining","Оставащо време за добив")} · <strong>{formatDuration(entry.gatheringRemaining)}</strong></p>}
      {entry.work>0&&<p>{t("Construction points earned","Спечелени строителни точки")} · {(entry.work/3600000).toLocaleString(locale,{maximumFractionDigits:2})}</p>}
      <details>
        <summary>{t("Details","Детайли")}</summary>
        <dl>
          <dt>{t("Sender","Подател")}</dt><dd>{location(entry.origin)}</dd>
          <dt>{t("Destination","Дестинация")}</dt><dd>{location(entry.destination)}</dd>
          <dt>{t("Army population","Популация на армията")}</dt><dd>{amount(entry.population??armyPopulation(entry.army,entry.combatProfileVersion??legacyCombatProfileVersion))}</dd>
          <dt>{t("Maximum cargo capacity","Максимална товароносимост")}</dt><dd>{amount(campaignCargo(entry.army))}</dd>
          <dt>{t("Carried resources","Пренасяни ресурси")}</dt><dd>{Object.entries(entry.cargo||{}).filter(([,count])=>count>0).map(([resource,count])=>`${amount(count)} ${label(resource)}`).join(" · ")||t("None","Няма")}</dd>
        </dl>
        <CampaignUnits army={entry.army}/>
        <h4>{t("Formation at dispatch","Формация при изпращане")}{entry.formationName?" · "+entry.formationName:""}</h4>
        {entry.formation===undefined?<p>{t("Not applicable","Неприложимо")}</p>:<CampaignFormation formation={entry.formation}/>}
      </details>
      {entry.recall&&<button type="button" onClick={()=>onRecall(entry)} disabled={recalling!=null}>{recalling===entry.key?t("Recalling…","Отзоваване…"):t("Recall","Отзови")}</button>}
    </article>)}
  </section>;
}
