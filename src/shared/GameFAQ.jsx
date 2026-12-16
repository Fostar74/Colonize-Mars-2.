import {MineSynthesisRules,ImperialRallyRules} from "./ColonyExpansionRules";
import React from "react";
import {useLanguage} from "../language";
import AlienUnitFAQ from "./AlienUnitFAQ";
import "./GameFAQ.css";

export default function GameFAQ({cardGrid}) {
  const {t} = useLanguage();
  return <section className="game-faq">
    <h2>{t("FAQ","FAQ")}</h2>
    <details>
      <summary>{t("Alliance mines","Алиансови мини")}</summary>
      <p>{t("An alliance can have up to two active mines, including sites under construction. The leader places each mine on the map, and members can help build or gather from either mine. Each player can have one active march per alliance mine.",
        "Алиансът може да има до две активни мини, включително тези в строеж. Лидерът поставя всяка мина на картата, а членовете могат да строят или добиват от която и да е. Всеки играч може да има по един активен поход към всяка алиансна мина.")}</p>
    </details>
    <details><summary>{t("Mine synthesis","Синтез на мини")}</summary><MineSynthesisRules /></details>
    <details><summary>{t("Imperial Rally and alliance reinforcements","Imperial Rally и алиансови подкрепления")}</summary><ImperialRallyRules /></details>
    <details>
      <summary>{t("Combat mechanics and formations", "Бойна механика и формации")}</summary>
      <h3>{t("Rows and range", "Редове и обхват")}</h3>
      <p>{t("Rows are numbered from the front, starting at 1. Distance equals the firing row plus the target row minus 1. A group can hit a living enemy group if its range covers that distance and its attack against that unit category is positive. While a Defense Grid is active, it adds 1 to the distance between troops. Attackers focus on the Grid until it falls. A group can damage the Grid if it has wall attack and its range reaches its own row number.", "Редовете се броят отпред, като първият е 1. Разстоянието е редът на стрелящата група плюс реда на целта минус 1. Групата може да удари жива противникова група, ако обхватът ѝ покрива това разстояние и атаката ѝ срещу този вид войски е над нула. Активната отбранителна мрежа добавя 1 към разстоянието между войските. Нападателите се насочват към мрежата, докато тя падне. Групата може да я повреди, ако има атака срещу стени и обхватът ѝ достига номера на собствения ѝ ред.")}</p>
      <p>{t("Example: A Particle Blaster in row 4 has range 5. Even without a Defense Grid, an enemy in row 3 is at distance 4 + 3 − 1 = 6 and is out of range.", "Пример: Оръдието за частици на ред 4 има обхват 5. Дори без отбранителна мрежа противник на ред 3 е на разстояние 4 + 3 − 1 = 6 и е извън обхват.")}</p>
      <h3>{t("Order of fire", "Ред на стрелбата")}</h3>
      <p>{t("Each round starts with Neural Command desertion. Then artillery fires, followed by ranged units, mobile units and infantry. The Mech Walker fires in the ranged phase. Both sides lock in their firing counts at the start of each phase, so losses during that phase do not reduce its return fire. Shots resolve in order against targets still alive. Losses carry into later phases.", "Всеки рунд започва с дезертьорство от Невронното командване. След това стрелят артилерията, стрелковите части, мобилните части и пехотата, в този ред. Бойният мех стреля във фазата на стрелковите части. За двете страни броят на стрелящите се определя в началото на всяка фаза. Загубите в същата фаза не намаляват ответния огън. Ударите се отчитат последователно срещу все още живи цели. Загубите се отразяват на следващите фази.")}</p>
      <p>{t("A firing group is split into 1 volley below 100 troops, 2 at 100–499, 3 at 500–999 and 5 at 1,000 or more. Each volley independently picks a random eligible enemy group from those still alive and in range. More than one volley can hit the same group.", "Стрелящата група се разделя на 1 залп при под 100 бойци, 2 при 100–499, 3 при 500–999 и 5 при 1 000 или повече. Всеки залп избира независимо случайна допустима противникова група, която все още е жива и е в обхват. Няколко залпа могат да ударят една и съща група.")}</p>
      <h3>{t("Desertion and the end of the round", "Дезертьорство и край на рунда")}</h3>
      <p>{t("At the start of each round, each side uses the strongest Neural Command among its commanders with troops still fighting. The difference in the two percentages determines how many troops leave the weaker side. The count is rounded down per troop owner. Those troops leave the fight and return alive.", "В началото на всеки рунд всяка страна използва най-силното Невронно командване сред командирите си с войски, които още се бият. Разликата между процентите определя колко бойци напускат по-слабата страна. Броят се закръгля надолу за всеки собственик на войски. Тези бойци напускат битката и се връщат живи.")}</p>
      <p>{t("After all four phases, Nano Regeneration can restore a share of eligible losses at a rate of up to 15%, with fractions carried over for each group. Deserters are excluded. Then, if a side has no troops left in row 1, its surviving groups advance one row. Destroying the front line does not move the rear lines into range during the same round.", "След четирите фази Нанорегенерацията може да възстанови част от допустимите загуби с процент до 15%, като дробните остатъци се натрупват за всяка група. Дезертьорите не се броят. След това, ако дадена страна няма войски на ред 1, оцелелите ѝ групи се придвижват с един ред напред. Унищожаването на предната линия не вкарва задните редове в обхват през същия рунд.")}</p>
      <p>{t("Regeneration normally uses the difference between the group’s strength at the start of the round after desertion and its strength after firing. If that starting count is not recorded for a defending group, regeneration uses its original deployed count minus deserters to calculate eligible losses.", "Обикновено регенерацията се изчислява върху разликата между броя на бойците в групата в началото на рунда след дезертьорството и броя след стрелбата. Ако началният брой не е записан за защитна група, допустимите загуби се изчисляват спрямо първоначално разгърнатия брой без дезертьорите.")}</p>
    </details>
    <details>
      <summary>{t("Which Earth and alien units are equivalent?", "Кои земни и извънземни единици си съответстват?")}</summary>
      <AlienUnitFAQ cardGrid={cardGrid} />
    </details>
    <details>
      <summary>{t("What is the Underground Labyrinth for?", "За какво служи Подземният лабиринт?")}</summary>
      <p>{t(
        "The Labyrinth opens at Cyber Knight level 7. It has 30 levels with 10 chambers each. Win the battle in chamber 30-10 to find the medicine needed to revive Nova after your arrival on Mars.",
        "Лабиринтът се отключва на ниво 7 на Cyber Knight. Има 30 нива с по 10 зали. Спечели битката в зала 30-10, за да намериш лекарството, необходимо за съживяването на Nova след пристигането на Марс."
      )}</p>
      <p>{t(
        "Each victory grants a permanent increase to Cyber Knight’s maximum health and one random yellow, blue, orange or purple crystal. These four personal crystal balances are reserved for future Nova development.",
        "Всяка победа трайно увеличава максималния живот на Cyber Knight и дава един случаен жълт, син, оранжев или лилав кристал. Тези четири вида лични кристали са запазени за бъдещото развитие на Nova."
      )}</p>
    </details>
    <details>
      <summary>{t("How do Cyber Knight equipment bonuses work?", "Как действат бонусите от екипировката на Cyber Knight?")}</summary>
      <p>{t(
        "Helmets increase attack and armor increases health for the listed friendly units. Weapons reduce enemy attack and shields reduce enemy health for the listed enemy units. These changes are fixed amounts per unit. Boots boost your listed combat protocol and gloves reduce the opponent’s listed protocol in percentage points.",
        "Шлемът увеличава атаката, а бронята увеличава живота на посочените собствени единици. Оръжието намалява атаката, а щитът намалява живота на посочените противникови единици. Тези промени са с фиксирана стойност за всяка единица. Ботушите усилват посочения собствен боен протокол, а ръкавиците отслабват посочения противников протокол в процентни пунктове."
      )}</p>
    </details>
    <details>
      <summary>{t("What is the path to Mars?", "Какъв е пътят до Марс?")}</summary>
      <p>{t(
        "The leader of a top-four alliance can claim an available station for 10,000 donated green crystals. The Plasma Wall costs 100 donated green crystals and takes 24 hours per level.",
        "Лидерът на алианс от първите четири в класирането може да отключи свободна станция за 10 000 дарени зелени кристала. Всяко ниво на Плазмената стена струва 100 дарени зелени кристала и се строи за 24 часа."
      )}</p>
      <p>{t(
        "Your alliance needs an unlocked station and a level 20 Plasma Wall there. The alliance leader can then start the seven-day Space Base project with 3,000 donated green crystals and 100 donated red crystals. Completing it is the Earth chapter milestone for the Mars spaceship.",
        "Алиансът ти се нуждае от отключена станция с Плазмена стена на ниво 20. След това лидерът може да започне седемдневния строеж на Космическата база с 3 000 дарени зелени и 100 дарени червени кристала. Завършването ѝ е етапът от глава „Земя“, свързан с кораба за Марс."
      )}</p>
    </details>
  </section>;
}
