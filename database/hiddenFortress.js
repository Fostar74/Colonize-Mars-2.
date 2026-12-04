const { createHash } = require("node:crypto");
const tactics = require("../shared/fortressTactics");
const { unitCombatStats } = require("../src/shared/unitProfiles");
const { temporaryArmy, obstacles, requiredLevel, maxAttempts, rewardForRank, periodAt, dayMs } = require("../src/shared/hiddenFortress");

const ranking = `WITH results AS (
  SELECT entrant, player_id, commander_id, MAX(obstacle * victory) AS cleared,
    COALESCE(MAX(CASE WHEN victory=1 THEN obstacle*1000001 + strength END) % 1000001,0) AS strength,
    MAX(CASE WHEN victory=1 THEN fought_at END) AS cleared_at
  FROM fortress_attempts WHERE week=? GROUP BY entrant
)
SELECT results.*, users.username FROM results LEFT JOIN users ON users.id=results.player_id
ORDER BY cleared DESC, strength DESC, cleared_at ASC, entrant COLLATE BINARY ASC`;

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS fortress_attempts (
      id INTEGER PRIMARY KEY,
      entrant TEXT NOT NULL,
      player_id INTEGER REFERENCES users(id),
      commander_id INTEGER REFERENCES orange_empire_commanders(id),
      request_id TEXT NOT NULL,
      week INTEGER NOT NULL,
      day INTEGER NOT NULL,
      fought_at INTEGER NOT NULL,
      obstacle INTEGER NOT NULL,
      victory INTEGER NOT NULL,
      strength INTEGER NOT NULL,
      report TEXT NOT NULL,
      UNIQUE(entrant,request_id),
      CHECK ((player_id IS NULL) <> (commander_id IS NULL))
    );
    CREATE INDEX IF NOT EXISTS fortress_by_week ON fortress_attempts(week,entrant);
    CREATE INDEX IF NOT EXISTS fortress_by_day ON fortress_attempts(entrant,day);
    CREATE TABLE IF NOT EXISTS fortress_active (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      attempt_id INTEGER NOT NULL UNIQUE REFERENCES fortress_attempts(id),
      battle TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fortress_settled_weeks (week INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS fortress_rewards (
      week INTEGER NOT NULL,
      entrant TEXT NOT NULL,
      rank INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      PRIMARY KEY(week,entrant)
    );
  `);
}

const human = userId => ({ key: "player-" + userId, userId, commanderId: null });
const commander = commanderId => ({ key: "orange-" + commanderId, userId: null, commanderId });
const latest = (db, entrant, week) => db.prepare(
  "SELECT COALESCE(MAX(obstacle * victory),0) AS cleared FROM fortress_attempts WHERE week=? AND entrant=?"
).get(week, entrant).cleared;
const used = (db, entrant, day) => db.prepare(
  "SELECT COUNT(*) AS count FROM fortress_attempts WHERE entrant=? AND day=?"
).get(entrant, day).count;

function strengthFraction(army, upgrades, deployed) {
  let initial = 0, remaining = 0;
  for (const [unit, count] of Object.entries(deployed)) {
    const stats = unitCombatStats(unit, upgrades?.[unit]);
    const weight = stats.health * (stats.attack.infantry || stats.wallAttack);
    initial += count * weight;
    remaining += (army[unit] || 0) * weight;
  }
  return initial ? Math.round(remaining * 1000000 / initial) : 0;
}

function settle(db, currentWeek, now) {
  const expired = db.prepare(`SELECT active.* FROM fortress_active active
    JOIN fortress_attempts attempt ON attempt.id=active.attempt_id WHERE attempt.week<?`).all(currentWeek);
  for(const row of expired){
    const battle=JSON.parse(row.battle);
    battle.state.outcome="expired";
    finish(db,row.attempt_id,battle,now);
  }
  const weeks = db.prepare(`SELECT DISTINCT week FROM fortress_attempts
    WHERE week<? AND week NOT IN (SELECT week FROM fortress_settled_weeks) ORDER BY week`).all(currentWeek);
  for (const { week } of weeks) {
    const rows = db.prepare(ranking).all(week);
    rows.forEach((row,index) => {
      const rank = index + 1;
      const amount = row.player_id == null ? 0 : rewardForRank(rank);
      db.prepare("INSERT INTO fortress_rewards(week,entrant,rank,amount) VALUES (?,?,?,?)")
        .run(week,row.entrant,rank,amount);
      if (amount) db.prepare(`INSERT INTO player_green_crystals(user_id,balance,total_earned) VALUES (?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance,total_earned=total_earned+excluded.total_earned`)
        .run(row.player_id,amount,amount);
    });
    db.prepare("INSERT INTO fortress_settled_weeks(week) VALUES (?)").run(week);
  }
}

const weekIsSettled = (db,week) => Boolean(db.prepare("SELECT 1 FROM fortress_settled_weeks WHERE week=?").get(week));
const activeRow = (db,userId) => db.prepare("SELECT * FROM fortress_active WHERE user_id=?").get(userId);
const view = (id,battle) => tactics.publicBattle(id,battle.state,battle.obstacle.number);

function finish(db,id,battle,now) {
  const result=tactics.resultFor(battle.state);
  const army=Object.fromEntries(battle.state.sides[0].map(group=>[group.unit,group.original]));
  const strength=result.victory?strengthFraction(result.activeSurvivors,battle.snapshot.bonuses.unitUpgrades,army):0;
  const report={at:now,startedAt:battle.startedAt,obstacle:battle.obstacle,army,snapshot:battle.snapshot,result,strength};
  db.prepare("UPDATE fortress_attempts SET victory=?,strength=?,fought_at=?,report=? WHERE id=?")
    .run(Number(result.victory),strength,now,JSON.stringify(report),id);
  db.prepare("DELETE FROM fortress_active WHERE attempt_id=?").run(id);
  return report;
}

function reserve(db,entrant,requestId,period,now,snapshot,expected) {
  const usedToday=used(db,entrant.key,period.day);
  const cleared=latest(db,entrant.key,period.week);
  const obstacle=obstacles[cleared];
  if(snapshot.knightLevel<requiredLevel)return {error:"locked"};
  if(expected && (expected.week!==period.week || expected.day!==period.day ||
      expected.obstacle!==cleared+1 || expected.attempt!==usedToday+1))return {error:"stale"};
  if(!obstacle)return {error:"complete"};
  if(usedToday>=maxAttempts)return {error:"limit"};
  const seed=createHash("sha256").update(`fortress:${entrant.key}:${period.day}:${usedToday+1}`).digest().readUInt32LE();
  const state=tactics.createBattle(obstacle,snapshot.bonuses,seed,{equipped:snapshot.equipped});
  const {lastInsertRowid}=db.prepare(`INSERT INTO fortress_attempts
    (entrant,player_id,commander_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
    VALUES (?,?,?,?,?,?,?,?,0,0,'{}')`).run(entrant.key,entrant.userId,entrant.commanderId,requestId,
      period.week,period.day,now,obstacle.number);
  return {id:Number(lastInsertRowid),battle:{state,snapshot,obstacle,startedAt:now}};
}

function humanAttempt(db,game,userId,input,now) {
  if(typeof input.requestId!=="string" || !/^[0-9a-f-]{36}$/i.test(input.requestId))return {error:"invalid"};
  return db.transaction(()=>{
    const period=periodAt(now);
    settle(db,period.week,now);
    const entrant=human(userId);
    const active=activeRow(db,userId);
    const previous=db.prepare("SELECT id,report FROM fortress_attempts WHERE entrant=? AND request_id=?")
      .get(entrant.key,input.requestId);
    if(previous && active?.attempt_id!==previous.id)return {attempt:JSON.parse(previous.report)};
    if(weekIsSettled(db,period.week))return {error:"stale"};
    if(active)return {battle:view(active.attempt_id,JSON.parse(active.battle))};
    const reserved=reserve(db,entrant,input.requestId,period,now,game.fortressHumanSnapshot(userId,now),input);
    if(reserved.error)return reserved;
    const {id,battle}=reserved;
    if(battle.state.outcome)return {attempt:finish(db,id,battle,now)};
    db.prepare("INSERT INTO fortress_active(user_id,attempt_id,battle) VALUES (?,?,?)")
      .run(userId,id,JSON.stringify(battle));
    return {battle:view(id,battle)};
  }).immediate();
}

function humanStrike(db,userId,input,now) {
  const regeneration=input.action==="regenerate";
  if(!Number.isSafeInteger(input.id)||!Number.isSafeInteger(input.version)||typeof input.unit!=="string"||
    (!regeneration&&typeof input.target!=="string")||(input.action!=null&&!["strike","regenerate"].includes(input.action)))
    return {error:"invalid"};
  return db.transaction(()=>{
    settle(db,periodAt(now).week,now);
    const row=activeRow(db,userId);
    if(row?.attempt_id!==input.id){
      const saved=report(db,userId,input.id);
      return saved?{attempt:saved,events:[]}:{error:"stale"};
    }
    const battle=JSON.parse(row.battle);
    if(battle.state.version!==input.version)return {error:"stale"};
    const events=regeneration?tactics.regenerate(battle.state,input.unit):tactics.strike(battle.state,input.unit,input.target);
    if(!events)return {error:"target"};
    const result={battle:view(row.attempt_id,battle),events};
    if(battle.state.outcome)return {...result,attempt:finish(db,row.attempt_id,battle,now)};
    db.prepare("UPDATE fortress_active SET battle=? WHERE attempt_id=?").run(JSON.stringify(battle),row.attempt_id);
    return result;
  }).immediate();
}

function tick(db, game, now) {
  const period = periodAt(now);
  const participation = db.transaction(() => {
    settle(db, period.week, now);
    if(weekIsSettled(db,period.week))return [];
    const firstAfterGrant = new Map();
    const seenAfterGrant = db.prepare("SELECT 1 FROM fortress_attempts WHERE entrant=? AND fought_at>=? AND report<>'{}' LIMIT 1");
    const slots = Math.min(maxAttempts, 1 + Math.floor((now-period.day)/(dayMs/maxAttempts)));
    for (const row of db.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all()) {
      const entrant = commander(row.id);
      const spent = used(db,entrant.key,period.day);
      if (spent >= slots) continue;
      const state = JSON.parse(row.state);
      const snapshot = game.fortressNpcSnapshot(state);
      if (snapshot.knightLevel < requiredLevel) continue;
      for (let slot=spent;slot<slots;slot++) {
        const reserved=reserve(db,entrant,period.day+":"+slot,period,now,snapshot);
        if(reserved.error)break;
        const {id,battle}=reserved;
        const grant = state.knight?.levelGrant278;
        if (slot === spent && grant && !seenAfterGrant.get(entrant.key, grant.appliedAt)) {
          firstAfterGrant.set(row.id, { knightLevel: snapshot.knightLevel, attempts: 0 });
        }
        if (firstAfterGrant.has(row.id)) firstAfterGrant.get(row.id).attempts++;
        while(!battle.state.outcome)tactics.autoStrike(battle.state);
        finish(db,id,battle,now);
      }
    }
    if (!firstAfterGrant.size) return [];
    return db.prepare(ranking).all(period.week).flatMap((row, index) => {
      const result = firstAfterGrant.get(row.commander_id);
      return result ? [{ commanderId: row.commander_id, rank: index + 1, cleared: row.cleared, ...result }] : [];
    });
  }).immediate();
  if (participation.length) console.info("Hidden Fortress Orange Empire participation #278", JSON.stringify(participation));
}

function summary(db, game, userId, now) {
  const period = periodAt(now);
  const knightLevel = game.knightLevelForReport(userId);
  return {
    ...period, serverTime: now, knightLevel, requiredLevel, unlocked: knightLevel >= requiredLevel,
    maxAttempts, attemptsRemaining: maxAttempts - used(db, human(userId).key, period.day),
  };
}

function status(db, game, userId, now) {
  const entrant = human(userId);
  const current = summary(db, game, userId, now);
  const cleared = latest(db, entrant.key, current.week);
  const row=activeRow(db,userId);
  const active=row && db.prepare("SELECT week FROM fortress_attempts WHERE id=?").get(row.attempt_id)?.week===current.week
    ? view(row.attempt_id,JSON.parse(row.battle)) : null;
  const priorReward = db.prepare("SELECT rank,amount FROM fortress_rewards WHERE entrant=? ORDER BY week DESC LIMIT 1").get(entrant.key);
  return {
    ...current, activeBattle:active, cleared, totalObstacles: obstacles.length,
    nextObstacle: obstacles[cleared] || null, temporaryArmy, priorReward,
    recentReports: db.prepare(`SELECT id,obstacle,victory,fought_at AS at FROM fortress_attempts
      WHERE entrant=? AND report<>'{}' ORDER BY id DESC LIMIT 35`).all(entrant.key),
    leaderboard: db.prepare(ranking).all(current.week)
      .map((row,index) => ({
        rank:index+1, name:row.username, commanderId:row.commander_id,
        cleared:row.cleared, strength:row.strength, isYou:row.entrant===entrant.key,
      })),
  };
}

function report(db,userId,id) {
  const saved=db.prepare("SELECT report FROM fortress_attempts WHERE id=? AND entrant=? AND report<>'{}'").get(id,human(userId).key);
  return saved ? JSON.parse(saved.report) : null;
}

module.exports = { migrate, summary, status, humanAttempt, humanStrike, report, tick };
