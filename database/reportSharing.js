const {medicPopulationSummary}=require("../src/shared/alienBattleItems");
const {getMothershipSite}=require("./mapObjects");
const {legacyShipSite}=require("../src/shared/mothershipSite");
const labels=require("../src/labelsBg");
const {russianLabel,russianTradeBody}=require("../src/shared/russianLocalization");
const {hideLegacyNames}=require("./playerPrivacy");
const {unprotectedResources}=require("./pvpLoot");

const titles={
  player:["PvP battle","Битка с играч"],alien:["Alien Base report","Доклад за извънземна база"],
  orange:["Orange Empire report","Доклад за Orange Empire"],invasion:["Alien Invasion","Извънземно нашествие"],
  mothership:["Alien Command Ship","Команден кораб на извънземните"],scout:["Espionage","Шпионаж"],
  gathering:["Gathering report","Доклад за добив"],trade:["Trade report","Търговски доклад"],
};

const combatTypes=new Set(["player","alien","orange","invasion","mothership"]);

function snapshot(db,game,userId,type,id,language,structured=false){
  if(!Object.hasOwn(titles,type)||!Number.isSafeInteger(id)||id<1)return null;
  const parse=(json,fallback=null)=>json?JSON.parse(json):fallback;
  let row, result={},army,formation,opponent,tradeBody;
  const query=(sql,...params)=>db.prepare(sql).get(id,...params);
  switch(type){
    case "player":
      row=query(`SELECT m.*,a.username AS attacker,d.username AS defender FROM player_missions m
        JOIN player_history_names a ON a.id=m.attacker_id JOIN player_history_names d ON d.id=m.defender_id
        WHERE m.id=? AND m.result IS NOT NULL AND m.resolved_at IS NOT NULL AND (m.attacker_id=? OR m.defender_id=?)`,userId,userId);
      if(row){const data=parse(row.army,{});army=data.units;formation=data.formation;opponent=data.target;row.origin=data.origin;result=parse(row.result);}
      break;
    case "alien":
      row=query("SELECT * FROM alien_missions WHERE id=? AND user_id=? AND result IS NOT NULL AND resolved_at IS NOT NULL",userId);
      if(row){const data=parse(row.army,{});army=data.units;formation=data.formation;row.origin=data.origin;opponent=data.target;result=parse(row.result);}
      break;
    case "orange":
      row=query(`SELECT a.*,n.username AS defender FROM orange_empire_attacks a
        LEFT JOIN player_history_names n ON n.id=a.player_id
        WHERE a.id=? AND a.result IS NOT NULL AND (a.player_id=? OR EXISTS
        (SELECT 1 FROM orange_empire_support s WHERE s.attack_id=a.id AND s.sender_id=?) OR EXISTS
        (SELECT 1 FROM json_each(a.result,'$.defenseRewards') WHERE json_extract(value,'$.userId')=?) OR
        (a.station_id IS NOT NULL AND EXISTS (SELECT 1 FROM json_each(a.result,'$.contingentSurvivors') WHERE CAST(key AS INTEGER)=?)))`,userId,userId,userId,userId);
      if(row){army=parse(row.army);result=parse(row.result);row.attacker="Orange Empire #"+row.commander_id;}
      break;
    case "invasion":
      row=game.getInvasionReports(userId,id+1).reports.find(report=>report.id===id);
      if(row){result=row.result;army=result.attackingArmy;row.defender=result.base?.name;}
      break;
    case "mothership":
      row=query("SELECT a.*,p.username AS attacker FROM mothership_attacks a LEFT JOIN player_history_names p ON p.id=a.user_id WHERE a.id=? AND a.user_id=? AND a.resolved_at IS NOT NULL",userId);
      if(row){army=parse(row.army);formation=parse(row.formation);opponent=row.target_x==null||row.target_y==null?legacyShipSite:{x:row.target_x,y:row.target_y};result={combatProfileVersion:row.combat_profile_version,damage:row.damage,xpEarned:row.xp,knights:{attacker:parse(row.knight_snapshot)}};}
      break;
    case "scout":
      row=query("SELECT id,quantity,arrives_at,target,report FROM player_scout_missions WHERE id=? AND user_id=? AND report IS NOT NULL",userId);
      if(row){
        opponent=parse(row.target);result=parse(row.report);row.defender=opponent?.username;
        if(result.resources&&!result.resourcesUnprotected)result.resources=unprotectedResources(result.resources);
      }
      break;
    case "gathering":
      row=query("SELECT * FROM resource_gathering_reports WHERE id=? AND user_id=?",userId);
      if(row){army=parse(row.units);result={resources:{[row.resource]:row.amount}};}
      break;
    case "trade":
      row=query(`SELECT m.body,m.sent_at,n.username AS attacker FROM player_messages m
        JOIN player_history_names n ON n.id=m.sender_id WHERE m.id=? AND m.recipient_id=? AND m.message_type='trade'`,userId);
      tradeBody=row?.body;
      break;
  }
  if(!row)return null;
  const timestamp=row.resolved_at??row.resolvedAt??row.arrives_at??row.returned_at??row.sent_at;
  if(structured&&!combatTypes.has(type)){
    const location=type==="scout"?opponent:type==="gathering"?row:null;
    return location?.x!=null&&location?.y!=null?{kind:"location",coordinates:{x:location.x,y:location.y}}:null;
  }
  if(structured&&combatTypes.has(type)){
    const coordinates=(x,y)=>({x,y});
    const defender=result.base?.name??row.defender;
    const safeResult={...result};
    if(type==="player"&&row.defender_id!==userId){
      delete safeResult.defenderInitial;
      delete safeResult.defenderWounded;
    }
    const battle={
      kind:type,at:timestamp,units:army,formation,result:safeResult,defenseVictory:type==="invasion",
      ...(type==="mothership"?{shipCoordinates:getMothershipSite(db)}:{}),
      attacker:{name:row.attacker,kind:type==="invasion"?"alien":type==="orange"?"orange":undefined,
        commanderId:row.commander_id,coordinates:row.origin??coordinates(row.origin_x,row.origin_y)},
      defender:{name:defender,kind:type==="alien"?"alien":undefined,coordinates:opponent??coordinates(row.x??result.base?.x,row.y??result.base?.y)},
    };
    // Keep legacy email-derived names private in immutable report references.
    return hideLegacyNames(()=>game.legacyPublicNames())(battle);
  }
  const russian=language==="ru"?require("../src/labelsRu.json"):null;
  const t=(en,bg)=>language==="bg"?bg:russianLabel(en,russian);
  const label=value=>language==="bg"?(Object.hasOwn(labels,value)?labels[value]:value):russianLabel(value,russian);
  const num=value=>Number(value).toLocaleString(language==="bg"?"bg-BG":language==="ru"?"ru-RU":"en-US",{maximumFractionDigits:4});
  const text=[t(...titles[type])+" #"+id];
  if(timestamp!=null)text.push(new Date(timestamp).toISOString().replace("T"," ").replace("Z"," UTC"));
  if(row.attacker||row.defender)text.push([row.attacker,row.defender].filter(Boolean).join(" → "));
  if(opponent?.x!=null||row.x!=null)text.push(t("Coordinates","Координати")+" "+(opponent?.x??row.x)+":"+(opponent?.y??row.y));
  if(row.level!=null)text.push(t("Level / wave","Ниво / вълна")+" "+row.level);
  if(result.reversal)text.push(t("Reversed","Отменена"));
  else if(result.cancelled)text.push(t("Cancelled","Отменено"));
  else if(typeof result.victory==="boolean")text.push(type==="invasion"?(result.victory?t("Defense held","Защитата устоя"):t("Defense defeated","Защитата е победена")):
    result.victory?t("Attacker victory","Победа на нападателя"):t("Defense held","Защитата устоя"));
  const unit=value=>{
    const name=result.alienDefense?.unitNames?.[value]?.[language==="bg"?1:0];
    return language==="ru"?label(name||value):name||label(value);
  };
  const list=(title,values)=>{if(values!=null)text.push(title+": "+(Object.entries(values).map(([key,n])=>unit(key)+" × "+num(n)).join(", ")||"0"));};
  const value=(title,n)=>{if(n!=null)text.push(title+" "+num(n));};
  const positions=groups=>{
    if(!Array.isArray(groups)||!groups.length)return;
    text.push(t("Formation","Формация")+": "+groups.map(group=>
      unit(group.unit)+" × "+num(group.count)+" · "+t("row","ред")+" "+num(group.row)+
      (group.column!=null?" · "+t("column","колона")+" "+num(group.column+1):"")).join("; "));
  };
  list(t("Deployed army","Изпратена армия"),army);
  positions(formation);
  for(const side of ["attacker","defender"]){
    const name=result.participants?.[side]?.name;
    if(name)text.push(t(side==="attacker"?"Attacker":"Defender",side==="attacker"?"Нападател":"Защитник")+" · "+name);
  }
  if(type==="scout"){
    value(t("Sent scouts","Изпратени разузнавачи"),row.quantity);
    value(t("Your losses","Твои загуби"),result.attackerLost);
    value(t("Enemy losses","Противникови загуби"),result.defenderLost);
    value(t("Survivors","Оцелели"),result.survivors);
    list(t("Defending army","Защитна армия"),result.army);
    list(t("Buildings","Сгради"),result.structures);
  }else{
    list(t("Attacker survivors","Оцелели нападатели"),result.survivors);
    list(t("Defender survivors","Оцелели защитници"),result.defenderSurvivors);
    list(t("Wounded","Ранени"),result.wounded);
    const medic=medicPopulationSummary(result);
    if(medic){
      value(language==="ru"?"Потери населения до восстановления":t("Population losses before recovery","Загубена популация преди възстановяване"),medic.losses);
      value(language==="ru"?"Население, восстановленное медиком":t("Population revived by Medic","Възстановена от Медика популация"),medic.revived);
      value(language==="ru"?"Население в госпитале":t("Population sent to hospital","Популация в болницата"),medic.hospital);
      value(language==="ru"?"Безвозвратные потери населения":t("Permanent population losses","Окончателно загубена популация"),medic.permanent);
    }
    const losses=(initial,survivors)=>initial&&survivors?Object.fromEntries(Object.entries(initial)
      .map(([unit,n])=>[unit,Math.max(0,n-(survivors[unit]||0))]).filter(([,n])=>n>0)):null;
    list(t("Attacker losses","Загуби на нападателя"),result.attackerLosses||losses(army,result.survivors));
    list(t("Defender losses","Загуби на защитника"),result.defenderLosses||losses(type==="player"&&row.defender_id!==userId?null:result.defenderInitial,result.defenderSurvivors));
  }
  list(t("Resources","Ресурси"),result.resources||result.loot);
  value(type==="mothership"?t("Shield damage","Щети по щита"):t("Damage","Щети"),result.damage);
  value("XP",result.xpEarned);
  value(t("Alliance points","Алиансни точки"),result.alliancePoints);
  value(t("Eliminated aliens","Елиминирани извънземни"),result.alienCasualties);
  const equipment=item=>{if(item)text.push([label(item.slot),label(item.rarity),
    item.level&&t("Level","Ниво")+" "+num(item.level),
    item.effects?.map(effect=>label(effect.target)+" "+num(effect.value)).join(", ")].filter(Boolean).join(" · "));};
  for(const [side,knight] of Object.entries(result.knights||{})){
    if(!knight)continue;
    text.push(side==="attacker"?t("Attacker knight","Рицар на нападателя"):t("Defender knight","Рицар на защитника"));
    value(t("Knight level","Ниво на рицаря"),knight.level);
    for(const item of Object.values(knight.equipped||{}))equipment(item);
  }
  value(t("Mars Landing Tokens","Жетони за кацане на Марс"),result.landingTokens);
  value(t("Green crystals","Зелени кристали"),result.greenCrystals);
  value(t("Red crystals","Червени кристали"),result.redCrystals);
  equipment(result.equipmentReward);
  equipment(result.bonusEquipmentReward);
  const reward=result.reward;
  if(reward){value(t("Reward","Награда"),reward.amount);equipment(reward.item);}
  for(const component of result.secondaryRewards||[]){
    if(component.type==="resources")list(t("Resources","Ресурси"),
      Object.fromEntries(["Gold","Iron","Water","Solar"].map(key=>[key,component.amount])));
    if(component.type==="army")list(t("Troops","Войници"),{[component.unit]:component.amount});
  }
  for(const owner of result.owners||result.defendingArmies||[]){
    if(owner.name)text.push(owner.name);
    value(t("Effective damage","Ефективни щети"),owner.effectiveDamage);
    value(t("Points","Точки"),owner.points);
    for(const force of owner.armies||[owner]){
      list(t("Initial army","Начална армия"),force.initial||force.army);
      positions(force.formation);
      list(t("Losses","Загуби"),force.casualties);
      list(t("Wounded","Ранени"),force.wounded);
      list(t("Survivors","Оцелели"),force.survivors);
    }
  }
  for(const share of result.defenseRewards||[]){
    text.push(share.name||t("Defender","Защитник"));
    list(t("Reward resources","Ресурси от наградата"),share.resources);
    value(t("Alliance points","Алиансни точки"),share.alliancePoints);
    value("XP",share.xp);
    equipment(share.equipment);
  }
  for(const round of result.report||[]){
    text.push(t("Round","Рунд")+" "+num(round.round));
    if(round.grid)text.push(t("Defense Grid health","Живот на отбранителната мрежа")+" "+num(round.grid.startHealth)+" → "+num(round.grid.endHealth));
    for(const event of round.events||[]){
      const fields=[event.unit&&unit(event.unit),event.target&&"→ "+unit(event.target)];
      for(const [key,title] of [["units",t("units","единици")],["damage",t("damage","щети")],["kills",t("killed","елиминирани")],
        ["deserted",t("deserted","дезертирали")],["restored",t("restored","възстановени")],["gridHealth",t("Defense Grid health","Живот на отбранителната мрежа")]]){
        if(event[key]!=null)fields.push(num(event[key])+" "+title);
      }
      if(event.kind==="no-target"||event.kind==="grid-no-target")fields.push(t("no target","няма цел"));
      if(fields.some(Boolean))text.push(fields.filter(Boolean).join(" · "));
    }
  }
  if(tradeBody){
    const separator=" / Получена търговия";
    const index=tradeBody.indexOf(separator);
    text.push(language==="ru"?russianTradeBody(tradeBody):index<0?tradeBody:language==="bg"?tradeBody.slice(index+3):tradeBody.slice(0,index));
  }
  return hideLegacyNames(()=>game.legacyPublicNames())(text.join("\n"));
}

module.exports={snapshot,combatTypes};
