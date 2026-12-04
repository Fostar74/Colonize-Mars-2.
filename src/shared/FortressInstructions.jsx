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
      <li>{t("In new battles, both sides start with 100 of each of the 17 troop types, including elites, for 1,700 troops per side. The garrison’s upgrades and equipment depend on the obstacle.",
        "В новите битки и двете страни започват със 100 войници от всеки от 17-те вида, включително елитните, общо 1 700 на страна. Подобренията и екипировката на гарнизона зависят от препятствието.")}</li>
      <li>{t("Demolition Bots use their siege attack against heavy systems in the Fortress.","В Крепостта разрушителните роботи използват обсадната си атака срещу тежки системи.")}</li>
      <li>{t("After the round’s attacks, choose one friendly group to heal. The AI heals its group with the lowest remaining HP. Net regeneration is your boots percentage minus opposing gloves, with a minimum of zero. For example, 20% boots minus 8% gloves restores up to 12% of the chosen group’s maximum HP.",
        "След атаките в рунда избери една своя група за лечение. AI лекува своята група с най-малко оставащ живот. Нетната регенерация е процентът от твоите ботуши минус противниковите ръкавици, минимум нула. Например ботуши с 20% минус ръкавици с 8% възстановяват до 12% от максималния живот на избраната група.")}</li>
      <li>{t("Healing restores total group HP, so it can bring back troops, even in a fallen group while other groups are still fighting. The group can never exceed 100 troops. If there is no healing to apply, the next round starts immediately.",
        "Лечението възстановява общия живот на групата и може да върне войници дори в унищожена група, докато други още се бият. Групата не може да надхвърли 100 войници. Ако няма приложимо лечение, следващият рунд започва веднага.")}</li>
      <li>{t("You have five attempts per UTC day. Each new battle uses temporary troops and leaves your real army intact. A victory advances one of 35 obstacles, with a boss every fifth obstacle. You can resume an unfinished battle.",
        "Имаш пет опита на ден по UTC. Всяка нова битка използва временни войници и запазва истинската ти армия. Победата те придвижва с едно от 35 препятствия, с бос на всяко пето. Можеш да продължиш недовършена битка.")}</li>
      <li>{t("Monday at 00:00 UTC ends the season. Unfinished battles end in defeat. Ranking is based on obstacles cleared. Human participants earn 150, 130 or 120 green crystals for the top three ranks and 50 for other ranks. Orange Empire commanders fight automatically under the same rules, occupy ranks and receive no crystals.",
        "Сезонът приключва в понеделник в 00:00 UTC. Недовършените битки завършват с поражение. Класирането е според преодолените препятствия. Играчите получават 150, 130 или 120 зелени кристала за първите три места и 50 за останалите. Командирите на Orange Empire се бият автоматично по същите правила, заемат места и не получават кристали.")}</li>
    </ul>
  </details>;
}
