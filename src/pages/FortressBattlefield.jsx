import React, {useLayoutEffect,useRef,useState} from "react";

export default function FortressBattlefield({battle,unitArt,terrainArt,t,label,locale,busy,impact,onAttack}) {
  const [attacker,setAttacker]=useState("");
  const [target,setTarget]=useState("");
  const board=useRef(null);
  const [beam,setBeam]=useState(null);
  const eligible=battle.eligible.find(entry=>entry.attacker===attacker);
  const valid=Boolean(eligible?.targets.includes(target));
  const move=impact?.event;
  const playing=busy&&Boolean(move);

  useLayoutEffect(()=>{
    const container=board.current;
    if(!playing||!container){setBeam(null);return;}
    const card=(side,unit)=>[...container.querySelectorAll("[data-fortress-unit]")]
      .find(el=>el.dataset.side===String(side)&&el.dataset.fortressUnit===unit);
    const from=card(move.sourceSide,move.unit)?.getBoundingClientRect();
    const to=card(1-move.sourceSide,move.target)?.getBoundingClientRect();
    if(!from||!to)return;
    const area=container.getBoundingClientRect();
    const x1=from.left+from.width/2-area.left,y1=from.top+from.height/2-area.top;
    const x2=to.left+to.width/2-area.left,y2=to.top+to.height/2-area.top;
    setBeam({x1,y1,x2,y2});
  },[move,playing]);

  function selectGroup(unit) {
    setAttacker(unit);
    setTarget("");
  }

  function attack() {
    if(!valid||busy)return;
    onAttack(attacker,target);
    setAttacker("");
    setTarget("");
  }

  return <section className="fortress-card">
    <div className="fortress-battle-heading">
      <h2>{t("Obstacle","Препятствие")} {battle.obstacle} · {t("Round","Рунд")} {battle.round}</h2>
      <strong role="status">{playing?(move.sourceSide===0?t("Your strike","Твоята атака"):t("Garrison strike","Атака на гарнизона")):
        busy?t("Resolving turn…","Ходът се изчислява…"):t("Your turn","Твой ход")}</strong>
    </div>
    <div className="fortress-field" ref={board}
      style={{backgroundImage:`linear-gradient(145deg,#101e32aa,#16142e88),url("${terrainArt}")`}}>
      {battle.sides.map((groups,side)=><div key={side} className={side?"fortress-enemies":"fortress-friendlies"}>
        <h3>{side?t("Garrison","Гарнизон"):t("Your army","Твоята армия")}</h3>
        <div className="fortress-formation">
          {groups.map(group=>{
            const selected=side?group.unit===target:group.unit===attacker;
            const selectable=side?eligible?.targets.includes(group.unit):battle.eligible.some(entry=>entry.attacker===group.unit);
            const striking=playing&&side===move.sourceSide&&group.unit===move.unit;
            const hit=playing&&side!==move.sourceSide&&group.unit===move.target;
            return <button key={group.unit} type="button" data-side={side} data-fortress-unit={group.unit}
              className="fortress-unit" data-hit={hit||undefined} data-strike={striking||undefined}
              aria-pressed={selected} disabled={busy||!selectable}
              onClick={()=>side?setTarget(group.unit):selectGroup(group.unit)}>
              <img className="fortress-troop" src={unitArt(group.unit)} width="68" height="68" alt=""/>
              <span>{label(group.unit)}</span>
              <strong>{group.count.toLocaleString(locale)} {t("troops","войници")}</strong>
              <meter min="0" max={group.maxHp} value={group.hp} aria-label={t("Group life","Живот на групата")}/>
              <small>{group.hp.toLocaleString(locale)}/{group.maxHp.toLocaleString(locale)} {t("HP","живот")}</small>
              <small>{!group.count?t("Eliminated","Унищожена"):group.spent?t("Acted","Атакувала"):t("Ready","Готова")}</small>
              {hit&&<span className="fortress-impact-number" key={impact.key}>
                −{move.damage.toLocaleString(locale)} {t("HP","живот")} · {move.kills} {t("lost","загубени")}
              </span>}
            </button>;
          })}
        </div>
      </div>)}
      {playing&&beam&&<svg className="fortress-beam" key={impact.key} aria-hidden="true">
        <line {...beam} className={move.sourceSide?"fortress-beam-alien":"fortress-beam-human"}/>
      </svg>}
    </div>
    <div className="fortress-order">
      <div>{attacker?label(attacker):t("Select a friendly group","Избери своя група")}
        {attacker&&<> → {target?label(target):t("Select an enemy target","Избери вражеска цел")}</>}</div>
      <button type="button" className="fortress-primary" onClick={attack} disabled={busy||!valid}>
        {t("Attack selected target","Атакувай избраната цел")}
      </button>
    </div>
    {impact&&<p role="status">{label(move.unit)} → {label(move.target)} · {t("Damage","Щети")} {move.damage.toLocaleString(locale)} · {t("Losses","Загуби")} {move.kills}</p>}
  </section>;
}
