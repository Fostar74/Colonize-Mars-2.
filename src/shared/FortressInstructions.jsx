import React from "react";
import {useLanguage} from "../language";

export default function FortressInstructions() {
  const {t}=useLanguage();
  return <details>
    <summary>{t("How to play","Как се играе")}</summary>
    <ul>
      <li>{t("Choose an available friendly group, then an enemy target. Confirm the attack and watch the garrison respond. Surviving groups can attack once per round.",
        "Избери готова своя група, после вражеска цел. Потвърди атаката и виж отговора на гарнизона. Оцелелите групи атакуват по веднъж на рунд.")}</li>
      <li>{t("Each card shows the current troop count and the group's remaining life. Military upgrades, commander protocols and Cyber Knight equipment are fixed at battle start.",
        "Всяка карта показва броя войници и оставащия живот на групата. Военните подобрения, протоколите и екипировката на Cyber Knight се отчитат в началото на битката.")}</li>
      <li>{t("You have five attempts per UTC day. Each starts with 400 temporary troops and leaves your real army intact. A victory advances one of 35 obstacles, with a boss every fifth obstacle. You can resume an unfinished battle.",
        "Имаш пет опита на ден по UTC. Всеки започва с 400 временни войници и пази истинската ти армия. Победата те придвижва с едно от 35 препятствия, с бос на всяко пето. Можеш да продължиш недовършена битка.")}</li>
      <li>{t("Monday at 00:00 UTC ends the season. Unfinished battles end in defeat. Ranking is based on obstacles cleared. Human participants earn 150, 130 or 120 green crystals for the top three ranks and 50 for other ranks. Orange Empire commanders fight automatically under the same rules, occupy ranks and receive no crystals.",
        "Сезонът приключва в понеделник в 00:00 UTC. Недовършените битки завършват с поражение. Класирането е според преодолените препятствия. Играчите получават 150, 130 или 120 зелени кристала за първите три места и 50 за останалите. Командирите на Orange Empire се бият автоматично по същите правила, заемат места и не получават кристали.")}</li>
    </ul>
  </details>;
}
