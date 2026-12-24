const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {levels,unitNames,generateDefense,defenseFormation} = require("../database/alienBaseCombat");
const {armyPopulation,profileFor,unitCombatStats,unitUpgradeMaxLevel,legacyCombatProfileVersion} = require("../src/shared/unitProfiles");
const {equipmentCombatBonuses,valueForEffect} = require("../src/shared/cyberKnightEquipment");
const {fight,alienTypes} = require("../shared/combatEngine");

test("all twenty bases generate inclusive garrisons and legal formation cells", () => {
  assert.equal(Object.keys(levels).length,20);
  for (const [key,config] of Object.entries(levels)) {
    const level = Number(key);
    for (const roll of [(min,max)=>min,(min,max)=>max-1]) {
      const {army,knight} = generateDefense(level,roll);
      const expected = Object.fromEntries(Object.entries(config.ranges).map(([unit,[min,max]]) => [unit,roll(min,max+1)]));
      if (level===20) expected["Alien Overlord"] = 1;
      assert.deepEqual(army,expected);
      assert.ok(!["AI General","Gene Warrior","Nobleman"].some(unit=>unit in army));
      const formation = defenseFormation(army);
      const cells = new Set();
      for (const {unit,row,column,count} of formation) {
        assert.equal(count,army[unit]);
        const range = profileFor(unit)?.range ?? alienTypes[unit].range;
        assert.ok(row>=1 && row<=4 && row<=range);
        if (range===1) assert.equal(row,1);
        assert.ok(Number.isInteger(column) && column>=0 && column<7);
        const cell = row+":"+column;
        assert.ok(!cells.has(cell));
        cells.add(cell);
      }
      if (level<15) assert.equal(knight,false);
      else {
        assert.equal(knight.kind,"alien-inferno");
        assert.equal(knight.level,level);
        assert.deepEqual(Object.keys(knight.equipped).sort(),["ARMOR","BOOTS","GLOVES","HELMET","SHIELD","WEAPON"]);
        for (const [slot,item] of Object.entries(knight.equipped)) {
          assert.equal(item.rarity,level===20?"Epic":"Rare");
          assert.equal(item.level,level);
          assert.equal(item.stars,level===20?4:3);
          assert.equal(new Set(item.effects.map(effect=>effect.target)).size,item.stars);
          for (const effect of item.effects) assert.equal(effect.value,valueForEffect(slot,effect.target,level));
        }
      }
    }
  }
  assert.deepEqual(unitNames["Explorer Trooper"],["Xeno Trooper","Ксеновойник"]);
  assert.deepEqual(unitNames.Railgunner,["Spore Archer","Споров стрелец"]);
  assert.deepEqual(unitNames["Hoverbike Rider"],["Plasma Stalker","Плазмен преследвач"]);
  assert.deepEqual(unitNames["Alien Overlord"],["Alien Overlord","Извънземен владетел"]);
  assert.equal(Object.keys(unitNames).length,16);
  assert.deepEqual(levels[9].military,{});
  assert.deepEqual(levels[20].military,{
    Ground:{attack:10,defense:10},Ranged:{attack:10,defense:10},
    Mobile:{attack:9,defense:10},"Heavy Systems":{attack:9,defense:9},
  });
  assert.deepEqual(levels[20].unitUpgrades.Railgunner,{attack:10,defense:10});
  assert.equal(unitUpgradeMaxLevel("Explorer Trooper","attack"),10);
});

test("canonical weapons and shields affect the correct side using flat per-unit amounts", () => {
  const unit = "Explorer Trooper";
  const player = {[unit]:10}, alien = {[unit]:20};
  const gear = (attack,health) => equipmentCombatBonuses({
    WEAPON:{effects:[{kind:"enemyUnitAttack",target:unit,value:attack}]},
    SHIELD:{effects:[{kind:"enemyUnitHealth",target:unit,value:health}]},
  });
  const result = fight(player,alien,null,gear(20,20),{
    alienBaseDefense:true,defenderFormation:defenseFormation(alien),defenderBonuses:gear(10,10),
    trace:true,maxRounds:1,random:()=>0,
  });
  const hits = result.report[0].events.filter(event=>event.targetGroup!=null);
  assert.deepEqual(hits.map(({sourceSide,baseDamage,kills})=>[sourceSide,baseDamage,kills]),[
    [0,10*(80-10),14], [1,20*(80-20),10],
  ]);
});

test("NPC attack and defense use level 10 while an identical attacking unit uses its own levels", () => {
  const unit = "Explorer Trooper";
  const player = {[unit]:10}, alien = {[unit]:30};
  const upgrades = levels[20].unitUpgrades[unit];
  const result = fight(player,alien,null,{},{
    alienBaseDefense:true,defenderFormation:defenseFormation(alien),defenderBonuses:{unitUpgrades:{[unit]:upgrades}},
    trace:true,maxRounds:1,random:()=>0,
  });
  const stats = unitCombatStats(unit,upgrades);
  const events = result.report[0].events.filter(event=>event.targetGroup!=null);
  assert.equal(events[0].baseDamage,800);
  assert.equal(events[0].kills,Math.floor(800/stats.health));
  assert.equal(events[1].baseDamage,30*stats.attack.infantry);
  assert.deepEqual(stats,unitCombatStats(unit,{attack:10,defense:10}));
});

test("Alien Base snapshots are stable across campaign reads, reconnaissance and permanent reports", () => {
  const work=mkdtempSync(join(tmpdir(),"alien-base-combat-"));
  process.env.DATABASE_PATH=join(work,"game.sqlite");
  const game=new(require("../database/database"))();
  const sql=new(require("better-sqlite3"))(process.env.DATABASE_PATH);
  try {
    const user=game.createUser("alien-test@example.test","AlienTest","fixture").userId;
    const reader=game.createUser("alien-reader@example.test","AlienReader","fixture").userId;
    game.runtime(user);
    const before=game.getAlienCampaign(user);
    assert.deepEqual(game.getAlienCampaign(user).garrisons,before.garrisons);
    assert.equal(sql.prepare("SELECT count(*) AS n FROM alien_base_defenses").get().n,20);
    const now=Date.now();
    const scout=sql.prepare("INSERT INTO scout_missions(user_id,level,quantity,origin,target,launched_at,arrives_at,returns_at) VALUES (?,20,1,'{}','{}',?,?,?)")
      .run(user,now-5,now-1,now+60000);
    game.settleScoutMissions(user,now,{});
    const reconnaissance=game.getAlienCampaign(user).scoutMissions.find(m=>m.id===scout.lastInsertRowid);
    assert.deepEqual(reconnaissance.report,before.garrisons[20]);
    assert.deepEqual(reconnaissance.unitNames,unitNames);

    const defense=game.getAlienDefense(20);
    const {resizeFinalGarrison}=require("../database/alienBaseCombat");
    const beforeResize={army:before.garrisons[20],knight:defense.knight};
    sql.prepare("UPDATE alien_base_defenses SET snapshot=? WHERE level=20").run(JSON.stringify(beforeResize));
    resizeFinalGarrison(sql);
    const resized=game.getAlienDefense(20);
    assert.ok(Math.abs(armyPopulation(resized.army)-56500)<30);
    assert.deepEqual(resized.knight,beforeResize.knight);
    assert.deepEqual(Object.keys(resized.army),Object.keys(beforeResize.army));
    assert.equal(resized.army["Alien Overlord"],1);
    resizeFinalGarrison(sql);
    assert.deepEqual(game.getAlienDefense(20),resized);
    assert.equal(levels[20].protocolTiers["Infantry Command"],2);
    const gear=equipmentCombatBonuses(defense.knight.equipped);
    const battle=game.fightAlienBase(user,20,{"Explorer Trooper":1000},null,{});
    const protocols=battle.alienDefense.effectiveProtocols;
    assert.equal(protocols.desertion,6+(gear.protocolBoosts["Battle Command"]?.value||0));
    assert.equal(protocols.rangedAttack,60+(gear.protocolBoosts["Precision Fire"]?.value||0));
    assert.equal(protocols.revive,15);
    assert.equal(protocols.dodge,15);
    assert.deepEqual(battle.report[0].protocols[1][0].values,protocols);
    assert.ok(battle.report[0].events.some(event=>event.side==="attacker"&&event.deserted>0));
    const counter=game.fightAlienBase(user,20,{"Explorer Trooper":1000},null,{
      GLOVES:{effects:[{kind:"enemyProtocol",target:"Battle Command",value:2}]},
    });
    assert.equal(counter.alienDefense.effectiveProtocols.desertion,protocols.desertion-2);

    sql.prepare("INSERT INTO alien_campaign(user_id,highest_defeated) VALUES (?,19)").run(user);
    const consumableUser=game.createUser("alien-medic@example.test","AlienMedic","fixture").userId;
    game.runtime(consumableUser);
    sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run('{"Explorer Trooper":30}',consumableUser);
    sql.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run('{"Combat Simulator":1}',consumableUser);
    game.getInventory(consumableUser);
    sql.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run('{"alien_medic":1,"alien_stimulator":1}',consumableUser);
    const fixtureL1=JSON.stringify(game.getAlienDefense(1));
    sql.prepare("UPDATE alien_base_defenses SET snapshot=? WHERE level=1").run(JSON.stringify({army:{"Explorer Trooper":10},knight:false}));
    const mix={"Explorer Trooper":30,"AI General":10,"Gene Warrior":10};
    const mixedFormation=Object.entries(mix).map(([unit,count])=>({unit,count,row:1}));
    const random=Math.random;
    Math.random=()=>0;
    try{
      const preview=selection=>game.simulateAlienBattle(consumableUser,1,mix,mixedFormation,"custom",selection).result.report[0].events;
      const plain=preview({}),stimulated=preview({alien_stimulator:true});
      const shot=events=>events.find(event=>event.sourceSide===0&&event.unit==="Explorer Trooper"&&event.targetGroup!=null);
      const incoming=events=>events.find(event=>event.sourceSide===1&&event.target==="Explorer Trooper");
      const stats=unitCombatStats("Explorer Trooper");
      assert.ok(Math.abs(shot(plain).baseDamage/shot(plain).units-stats.attack.infantry*1.01)<1e-8);
      assert.ok(Math.abs(shot(stimulated).baseDamage/shot(stimulated).units-stats.attack.infantry*1.21)<1e-8);
      assert.ok(Math.abs(incoming(plain).targetUnitHealth-stats.health*1.01)<1e-8);
      assert.ok(Math.abs(incoming(stimulated).targetUnitHealth-stats.health*1.21)<1e-8);
    }finally{
      Math.random=random;
      sql.prepare("UPDATE alien_base_defenses SET snapshot=? WHERE level=1").run(fixtureL1);
    }
    const both={alien_medic:true,alien_stimulator:true};
    const unit="Explorer Trooper", attack={[unit]:30}, formation=[{unit,count:30,row:1}];
    const inventory=()=>game.getInventory(consumableUser).items;
    const realFight=game.fightAlienBase;
    game.fightAlienBase=(...args)=>{
      assert.equal(args[5].allAttack,20);
      assert.equal(args[5].allHealth,20);
      return {survivors:{[unit]:0},victory:false,knights:{attacker:{}}};
    };
    try{
      const preview=game.simulateAlienBattle(consumableUser,1,attack,formation,"current",both).result;
      assert.deepEqual(preview.medicHealed,{[unit]:15});
      assert.deepEqual(inventory(),bothToInventory());
      assert.match(game.attackAlienBase(consumableUser,1,attack,formation,true,undefined,true,both).error,/Double Alien Base/);
      assert.deepEqual(inventory(),bothToInventory());
      const launched=game.attackAlienBase(consumableUser,1,attack,formation,true,undefined,false,both);
      assert.ok(launched.missionId,launched.error);
      const live=JSON.parse(sql.prepare("SELECT result FROM alien_missions WHERE id=?").get(launched.missionId).result);
      assert.deepEqual(live.medicHealed,{[unit]:15});
      assert.deepEqual(live.wounded,{[unit]:9});
      assert.equal(live.combatStimulator,true);
      assert.deepEqual(inventory(),{alien_medic:0,alien_stimulator:0});
      game.resolveAlienMissions(consumableUser);
      assert.equal(JSON.parse(game.runtime(consumableUser).army)[unit],15);
    }finally{game.fightAlienBase=realFight;}
    function bothToInventory(){return {alien_medic:1,alien_stimulator:1};}
    const setArmy=sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?");
    const setDefense=sql.prepare("UPDATE alien_base_defenses SET snapshot=? WHERE level=?");
    const report=sql.prepare("SELECT result FROM alien_missions WHERE id=?");
    assert.equal(game.createAlliance(user,"Alien Test Fleet").error,undefined);
    sql.prepare("INSERT INTO alliance_wallets(user_id,points) VALUES (?,30000) ON CONFLICT(user_id) DO UPDATE SET points=excluded.points").run(user);
    for(let copies=1;copies<=3;copies++){
      const purchase=game.buyAllianceMarket(user,"alien_double_reward");
      assert.equal(purchase.inventory.items.alien_double_reward,copies);
      assert.equal(purchase.economy.points,30000-copies*10000);
    }
    assert.match(game.useInventoryItem(user,"alien_double_reward",1).error,/when sending/);
    assert.match(game.attackAlienBase(user,20,{},null,true,undefined,true).error,/at least one/);
    assert.equal(game.getInventory(user).items.alien_double_reward,3);
    sql.prepare("INSERT INTO alien_rewards(user_id,knight_level,prestige) VALUES (?,49,979) ON CONFLICT(user_id) DO UPDATE SET knight_level=49,prestige=979").run(user);
    let verifiedWins=0,boostsUsed=0;
    const crystalWallet=color=>sql.prepare("SELECT balance,total_earned FROM player_"+color+"_crystals WHERE user_id=?").get(user)||{balance:0,total_earned:0};
    for (const [level,boosted] of [[9,false],[10,false],[11,false],[16,false],[16,true],[19,false],[20,false],[20,true]]) {
      const beforeCrystals={green:crystalWallet("green"),red:crystalWallet("red")};
      if(boosted)boostsUsed++;
      const fixture=game.getAlienDefense(level);
      // Force a victory with isolated data to exercise the production reward path.
      fixture.army=level===20?{"Alien Overlord":1}:{"Explorer Trooper":1};
      setDefense.run(JSON.stringify(fixture),level);
      setArmy.run('{"Railgunner":50000}',user);
      const beforeTokens=game.getTokens(user).balance;
      const reserve=game.getInventory(user);
      const forge=game.getUserEquipment(user)?.craftingPoints?.Universal||0;
      const march=game.attackAlienBase(user,level,{Railgunner:50000},[{unit:"Railgunner",count:50000,row:1}],true,undefined,boosted);
      assert.ok(march.missionId,march.error);
      const raw=report.get(march.missionId).result, stored=JSON.parse(raw);
      assert.equal(stored.victory,true);
      assert.deepEqual(stored.knights.defender,fixture.knight);
      assert.deepEqual(stored.alienDefense.unitNames,unitNames);
      assert.equal(stored.victoryXp,level*1000);
      assert.equal(stored.killXp,require("../database/combatXp").xpForKills(stored.creditedKills.attacker));
      assert.equal(stored.xpEarned,stored.killXp+stored.victoryXp);
      const baseReward=require("../database/alienMissionRules").secondaryReward(level,march.missionId);
      if(level<=10){
        assert.equal(stored.reward.amount,baseReward.amount);
        assert.equal(stored.secondaryRewards,undefined);
      }else{
        const multiplier=boosted?2:1;
        assert.equal(stored.reward,undefined);
        const troop=stored.secondaryRewards[1].unit;
        const {categories}=require("../src/shared/unitEconomy");
        assert.ok(level===20
          ? [...categories.Ground,...categories.Ranged,...categories.Mobile,...categories["Heavy Systems"]].includes(troop)
          : troop==="Explorer Trooper");
        assert.deepEqual(stored.secondaryRewards,[
          {type:"resources",amount:level*3750*multiplier},
          {type:"army",unit:troop,amount:level*50*multiplier},
        ]);
        const after=game.getInventory(user);
        for(const resource of ["Gold","Iron","Water","Solar"])assert.equal(after.resources[resource]-reserve.resources[resource],level*3750*multiplier);
        assert.equal((after.army[troop]||0)-(reserve.army[troop]||0),level*50*multiplier);
        assert.equal(game.getUserEquipment(user)?.craftingPoints?.Universal||0,forge);
        game.resolveAlienMissions(user);
        assert.deepEqual(game.getInventory(user),after);
      }
      assert.equal(stored.landingTokens,level*(boosted?2:1));
      assert.equal(game.getTokens(user).balance-beforeTokens,stored.landingTokens);
      if(level===20){
        assert.equal(stored.rewardMultiplier,boosted?2:undefined);
        assert.equal(stored.equipmentReward.effects.length,5);
        assert.equal(stored.bonusEquipmentReward.stars,5);
        assert.notEqual(stored.bonusEquipmentReward.id,stored.equipmentReward.id);
        assert.notEqual(stored.bonusEquipmentReward.slot,stored.equipmentReward.slot);
        assert.equal(stored.bonusEquipmentReward.effects.length,5);
        assert.equal(new Set(stored.bonusEquipmentReward.effects.map(effect=>effect.target)).size,5);
        assert.equal(game.getUserEquipment(user).gearInventory.filter(item=>
          [stored.equipmentReward.id,stored.bonusEquipmentReward.id].includes(item.id)).length,2);

      }
      assert.equal(stored.equipmentReward.level,1);
      assert.equal(stored.equipmentReward.rarity,"Common");
      assert.equal(stored.equipmentReward.stars,level===20?5:level>=16?4:3);
      assert.equal(game.getInventory(user).items.alien_double_reward,3-boostsUsed);
      const count=boosted?2:1;
      assert.equal(stored.greenCrystals,level===20?0:count);
      assert.equal(stored.redCrystals,level===20?count:0);
      for(const color of ["green","red"]){
        const earned=color==="green"?stored.greenCrystals:stored.redCrystals;
        const expected={balance:beforeCrystals[color].balance+earned,total_earned:beforeCrystals[color].total_earned+earned};
        assert.deepEqual(crystalWallet(color),expected);
        game.resolveAlienMissions(user);
        assert.deepEqual(crystalWallet(color),expected);
      }
      const gear=game.getUserEquipment(user);
      assert.equal(gear.knightLevel,50);
      assert.equal(gear.reserveLevel,verifiedWins===0?0:1);
      assert.equal(gear.reserveProgress,verifiedWins===0?0:verifiedWins-1);
      if(verifiedWins===0)sql.prepare("UPDATE alien_rewards SET reserve_missions=199 WHERE user_id=?").run(user);
      verifiedWins++;
      setDefense.run(JSON.stringify(generateDefense(level)),level);
      assert.ok(game.shareBattleReport(user,"alien",march.missionId,"private","AlienReader").success);
      const message=game.listMessages(reader,"private").messages[0];
      const shared=game.getSharedBattleReport(reader,message.id);
      assert.deepEqual(shared.alienDefense,stored.alienDefense);
      assert.deepEqual(shared.knights,stored.knights);
      assert.deepEqual(shared.secondaryRewards,stored.secondaryRewards);
      assert.equal(report.get(march.missionId).result,raw);
    }
    const defeated=game.getAlienDefense(20);
    defeated.army={Railgunner:50000};
    defeated.knight=false;
    setDefense.run(JSON.stringify(defeated),20);
    setArmy.run('{"Railgunner":100}',user);
    const beforeXp=sql.prepare("SELECT xp FROM player_talents WHERE user_id=?").pluck().get(user);
    const beforeDefeatTokens=game.getTokens(user).balance;
    const lost=game.attackAlienBase(user,20,{Railgunner:100},[{unit:"Railgunner",count:100,row:1}],true,undefined,true);
    assert.ok(lost.missionId,lost.error);
    const defeat=JSON.parse(report.get(lost.missionId).result);
    assert.equal(defeat.victory,false);
    assert.equal(game.getUserEquipment(user).reserveProgress,verifiedWins-2);
    assert.ok(defeat.xpEarned>0);
    assert.equal(defeat.xpEarned,require("../database/combatXp").xpForKills(defeat.creditedKills.attacker));
    assert.equal(sql.prepare("SELECT xp FROM player_talents WHERE user_id=?").pluck().get(user)-beforeXp,defeat.xpEarned);
    assert.equal(defeat.rewardMultiplier,2);
    assert.equal(game.getInventory(user).items.alien_double_reward,0);
    assert.equal(defeat.reward,undefined);
    assert.equal(defeat.secondaryRewards,undefined);
    assert.equal(defeat.equipmentReward,undefined);
    assert.equal(defeat.redCrystals,undefined);
    assert.equal(defeat.landingTokens,undefined);
    assert.equal(game.getTokens(user).balance,beforeDefeatTokens);
    game.resolveAlienMissions(user);
    assert.equal(sql.prepare("SELECT xp FROM player_talents WHERE user_id=?").pluck().get(user)-beforeXp,defeat.xpEarned);
    const old=JSON.stringify({victory:false,knights:{defender:false},defenderSurvivors:{"Alien Infantry":10}});
    const historical=sql.prepare("INSERT INTO alien_missions(user_id,level,army,launched_at,arrives_at,resolved_at,result) VALUES (?,1,'{}',0,0,0,?)").run(user,old);
    game.getAlienCampaign(user);
    assert.equal(report.get(historical.lastInsertRowid).result,old);
  } finally {
    sql.close();
    game.close();
    rmSync(work,{recursive:true,force:true});
  }
});

test("Medic and hospital calculate independent whole troop counts from original losses",()=>{
  const {battleWounds}=require("../database/alienMissionRules");
  const result=battleWounds({a:2,b:100,c:5001,d:49999,e:50000,f:2},{f:1},{alien_medic:true});
  assert.deepEqual(result.medicHealed,{a:1,b:50,c:2500,d:24999,e:25000});
  assert.deepEqual(result.wounded,{b:30,c:1500,d:14999,e:15000});
  assert.deepEqual(result.permanentDeaths,{a:1,b:20,c:1001,d:10001,e:10000,f:1});
});

test("mixed army Medic recovery and all report totals use weighted population",()=>{
  const {battleWounds}=require("../database/alienMissionRules");
  const {medicPopulationSummary}=require("../src/shared/alienBattleItems");
  // Same reported totals as the bug, in a representative mixed army (not production data).
  const army={Railgunner:5103,"Hoverbike Rider":1858,"Hover Drone Rider":1500};
  const recovery=battleWounds(army,{}, {alien_medic:true});
  assert.equal(armyPopulation(army),21535);
  assert.equal(Object.values(recovery.medicHealed).reduce((sum,n)=>sum+n,0),4230);
  assert.deepEqual(medicPopulationSummary({...recovery,combatProfileVersion:2}),{losses:21535,revived:10767,hospital:6458,permanent:4310});
  for(const [unit,n] of Object.entries(army)){
    assert.equal((recovery.medicHealed[unit]||0)+(recovery.wounded[unit]||0)+(recovery.permanentDeaths[unit]||0),n);
  }
  const elite=battleWounds({"Gene Warrior":100},{},{"alien_medic":true});
  assert.equal(medicPopulationSummary({...elite,combatProfileVersion:2}).revived,500);
  assert.equal(medicPopulationSummary({...elite,combatProfileVersion:1}).revived,50);
});

test("elite population and actual combat use the same versioned profiles",()=>{
  const {fight}=require("../shared/combatEngine");
  const {proportionalArmy}=require("../src/shared/campaignArmy");
  const army={"AI General":100,"Gene Warrior":100};
  assert.equal(armyPopulation(army),2000);
  assert.equal(armyPopulation(army,legacyCombatProfileVersion),200);
  assert.deepEqual(proportionalArmy({"Gene Warrior":5001},100,{max:50000,basis:"population"}),{"Gene Warrior":5000});
  const general=unitCombatStats("AI General");
  const warrior=unitCombatStats("Gene Warrior");
  assert.deepEqual([general.attack,general.wallAttack,general.health,general.range],
    [{infantry:350,mobile:400,ranged:450,artillery:500},0,500,2]);
  assert.deepEqual([warrior.attack,warrior.wallAttack,warrior.health,warrior.range],
    [{infantry:400,mobile:200,ranged:600,artillery:800},0,800,2]);
  const upgraded=unitCombatStats("Gene Warrior",{attack:11,defense:11});
  assert.deepEqual([upgraded.attack.infantry,upgraded.wallAttack,upgraded.health],[500,100,1300]);
  const hit=version=>fight({"Gene Warrior":1},{"AI General":10},null,{},{
    playerDefense:true,combatProfileVersion:version,random:()=>0
  }).report[0].events.find(event=>event.unit==="Gene Warrior").damage;
  assert.equal(hit(undefined),400);
  assert.equal(hit(legacyCombatProfileVersion),100);
});
