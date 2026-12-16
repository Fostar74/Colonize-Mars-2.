import React from "react";
import {useLanguage} from "../language";

export function MineSynthesisRules() {
  const {t} = useLanguage();
  return <>
    <p>{t("Personal resource mines reach level 40. After level 30, choose a mine in Structures to synthesize its next level instantly using Labyrinth crystals.",
      "Личните мини достигат ниво 40. След ниво 30 избери мина в „Сгради“, за да синтезираш следващото ѝ ниво незабавно с кристали от Лабиринта.")}</p>
    <p>{t("Each level above 30 adds 10% of level 30 base production. Level 40 produces twice as much as level 30 for both players and Orange Empire.",
      "Всяко ниво над 30 добавя 10% от базовия добив на ниво 30. На ниво 40 добивът е два пъти по-голям от този на ниво 30 както за играчите, така и за Orange Empire.")}</p>
    <p>{t("Levels 31–35 each cost 2 yellow, 2 blue, 2 orange and 2 purple crystals. Levels 36–40 each cost 3 of each color. One mine costs 25 of each color in total. Green crystals are excluded.",
      "Всяко ниво от 31 до 35 струва 2 жълти, 2 сини, 2 оранжеви и 2 лилави кристала. Всяко ниво от 36 до 40 струва по 3 от всеки цвят. За една мина са нужни общо по 25 от всеки цвят. Зелените кристали не участват.")}</p>
  </>;
}

export function ImperialRallyRules() {
  const {t} = useLanguage();
  return <>
    <p>{t("During testing, Imperial Rally departs for the NOVA LEGION alliance station daily at 00:00, 08:00 and 16:00 UTC. Missed departures are skipped. Individual Orange Empire attacks remain disabled.",
      "По време на теста Imperial Rally потегля към съюзната станция на NOVA LEGION всеки ден в 00:00, 08:00 и 16:00 UTC. Пропуснатите походи се прескачат. Индивидуалните атаки на Orange Empire остават изключени.")}</p>
    <p>{t("The Emperor and nine commanders contribute available troops, up to 50,000 population each and 500,000 in total. The rally travels together, using one minute per tile from the farthest participating commander.",
      "Императорът и деветимата командири участват с налични войски до 50 000 популация на командир и 500 000 общо. Походът се движи заедно, с по една минута на поле от най-далечния участващ командир.")}</p>
    <p>{t("The alliance station holds up to 1,000,000 population, including incoming reinforcements. All present defenders fight together under the highest-ranked present Cyber Knight by level, prestige and the existing leaderboard order.",
      "Съюзната станция побира до 1 000 000 популация, включително подкрепленията на път. Всички пристигнали защитници се сражават заедно под командването на най-високо класирания присъстващ Cyber Knight по ниво, престиж и ред в класацията.")}</p>
    <p>{t("Final losses on both sides are permanent. There is no hospital recovery for this battle. Surviving defenders stay at the station and surviving attackers march home.",
      "Окончателните загуби и от двете страни са трайни. За тази битка няма възстановяване в болницата. Оцелелите защитници остават в станцията, а оцелелите нападатели се връщат с поход.")}</p>
    <p>{t("Each alliance member can station up to three separate armies at their own alliance station, with up to 50,000 population per march. A Cyber Knight can accompany only one march at a time. Each army can be recalled separately.",
      "Всеки член може да изпрати до три отделни армии в станцията на своя алианс, с до 50 000 популация на поход. Cyber Knight може да придружава само един поход едновременно. Всяка армия може да се върне поотделно.")}</p>
  </>;
}
