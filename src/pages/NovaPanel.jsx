import React, {useEffect, useState} from "react";
import {useLanguage} from "../language";
import LabyrinthCrystals, {novaArt} from "../shared/LabyrinthCrystals";

export default function NovaPanel() {
  const {t} = useLanguage();
  const [balances, setBalances] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const base = (process.env.REACT_APP_API_URL || window.location.origin).replace(/\/$/, "");
    const player = sessionStorage.getItem("userId");
    fetch(base + "/events/labyrinth/crystals/" + encodeURIComponent(player), {
      headers: {Authorization: "Bearer " + sessionStorage.getItem("authToken")},
      cache: "no-store",
      signal: controller.signal,
    }).then(response => {
      if (!response.ok) throw Error();
      return response.json();
    }).then(data => {
      if (!controller.signal.aborted) setBalances(data.crystals);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, []);

  return <section className="nova-panel">
    <img className="nova-portrait" src={novaArt + "/hologram.webp"} alt={t("NOVA hologram", "Холограма на NOVA")} />
    <div className="nova-information">
      <h3>NOVA</h3>
      <p><strong>{t("Locked in the Earth chapter", "Заключена в глава „Земя“")}</strong></p>
      <p>{t(
        "The medicine found at the end of the Underground Labyrinth is required to revive Nova after the Space Base is built and you arrive on Mars.",
        "Лекарството от края на Подземния лабиринт е необходимо за съживяването на Nova след построяването на Космическата база и пристигането на Марс."
      )}</p>
      <h4>{t("Personal Labyrinth crystals", "Лични кристали от лабиринта")}</h4>
      <p>{t(
        "These four crystal colors are reserved for future Nova development. Green and red crystals are tracked separately for the Space Base.",
        "Тези четири цвята кристали са запазени за бъдещото развитие на Nova. Зелените и червените кристали се отчитат отделно за Космическата база."
      )}</p>
      {balances ? <LabyrinthCrystals balances={balances} /> :
        <p role="status">{failed ? t("Crystal balances are unavailable.", "Наличностите на кристали са недостъпни.") : t("Loading…", "Зареждане…")}</p>}
    </div>
  </section>;
}
