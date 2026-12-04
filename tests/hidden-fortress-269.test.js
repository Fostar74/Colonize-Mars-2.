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
const { obstacles,temporaryArmy,periodAt,dayMs } = require("../src/shared/hiddenFortress");

const directory=mkdtempSync(join(tmpdir(),"fortress-269-"));
process.env.DATABASE_PATH=join(directory,"game.sqlite");
process.env.ORANGE_EMPIRE_ENABLED="true";
const Game=require("../database/database");
const monday=Date.UTC(2026,11,7,0,5);

function input(status) {
  return { requestId:randomUUID(),week:status.week,day:status.day,
    obstacle:status.nextObstacle.number,attempt:status.maxAttempts-status.attemptsRemaining+1 };
}

test("Fortress and Labyrinth gates, alternating rounds, zero real troop deductions, and weekly idempotency",()=>{
  const game=new Game();
  const sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const player=game.createUser("first@sample.test","Fortress Alpha","fixture").userId;
    const outsider=game.createUser("second@sample.test","Fortress Beta","fixture").userId;
    const third=game.createUser("third@sample.test","Fortress Gamma","fixture").userId;
    const setLevel=(id,level)=>sql.prepare(`INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,?)
      ON CONFLICT(user_id) DO UPDATE SET knight_level=excluded.knight_level`).run(id,level);
    assert.equal(game.labyrinthBattle(player,"start").error,"Labyrinth is locked.");
    assert.equal(game.fortressAttempt(player,input(game.fortressStatus(player,monday)),monday).error,"locked");
    setLevel(player,7);
    assert.equal(game.getLabyrinthStatus(player).unlocked,true);
    assert.equal(game.fortressStatus(player,monday).unlocked,false);
    setLevel(player,10);
    setLevel(third,10);
    const real=()=>({
      progress:sql.prepare("SELECT * FROM game_progress WHERE user_id=?").get(player),
      runtime:sql.prepare("SELECT * FROM game_runtime WHERE user_id=?").get(player),
      xp:sql.prepare("SELECT * FROM game_stats WHERE user_id=?").get(player),
    });
    game.initializeLogin(player,"Fortress Alpha");
    sql.prepare("UPDATE game_runtime SET upgrade_jobs=? WHERE user_id=?").run(JSON.stringify([
      {unit:"Explorer Trooper",stat:"attack",level:2,completionXp:20,endsAt:monday-1}
    ]),player);
    const before=real();
    const status=()=>game.fortressStatus(player,monday);
    const activeState=id=>JSON.parse(sql.prepare("SELECT battle FROM fortress_active WHERE user_id=?").get(id).battle).state;
    const tacticalAction=id=>{
      const event=tactics.autoStrike(activeState(id)).find(entry=>entry.sourceSide===0 && (entry.target || entry.kind==="regeneration"));
      return {unit:event.unit,target:event.target,action:event.kind==="regeneration"?"regenerate":"strike"};
    };
    const finish=(id,battle,at)=>{
      for(let index=0;index<320;index++){
        const move=game.fortressStrike(id,{id:battle.id,version:battle.version,...tacticalAction(id)},at);
        if(move.attempt)return move;
        assert.ok(move.battle,move.error);
        battle=move.battle;
      }
      assert.fail("Battle exceeded its turn limit");
    };
    const first=input(status());
    const started=game.fortressAttempt(player,first,monday);
    assert.equal(started.battle.version,0);
    assert.equal(started.battle.sides[0].reduce((total,group)=>total+group.count,0),1700);
    assert.equal(status().attemptsRemaining,4);
    assert.equal(status().cleared,0);
    assert.deepEqual(game.fortressAttempt(player,first,monday+5),started);
    assert.deepEqual(game.fortressAttempt(player,{...first,requestId:randomUUID()},monday),started);
    const {attacker,targets}=started.battle.eligible[0];
    const action={id:started.battle.id,version:0,unit:attacker,target:targets.at(-1)};
    assert.equal(game.fortressStrike(outsider,action,monday).error,"stale");
    assert.equal(game.fortressStrike(player,{...action,target:"Wrong unit"},monday).error,"target");
    const exchange=game.fortressStrike(player,action,monday);
    assert.equal(exchange.events[0].sourceSide,0);
    assert.equal(exchange.events[0].target,action.target);
    assert.equal(exchange.events[1].sourceSide,1);
    assert.equal(game.fortressStrike(player,action,monday).error,"stale");
    assert.deepEqual(status().activeBattle,exchange.battle);
    const reopened=spawnSync(process.execPath,["-e",`const g=new(require("./database/database"))();
      const active=g.fortressStatus(${player},${monday}).activeBattle;
      if(active?.version!==1)process.exitCode=1;
      g.close();`],{encoding:"utf8"});
    assert.equal(reopened.status,0,reopened.stderr);
    const outcome=finish(player,exchange.battle,monday);
    assert.equal(outcome.attempt.result.victory,true);
    assert.deepEqual(outcome.attempt.army,temporaryArmy);
    assert.equal(outcome.attempt.snapshot.bonuses.unitUpgrades["Explorer Trooper"].attack,2);
    assert.deepEqual(game.fortressStrike(player,action,monday).attempt,outcome.attempt);
    assert.equal(status().cleared,1);
    assert.equal(status().activeBattle,null);
    for(let i=0;i<4;i++){
      const attempt=game.fortressAttempt(player,input(status()),monday+i+10);
      finish(player,attempt.battle,monday+i+10);
    }
    assert.equal(status().attemptsRemaining,0);
    assert.equal(game.fortressAttempt(player,input(status()),monday+20).error,"limit");
    assert.deepEqual(real(),before);
    const reportId=status().recentReports.at(-1).id;
    assert.deepEqual(game.fortressReport(player,reportId),outcome.attempt);
    assert.equal(game.fortressReport(outsider,reportId),null);
    const tomorrow=game.fortressStatus(player,monday+dayMs);
    assert.equal(tomorrow.attemptsRemaining,5);
    assert.equal(tomorrow.cleared,status().cleared);
    assert.equal(obstacles.length,35);
    assert.deepEqual(obstacles.filter(obs=>obs.boss).map(obs=>obs.number),[5,10,15,20,25,30,35]);

    game.advanceOrangeEmpire(monday);
    const npcRows=sql.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all();
    assert.equal(npcRows.length,10);
    for(const row of npcRows){
      const state=JSON.parse(row.state);
      state.knight.level=10;
      state.upgrades["Explorer Trooper"]={attack:7,defense:4};
      state.protocols["Infantry Command"]=2;
      sql.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state),row.id);
    }
    const npcSnapshot=sql.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all();
    game.tickFortress(monday);
    game.tickFortress(periodAt(monday).nextDay-1);
    game.tickFortress(periodAt(monday).nextDay-1);
    const attempts=sql.prepare("SELECT commander_id,report FROM fortress_attempts WHERE commander_id IS NOT NULL").all();
    assert.equal(attempts.length,50);
    for(const row of attempts){
      const {snapshot,army,result}=JSON.parse(row.report);
      assert.deepEqual(army,temporaryArmy);
      assert.deepEqual(Object.keys(result.defenderSurvivors),Object.keys(temporaryArmy));
      assert.equal(snapshot.knightLevel,10);
      const gear=require("../src/shared/cyberKnightEquipment").equipmentCombatBonuses(snapshot.equipped);
      assert.equal(snapshot.bonuses.infantryAttack,25+(gear.protocolBoosts["Infantry Command"]?.value||0));
      assert.deepEqual(snapshot.bonuses.unitUpgrades["Explorer Trooper"],{attack:7,defense:4});
    }
    assert.deepEqual(sql.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all(),npcSnapshot);
    assert.equal(status().leaderboard.filter(row=>row.commanderId).length,10);

    const period=periodAt(monday);
    sql.prepare(`INSERT INTO fortress_attempts(entrant,player_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
      VALUES (?,?,?,?,?,?,34,1,1,'{}')`).run("player-"+third,third,randomUUID(),period.week,period.day,monday);
    const late=game.fortressStatus(third,monday+500);
    const remaining=game.fortressAttempt(third,input(late),monday+500);
    const loss=finish(third,remaining.battle,monday+500);
    assert.equal(loss.attempt.result.victory,false);
    assert.equal(game.fortressStatus(third,monday+500).cleared,34);
    assert.equal(game.fortressStatus(third,monday+500).attemptsRemaining,3);

    const resetAt=period.nextWeek;
    const overnight=game.fortressAttempt(third,input(game.fortressStatus(third,resetAt-1)),resetAt-1);
    assert.ok(overnight.battle);
    const wallet=()=>sql.prepare("SELECT user_id,balance,total_earned FROM player_green_crystals ORDER BY user_id").all();
    const beforeWallet=wallet();
    const final=status().leaderboard;
    const playerRank=final.find(row=>row.isYou).rank;
    const expected=([150,130,120][playerRank-1]||50);
    game.tickFortress(resetAt);
    const afterWallet=wallet();
    assert.equal(game.fortressReport(third,overnight.battle.id).result.expired,true);
    assert.equal(afterWallet.find(row=>row.user_id===third).balance,150);
    assert.equal(afterWallet.find(row=>row.user_id===player).balance-(beforeWallet.find(row=>row.user_id===player)?.balance||0),expected);
    assert.equal(afterWallet.some(row=>row.user_id===outsider),false);
    assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM fortress_rewards WHERE amount=0").get().count,10);
    const restart=spawnSync(process.execPath,["-e",`const g=new (require("./database/database"))();
      g.tickFortress(${resetAt+20000});
      const replay=g.fortressAttempt(${player},${JSON.stringify(first)},${resetAt+20000});
      if(replay.attempt?.at!==${monday})process.exitCode=1;
      g.close();`],{encoding:"utf8"});
    assert.equal(restart.status,0,restart.stderr);
    assert.deepEqual(wallet(),afterWallet);
    const reset=game.fortressStatus(player,resetAt);
    assert.equal(reset.cleared,0);
    assert.equal(reset.attemptsRemaining,5);
    assert.deepEqual(game.fortressReport(player,reportId),outcome.attempt);

    const boots={id:"fixture-boots",slot:"BOOTS",level:10,stars:1,effects:[{kind:"protocolBoost",target:"Combat Recovery"}]};
    game.saveUserEquipment(player,{BOOTS:boots},[boots],{});
    const now=resetAt+25000;
    let healing=game.fortressAttempt(player,input(game.fortressStatus(player,now)),now).battle;
    assert.equal(healing.rulesVersion,2);
    while(healing.phase!=="regeneration"){
      healing=game.fortressStrike(player,{id:healing.id,version:healing.version,...tacticalAction(player)},now).battle;
      assert.equal(healing.outcome,null);
    }
    assert.equal(healing.regeneration[0].net,10);
    assert.equal(healing.regeneration[1].net,2);
    const phaseRestart=spawnSync(process.execPath,["-e",`const g=new(require("./database/database"))();
      const battle=g.fortressStatus(${player},${now}).activeBattle;
      if(battle?.phase!=="regeneration"||battle.version!==${healing.version}||
        g.fortressStatus(${player},${now}).attemptsRemaining!==4)process.exitCode=1;
      g.close();`],{encoding:"utf8"});
    assert.equal(phaseRestart.status,0,phaseRestart.stderr);
    const selection={action:"regenerate",id:healing.id,version:healing.version,unit:healing.regenerationTargets[0]};
    assert.equal(game.fortressStrike(player,{...selection,unit:"Invalid"},now).error,"target");
    const healed=game.fortressStrike(player,selection,now);
    assert.ok(healed.events.some(e=>e.kind==="regeneration"&&e.sourceSide===0&&e.restoredHp>0));
    assert.ok(healed.events.some(e=>e.kind==="regeneration"&&e.sourceSide===1&&e.restoredHp>0));
    assert.equal(game.fortressStrike(player,selection,now).error,"stale");
    assert.equal(game.fortressStatus(player,now).attemptsRemaining,4);

    setLevel(outsider,10);
    const oldRoster=Object.fromEntries(categories.Ground.map(unit=>[unit,100]));
    const oldObstacle={...obstacles[0],army:oldRoster};
    const oldState=tactics.createBattle(oldObstacle,{},1);
    oldState.sides[1].forEach((group,index)=>{group.count=index===0?1:0;});
    const oldPeriod=periodAt(now);
    const attemptId=Number(sql.prepare(`INSERT INTO fortress_attempts(entrant,player_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
      VALUES (?,?,?,?,?,?,1,0,0,'{}')`).run("player-"+outsider,outsider,randomUUID(),oldPeriod.week,oldPeriod.day,now).lastInsertRowid);
    sql.prepare("INSERT INTO fortress_active(user_id,attempt_id,battle) VALUES (?,?,?)").run(outsider,attemptId,JSON.stringify({
      state:oldState,snapshot:{bonuses:{unitUpgrades:{}}},obstacle:1,startedAt:now
    }));
    const resumed=game.fortressStatus(outsider,now).activeBattle;
    assert.deepEqual(resumed.sides.map(side=>side.map(group=>group.unit)),[categories.Ground,categories.Ground]);
    const oldResult=finish(outsider,resumed,now).attempt;
    assert.deepEqual(oldResult.army,oldRoster);
    assert.equal(oldResult.strength,1000000);
    assert.deepEqual(game.fortressReport(outsider,attemptId),oldResult);
  }finally{sql.close();game.close();rmSync(directory,{recursive:true,force:true});}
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
