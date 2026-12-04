import React from "react";
import {useLanguage} from "../language";

export default function OrangeEmpireRaceStatus({race}) {
  const {t,locale}=useLanguage();
  if(!race)return null;
  const deadline=timestamp=>new Date(timestamp).toLocaleString(locale,{timeZone:"UTC"})+" UTC";
  return <section>
    <h4>{t("Orange Empire Space Base race","Надпревара на Orange Empire за Космическа база")}</h4>
    <p>{race.stationId?t("Station","Станция")+" "+race.stationId:t("Station not yet unlocked","Станцията още не е отключена")}
      {race.rank&&<> · {t("Eligibility rank","Място за достъп")} {race.rank}/4</>}</p>
    <p>{t("Alliance crystals","Кристали на алианса")} · {race.green.toLocaleString(locale)} {t("green","зелени")} · {race.red.toLocaleString(locale)} {t("red","червени")}</p>
    {race.stationId&&<>
      <p>{t("Plasma Wall","Плазмена стена")} · {race.plasmaWallLevel}/20
        {race.wallCompletesAt&&<> · {t("Next level completes","Следващото ниво завършва")} {deadline(race.wallCompletesAt)}</>}</p>
      <p>{t("Space Base","Космическа база")} · {race.spaceportStatus==="built"?t("Complete","Завършена"):
        race.spaceportCompletesAt?t("Completes","Завършва")+" "+deadline(race.spaceportCompletesAt):
        race.plasmaWallLevel<20?t("Locked","Заключена"):t("Awaiting construction","Очаква строеж")}</p>
    </>}
  </section>;
}
