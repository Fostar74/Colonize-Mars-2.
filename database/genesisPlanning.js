const {defenders,isDefender,creationReadiness} = require("../src/shared/genesis");

function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS genesis_plans (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    alliance_id INTEGER REFERENCES alliances(id) ON DELETE SET NULL,
    defender TEXT NOT NULL
  )`);
}

function membership(db,userId) {
  return db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").pluck().get(userId) ?? null;
}

function preview(db,userId) {
  const allianceId = membership(db,userId);
  const hasBase = allianceId!=null && !!db.prepare("SELECT 1 FROM alliance_space_stations WHERE alliance_id=?").get(allianceId);
  const counts = Object.fromEntries(Object.keys(defenders).map(type=>[type,0]));
  if (allianceId!=null) {
    for (const {defender,total} of db.prepare(`SELECT p.defender,COUNT(*) AS total FROM genesis_plans p
      JOIN alliance_members m ON m.user_id=p.user_id AND m.alliance_id=p.alliance_id
      WHERE p.alliance_id=? GROUP BY p.defender`).all(allianceId)) {
      if (isDefender(defender)) counts[defender] = total;
    }
  }
  const chosen = db.prepare("SELECT defender FROM genesis_plans WHERE user_id=? AND alliance_id IS ?")
    .pluck().get(userId,allianceId);
  const redBalance = db.prepare("SELECT balance FROM player_red_crystals WHERE user_id=?").pluck().get(userId) ?? 0;
  return {...creationReadiness(hasBase),inAlliance:allianceId!=null,defender:isDefender(chosen)?chosen:null,counts,redBalance};
}

function savePlan(db,userId,defender) {
  if (!isDefender(defender)) return {error:"Choose a GENESIS defender."};
  return db.transaction(()=>{
    db.prepare(`INSERT INTO genesis_plans(user_id,alliance_id,defender) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET alliance_id=excluded.alliance_id,defender=excluded.defender`)
      .run(userId,membership(db,userId),defender);
    return preview(db,userId);
  }).immediate();
}

module.exports = {migrate,preview,savePlan};
