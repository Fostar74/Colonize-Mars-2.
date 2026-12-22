import React from "react";
import {useLanguage} from "../language";

export default function AlienBattleRewards({result}){
  const {t,label,locale}=useLanguage();
  const number=value=>Number(value).toLocaleString(locale);
  const items=[result.equipmentReward??result.reward?.item,result.bonusEquipmentReward].filter(Boolean);
  const resources=["Gold","Iron","Water","Solar"];
  const rewards=result.secondaryRewards??(result.reward&&!result.reward.item?[result.reward]:[]);
  return <>
    {rewards.map(reward=><p key={reward.type}>🎁 {reward.type==="resources"
      ?resources.map(resource=>label(resource)+" "+number(reward.resources?.[resource]??reward.amount??0)).join(" · ")
      :reward.type==="army"?number(reward.amount)+" × "+label(reward.unit)
      :reward.type==="crafting"?number(reward.amount)+" "+t("Universal Forge points","Универсални точки за изковаване","Универсальные очки ковки"):""}</p>)}

    {result.killXp!=null&&<p>
      {t("Combat XP","Боен XP","Боевой опыт")} · {number(result.killXp)}
      {" / "}{t("Victory XP","XP за победа","Опыт за победу")} · {number(result.victoryXp)}
      {" / "}{t("Total XP","Общ XP","Всего опыта")} · {number(result.xpEarned)}
    </p>}
    {items.map((item,index)=><div key={item.id??index}>
      <p>🎁 {t("Plasma","Плазмен","Плазменный")} {label(item.slot||item.type||item.name)}
        {" · "}{label(item.rarity)} {"★".repeat(item.stars||1)}</p>
      {item.effects?.length>0&&<ul>{item.effects.map((effect,i)=>{
        const [name,bg,ru]={
          unitAttack:["Attack","Атака","Атака"],unitHealth:["Health","Живот","Здоровье"],
          enemyUnitAttack:["Enemy attack","Атака на противника","Атака противника"],enemyUnitHealth:["Enemy health","Живот на противника","Здоровье противника"],
          protocolBoost:["Combat protocol","Боен протокол","Боевой протокол"],enemyProtocol:["Opponent combat protocol","Противников боен протокол","Боевой протокол противника"],
        }[effect.kind]||["Bonus","Бонус","Бонус"];
        const negative=effect.kind.startsWith("enemy");
        return <li key={i}>{t(name,bg,ru)} · {label(effect.target)} {negative?"−":"+"}{number(effect.value)}{effect.kind.toLowerCase().includes("protocol")?"%":""}</li>;
      })}</ul>}
    </div>)}
  </>;
}
