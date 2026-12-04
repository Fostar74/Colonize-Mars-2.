const { dayMs, maxAttempts } = require("../src/shared/hiddenFortress");

const issue = 287;
const day = Date.UTC(2026, 11, 4);
const username = "XenoReaper";

function migrateCredits(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS fortress_attempt_credits (
    issue INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    day INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fortress_progress_credits (
    issue INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    day INTEGER NOT NULL,
    week INTEGER NOT NULL,
    victories INTEGER NOT NULL CHECK(victories >= 0),
    through_obstacle INTEGER NOT NULL,
    supersedes_attempt_credit INTEGER REFERENCES fortress_attempt_credits(issue),
    created_at INTEGER NOT NULL
  )`);
}

function dailyCredits(db, userId, day) {
  return db.prepare(`SELECT COUNT(*) AS count FROM fortress_attempt_credits AS credit WHERE user_id=? AND day=?
    AND NOT EXISTS(SELECT 1 FROM fortress_progress_credits p WHERE p.supersedes_attempt_credit=credit.issue)`)
    .get(userId, day).count;
}

function compensateXenoReaper(db, now) {
  return db.transaction(() => {
    migrateCredits(db);
    if (now < day || now >= day + dayMs) return { status: "outside authorized UTC day" };
    const existing = db.prepare("SELECT user_id AS userId FROM fortress_attempt_credits WHERE issue=?").get(issue);
    if (existing) return { status: "already applied", ...existing };

    const accounts = db.prepare("SELECT id,username FROM users WHERE username=? COLLATE NOCASE").all(username);
    if (accounts.length !== 1) return { status: "account identification failed" };
    const {id:userId,username:account} = accounts[0];
    const rows = db.prepare(`SELECT a.id,a.fought_at,a.victory,a.report,f.battle
      FROM fortress_attempts a LEFT JOIN fortress_active f ON f.attempt_id=a.id
      WHERE a.player_id=? AND a.day=? ORDER BY a.id`).all(userId, day);
    const attempts = rows.map(row => ({
      id: row.id,
      at: new Date(row.fought_at).toISOString(),
      state: row.battle != null ? "active" : row.report === "{}" ? "unfinished" : row.victory ? "victory" : "defeat",
    }));
    const before = maxAttempts - rows.length + dailyCredits(db,userId,day);
    if (before < 0 || before >= maxAttempts) return { status: "no compensable spent attempt", userId, account, before, attempts };

    db.prepare("INSERT INTO fortress_attempt_credits(issue,user_id,day,created_at) VALUES (?,?,?,?)")
      .run(issue,userId,day,now);
    const after = maxAttempts - rows.length + dailyCredits(db,userId,day);
    return { status: "applied", userId, account, before, after, attempts };
  }).immediate();
}

module.exports = { migrateCredits, dailyCredits, compensateXenoReaper };
