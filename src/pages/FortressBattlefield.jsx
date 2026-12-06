import React, {useLayoutEffect,useRef,useState} from "react";

const weapons = {
  Railgunner: "rail", "Pulse Sniper": "pulse", "Drone Operator": "drone",
  "Rover Scout": "pulse", "Hoverbike Rider": "pulse", "Mech Walker": "rail", "Hover Drone Rider": "drone",
  "Demolition Bot": "blast", "Missile Carrier": "missile", "Particle Blaster": "rail",
  "Orbital Strike Beacon": "orbital", "AI General": "drone", "Gene Warrior": "slash",
};

function WeaponEffect({move, beam}) {
  const {x1,y1,x2,y2}=beam;
  const weapon=weapons[move.unit];
  return <svg className="fortress-beam" aria-hidden="true">
    <g className={move.sourceSide?"fortress-beam-alien":"fortress-beam-human"} data-weapon={weapon}>
      {weapon==="missile"?<path d={`M${x1},${y1} Q${(x1+x2)/2+38},${(y1+y2)/2-36} ${x2},${y2}`}/>:
        weapon==="orbital"?<line x1={x2-16} y1={y2-85} x2={x2} y2={y2}/>:
        weapon==="slash"?<path d={`M${x2-24},${y2+14} Q${x2-6},${y2-24} ${x2+21},${y2-10}`}/>:
        <line {...beam}/>}
      {["blast","missile","orbital","rail"].includes(weapon)&&<circle cx={x2} cy={y2} r={weapon==="rail"?8:19}/>}
    </g>
  </svg>;
}

export default function FortressBattlefield({battle,unitArt,terrainArt,t,label,locale,busy,impact,onAttack}) {
  const [attacker,setAttacker]=useState("");
  const [target,setTarget]=useState("");
  const [healMode,setHealMode]=useState(false);
  const board=useRef(null);
  const [beam,setBeam]=useState(null);
  const eligible=battle.eligible.find(entry=>entry.attacker===attacker);
  const draft=battle.rulesVersion===3;
  const healing=battle.phase==="regeneration"||(draft&&healMode);
  const healTargets=draft?battle.fullHealTargets:battle.regenerationTargets;
  const valid=healing?healTargets.includes(attacker):Boolean(eligible?.targets.includes(target));
  const move=impact?.event;
  const playing=busy&&Boolean(move);
  const healImpact=move?.kind==="regeneration";

  useLayoutEffect(()=>{
    const container=board.current;
    if(!playing||healImpact||!container){setBeam(null);return;}
    const card=(side,unit)=>[...container.querySelectorAll("[data-fortress-unit]")]
      .find(el=>el.dataset.side===String(side)&&el.dataset.fortressUnit===unit);
    const from=card(move.sourceSide,move.unit)?.getBoundingClientRect();
    const to=card(1-move.sourceSide,move.target)?.getBoundingClientRect();
    if(!from||!to){setBeam(null);return;}
    const area=container.getBoundingClientRect();
    const x1=from.left+from.width/2-area.left,y1=from.top+from.height/2-area.top;
    const x2=to.left+to.width/2-area.left,y2=to.top+to.height/2-area.top;
    setBeam({x1,y1,x2,y2});
  },[move,playing,healImpact]);

  function selectGroup(unit) {
    setAttacker(unit);
    setTarget("");
  }

  function attack() {
    if(!valid||busy)return;
    onAttack(attacker,target,healing?"regenerate":"strike");
    setAttacker("");
    setTarget("");
    setHealMode(false);
  }

  const expanded=battle.sides[0].length>4;
  return <section className={expanded?"fortress-card fortress-expanded":"fortress-card"}>
    <div className="fortress-battle-heading">
      <h2>{t("Obstacle","Препятствие")} {battle.obstacle}{battle.opponentId&&<> · {battle.opponentId===10?t("Emperor","Император"):t("Commander","Командир")+" "+battle.opponentId}</>} · {t("Round","Рунд")} {battle.round}</h2>
      <strong role="status">{playing?healImpact?t("Regeneration","Регенерация"):
        (move.sourceSide===0?t("Your strike","Твоята атака"):t("Garrison strike","Атака на гарнизона")):
        busy?t("Resolving turn…","Ходът се изчислява…"):healing?t("Choose a group to regenerate","Избери група за регенерация"):t("Your turn","Твой ход")}</strong>
    </div>
    <div className="fortress-order">
      <div>{attacker?label(attacker):healing?draft?t("Select an injured surviving group","Избери ранена оцеляла група"):t("Select an injured or fallen group","Избери ранена или унищожена група"):t("Select a friendly group","Избери своя група")}
        {attacker&&!healing&&<> → {target?label(target):t("Select an enemy target","Избери вражеска цел")}</>}</div>
      {draft&&<button type="button" aria-pressed={healing} disabled={busy||(!healing&&!healTargets.length)}
        onClick={()=>{setHealMode(!healing);setAttacker("");setTarget("");}}>
        {battle.healsUsed[0]?t("Heal used","Лечението е използвано"):healing?t("Back to attack","Обратно към атака"):t("Use full heal","Използвай пълно лечение")}
      </button>}
      <button type="button" className="fortress-primary" onClick={attack} disabled={busy||!valid}>
        {healing?t("Regenerate selected group","Регенерирай избраната група"):t("Attack selected target","Атакувай избраната цел")}
      </button>
    </div>
    <div className="fortress-field" ref={board}
      style={{backgroundImage:`linear-gradient(145deg,#101e32aa,#16142e88),url("${terrainArt}")`}}>
      {battle.sides.map((groups,side)=><div key={side} className={side?"fortress-enemies":"fortress-friendlies"}>
        <h3>{side?t("Garrison","Гарнизон"):t("Your army","Твоята армия")}</h3>
        {battle.regeneration&&<p className="fortress-regen-rate">
          {t("Boots","Ботуши")} {battle.regeneration[side].boots}% − {t("opposing gloves","противникови ръкавици")} {battle.regeneration[side].suppression}%
          {" · "}<strong>{t("Net regeneration","Нетна регенерация")} {battle.regeneration[side].net}%</strong>
        </p>}
        <div className="fortress-formation">
          {groups.map(group=>{
            const selected=side?group.unit===target:group.unit===attacker;
            const selectable=healing?!side&&healTargets.includes(group.unit):side?eligible?.targets.includes(group.unit):battle.eligible.some(entry=>entry.attacker===group.unit);
            const restored=playing&&healImpact&&side===move.sourceSide&&group.unit===move.unit;
            const striking=playing&&!healImpact&&side===move.sourceSide&&group.unit===move.unit;
            const hit=playing&&!healImpact&&side!==move.sourceSide&&group.unit===move.target;
            return <button key={group.unit} type="button" data-side={side} data-fortress-unit={group.unit}
              className="fortress-unit" data-heal={restored||undefined} data-hit={hit||undefined} data-strike={striking||undefined}
              aria-pressed={selected} disabled={busy||!selectable}
              onClick={()=>side?setTarget(group.unit):selectGroup(group.unit)}>
              <img className="fortress-troop" src={unitArt(group.unit)} width="68" height="68" alt=""/>
              <span>{label(group.unit)}</span>
              <strong>{group.count.toLocaleString(locale)} {t("troops","войници")}</strong>
              <small>{(group.count*group.population).toLocaleString(locale)} {t("population","популация")}</small>
              <meter min="0" max={group.maxHp} value={group.hp} aria-label={t("Group life","Живот на групата")}/>
              <small>{group.hp.toLocaleString(locale)}/{group.maxHp.toLocaleString(locale)} {t("HP","живот")}</small>
              <small>{!group.count?t("Eliminated","Унищожена"):group.spent?t("Acted","Атакувала"):draft&&!side&&!healing&&!selectable?t("No target","Няма цел"):t("Ready","Готова")}</small>
              {restored&&<span className="fortress-impact-number fortress-heal-number" key={impact.key}>
                +{move.restoredHp.toLocaleString(locale,{maximumFractionDigits:2})} {t("HP","живот")} · {move.revived} {t("revived","възкресени")}
              </span>}
              {hit&&<span className="fortress-impact-number" key={impact.key}>
                −{move.damage.toLocaleString(locale)} {t("HP","живот")} · {move.kills} {t("lost","загубени")}
              </span>}
            </button>;
          })}
        </div>
      </div>)}
      {playing&&!healImpact&&beam&&<WeaponEffect key={impact.key} move={move} beam={beam}/>}

    </div>
    {impact&&healImpact&&<p role="status">{move.sourceSide?t("Garrison","Гарнизон"):t("Your army","Твоята армия")} · {label(move.unit)} ·
      +{move.restoredHp.toLocaleString(locale,{maximumFractionDigits:2})} {t("HP","живот")} · {move.revived} {t("revived","възкресени")}</p>}
    {impact&&!healImpact&&<p role="status">{label(move.unit)} → {label(move.target)} · {t("Damage","Щети")} {move.damage.toLocaleString(locale)} · {t("Losses","Загуби")} {move.kills}</p>}
  </section>;
}
