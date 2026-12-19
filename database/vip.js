const weekMs=7*86400000;

function migrate(db){
  db.exec(`CREATE TABLE IF NOT EXISTS player_vip_periods (
    user_id INTEGER NOT NULL REFERENCES users(id),
    starts_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY(user_id,starts_at)
  )`);
}

function expiry(db,userId,at){
  return db.prepare(`SELECT expires_at FROM player_vip_periods
    WHERE user_id=? AND starts_at<=? AND expires_at>? ORDER BY starts_at DESC LIMIT 1`)
    .get(userId,at,at)?.expires_at??null;
}

function extend(db,userId,at){
  const previous=expiry(db,userId,at);
  if(previous) db.prepare("UPDATE player_vip_periods SET expires_at=? WHERE user_id=? AND expires_at=?")
    .run(previous+weekMs,userId,previous);
  else db.prepare("INSERT INTO player_vip_periods VALUES (?,?,?)").run(userId,at,at+weekMs);
}

module.exports={migrate,expiry,extend};
