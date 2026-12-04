const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { mkdtempSync,rmSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const {spawnSync}=require("node:child_process");
const SQLite = require("better-sqlite3");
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
    const finish=(id,battle,at)=>{
      for(let index=0;index<320;index++){
        const {attacker,targets}=battle.eligible[0];
        const move=game.fortressStrike(id,{id:battle.id,version:battle.version,unit:attacker,target:targets[0]},at);
        if(move.attempt)return move;
        assert.ok(move.battle,move.error);
        battle=move.battle;
      }
      assert.fail("Battle exceeded its turn limit");
    };
    const first=input(status());
    const started=game.fortressAttempt(player,first,monday);
    assert.equal(started.battle.version,0);
    assert.equal(started.battle.sides[0].reduce((total,group)=>total+group.count,0),400);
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
      const snapshot=JSON.parse(row.report).snapshot;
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
  }finally{sql.close();rmSync(directory,{recursive:true,force:true});}
});

test("Selecting different groups and targets can change the result of the same seeded obstacle",()=>{
  const {createBattle,strike,publicBattle}=require("../shared/fortressTactics");
  const obstacle=obstacles[11];
  const snapshots=[false,true].map(reverse=>{
    const battle=createBattle(obstacle,{},9);
    for(let turn=0;!battle.outcome&&turn<320;turn++){
      const eligible=publicBattle(1,battle,obstacle.number).eligible;
      const choice=reverse?eligible.at(-1):eligible[0];
      const target=reverse?choice.targets.at(-1):choice.targets[0];
      const events=strike(battle,choice.attacker,target);
      assert.equal(events[0].unit,choice.attacker);
      assert.equal(events[0].target,target);
    }
    return battle.outcome;
  });
  assert.deepEqual(snapshots,["victory","defeat"]);
});

test("The Orange Empire AI uses the same selection and strike path for a fixed battle",()=>{
  const {createBattle,autoStrike,strike,resultFor}=require("../shared/fortressTactics");
  const obstacle=obstacles[4];
  const automatic=createBattle(obstacle,{infantryAttack:25,revive:10},91);
  const manual=structuredClone(automatic);
  for(let turn=0;!automatic.outcome&&turn<320;turn++){
    const events=autoStrike(automatic);
    assert.equal(events[0].sourceSide,0);
    assert.deepEqual(strike(manual,events[0].unit,events[0].target),events);
  }
  assert.ok(automatic.outcome);
  assert.deepEqual(resultFor(automatic),resultFor(manual));
});
