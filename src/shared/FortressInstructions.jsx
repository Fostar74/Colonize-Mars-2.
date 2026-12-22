import React from "react";
import {useLanguage} from "../language";

export default function FortressInstructions() {
  const {t}=useLanguage();
  return <details className="fortress-instructions">
    <summary>{t("How to play","Как се играе")}</summary>
    <ul>
      <li>{t("Before each attempt, choose four distinct troop types from all 17 and one of the two named opponents. The opponent’s four types are revealed when you start. Each group gets a budget of 100 population. Divide by the population per troop and round down. Unused population stays with that group. Each side can deploy up to 400 population.",
        "Преди всеки опит избери четири различни вида от общо 17 и един от двамата назовани противници. Четирите вида на противника се разкриват при започване. Всяка група има бюджет от 100 популация. Раздели го на популацията на един войник и закръгли надолу. Остатъкът не се прехвърля към друга група. Максимумът на страна е 400 популация.")}</li>
      <li>{t("All groups start at full life and use the original unit stats at upgrade level 10. Damage depends on the target’s category. Your own upgrades, protocols, and Cyber Knight level or gear give no combat bonuses.",
        "Всички групи започват с пълен живот и използват оригиналните показатели на войските при подобрения ниво 10. Щетите зависят от категорията на целта. Твоите подобрения, протоколи, ниво и екипировка на Cyber Knight не дават бойни бонуси.")}</li>
      <li>{t("Choose a ready friendly group and a target, then confirm the attack. Each surviving group can attack once per round. Wall-only Demolition Bots have no attack against troop groups.",
        "Избери готова своя група и цел, после потвърди атаката. Всяка оцеляла група може да атакува веднъж на рунд. Разрушителните роботи атакуват само стени и не могат да нанасят щети на бойни групи.")}</li>
      <li>{t("The AI General keeps its troop attack bonus. Group maximum HP stays fixed, including when a Gene Warrior is drafted.","AI Генералът запазва бонуса си към атаката на войските. Максималният живот на групите остава фиксиран, включително при избор на Генен воин.")}</li>
      <li>{t("Each side can fully heal one surviving group once per battle, restoring its original number of troops and maximum HP. You choose when and which group to heal. The opponent automatically heals its first surviving group to fall below 20% life.",
        "Всяка страна може веднъж на битка да възстанови напълно една оцеляла група до първоначалния ѝ брой войници и максимален живот. Ти избираш момента и групата. Противникът автоматично лекува първата си оцеляла група, която падне под 20% живот.")}</li>
      <li>{t("You have five attempts per UTC day. An attempt is used when the battle starts. A victory advances one of 35 obstacles, with a boss every fifth obstacle. Battles already in progress retain their original rules.",
        "Имаш пет опита на ден по UTC. Опитът се използва при започване на битката. Победата те придвижва с едно от 35 препятствия, с бос на всяко пето. Започнатите вече битки запазват първоначалните си правила.")}</li>
      <li>{t("Monday at 00:00 UTC ends the season. Unfinished battles end in defeat. Ranking is based on obstacles cleared. Participants earn 150, 130 or 120 crystals for the top three ranks and 50 for other ranks. Orange Empire commanders fight automatically and earn the same rewards.",
        "Сезонът приключва в понеделник в 00:00 UTC. Недовършените битки завършват с поражение. Класирането е според преодолените препятствия. Участниците получават 150, 130 или 120 кристала за първите три места и 50 за останалите. Командирите на Orange Empire се бият автоматично и получават същите награди.",
        "Сезон заканчивается в понедельник в 00:00 UTC. Незавершённые бои засчитываются как поражения. Рейтинг зависит от числа пройденных препятствий. За первые три места начисляются 150, 130 и 120 кристаллов, за остальные — 50. Командиры Оранжевой империи сражаются автоматически и получают те же награды.")}</li>
    </ul>
  </details>;
}
