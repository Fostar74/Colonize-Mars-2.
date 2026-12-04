const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const SQLite = require("better-sqlite3");
const { dayMs, requiredLevel, maxAttempts } = require("../src/shared/hiddenFortress");

test("existing Orange Empire knights gain five levels once and enter Fortress through scheduled slots", () => {
  const dir = mkdtempSync(join(tmpdir(), "fortress-278-"));
  process.env.DATABASE_PATH = join(dir, "game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED = "true";
  const Game = require("../database/database");
  const clock = Date.now;
  let now = Date.UTC(2026, 11, 4, 19, 30);
  Date.now = () => now;
  const game = new Game();
  const sql = new SQLite(process.env.DATABASE_PATH);
  try {
    const player = game.createUser("player@example.test", "HumanKnight", "fixture").userId;
    sql.prepare("INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,9)").run(player);
    game.advanceOrangeEmpire(now);
    const rows = () => sql.prepare("SELECT id,last_processed_at,state FROM orange_empire_commanders ORDER BY id").all()
      .map(row => ({ ...row, state: JSON.parse(row.state) }));
    assert.deepEqual(rows().map(row => row.state.knight.level), Array(10).fill(8));
    const emperor = rows().at(-1);
    const capped = rows()[0];
    capped.state.knight.level = 48;
    capped.state.knight.xp = 1234;
    sql.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(capped.state), capped.id);
    const before = rows();
    const human = sql.prepare("SELECT * FROM alien_rewards WHERE user_id=?").get(player);
    // The marker was absent in the last release. Recreate that upgrade boundary.
    sql.prepare("DELETE FROM orange_empire_migrations WHERE version=278").run();
    const upgraded = new Game();
    const after = rows();
    assert.equal(after.length, 10);
    for (const [index, prior] of before.entries()) {
      const expected = structuredClone(prior);
      const knight = expected.state.knight;
      knight.level = Math.min(50, knight.level + 5);
      knight.levelGrant278 = { appliedAt: now };
      if (knight.level === 50) knight.nextLevelAt = null;
      assert.deepEqual(after[index], expected);
    }
    assert.equal(after.at(-1).state.knight.level, emperor.state.knight.level + 5);
    new Game();
    assert.deepEqual(rows(), after);
    assert.deepEqual(sql.prepare("SELECT * FROM alien_rewards WHERE user_id=?").get(player), human);
    assert.equal(upgraded.fortressStatus(player, now).requiredLevel, requiredLevel);
    assert.equal(upgraded.fortressStatus(player, now).unlocked, false);
    assert.deepEqual(upgraded.fortressStatus(player, now).leaderboard, []);

    upgraded.tickFortress(now);
    const leaderboard = upgraded.fortressStatus(player, now).leaderboard;
    assert.deepEqual(leaderboard.map(row => row.commanderId).sort((a, b) => a - b), [1,2,3,4,5,6,7,8,9,10]);
    const attempts = () => sql.prepare("SELECT commander_id,COUNT(*) AS attempts FROM fortress_attempts GROUP BY commander_id ORDER BY commander_id").all();
    const first = attempts();
    assert.equal(first.length, 10);
    assert.ok(first.every(row => row.attempts === maxAttempts));
    upgraded.tickFortress(now + 15000);
    assert.deepEqual(attempts(), first);

    now = Date.UTC(2026, 11, 5);
    upgraded.advanceOrangeEmpire(now);
    assert.deepEqual(rows().map(row => row.state.knight.level), [50,14,14,14,14,14,14,14,14,14]);
    assert.equal(rows().at(-1).state.knight.nextLevelAt, now + dayMs);
  } finally {
    Date.now = clock;
    sql.close();
    game.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
