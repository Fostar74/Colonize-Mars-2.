import {ImperialRallyRules} from "./ColonyExpansionRules";
import React from "react";
import {useLanguage} from "../language";

export default function OrangeEmpireRules() {
  const {t,locale}=useLanguage();
  return <details>
    <summary>{t("Previous Orange Empire attack rules","Предишни правила за нападенията на Orange Empire")}</summary>
    <ImperialRallyRules />
    <p>{t("Attacks launch Tuesday and Thursday from 10:00 UTC until midnight, at least 30 minutes apart, in descending order of target player XP. Eligible targets are level-40 players outside beginner protection, regardless of alliance. Alliance Market Plasma Shields do not block attacks. Each player can be targeted once per dispatch day, with up to 50,000 attacking population.",
      "Нападенията потеглят във вторник и четвъртък от 10:00 UTC до полунощ, през поне 30 минути и по низходящ ред на опита на атакуваните играчи. Целите са играчи на ниво 40 извън началната защита, независимо от алианса. Плазмените щитове от пазара на алианса не спират нападенията. Всеки играч може да бъде атакуван веднъж за деня, с до 50 000 нападаща популация.")}</p>
    <p>{t("Commanders rotate between attacks and dispatch exactly 50,000 population when they can. A commander unable to field a full army is skipped. If none can, the Emperor attacks with the best available army, up to 50,000 population.",
      "Командирите се редуват между нападенията и изпращат точно 50 000 популация. Командир без пълен състав се прескача. Ако никой не може да изпрати пълна армия, напада Императорът с наличния състав до 50 000 популация.")}</p>
    <p>{t("Attacks dispatched from December 3, 2026 at 10:00 UTC travel one minute per map tile. Earlier attacks keep their five-minute-per-tile travel both ways.",
      "Нападенията, изпратени от 3 декември 2026 г. в 10:00 UTC, пътуват по една минута на поле. По-ранните походи запазват петте минути на поле в двете посоки.")}</p>
    <p>{t("Up to three allied armies can reinforce a base. Support sent for a specific attack travels one minute and must reach the base before or at the battle. The home army has no population limit.",
      "До три съюзнически армии могат да подкрепят базата. Подкрепление за конкретно нападение пътува една минута и трябва да пристигне най-късно в началото на битката. Домашната армия няма лимит на популацията.")}</p>
    <h4>{t("Defense victory rewards","Награди при успешна защита")}</h4>
    <ul>
      <li>{t("Combat XP follows the existing kill credit rules.","Бойният опит се начислява според съществуващите правила за отчетени елиминации.")}</li>
      <li>{(100000).toLocaleString(locale)} {t("of each resource (Gold, Iron, Water and Solar) is shared by the credited enemy population killed. With no credited kills, participants share equally.",
        "от всеки ресурс (злато, желязо, вода и слънчева енергия) се разпределят според отчетената елиминирана противникова популация. При нула отчетени елиминации участниците получават равни дялове.")}</li>
      <li>{t("One personal Alliance Point per credited enemy population killed, capped at 50,000 across the defense. Deserters and survivors are excluded.",
        "По една лична алиансна точка за всяка отчетена единица елиминирана противникова популация, до общо 50 000 за защитата. Дезертьорите и оцелелите не се броят.")}</li>
      <li>{t("Each participating player receives one Cyber Knight item in a random slot, with rarity based on the recipient's knight level. The top effective damage contributor receives five bonuses and every other participant receives four. Damage ties are settled by the lower player ID.",
        "Всеки участвал играч получава един предмет за Cyber Knight в случайна позиция, с рядкост според нивото на неговия рицар. Играчът с най-много ефективни щети получава пет бонуса, а всеки друг участник получава четири. При равни щети предимство има по-ниският идентификатор на играча.")}</li>
    </ul>
  </details>;
}
