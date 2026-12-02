import React, {useEffect, useState} from "react";
import {useLanguage} from "../language";
import TroopRoster from "./TroopRoster";

export default function HomeTroopRoster() {
  const {t} = useLanguage();
  const [army, setArmy] = useState(null);
  useEffect(() => {
    const base = (process.env.REACT_APP_API_URL || window.location.origin).replace(/\/$/, "");
    const userId = sessionStorage.getItem("userId");
    const headers = {Authorization: "Bearer " + sessionStorage.getItem("authToken")};
    let request;
    async function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const response = await fetch(base + "/get-progress/" + encodeURIComponent(userId), {
          headers, cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) return;
        const {gameProgress} = await response.json();
        if (!controller.signal.aborted && gameProgress) setArmy(gameProgress.army || {});
      } catch {}
    }
    refresh();
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("game-progress-updated", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("game-progress-updated", refresh);
      request?.abort();
    };
  }, []);
  const title = t("Available troops at home", "Налични войски в базата");
  return army == null ? <p>{title} · {t("Loading…", "Зареждане…")}</p> : <TroopRoster title={title} available={army} />;
}
