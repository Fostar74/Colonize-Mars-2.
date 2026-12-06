const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { mkdtempSync,rmSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const {spawnSync}=require("node:child_process");
const SQLite = require("better-sqlite3");
const tactics = require("../shared/fortressTactics");
const { categories } = require("../src/shared/unitEconomy");
const {profileFor,armyPopulation}=require("../src/shared/unitProfiles");
const { obstacles,temporaryArmy,draftGroupFor,periodAt } = require("../src/shared/hiddenFortress");

const directory=mkdtempSync(join(tmpdir(),"fortress-269-"));
process.env.DATABASE_PATH=join(directory,"game.sqlite");
process.env.ORANGE_EMPIRE_ENABLED="true";
const Game=require("../database/database");
const monday=Date.UTC(2026,11,7,0,5);

const chosen=["Explorer Trooper","Pulse Sniper","Mech Walker","Gene Warrior"];
const armyFor=units=>Object.fromEntries(units.map(unit=>[unit,Math.floor(100/profileFor(unit).population)]));
const upgradesFor=army=>Object.fromEntries(Object.keys(army).map(unit=>[unit,{attack:10,defense:10}]));
function input(status) {
  return {requestId:randomUUID(),week:status.week,day:status.day,obstacle:status.nextObstacle.number,
    attempt:status.maxAttempts-status.attemptsRemaining+1,units:chosen,opponentId:status.offers[0]?.id};
}

test("Draft offers remain secret and fixed across restarts until a valid committed start",()=>{
  const game=new Game(), sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const player=game.createUser("first@sample.test","Fortress Alpha","fixture").userId;
    const level=level=>sql.prepare(`INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,?)
      ON CONFLICT(user_id) DO UPDATE SET knight_level=excluded.knight_level`).run(player,level);
    level(9);
    assert.deepEqual(game.fortressStatus(player,monday).offers,[]);
    level(18);
    game.initializeLogin(player,"Fortress Alpha");
    sql.prepare("UPDATE game_runtime SET unit_upgrades=? WHERE user_id=?").run('{"Mech Walker":{"attack":2,"defense":3}}',player);
    const actual=()=>sql.prepare("SELECT * FROM game_runtime WHERE user_id=?").get(player);
    const before=actual();
    const status=()=>game.fortressStatus(player,monday);
    const first=status();
    assert.equal(first.attemptsRemaining,5);
    assert.equal(first.troopTypes.length,17);
    for(const unit of first.troopTypes){
      const population=profileFor(unit).population;
      assert.ok(population<=100,unit);
      assert.deepEqual(draftGroupFor(unit),{population,count:Math.floor(100/population)});
    }
    assert.deepEqual(armyFor(["Hover Drone Rider","Missile Carrier","Particle Blaster","Orbital Strike Beacon"]),{
      "Hover Drone Rider":16,"Missile Carrier":16,"Particle Blaster":12,"Orbital Strike Beacon":10
    });
    assert.equal(first.offers.length,2);
    assert.notEqual(first.offers[0].commanderId,first.offers[1].commanderId);
    assert.ok(first.offers.every(offer=>Object.keys(offer).sort().join(",")==="commanderId,id"));
    assert.deepEqual(first.nextObstacle,{number:1,boss:false});
    const restart=spawnSync(process.execPath,["-e",`const g=new(require("./database/database"))();
      const status=g.fortressStatus(${player},${monday});console.log(JSON.stringify(status.offers));g.close();`],{encoding:"utf8"});
    assert.equal(restart.status,0,restart.stderr);
    assert.deepEqual(JSON.parse(restart.stdout.trim().split("\n").at(-1)),first.offers);
    const request=input(first);
    assert.equal(game.fortressAttempt(player,{...request,units:Array(4).fill(chosen[0])},monday).error,"draft");
    assert.equal(game.fortressAttempt(player,{...request,opponentId:randomUUID()},monday).error,"draft");
    assert.equal(status().attemptsRemaining,5);
    assert.deepEqual(status().offers,first.offers);
    const secret=JSON.parse(sql.prepare("SELECT offers FROM fortress_draft_offers WHERE entrant=?").get("player-"+player).offers);
    const started=game.fortressAttempt(player,request,monday);
    assert.equal(started.battle.rulesVersion,3);
    assert.deepEqual(started.battle.sides[0].map(group=>group.unit).sort(),[...chosen].sort());
    assert.deepEqual(started.battle.sides[1].map(group=>group.unit).sort(),[...secret[0].units].sort());
    for(const side of started.battle.sides)for(const group of side){
      assert.equal(group.count,armyFor([group.unit])[group.unit]);
      assert.equal(group.hp,group.maxHp);
      assert.equal(group.hp,Math.ceil(require("../src/shared/unitProfiles").unitCombatStats(group.unit,{attack:10,defense:10}).health*group.count));
    }
    assert.ok(started.battle.sides.every(side=>armyPopulation(Object.fromEntries(side.map(group=>[group.unit,group.count])))<=400));
    assert.equal(status().attemptsRemaining,4);
    assert.deepEqual(status().offers,[]);
    assert.deepEqual(game.fortressAttempt(player,request,monday),started);
    assert.deepEqual(actual(),before);

    game.advanceOrangeEmpire(monday);
    game.tickFortress(monday);
    game.tickFortress(monday+2000);
    const reports=sql.prepare("SELECT commander_id,report FROM fortress_attempts WHERE commander_id IS NOT NULL").all();
    assert.equal(reports.length,10);
    for(const row of reports){
      const report=JSON.parse(row.report);
      assert.equal(report.result.rulesVersion,3);
      assert.equal(Object.keys(report.army).length,4);
      assert.equal(Object.keys(report.obstacle.army).length,4);
      for(const roster of [report.army,report.obstacle.army]){
        assert.deepEqual(roster,armyFor(Object.keys(roster)));
        assert.ok(armyPopulation(roster)<=400);
      }
      assert.ok(Object.values(report.snapshot.bonuses.unitUpgrades).every(level=>level.attack===10&&level.defense===10));
      assert.notEqual(report.obstacle.opponentId,row.commander_id);
      assert.deepEqual(report.snapshot.equipped,{});
    }
    const veteran=game.createUser("veteran@sample.test","Fortress Veteran","fixture").userId;
    const oldArmy=Object.fromEntries(categories.Ground.map(unit=>[unit,100]));
    const oldObstacle={...obstacles[0],army:oldArmy};
    const old=tactics.createBattle(oldObstacle,{},1);
    old.sides[1].forEach((group,index)=>{group.count=index===0?1:0;});
    const oldId=Number(sql.prepare(`INSERT INTO fortress_attempts(entrant,player_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
      VALUES (?,?,?,?,?,?,1,0,0,'{}')`).run("player-"+veteran,veteran,randomUUID(),first.week,first.day,monday).lastInsertRowid);
    sql.prepare("INSERT INTO fortress_active(user_id,attempt_id,battle) VALUES (?,?,?)").run(veteran,oldId,JSON.stringify({
      state:old,snapshot:{knightLevel:10,equipped:{},bonuses:{unitUpgrades:{}}},obstacle:oldObstacle,startedAt:monday
    }));
    const resumed=game.fortressStatus(veteran,monday).activeBattle;
    assert.equal(resumed.rulesVersion,2);
    const finished=game.fortressStrike(veteran,{id:oldId,version:0,unit:categories.Ground[0],target:categories.Ground[0]},monday);
    assert.deepEqual(finished.attempt.army,oldArmy);
    assert.equal(finished.attempt.strength,1000000);
    const reset=periodAt(monday).nextWeek;
    game.tickFortress(reset);
    assert.equal(game.fortressReport(player,started.battle.id).result.expired,true);
    assert.equal(game.fortressStatus(player,reset).attemptsRemaining,5);
    assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM fortress_settled_weeks WHERE week=?").get(first.week).count,1);
  }finally{sql.close();game.close();rmSync(directory,{recursive:true,force:true});}
});

test("Draft uses canonical target damage, equal HP, and one full heal",()=>{
  const {unitCombatStats}=require("../src/shared/unitProfiles");
  const units=["Explorer Trooper","Pulse Sniper","Mech Walker","Missile Carrier"];
  const army=armyFor(units),unitUpgrades=upgradesFor(army);
  const create=()=>tactics.createBattle({army,unitUpgrades},{unitUpgrades},1,{draftArmy:army});
  for(const target of units){
    const battle=create(), attacker=battle.sides[0].find(group=>group.unit==="Mech Walker");
    const rival=battle.sides[1].find(group=>group.unit===target);
    const category=rival.category;
    assert.equal(rival.hp,battle.sides[0].find(group=>group.unit===target).hp);
    const startingCount=attacker.count;
    const [hit]=tactics.strike(battle,attacker.unit,target);
    const stats=unitCombatStats(attacker.unit,{attack:10,defense:10});
    assert.equal(hit.damage,Math.round(Math.min(rival.original*rival.hp,startingCount*stats.attack[category])));
  }
  const battle=create();
  const group=battle.sides[0].find(unit=>unit.unit==="Mech Walker");
  group.count=3;
  assert.ok(tactics.publicBattle(1,battle,1).fullHealTargets.includes(group.unit));
  group.spent=true;
  const heal=tactics.regenerate(battle,group.unit)[0];
  assert.equal(heal.count,20);
  assert.equal(heal.revived,17);
  assert.equal(heal.hp,Math.ceil(20*group.hp));
  assert.equal(group.spent,true);
  group.count=10;
  assert.equal(tactics.regenerate(battle,group.unit),null);
  const oldArmy={...army,"Mech Walker":100};
  const oldState=JSON.parse(JSON.stringify(tactics.createBattle({army,unitUpgrades},{unitUpgrades},1,{draftArmy:oldArmy})));
  oldState.sides[0].find(group=>group.unit==="Mech Walker").count=9;
  assert.equal(tactics.regenerate(oldState,"Mech Walker")[0].count,100);
  const thresholdStrike=fraction=>{
    const state=create();
    const enemy=state.sides[1][0],attacker=state.sides[0][1];
    attacker.count=10;
    const current=attacker.count*attacker.attackVs[enemy.category]+enemy.original*enemy.hp*fraction;
    assert.ok(current<enemy.original*enemy.hp);
    enemy.count=Math.ceil(current/enemy.hp);
    enemy.wounds=enemy.count*enemy.hp-current;
    return {state,events:tactics.strike(state,attacker.unit,enemy.unit)};
  };
  assert.ok(thresholdStrike(.2).events.every(event=>event.kind!=="regeneration"));
  const {state,events}=thresholdStrike(.19);
  assert.equal(events.find(event=>event.kind==="regeneration"&&event.sourceSide===1).count,100);
  assert.deepEqual(JSON.parse(JSON.stringify(state)).healsUsed,[false,true]);
  assert.deepEqual(JSON.parse(JSON.stringify(battle)).healsUsed,[true,false]);

  const elite=armyFor(["AI General","Gene Warrior","Explorer Trooper","Missile Carrier"]);
  const regular=armyFor(["Demolition Bot","Pulse Sniper","Explorer Trooper","Missile Carrier"]);
  const mirror=tactics.createBattle({army:regular,unitUpgrades:upgradesFor(regular)},
    {unitUpgrades:upgradesFor(elite)},1,{draftArmy:elite});
  const [withGeneral,withoutGeneral]=mirror.sides.map(side=>side.find(group=>group.unit==="Explorer Trooper"));
  assert.equal(withGeneral.hp,withoutGeneral.hp);
  assert.equal(withGeneral.attackVs.infantry,withoutGeneral.attackVs.infantry * (1 + Math.min(50,elite["AI General"])/1000));
  assert.equal(tactics.publicBattle(1,mirror,1).eligible.some(choice=>choice.targets.includes("Demolition Bot")),true);
});

test("Fortress attacks use the PvP infantry damage value against both elite units",()=>{
  const {playerTypes,troopAttack}=require("../shared/combatEngine");
  const friendly=armyFor(chosen);
  const enemy=armyFor(["AI General","Gene Warrior","Mech Walker","Missile Carrier"]);
  for(const unit of ["AI General","Gene Warrior"]){
    const battle=tactics.createBattle({army:enemy,unitUpgrades:upgradesFor(enemy)},
      {unitUpgrades:upgradesFor(friendly)},1,{draftArmy:friendly});
    const attacker=battle.sides[0].find(group=>group.unit==="Explorer Trooper");
    const elite=battle.sides[1].find(group=>group.unit===unit);
    assert.equal(playerTypes[unit].category,"infantry");
    assert.equal(elite.category,playerTypes[unit].category);
    assert.notEqual(attacker.attackVs.infantry,attacker.attackVs.mobile);
    const expected=Math.round(attacker.count*troopAttack(attacker,playerTypes[unit]));
    const [hit]=tactics.strike(battle,attacker.unit,unit);
    assert.equal(hit.damage,Math.min(expected,Math.ceil(elite.original*elite.hp)));
  }
});

test("Selecting different groups and targets can change the result of the same seeded obstacle",()=>{
  const {createBattle,strike,publicBattle,autoStrike}=tactics;
  const obstacle=obstacles[11];
  const snapshots=[false,true].map(reverse=>{
    const battle=createBattle(obstacle,{},9);
    for(let turn=0;!battle.outcome&&turn<320;turn++){
      const eligible=publicBattle(1,battle,obstacle.number).eligible;
      const best=reverse?null:autoStrike(structuredClone(battle))[0];
      const choice=reverse?eligible.at(-1):eligible.find(entry=>entry.attacker===best.unit);
      const target=reverse?choice.targets.at(-1):best.target;
      const events=strike(battle,choice.attacker,target);
      assert.equal(events[0].unit,choice.attacker);
      assert.equal(events[0].target,target);
    }
    return battle.outcome;
  });
  assert.deepEqual(snapshots,["victory","defeat"]);
});

test("The Orange Empire AI uses the same selection and strike path for a fixed battle",()=>{
  const {createBattle,autoStrike,strike,regenerate,resultFor}=require("../shared/fortressTactics");
  const obstacle=obstacles[4];
  const automatic=createBattle(obstacle,{infantryAttack:25},91,{equipped:{BOOTS:{level:20},GLOVES:{level:1}}});
  const manual=structuredClone(automatic);
  for(let turn=0;!automatic.outcome&&turn<320;turn++){
    const events=autoStrike(automatic);
    assert.equal(events[0].sourceSide,0);
    const applied=events[0].kind==="regeneration"?regenerate(manual,events[0].unit):strike(manual,events[0].unit,events[0].target);
    assert.deepEqual(applied,events);
  }
  assert.ok(automatic.outcome);
  assert.deepEqual(resultFor(automatic),resultFor(manual));
});

test("All 35 garrisons deploy 1,700; absolute healing restores fallen and partial groups with HP and count caps",()=>{
  const {createBattle,regenerate,strike,publicBattle}=require("../shared/fortressTactics");
  assert.deepEqual(Object.keys(temporaryArmy),Object.values(categories).flat());
  for(const obstacle of obstacles)assert.deepEqual(obstacle.army,temporaryArmy);
  const equipped={BOOTS:{level:20},GLOVES:{level:8}};
  const obstacle={...obstacles[0],regenerationGear:{boots:10,gloves:8}};
  const battle=createBattle(obstacle,{desertion:6},9,{equipped});
  const opening=publicBattle(1,battle,1);
  for(const army of opening.sides)assert.deepEqual(army.map(group=>group.count),Array(17).fill(100));
  assert.deepEqual(opening.eligible.map(choice=>choice.attacker),Object.keys(temporaryArmy));
  assert.deepEqual(opening.eligible.find(choice=>choice.attacker==="Demolition Bot").targets,categories["Heavy Systems"]);
  const siege=createBattle(obstacle,{},9);
  assert.equal(strike(siege,"Demolition Bot","Gene Warrior"),null);
  assert.ok(strike(siege,"Demolition Bot","Missile Carrier")[0].damage>0);
  assert.deepEqual(battle.regeneration,[{boots:20,suppression:8,net:12},{boots:10,suppression:8,net:2}]);
  battle.phase="regeneration";
  const fallen=battle.sides[0].find(group=>group.unit==="Gene Warrior"), weak=battle.sides[1][2];
  fallen.count=0;
  weak.count=1;
  assert.equal(strike(battle,battle.sides[0][1].unit,weak.unit),null);
  const effects=regenerate(battle,fallen.unit).filter(event=>event.kind==="regeneration");
  assert.equal(effects[0].restoredHp,Math.floor(100*fallen.hp*.12));
  assert.equal(effects[0].revived,12);
  assert.equal(effects[1].unit,weak.unit);
  assert.ok(effects[1].restoredHp>0);
  battle.phase="regeneration";
  fallen.count=100;fallen.wounds=1.5;
  const capped=regenerate(battle,fallen.unit)[0];
  assert.equal(capped.restoredHp,1.5);
  assert.equal(capped.count,100);
  assert.equal(capped.revived,0);
  assert.equal(fallen.wounds,0);
  battle.phase="regeneration";battle.outcome="defeat";
  assert.equal(regenerate(battle,fallen.unit),null);
});

test("Opposing gloves can suppress healing on both sides; legacy battles keep their original rules and headcounts",()=>{
  const {createBattle,regenerate,publicBattle,autoStrike}=require("../shared/fortressTactics");
  const zero=createBattle({...obstacles[0],regenerationGear:{boots:4,gloves:14}}, {}, 11,
    {equipped:{BOOTS:{level:10},GLOVES:{level:9}}});
  assert.equal(zero.regeneration[0].net,0);
  assert.equal(zero.regeneration[1].net,0);
  while(!zero.outcome){
    assert.equal(publicBattle(1,zero,1).phase,"attack");
    assert.ok(autoStrike(zero).every(event=>event.kind!=="regeneration"));
  }
  const army=Object.fromEntries(Object.entries(temporaryArmy).map(([unit])=>[unit,12]));
  const old=createBattle({...obstacles[0],army}, {revive:10}, 11,{legacy:true});
  assert.equal(publicBattle(1,old,1).rulesVersion,1);
  assert.equal(old.sides[1].reduce((total,group)=>total+group.count,0),48);
  assert.equal(regenerate(old,old.sides[0][0].unit),null);
  assert.ok(autoStrike(old).every(event=>event.kind!=="regeneration"));
});
