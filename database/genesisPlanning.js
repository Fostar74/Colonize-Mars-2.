const {defenders,isDefender,costs,trainingMs,defenseBonus} = require("../src/shared/genesis");

function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS genesis_plans (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    alliance_id INTEGER REFERENCES alliances(id) ON DELETE SET NULL,
    defender TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS genesis_defenders (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    defender TEXT NOT NULL CHECK(defender IN ('predator','behemoth','phantom','sentinel')),
    started_at INTEGER NOT NULL,
    completes_at INTEGER NOT NULL,
    deployed_alliance_id INTEGER REFERENCES alliances(id) ON DELETE SET NULL,
    deployed_base_id INTEGER,
    UNIQUE(deployed_base_id,defender)
  );
  CREATE TRIGGER IF NOT EXISTS genesis_reserve_on_alliance_leave
  AFTER DELETE ON alliance_members
  BEGIN
    UPDATE genesis_defenders SET deployed_alliance_id=NULL,deployed_base_id=NULL
    WHERE user_id=OLD.user_id AND deployed_alliance_id=OLD.alliance_id;
  END`);
}

function membership(db,userId) {
  return db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").pluck().get(userId) ?? null;
}

function preview(db,userId,now=Date.now()) {
  const allianceId = membership(db,userId);
  // Space stations are a separate system. The game has no alliance-base placement record.
  const counts = Object.fromEntries(Object.keys(defenders).map(type=>[type,0]));
  if (allianceId!=null) {
    for (const {defender,total} of db.prepare(`SELECT p.defender,COUNT(*) AS total FROM genesis_plans p
      JOIN alliance_members m ON m.user_id=p.user_id AND m.alliance_id=p.alliance_id
      WHERE p.alliance_id=? GROUP BY p.defender`).all(allianceId)) {
      if (isDefender(defender)) counts[defender] = total;
    }
  }
  const chosen = db.prepare("SELECT defender FROM genesis_plans WHERE user_id=?")
    .pluck().get(userId);
  const redBalance = db.prepare("SELECT balance FROM player_red_crystals WHERE user_id=?").pluck().get(userId) ?? 0;
  const qualified=(db.prepare("SELECT highest_defeated FROM alien_campaign WHERE user_id=?").pluck().get(userId)??0)>=20;
  const unit=db.prepare(`SELECT defender,started_at AS startedAt,completes_at AS completesAt
    FROM genesis_defenders WHERE user_id=?`).get(userId);
  return {inAlliance:allianceId!=null,defender:isDefender(chosen)?chosen:null,counts,redBalance,qualified,
    owned:unit?{...unit,status:now<unit.completesAt?"training":"reserve"}:null,
    deploymentAvailable:false,slots:Object.fromEntries(Object.keys(defenders).map(type=>[type,null])),serverTime:now};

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

function train(db,game,userId,defender,now=Date.now()){
  if(!isDefender(defender))return {error:"Choose a GENESIS defender."};
  return db.transaction(()=>{
    const status=preview(db,userId,now);
    if(status.owned)return {error:"You already own a GENESIS defender."};
    if(!status.qualified)return {error:"Defeat Alien Base level 20 first."};
    if(status.redBalance<costs.red)return {error:"A personal red crystal is required."};
    const current=game.syncGame(userId,now);
    const {red,...resources}=costs;
    if(!current||Object.entries(resources).some(([key,amount])=>!(current.resources[key]>=amount)))
      return {error:"Not enough resources to train a GENESIS defender."};
    if(!db.prepare("UPDATE player_red_crystals SET balance=balance-? WHERE user_id=? AND balance>=?").run(red,userId,red).changes)
      return {error:"A personal red crystal is required."};
    for(const [key,amount] of Object.entries(resources))current.resources[key]-=amount;
    db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(current.resources),userId);
    db.prepare("INSERT INTO genesis_defenders(user_id,defender,started_at,completes_at) VALUES (?,?,?,?)")
      .run(userId,defender,now,now+trainingMs);
    return {...preview(db,userId,now),resources:current.resources};
  }).immediate();
}

// A future placement system must supply its authoritative placed-base record.
// Call only from that system, never with station rows or request payloads.
function forPlacedBase(db,base){
  const valid=base?.kind==="alliance-base"&&Number.isSafeInteger(base.id)&&Number.isSafeInteger(base.allianceId);
  if(!valid)return null;
  const active=()=>db.prepare(`SELECT g.user_id AS userId,g.defender FROM genesis_defenders g
    JOIN alliance_members m ON m.user_id=g.user_id AND m.alliance_id=g.deployed_alliance_id
    WHERE g.deployed_base_id=? AND g.deployed_alliance_id=?`).all(base.id,base.allianceId);
  return {
    deploy(userId,now=Date.now()){
      return db.transaction(()=>{
        if(membership(db,userId)!==base.allianceId)return false;
        const unit=db.prepare("SELECT defender,completes_at FROM genesis_defenders WHERE user_id=?").get(userId);
        if(!unit||unit.completes_at>now||active().some(row=>row.userId===userId||row.defender===unit.defender))return false;
        db.prepare(`UPDATE genesis_defenders SET deployed_base_id=NULL,deployed_alliance_id=NULL WHERE deployed_base_id=?
          AND NOT EXISTS (SELECT 1 FROM alliance_members m WHERE m.user_id=genesis_defenders.user_id AND m.alliance_id=genesis_defenders.deployed_alliance_id)`).run(base.id);
        return db.prepare("UPDATE genesis_defenders SET deployed_base_id=?,deployed_alliance_id=? WHERE user_id=?")
          .run(base.id,base.allianceId,userId).changes===1;
      }).immediate();
    },
    active,
    healthBonuses(){
      return Object.fromEntries(active().map(({defender})=>[defenders[defender].specialization,defenseBonus]));
    },
    removeFallen(userId){
      return db.prepare("DELETE FROM genesis_defenders WHERE user_id=? AND deployed_base_id=? AND deployed_alliance_id=?")
        .run(userId,base.id,base.allianceId).changes===1;
    }
  };
}

module.exports = {migrate,preview,savePlan,train,forPlacedBase};
