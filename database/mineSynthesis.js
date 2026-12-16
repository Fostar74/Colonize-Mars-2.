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

module.exports = {synthesizeMine};
