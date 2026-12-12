import React from "react";
import {useLanguage} from "../language";
import AlienUnitFAQ from "./AlienUnitFAQ";
import "./GameFAQ.css";

export default function GameFAQ({cardGrid}) {
  const {t} = useLanguage();
  return <section className="game-faq">
    <h2>{t("FAQ","FAQ")}</h2>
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
