const {crystalColors,synthesisCost} = require("../src/shared/mineSynthesis");

function synthesizeMine(db, game, userId, name, targetLevel) {
  const cost = synthesisCost(name,targetLevel);
  if (!cost) return {error:"Choose a valid crystal mine level."};

  return db.transaction(() => {
    const current = game.syncGame(userId);
    if (!current || Number(current.structures[name]) + 1 !== targetLevel) {
      return {error:"Mine level changed. Refresh before synthesizing."};
    }
    const wallet = db.prepare("SELECT crystals FROM labyrinth_players WHERE user_id=?").get(userId);
    const crystals = JSON.parse(wallet?.crystals || "{}");
    if (crystalColors.some(color => !(Number(crystals[color]) >= cost))) {
      return {error:"Not enough Labyrinth crystals."};
    }
    for (const color of crystalColors) crystals[color] = Number(crystals[color]) - cost;
    current.structures[name] = targetLevel;
    db.prepare("UPDATE labyrinth_players SET crystals=? WHERE user_id=?").run(JSON.stringify(crystals),userId);
    db.prepare("UPDATE game_progress SET structures=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
      .run(JSON.stringify(current.structures),userId);
    return game.syncGame(userId);
  }).immediate();
}

function productionCutover(db) {
  db.exec("CREATE TABLE IF NOT EXISTS mine_production_cutover (id INTEGER PRIMARY KEY CHECK(id=1), starts_at INTEGER NOT NULL)");
  db.prepare("INSERT OR IGNORE INTO mine_production_cutover VALUES (1,?)").run(Date.now());
  return db.prepare("SELECT starts_at FROM mine_production_cutover WHERE id=1").pluck().get();
}

module.exports = {synthesizeMine,productionCutover};
