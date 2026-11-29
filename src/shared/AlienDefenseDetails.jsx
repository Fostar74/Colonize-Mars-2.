import React from "react";
import {useLanguage} from "../language";
import {protocolLabels} from "./cyberKnightEquipment";

const categories = {
  Ground:["Ground","Сухопътни"],
  Ranged:["Ranged","Стрелкови"],
  Mobile:["Mobile","Мобилни"],
  "Heavy Systems":["Heavy Systems","Тежки системи"],
};
const fields = {
  "Battle Command":"desertion",
  "Infantry Command":"infantryAttack",
  "Precision Fire":"rangedAttack",
  "Mobile Warfare":"mobileAttack",
  "Reinforced Armor":"allHealth",
  "Combat Recovery":"revive",
  "Heavy Artillery":"artilleryAttack",
  "Evasion Protocol":"dodge",
};

export default function AlienDefenseDetails({defense}) {
  const {language,locale,t} = useLanguage();
  if (!defense) return null;
  const {military,protocolTiers,effectiveProtocols} = defense;
  return <section>
    <h4>{t("Military upgrades","Военни подобрения")}</h4>
    {Object.keys(military).length ? <ul>{Object.entries(military).map(([category,{attack,defense:health}]) =>
      <li key={category}>{t(...categories[category])} · {t("Attack","Атака")} {attack} · {t("Health","Живот")} {health}</li>
    )}</ul> : <p>{t("None","Няма")}</p>}
    <h4>{t("Commander protocols","Командирски протоколи")}</h4>
    {Object.keys(protocolTiers).length ? <ul>{Object.entries(protocolTiers).map(([name,tier]) => {
      const bonus = effectiveProtocols[fields[name]];
      return <li key={name}>{protocolLabels[name][language==="bg"?1:0]} · {t("Level","Ниво")} {tier}
        {bonus!=null && " · "+Number(bonus).toLocaleString(locale)+"%"}</li>;
    })}</ul> : <p>{t("None","Няма")}</p>}
  </section>;
}
