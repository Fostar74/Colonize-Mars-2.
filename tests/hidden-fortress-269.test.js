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
    const first=input(status());
    const outcome=game.fortressAttempt(player,first,monday);
    assert.equal(outcome.attempt.result.victory,true);
    assert.deepEqual(outcome.attempt.army,temporaryArmy);
    assert.equal(outcome.attempt.snapshot.bonuses.unitUpgrades["Explorer Trooper"].attack,2);
    assert.equal(Object.values(outcome.attempt.army).reduce((a,b)=>a+b,0),400);
    for(const round of outcome.attempt.result.report){
      const sources=round.events.filter(event=>event.target).map(event=>event.sourceSide);
      assert.deepEqual(sources,sources.slice().sort());
    }
    assert.equal(status().cleared,1);
    assert.equal(status().attemptsRemaining,4);
    assert.deepEqual(game.fortressAttempt(player,first,monday+5),outcome);
    assert.equal(game.fortressAttempt(player,{...first,requestId:randomUUID()},monday).error,"stale");
    for(let i=0;i<4;i++)game.fortressAttempt(player,input(status()),monday+i+10);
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
    const loss=game.fortressAttempt(third,input(late),monday+500);
    assert.equal(loss.attempt.result.victory,false);
    assert.equal(game.fortressStatus(third,monday+500).cleared,34);
    assert.equal(game.fortressStatus(third,monday+500).attemptsRemaining,3);

    const resetAt=period.nextWeek;
    const wallet=()=>sql.prepare("SELECT user_id,balance,total_earned FROM player_green_crystals ORDER BY user_id").all();
    const beforeWallet=wallet();
    const final=status().leaderboard;
    const playerRank=final.find(row=>row.isYou).rank;
    const expected=([150,130,120][playerRank-1]||50);
    game.tickFortress(resetAt);
    const afterWallet=wallet();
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
