import React from "react";
import {useLanguage} from "../language";
import "./InvasionStandings.css";

export default function InvasionStandings({players,clock,formatDuration,allianceId}) {
  const {locale,t}=useLanguage();
  const format=value=>Number(value||0).toLocaleString(locale);
  const allied=players.filter(player=>player.alliance_id===allianceId);
  const others=players.filter(player=>player.alliance_id!==allianceId);
  return <div className="invasion-standings">
    {[...allied,...others].map(player=><article key={player.userId} className="invasion-standing">
      <header><strong>#{player.rank} · {player.username}</strong><small>{player.alliance}</small></header>
      <p>{t("Total points","Общо точки")} <strong>{format(player.score)}</strong>
        {player.supportOnly?<span>{t(" · Support only"," · Само подкрепление")}</span>:player.defeats!=null&&
          <strong className={"invasion-defeats invasion-defeats-"+Math.min(2,player.defeats)}>
            {t("Defeats","Поражения")} {player.defeats}/2
            {player.defeats===1&&" · "+t("Needs reinforcement","Нуждае се от подкрепление")}
            {Boolean(player.eliminated)&&" · "+t("Eliminated","Елиминиран")}
          </strong>}</p>
      {player.incomingAttack?<p>{t("Incoming wave","Приближаваща вълна")} {player.incomingAttack.level} · {formatDuration(Math.max(0,player.incomingAttack.arrivesAt-clock))}</p>
        :!player.supportOnly&&<p>{t("Waves resolved","Приключили вълни")} {player.waves}/20</p>}
      {player.wavePoints?.length>0&&<details>
        <summary>{t("Points by wave","Точки по вълни")}</summary>
        <ul>{player.wavePoints.map(({wave,points})=><li key={wave}>{t("Wave","Вълна")} {wave} · {format(points)}</li>)}</ul>
      </details>}
    </article>)}
  </div>;
}
