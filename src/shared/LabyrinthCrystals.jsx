import React from "react";
import {useLanguage} from "../language";

export const labyrinthCrystalLabels = [
  ["yellow", "Yellow", "Жълти", "Жёлтые"],
  ["blue", "Blue", "Сини", "Синие"],
  ["orange", "Orange", "Оранжеви", "Оранжевые"],
  ["purple", "Purple", "Лилави", "Фиолетовые"],
];

export const novaArt = (process.env.PUBLIC_URL || "") + "/nova";

export default function LabyrinthCrystals({balances}) {
  const {t, locale} = useLanguage();
  return <ul className="labyrinth-crystal-balances">
    {labyrinthCrystalLabels.map(([id, en, bg, ru]) => <li key={id}>
      <img src={novaArt + "/crystal-" + id + ".webp"} alt="" width={40} height={40} loading="lazy" />
      <span>{t(en,bg,ru)} <strong>{Number(balances?.[id] || 0).toLocaleString(locale)}</strong></span>
    </li>)}
  </ul>;
}
