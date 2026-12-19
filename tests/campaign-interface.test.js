const {test}=require("node:test");
const assert=require("node:assert/strict");
const {units,defaultFormation,normalizeFormation}=require("../src/shared/formations");
const {cargoCapacity}=require("../src/shared/unitEconomy");
const {armyPopulation}=require("../src/shared/unitProfiles");
const {adjustUnit,armySize,campaignCargo,campaignFormation,campaignLimit,proportionalArmy,restoreArmy,campaignTravel}=require("../src/shared/campaignArmy");

test("the slider allocates all 17 available units proportionally at each shortcut and at 17%",()=>{
  assert.equal(units.length,17);
  const available=Object.fromEntries(units.map((unit,index)=>[unit,(index+1)*100]));
  const limit={max:null,basis:"population"};
  for(const percentage of [0,17,25,50,75,100]){
    const selected=proportionalArmy(available,percentage,limit);
    for(const unit of units)assert.equal(selected[unit]||0,available[unit]*percentage/100);
  }
  assert.equal(campaignCargo(available),units.reduce((sum,unit)=>sum+available[unit]*cargoCapacity[unit],0));
});

test("campaign limits use weighted population and cap proportional and individual selections",()=>{
  const army=Object.fromEntries(units.map(unit=>[unit,50000]));
  for(const [type,target,basis] of [
    ["Attack",{type:"castle"},"population"],["Attack",{type:"alien"},"population"],
    ["Gather",{type:"mine"},"population"],["Gather",{type:"allianceMine"},"population"],
    ["Support",{type:"castle"},"population"],["Support",{type:"castle",playerAttackId:1},"population"],
    ["Support",{type:"castle",orangeEmpireAttackId:1},"population"],["Defend",{type:"station"},"population"],
  ]){
    const limit=campaignLimit(type,target);
    assert.deepEqual(limit,{basis,max:50000});
    const selected=proportionalArmy(army,100,limit);
    assert.equal(Object.keys(selected).length,17);
    assert.ok(armySize(selected,basis)<=limit.max);
    assert.ok(armySize(selected,basis)>49990);
    const edited=adjustUnit(selected,army,units[0],100000,limit);
    assert.ok(armySize(edited,basis)<=limit.max);
    assert.equal(adjustUnit(edited,army,units[0],-1,limit)[units[0]],0);
  }
  assert.ok(armyPopulation(proportionalArmy(army,100,campaignLimit("Support",{})))<=50000);
});

test("saved quantities are restored using only the saved unit types, stock and cap",()=>{
  const limit={max:27,basis:"population"};
  const available={"AI General":1,"Gene Warrior":200,"Railgunner":3,"Explorer Trooper":5000};
  const saved={"AI General":6,"Gene Warrior":3,"Railgunner":9};
  const restored=restoreArmy(saved,available,limit);
  assert.equal(armyPopulation(restored),23);
  assert.ok((restored["AI General"]||0)<=1);
  assert.deepEqual(restoreArmy(saved,available,{...limit,max:50000}),{"AI General":1,"Gene Warrior":3,"Railgunner":3});
  assert.equal(restored.Railgunner,3);
  assert.equal(restored["Explorer Trooper"],undefined);
});

test("formation and travel previews preserve preset positions, default combat rows and invasion timing",()=>{
  const army=Object.fromEntries(units.map(unit=>[unit,7]));
  const defense=normalizeFormation(defaultFormation(true));
  for(const group of campaignFormation(army,defense,true)){
    assert.equal(group.row,defense[group.unit]);
    assert.equal(group.column,defense.columns[group.unit]);
    assert.equal(group.count,7);
  }
  for(const group of campaignFormation(army))assert.equal(group.row,defaultFormation()[group.unit]);
  const origin={x:10,y:20},target={type:"castle",x:14,y:22};
  assert.equal(campaignTravel({type:"Attack",origin,target},army),120000);
  assert.equal(campaignTravel({type:"Support",origin,target},army,0,true),30000);
  assert.equal(campaignTravel({type:"Attack",origin,target:{...target,type:"alien"}},army),0);
});

test("one multi-unit support march reserves one slot, snapshots its formation and returns only to its owner",()=>{
  const {mkdtempSync,rmSync}=require("node:fs");
  const {join}=require("node:path");
  const {tmpdir}=require("node:os");
  const SQLite=require("better-sqlite3");
  const dir=mkdtempSync(join(tmpdir(),"campaign-interface-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED="true";
  process.env.ORANGE_EMPIRE_ATTACKS_ENABLED="true";
  const game=new(require("../database/database"))();
  const sql=new SQLite(process.env.DATABASE_PATH);
  const clock=Date.now;
  let now=Date.UTC(2031,0,5,12);
  Date.now=()=>now;
  try{
    const [sender,receiver]=["CampaignSender","CampaignReceiver"].map(name=>game.createUser(name+"@example.test",name,"fixture").userId);
    game.runtime(sender);
    game.runtime(receiver);
    const legacy=normalizeFormation(defaultFormation());
    sql.prepare("INSERT INTO player_formations(user_id,presets,names) VALUES (?,?,?)")
      .run(sender,JSON.stringify({1:legacy}),JSON.stringify({1:"Legacy"}));
    const initial=game.getFormations(sender);
    assert.deepEqual(Object.keys(initial.attackPresets),["1","6","7","8"]);
    assert.deepEqual(Object.keys(game.getFormations(receiver).attackPresets),["6","7","8"]);
    assert.deepEqual(initial.presets,{1:legacy});
    game.saveFormation(sender,6,undefined,undefined,undefined,"attack",{"AI General":123});
    game.saveFormation(sender,7,undefined,undefined,undefined,"attack",{"Gene Warrior":45});
    assert.ok(game.saveFormation(sender,6,undefined,undefined,undefined,"attack",{"AI General":5001}).error);
    const layout=normalizeFormation(defaultFormation(true));
    game.saveFormation(sender,6,layout,undefined,"Modified", "attack");
    game.saveFormation(sender,undefined,undefined,undefined,undefined,undefined,undefined,layout);
    const savePreference=(campaign,slot)=>game.saveFormation(sender,undefined,undefined,undefined,undefined,"attack",undefined,undefined,{campaign,slot});
    assert.deepEqual(initial.attackPreferences,{});
    assert.ok(savePreference("defense",6).error);
    assert.ok(savePreference("alien",5).error);
    assert.deepEqual(savePreference("alien",1).attackPreferences,{alien:1});
    assert.deepEqual(savePreference("castle","default").attackPreferences,{alien:1,castle:"default"});
    assert.deepEqual(savePreference("mothership",6).attackPreferences,{alien:1,castle:"default",mothership:6});
    assert.deepEqual(game.getFormations(receiver).attackPreferences,{});
    const settings=game.getFormations(sender);
    assert.deepEqual(settings.attackPreferences,{alien:1,castle:"default",mothership:6});
    assert.deepEqual(settings.attackQuantities,{6:{"AI General":123},7:{"Gene Warrior":45}});
    assert.equal(settings.attackNames[1],"Legacy");
    assert.deepEqual(settings.attackPresets[1],legacy);
    assert.deepEqual(settings.attackPresets[6],layout);
    const {formation}=require("../database/allianceDefense");
    const home={"Railgunner":60000};
    assert.deepEqual(formation(game,sender,home),campaignFormation(home,layout,true));
    assert.equal(formation(game,sender,home,undefined,false)[0].column,undefined);
    game.saveFormation(sender,undefined,undefined,0);
    assert.equal(game.getFormations(sender).defenseLayout,null);
    assert.deepEqual(game.getFormations(sender).attackPreferences,settings.attackPreferences);
    assert.equal(game.createAlliance(sender,"Campaign Fleet").error,undefined);
    const alliance=game.allianceState(sender).alliance.id;
    sql.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(receiver,alliance);
    const army={"Explorer Trooper":100,"Railgunner":40,"Mech Walker":10001};
    const selected={"Explorer Trooper":20,"Railgunner":10};
    sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(army),sender);
    assert.match(game.sendAllianceReinforcement(sender,receiver,selected,"8").error,/formation/);
    const {supportDefense,humanDefense}=require("../database/allianceDefense");
    const {normalizeEquipmentItem}=require("../src/shared/cyberKnightEquipment");
    const boots=normalizeEquipmentItem({id:"fixture-boots",slot:"BOOTS",level:1,stars:1,effects:[{kind:"protocolBoost",target:"Battle Command"}]});
    game.saveUserEquipment(sender,{BOOTS:boots},[],{});
    const over={"Mech Walker":10001};
    for(const knight of [false,true])assert.match(game.sendAllianceReinforcement(sender,receiver,over,"default",knight).error,/population/);
    assert.deepEqual(JSON.parse(game.runtime(sender).army),army);
    const first=game.sendAllianceReinforcement(sender,receiver,{"Mech Walker":10000},"default",true);
    assert.ok(first.missionId,first.error);
    const details=game.getAlienCampaign(receiver);
    assert.equal(details.reinforcementSlots,1);
    const [incoming]=details.reinforcements;
    assert.deepEqual(incoming.units,{"Mech Walker":10000});
    assert.equal(game.getAlienCampaign(sender).knightBusy,true);
    assert.equal(supportDefense(game,sender,selected,now,{},null,1).equipped.BOOTS.id,boots.id);
    assert.deepEqual(supportDefense(game,sender,selected,now,{},null,0).equipped,{});
    assert.deepEqual(humanDefense(game,sender,selected,now).equipped,{});
    assert.match(game.sendAllianceReinforcement(sender,receiver,selected,"default",true).error,/already on a mission/);
    assert.equal(incoming.canRecall,false);
    assert.deepEqual(incoming.formationSnapshot.groups,campaignFormation({"Mech Walker":10000},undefined,true));
    assert.equal(game.campaignReinforcements(sender)[0].canRecall,true);
    assert.match(game.recallAllianceReinforcement(receiver,first.missionId).error,/unavailable/);
    const firstRecall=game.recallAllianceReinforcement(sender,first.missionId);
    assert.equal(game.campaignReinforcements(receiver)[0].recall_at,firstRecall.returnsAt);
    assert.match(game.recallAllianceReinforcement(sender,first.missionId).error,/unavailable/);
    now=firstRecall.returnsAt;
    game.advanceCampaignTimeline(now);
    assert.equal(game.campaignReinforcements(sender).length,0);
    assert.equal(game.knightMissionBusy(sender),false);
    const second=game.sendAllianceReinforcement(sender,receiver,selected,"default");
    now=second.arrivesAt;
    game.advanceCampaignTimeline(now);
    assert.equal(sql.prepare("SELECT stationed FROM alliance_reinforcements WHERE id=?").get(second.missionId).stationed,1);
    const secondRecall=game.recallAllianceReinforcement(sender,second.missionId);
    now=secondRecall.returnsAt;
    game.advanceCampaignTimeline(now);
    game.advanceCampaignTimeline(now);
    const restored=JSON.parse(game.runtime(sender).army);
    for(const [unit,count] of Object.entries(army))assert.equal(restored[unit],count);
    assert.equal(game.campaignReinforcements(receiver).length,0);

    const attacker=game.createUser("campaign-attacker@example.test","CampaignEnemy","fixture").userId;
    game.runtime(attacker);
    const positions=sql.prepare("SELECT user_id,x,y FROM base_positions WHERE user_id IN (?,?,?)").all(sender,receiver,attacker);
    const origin=positions.find(row=>row.user_id===attacker),target=positions.find(row=>row.user_id===receiver);
    const attackId=Number(sql.prepare(`INSERT INTO player_missions(attacker_id,defender_id,army,launched_at,arrives_at)
      VALUES (?,?,?,?,?)`).run(attacker,receiver,JSON.stringify({origin,target,units:{"Explorer Trooper":10}}),now,now+7200000).lastInsertRowid);
    for(const knight of [false,true])assert.match(game.sendPlayerBattleSupport(sender,attackId,over,"default",knight).error,/population/);
    const targeted=game.sendPlayerBattleSupport(sender,attackId,selected,"default",true);
    assert.ok(targeted.missionId,targeted.error);
    assert.equal(game.getAlienCampaign(receiver).reinforcementSlots,1);
    assert.match(game.recallAllianceReinforcement(receiver,targeted.missionId,"pvp").error,/unavailable/);
    const recalled=game.recallAllianceReinforcement(sender,targeted.missionId,"pvp");
    assert.ok(recalled.returnsAt);
    assert.equal(game.getAlienCampaign(receiver).reinforcementSlots,0);
    now=recalled.returnsAt;
    game.advanceCampaignTimeline(now);
    assert.equal(game.campaignReinforcements(receiver).length,0);
    assert.equal(game.knightMissionBusy(sender),false);
    const restoredAgain=JSON.parse(game.runtime(sender).army);
    for(const [unit,count] of Object.entries(army))assert.equal(restoredAgain[unit],count);
    game.advanceOrangeEmpire(now);
    const orangeId=Number(sql.prepare(`INSERT INTO orange_empire_attacks
      (commander_id,player_id,week_start,slot,origin_x,origin_y,x,y,launched_at,arrives_at,army,combat)
      VALUES (1,?,0,1,1,1,?,?,?,?,?, '{}')`).run(receiver,target.x,target.y,now,now+7200000,'{"Explorer Trooper":10}').lastInsertRowid);
    for(const knight of [false,true])assert.match(game.sendOrangeEmpireSupport(sender,orangeId,over,now,"default",knight).error,/population/);
    const orange=game.sendOrangeEmpireSupport(sender,orangeId,{"Mech Walker":10000},now,"default",true);
    assert.ok(orange.missionId,orange.error);
    assert.equal(game.knightMissionBusy(sender),true);
    assert.equal(sql.prepare("SELECT knight_level FROM orange_empire_support WHERE id=?").pluck().get(orange.missionId),1);
    const orangeRecall=game.recallAllianceReinforcement(sender,orange.missionId,"orange");
    now=orangeRecall.returnsAt;
    game.advanceCampaignTimeline(now);
    assert.equal(game.knightMissionBusy(sender),false);
    sql.prepare("INSERT INTO alliance_space_stations(station_id,alliance_id,unlocked_at) VALUES (1,?,?)").run(alliance,now);
    assert.match(game.sendStationDefense(sender,1,over,true).error,/population/);
    assert.equal(game.sendStationDefense(sender,1,{"Mech Walker":10000},true).success,true);
    assert.equal(game.knightMissionBusy(sender),true);
    assert.equal(game.recallStationDefense(sender,1).success,true);
    assert.equal(game.knightMissionBusy(sender),false);
  }finally{
    Date.now=clock;
    sql.close();
    game.close();
    rmSync(dir,{force:true,recursive:true});
  }
});
