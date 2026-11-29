import React from "react";
import {useLanguage} from "../language";

export default function QuestNavigation({onClick}) {
  const {t}=useLanguage();
  return <button type="button" onClick={onClick}>{t("Show me","Покажи ми")}</button>;
}
