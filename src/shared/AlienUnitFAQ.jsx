import React from "react";
import {useLanguage} from "../language";
import {units, overlord} from "./alienBaseCombatConfig";
import {categories} from "./unitEconomy";
import UnitArtwork from "./UnitArtwork";

const alienNames = Object.fromEntries(Object.values(units).map(([unit, en, bg]) => [unit, [en, bg]]));

export default function AlienUnitFAQ({cardGrid}) {
  const {t, label} = useLanguage();

  return <article>
    <h2>{t("Earth and alien unit equivalents", "Земни и извънземни бойни единици")}</h2>
    <p>{t(
      "Standard Alien Base units share the internal combat identifier and base combat profile of their Earth equivalents. Battle reports use the alien display names.",
      "Стандартните единици в извънземните бази използват същия вътрешен боен идентификатор и същите базови бойни показатели като земните си съответствия. В бойните доклади се показват извънземните имена."
    )}</p>
    <p>{t(
      "When a Cyber Knight weapon reduces enemy attack or a shield reduces enemy health for a listed Earth unit, the same effect applies to its Alien Base equivalent. These effects subtract a fixed amount per unit. For example, a weapon that reduces enemy Railgunner attack also reduces Spore Archer attack.",
      "Когато оръжието на Cyber Knight намалява атаката или щитът му намалява живота на посочена противникова земна единица, същият ефект важи и за нейното съответствие в извънземните бази. Ефектите отнемат фиксирана стойност за всяка единица. Например оръжие, което намалява атаката на противников Релсов стрелец, намалява и атаката на Споров стрелец."
    )}</p>
    {Object.entries(categories).filter(([category]) => category !== "Elite").map(([category, members]) =>
      <section key={category}>
        <h3>{label(category)}</h3>
        <ul style={{...cardGrid, margin: 0, padding: 0, listStyle: "none"}}>
          {members.map(unit => <li key={unit} style={{padding: 10, textAlign: "center", background: "#172432",
            border: "1px solid #54758a", borderRadius: 10, overflowWrap: "anywhere"}}>
            <UnitArtwork unit={unit} size={64} />
            <strong>{label(unit)}</strong>
            <div>{t(...alienNames[unit])}</div>
          </li>)}
        </ul>
      </section>
    )}
    <h3>{t("Special units and commanders", "Специални единици и командири")}</h3>
    <ul>
      <li>{t(
        "AI General and Gene Warrior have no direct standard alien equivalents.",
        `${label("AI General")} и ${label("Gene Warrior")} нямат пряко съответствие сред стандартните извънземни единици.`
      )}</li>
      <li>{t(
        `${overlord.names[0]} is a unique combat unit found only in level ${overlord.level} Alien Bases.`,
        `${overlord.names[1]} е уникална бойна единица, която се среща само в извънземни бази от ниво ${overlord.level}.`
      )}</li>
      <li>{t(
        "Inferno Knight is the defending alien commander, separate from the Alien Overlord.",
        "Inferno Knight командва защитата на извънземната база и е отделен от Извънземния владетел."
      )}</li>
    </ul>
  </article>;
}
