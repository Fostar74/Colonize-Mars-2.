import React from "react";
import {useLanguage} from "../language";

export function MineSynthesisRules() {
  const {t} = useLanguage();
  return <>
    <p>{t("Personal resource mines reach level 40. After level 30, choose a mine in Structures to synthesize its next level instantly using Labyrinth crystals.",
      "Личните мини достигат ниво 40. След ниво 30 избери мина в „Сгради“, за да синтезираш следващото ѝ ниво незабавно с кристали от Лабиринта.")}</p>
    <p>{t("Levels 31–35 each cost 2 yellow, 2 blue, 2 orange and 2 purple crystals. Levels 36–40 each cost 3 of each color. One mine costs 25 of each color in total. Green crystals are excluded.",
      "Всяко ниво от 31 до 35 струва 2 жълти, 2 сини, 2 оранжеви и 2 лилави кристала. Всяко ниво от 36 до 40 струва по 3 от всеки цвят. За една мина са нужни общо по 25 от всеки цвят. Зелените кристали не участват.")}</p>
  </>;
}

export function ImperialRallyRules() {
  const {t} = useLanguage();
  return <>
    <p>{t("Scheduled individual Orange Empire attacks have ended. Imperial Rally is inactive pending approval of the schedule and army limits.",
      "Планираните индивидуални нападения на Orange Empire са прекратени. Imperial Rally е изключен до одобрение на графика и лимитите на армиите.")}</p>
    <p>{t("Each alliance member can station up to three separate armies at their own alliance station, with up to 50,000 population per march. A Cyber Knight can accompany only one march at a time. Each army can be recalled separately.",
      "Всеки член може да изпрати до три отделни армии в станцията на своя алианс, с до 50 000 популация на поход. Cyber Knight може да придружава само един поход едновременно. Всяка армия може да се върне поотделно.")}</p>
  </>;
}
