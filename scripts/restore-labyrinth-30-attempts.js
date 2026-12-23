const assert=require("node:assert/strict");
const SQLite=require("better-sqlite3");

const grantId="maze-runner-floor-30-5-compensation-2026-12-23";
function restoreLabyrinthAttempts(db){
  return db.transaction(()=>{
    db.exec("CREATE TABLE IF NOT EXISTS labyrinth_attempt_compensation (grant_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), amount INTEGER NOT NULL, granted_at INTEGER NOT NULL)");
    const applied=db.prepare("SELECT user_id,amount FROM labyrinth_attempt_compensation WHERE grant_id=?").get(grantId);
    if(applied){
      assert.equal(applied.user_id,1);
      assert.equal(applied.amount,6);
      return {status:"already applied",userId:1,amount:6};
    }
    // ID 1 and account name were both verified by the earlier mission 4371 correction.
    const player=db.prepare("SELECT l.combat_room,l.bonus_battles FROM labyrinth_players l JOIN users u ON u.id=l.user_id WHERE u.id=1 AND u.username='MazeRunner' COLLATE NOCASE").get();
    assert.ok(player&&player.combat_room>=295,"Expected MazeRunner at chamber 30-5 or later");
    assert.equal(db.prepare("UPDATE labyrinth_players SET bonus_battles=bonus_battles+6 WHERE user_id=1").run().changes,1);
    db.prepare("INSERT INTO labyrinth_attempt_compensation VALUES (?,?,?,?)").run(grantId,1,6,Date.now());
    return {status:"applied",userId:1,amount:6,before:player.bonus_battles,after:player.bonus_battles+6};
  }).immediate();
}

function run(){
  const path=process.env.DATABASE_PATH||"/var/data/colonize_mars.db";
  assert.ok(require("node:path").resolve(path).startsWith("/var/data/"),"Expected a mounted Render database");
  const db=new SQLite(path,{fileMustExist:true});
  try{console.info("Labyrinth 30-5 attempt compensation",JSON.stringify(restoreLabyrinthAttempts(db)));}
  finally{db.close();}
}
module.exports={restoreLabyrinthAttempts,run};
