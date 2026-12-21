const { createHash, randomInt, randomUUID } = require("node:crypto");
const tactics = require("../shared/fortressTactics");
const {migrateCredits,dailyCredits}=require("./fortressAttemptCredits");
const { unitCombatStats, legacyCombatProfileVersion } = require("../src/shared/unitProfiles");
const { temporaryArmy, draftGroupFor, obstacles, requiredLevel, maxAttempts, rewardForRank, periodAt, dayMs, weekMs } = require("../src/shared/hiddenFortress");

const ranking = `WITH progression AS (
  SELECT entrant,player_id,commander_id,obstacle,victory,strength,fought_at
  FROM fortress_attempts WHERE week=@week
  UNION ALL
  SELECT 'player-'||user_id,user_id,NULL,through_obstacle,1,0,created_at
  FROM fortress_progress_credits WHERE week=@week AND victories>0
), results AS (
  SELECT entrant, player_id, commander_id, MAX(obstacle * victory) AS cleared,
    COALESCE(MAX(CASE WHEN victory=1 THEN obstacle*1000001 + strength END) % 1000001,0) AS strength,
    MAX(CASE WHEN victory=1 THEN fought_at END) AS cleared_at
  FROM progression GROUP BY entrant
)
SELECT results.*, users.username FROM results LEFT JOIN users ON users.id=results.player_id
ORDER BY cleared DESC, strength DESC, cleared_at ASC, entrant COLLATE BINARY ASC`;

function migrate(db) {
  migrateCredits(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS fortress_catchup (
      user_id INTEGER NOT NULL REFERENCES users(id), week INTEGER NOT NULL,
      bought INTEGER NOT NULL DEFAULT 0, activated INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(user_id,week)
    );
    CREATE TABLE IF NOT EXISTS fortress_catchup_used (attempt_id INTEGER PRIMARY KEY REFERENCES fortress_attempts(id));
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
    CREATE TABLE IF NOT EXISTS fortress_draft_offers (entrant TEXT PRIMARY KEY, day INTEGER NOT NULL, attempt INTEGER NOT NULL, offers TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS fortress_settled_weeks (week INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS fortress_rewards (
      week INTEGER NOT NULL,
      entrant TEXT NOT NULL,
      rank INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      PRIMARY KEY(week,entrant)
    );
    CREATE TABLE IF NOT EXISTS fortress_reward_reports (
      week INTEGER NOT NULL,
      entrant TEXT NOT NULL,
      PRIMARY KEY(week,entrant)
    );
  `);
  db.transaction(()=>{
    // Legacy settlement wrote the wallet and award atomically. Recover the receipt only.
    const awards=db.prepare("SELECT r.*,u.id AS userId FROM fortress_rewards r JOIN fortress_settled_weeks s USING (week) JOIN users u ON r.entrant='player-'||u.id WHERE r.week=? AND r.amount>0").all(Date.UTC(2026,10,30));
    for(const award of awards) recordRewardReport(db,award,Date.now());
  }).immediate();
}

const human = userId => ({ key: "player-" + userId, userId, commanderId: null });
const commander = commanderId => ({ key: "orange-" + commanderId, userId: null, commanderId });
const latest = (db, entrant, week) => db.prepare(`
  SELECT COALESCE(MAX(cleared),0) AS cleared FROM (
    SELECT MAX(obstacle * victory) AS cleared FROM fortress_attempts WHERE week=@week AND entrant=@entrant
    UNION ALL
    SELECT MAX(through_obstacle) FROM fortress_progress_credits WHERE week=@week
      AND 'player-'||user_id=@entrant AND victories>0
  )`).get({week,entrant}).cleared;
const used = (db, entrant, day) => db.prepare(
  "SELECT COUNT(*) AS count FROM fortress_attempts WHERE entrant=? AND day=?"
).get(entrant, day).count;

function catchup(db,userId,now){
  const {week,day}=periodAt(now),entrant=human(userId).key;
  const row=db.prepare("SELECT bought,activated FROM fortress_catchup WHERE user_id=? AND week=?").get(userId,week);
  const bought=row?.bought||0,activated=row?.activated||0;
  const recovered=db.prepare(`SELECT day,COUNT(*) AS count FROM fortress_attempts JOIN fortress_catchup_used
    ON fortress_attempts.id=attempt_id WHERE entrant=? AND week=? GROUP BY day`).all(entrant,week);
  const redeemed=Object.fromEntries(recovered.map(row=>[row.day,row.count]));
  let missed=0;
  for(let prior=week;prior<day;prior+=dayMs){
    const compensation=db.prepare(`SELECT victories FROM fortress_progress_credits WHERE user_id=? AND day=?`).get(userId,prior)?.victories||0;
    const regular=used(db,entrant,prior)-(redeemed[prior]||0);
    missed+=Math.max(0,maxAttempts-Math.max(0,regular-dailyCredits(db,userId,prior))-compensation);
  }
  return {week,buyable:Math.max(0,missed-bought),inventory:bought-activated,eligible:Math.max(0,Math.min(missed,bought)-activated),
    available:Math.max(0,Math.min(missed,activated)-recovered.reduce((sum,row)=>sum+row.count,0)),
    usedToday:redeemed[day]||0};
}

function addCatchup(db,userId,now,activate=false,amount=1){
  const state=catchup(db,userId,now);
  if(activate){
    if(amount>state.eligible)return false;
    db.prepare("UPDATE fortress_catchup SET activated=activated+? WHERE user_id=? AND week=?").run(amount,userId,state.week);
  }else{
    if(!state.buyable)return false;
    db.prepare(`INSERT INTO fortress_catchup(user_id,week,bought) VALUES (?,?,1)
      ON CONFLICT(user_id,week) DO UPDATE SET bought=bought+1`).run(userId,state.week);
  }
  return true;
}

function strengthFraction(army, upgrades, deployed, profileVersion) {
  let initial = 0, remaining = 0;
  for (const [unit, count] of Object.entries(deployed)) {
    const stats = unitCombatStats(unit, upgrades?.[unit], profileVersion);
    const weight = stats.health * (stats.attack.infantry || stats.wallAttack);
    initial += count * weight;
    remaining += (army[unit] || 0) * weight;
  }
  return initial ? Math.round(remaining * 1000000 / initial) : 0;
}

function recordRewardReport(db,{week,entrant,userId,rank,amount},now) {
  if(!db.prepare("INSERT OR IGNORE INTO fortress_reward_reports(week,entrant) VALUES (?,?)").run(week,entrant).changes)return;
  const start=new Date(week).toISOString().slice(0,10);
  const end=new Date(week+weekMs).toISOString().slice(0,10);
  const body=["Hidden Fortress · Weekly reward / Скрита крепост · Седмична награда",
    start+" — "+end+" (UTC)",
    "Rank / Място #"+rank+" · "+amount+" green crystals / зелени кристала"].join("\n");
  db.prepare("INSERT INTO player_messages(sender_id,recipient_id,body,sent_at,message_type) VALUES (?,?,?,?,'system')")
    .run(userId,userId,body,now);
  db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?,'game_message','',?)")
    .run(userId,now);
}

function settle(db, currentWeek, now) {
  const expired = db.prepare(`SELECT active.* FROM fortress_active active
    JOIN fortress_attempts attempt ON attempt.id=active.attempt_id WHERE attempt.week<?`).all(currentWeek);
  for(const row of expired){
    const battle=JSON.parse(row.battle);
    battle.state.outcome="expired";
    finish(db,row.attempt_id,battle,now);
  }
  const weeks = db.prepare(`SELECT week FROM (SELECT week FROM fortress_attempts UNION SELECT week FROM fortress_progress_credits WHERE victories>0)
    WHERE week<? AND week NOT IN (SELECT week FROM fortress_settled_weeks) ORDER BY week`).all(currentWeek);
  for (const { week } of weeks) {
    const rows = db.prepare(ranking).all({week});
    rows.forEach((row,index) => {
      const rank = index + 1;
      const amount=row.player_id!=null?rewardForRank(rank):0;
      db.prepare("INSERT INTO fortress_rewards(week,entrant,rank,amount) VALUES (?,?,?,?)")
        .run(week,row.entrant,rank,amount);
      if(amount){
        db.prepare(`INSERT INTO player_green_crystals(user_id,balance,total_earned) VALUES (?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance,total_earned=total_earned+excluded.total_earned`)
          .run(row.player_id,amount,amount);
        recordRewardReport(db,{week,entrant:row.entrant,userId:row.player_id,rank,amount},now);
      }
    });
    db.prepare("INSERT INTO fortress_settled_weeks(week) VALUES (?)").run(week);
  }
}

const weekIsSettled = (db,week) => Boolean(db.prepare("SELECT 1 FROM fortress_settled_weeks WHERE week=?").get(week));
const activeRow = (db,userId) => db.prepare("SELECT * FROM fortress_active WHERE user_id=?").get(userId);
const view = (id,battle) => ({...tactics.publicBattle(id,battle.state,battle.obstacle.number),opponentId:battle.obstacle.opponentId});

function finish(db,id,battle,now) {
  const result=tactics.resultFor(battle.state);
  const army=Object.fromEntries(battle.state.sides[0].map(group=>[group.unit,group.original]));
  const strength=result.victory?strengthFraction(result.activeSurvivors,battle.snapshot.bonuses.unitUpgrades,army,battle.state.combatProfileVersion??legacyCombatProfileVersion):0;
  const report={at:now,startedAt:battle.startedAt,obstacle:battle.obstacle,army,snapshot:battle.snapshot,result,strength};
  db.prepare("UPDATE fortress_attempts SET victory=?,strength=?,fought_at=?,report=? WHERE id=?")
    .run(Number(result.victory),strength,now,JSON.stringify(report),id);
  db.prepare("DELETE FROM fortress_active WHERE attempt_id=?").run(id);
  return report;
}

const troopTypes=Object.keys(temporaryArmy).filter(unit=>draftGroupFor(unit)?.count>0);
const isRoster=units=>Array.isArray(units)&&units.length===4&&new Set(units).size===4&&units.every(unit=>troopTypes.includes(unit));
const armyFor=units=>Object.fromEntries(troopTypes.filter(unit=>units.includes(unit)).map(unit=>[unit,draftGroupFor(unit).count]));
const fixedUpgrades=army=>Object.fromEntries(Object.keys(army).map(unit=>[unit,{attack:10,defense:10}]));

function draw(pool,count) {
  const choices=[...pool];
  return Array.from({length:count},()=>choices.splice(randomInt(choices.length),1)[0]);
}

function offersFor(db,entrant,day,attempt) {
  const saved=db.prepare("SELECT offers FROM fortress_draft_offers WHERE entrant=? AND day=? AND attempt=?")
    .get(entrant.key,day,attempt);
  if(saved)return JSON.parse(saved.offers);
  const commanders=Array.from({length:10},(_,index)=>index+1).filter(id=>id!==entrant.commanderId);
  const offers=draw(commanders,2).map(commanderId=>({id:randomUUID(),commanderId,units:draw(troopTypes,4)}));
  db.prepare(`INSERT INTO fortress_draft_offers(entrant,day,attempt,offers) VALUES (?,?,?,?)
    ON CONFLICT(entrant) DO UPDATE SET day=excluded.day,attempt=excluded.attempt,offers=excluded.offers`)
    .run(entrant.key,day,attempt,JSON.stringify(offers));
  return offers;
}

function reserve(db,entrant,requestId,period,now,knightLevel,expected,vipBonus=0) {
  const started=used(db,entrant.key,period.day);
  const usedToday=started-(entrant.userId==null?0:dailyCredits(db,entrant.userId,period.day));
  const cleared=latest(db,entrant.key,period.week);
  const stage=obstacles[cleared];
  if(knightLevel<requiredLevel)return {error:"locked"};
  if(expected && (expected.week!==period.week || expected.day!==period.day ||
      expected.obstacle!==cleared+1 || expected.attempt!==usedToday+1))return {error:"stale"};
  if(!stage)return {error:"complete"};
  const recovery=entrant.userId==null?null:catchup(db,entrant.userId,now);
  const extra=usedToday-(recovery?.usedToday||0)>=maxAttempts;
  if(extra&&!recovery?.available)return {error:"limit"};
  const seed=createHash("sha256").update(`fortress:${entrant.key}:${period.day}:${started+1}`).digest().readUInt32LE();
  const offers=offersFor(db,entrant,period.day,started+1);
  const units=expected?expected.units:draw(troopTypes,4);
  const selected=expected?offers.find(offer=>offer.id===expected.opponentId):draw(offers,1)[0];
  if(!isRoster(units)||!selected||!isRoster(selected.units))return {error:"draft"};
  const army=armyFor(units);
  const garrison=armyFor(selected.units);
  const obstacle={number:stage.number,boss:stage.boss,opponentId:selected.commanderId,army:garrison,unitUpgrades:fixedUpgrades(garrison)};
  const snapshot={knightLevel,equipped:{},bonuses:{unitUpgrades:fixedUpgrades(army),allAttack:vipBonus,allHealth:vipBonus}};
  const state=tactics.createBattle(obstacle,snapshot.bonuses,seed,{draftArmy:army});
  const {lastInsertRowid}=db.prepare(`INSERT INTO fortress_attempts
    (entrant,player_id,commander_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
    VALUES (?,?,?,?,?,?,?,?,0,0,'{}')`).run(entrant.key,entrant.userId,entrant.commanderId,requestId,
      period.week,period.day,now,obstacle.number);
  if(extra)db.prepare("INSERT INTO fortress_catchup_used VALUES (?)").run(lastInsertRowid);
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
    const reserved=reserve(db,entrant,input.requestId,period,now,game.knightLevelForReport(userId),input,game.vipBonus?.(userId,now)||0);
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
      const knightLevel = Number(state.knight?.level)||1;
      if (knightLevel < requiredLevel) continue;
      for (let slot=spent;slot<slots;slot++) {
        const reserved=reserve(db,entrant,period.day+":"+slot,period,now,knightLevel);
        if(reserved.error)break;
        const {id,battle}=reserved;
        const grant = state.knight?.levelGrant278;
        if (slot === spent && grant && !seenAfterGrant.get(entrant.key, grant.appliedAt)) {
          firstAfterGrant.set(row.id, { knightLevel, attempts: 0 });
        }
        if (firstAfterGrant.has(row.id)) firstAfterGrant.get(row.id).attempts++;
        while(!battle.state.outcome)tactics.autoStrike(battle.state);
        finish(db,id,battle,now);
      }
    }
    if (!firstAfterGrant.size) return [];
    return db.prepare(ranking).all({week:period.week}).flatMap((row, index) => {
      const result = firstAfterGrant.get(row.commander_id);
      return result ? [{ commanderId: row.commander_id, rank: index + 1, cleared: row.cleared, ...result }] : [];
    });
  }).immediate();
  if (participation.length) console.info("Hidden Fortress Orange Empire participation #278", JSON.stringify(participation));
}

function summary(db, game, userId, now) {
  const period = periodAt(now);
  const knightLevel = game.knightLevelForReport(userId);
  const recovery=catchup(db,userId,now);
  return {
    ...period, nextAttempt:used(db,human(userId).key,period.day)-dailyCredits(db,userId,period.day)+1, recoverableAttempts:recovery.buyable, recoveredAttempts:recovery.available, serverTime: now, knightLevel, requiredLevel, unlocked: knightLevel >= requiredLevel,
    maxAttempts, attemptsRemaining: maxAttempts - used(db, human(userId).key, period.day) + dailyCredits(db,userId,period.day)+recovery.usedToday+recovery.available,
  };
}

function status(db, game, userId, now) {
  const entrant = human(userId);
  const current = summary(db, game, userId, now);
  const cleared = latest(db, entrant.key, current.week);
  const row=activeRow(db,userId);
  const active=row && db.prepare("SELECT week FROM fortress_attempts WHERE id=?").get(row.attempt_id)?.week===current.week
    ? view(row.attempt_id,JSON.parse(row.battle)) : null;
  const next=obstacles[cleared];
  const offers=current.unlocked&&!active&&next&&current.attemptsRemaining>0
    ? db.transaction(()=>offersFor(db,entrant,current.day,used(db,entrant.key,current.day)+1)).immediate()
      .map(({id,commanderId})=>({id,commanderId})) : [];
  const progressCredit=db.prepare("SELECT victories FROM fortress_progress_credits WHERE user_id=? AND week=? AND victories>0").get(userId,current.week);
  const priorReward = db.prepare("SELECT week,rank,amount FROM fortress_rewards WHERE entrant=? ORDER BY week DESC LIMIT 1").get(entrant.key);
  const previousWeek=current.week-weekMs;
  const previousLeaderboard=weekIsSettled(db,previousWeek)?db.prepare(
    "SELECT award.rank,award.entrant,result.username AS name,result.cleared,result.commander_id AS commanderId "+
    "FROM fortress_rewards award LEFT JOIN ("+ranking+") result ON result.entrant=award.entrant "+
    "WHERE award.week=@week ORDER BY award.rank").all({week:previousWeek})
    .map(row=>({...row,isYou:row.entrant===entrant.key})):null;
  return {
    ...current, previousWeek, previousLeaderboard, activeBattle:active, cleared, totalObstacles: obstacles.length,
    nextObstacle: next ? {number:next.number,boss:next.boss} : null, troopTypes, offers, priorReward, progressCredit,
    recentReports: db.prepare(`SELECT id,obstacle,victory,fought_at AS at FROM fortress_attempts
      WHERE entrant=? AND report<>'{}' ORDER BY id DESC LIMIT 35`).all(entrant.key),
    leaderboard: db.prepare(ranking).all({week:current.week})
      .map((row,index) => ({
        rank:index+1, name:row.username, commanderId:row.commander_id,
        cleared:row.cleared, strength:row.strength, isYou:row.entrant===entrant.key,
      })),
  };
}

function compensateXenoReaperVictories(db, now) {
  const day=Date.UTC(2026,11,4);
  const userId=2, issue=289;
  return db.transaction(()=>{
    migrateCredits(db);
    if(now<day||now>=day+dayMs)return {status:"outside authorized UTC day"};
    if(db.prepare("SELECT 1 FROM fortress_progress_credits WHERE issue=?").get(issue))return {status:"already applied"};
    const account=db.prepare("SELECT username FROM users WHERE id=?").get(userId)?.username;
    if(account!=="XenoReaper")return {status:"account identification failed"};
    const prior=db.prepare("SELECT user_id,day FROM fortress_attempt_credits WHERE issue=287").get();
    if(prior?.user_id!==userId||prior.day!==day)return {status:"prior credit not verified",account,userId};
    const active=activeRow(db,userId);
    if(active)return {status:"active battle pending",account,userId,attemptId:active.attempt_id};

    const {week}=periodAt(now);
    const entrant=human(userId).key;
    const {starts,wins}=db.prepare(`SELECT COUNT(*) AS starts,COALESCE(SUM(victory),0) AS wins
      FROM fortress_attempts WHERE day=? AND player_id=?`).get(day,userId);
    const missing=maxAttempts-wins;
    const beforeObstacle=latest(db,entrant,week);
    if(missing<0||beforeObstacle+missing>obstacles.length||starts<maxAttempts||starts>maxAttempts+1)
      return {status:"unexpected Fortress state",account,userId,starts,wins,beforeObstacle};
    const leaderboard=()=>{
      const rows=db.prepare(ranking).all({week});
      const index=rows.findIndex(row=>row.entrant===entrant);
      return index<0?null:{rank:index+1,cleared:rows[index].cleared,strength:rows[index].strength};
    };
    const before={victories:wins,obstacle:beforeObstacle,attemptsRemaining:maxAttempts-starts+dailyCredits(db,userId,day),leaderboard:leaderboard()};
    const unused=starts===maxAttempts;
    db.prepare(`INSERT INTO fortress_progress_credits(issue,user_id,day,week,victories,through_obstacle,supersedes_attempt_credit,created_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(issue,userId,day,week,missing,beforeObstacle+missing,unused?287:null,now);
    const after={victories:wins+missing,obstacle:latest(db,entrant,week),
      attemptsRemaining:maxAttempts-starts+dailyCredits(db,userId,day),leaderboard:leaderboard()};
    return {status:"applied",account,userId,granted:missing,unusedAttemptWithdrawn:unused,before,after};
  }).immediate();
}

function report(db,userId,id) {
  const saved=db.prepare("SELECT report FROM fortress_attempts WHERE id=? AND entrant=? AND report<>'{}'").get(id,human(userId).key);
  return saved ? JSON.parse(saved.report) : null;
}

module.exports = { migrate, summary, status, humanAttempt, humanStrike, report, tick, compensateXenoReaperVictories };

module.exports.catchup=catchup;
module.exports.addCatchup=addCatchup;
