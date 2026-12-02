import React from "react";
import {useLanguage} from "../language";

const colors = [
  ["yellow", "Yellow", "Жълти"],
  ["blue", "Blue", "Сини"],
  ["orange", "Orange", "Оранжеви"],
  ["purple", "Purple", "Лилави"],
];

export const novaArt = (process.env.PUBLIC_URL || "") + "/nova";

export default function LabyrinthCrystals({balances}) {
  const {t, locale} = useLanguage();
  return <ul className="labyrinth-crystal-balances">
    {colors.map(([id, en, bg]) => <li key={id}>
      <img src={novaArt + "/crystal-" + id + ".webp"} alt="" width={40} height={40} loading="lazy" />
      <span>{t(en, bg)} <strong>{Number(balances?.[id] || 0).toLocaleString(locale)}</strong></span>
    </li>)}
  </ul>;
}
