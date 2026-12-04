const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createHash, randomBytes, randomUUID } = require("node:crypto");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { once } = require("node:events");
const express = require("express");
const { canStartHospitalTreatment } = require("../src/shared/hospitalTreatment");
const { unitTrainingDuration } = require("../src/shared/unitEconomy");

test("existing Orange Empire and allied defense wounds can be treated through the hospital API", async () => {
  const directory = mkdtempSync(join(tmpdir(), "hospital-treatment-"));
  process.env.DATABASE_PATH = join(directory, "game.sqlite");
  const game = new (require("../database/database"))();
  const app = express().use(express.json()).use(require("../routes/auth"));
  const server = app.listen(0, "127.0.0.1");
  const realNow = Date.now;
  let now = Date.UTC(2031, 0, 6, 12);
  Date.now = () => now;
  const unit = "Explorer Trooper";
  const duration = unitTrainingDuration(unit) * 1000;
  const free = { Gold: 0, Iron: 0, Water: 0, Solar: 0 };

  try {
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const [index, source] of ["orange-empire-defense", "player-support"].entries()) {
      const name = "Patient" + index;
      const { userId } = game.createUser(name + "@example.test", name, "hashed-fixture");
      const token = randomBytes(32).toString("hex");
      assert.ok(game.storeLoginSession(createHash("sha256").update(token).digest("hex"), userId, now + 86400000, now));
      const request = async (path, body, status = 200) => {
        const response = await fetch(origin + path, {
          method: body ? "POST" : "GET",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: body ? JSON.stringify({ userId, ...body }) : undefined,
        });
        const result = await response.json();
        assert.equal(response.status, status, JSON.stringify(result));
        return result;
      };
      const hospital = () => request("/hospital/" + userId);
      const treat = () => request("/hospital/treat", {});
      const wounds = game.recordHospitalWounds(userId, source, 400, { [unit]: 3 }, "waiting", null, now - 86400000);
      const eventWounds = game.recordHospitalWounds(userId, "mothership", 999, { [unit]: 4 }, "event", null, now);
      let status = await hospital();
      assert.deepEqual(status.entries.filter(canStartHospitalTreatment).map(entry => entry.id), [wounds]);
      assert.deepEqual(status.entries.find(entry => entry.id === wounds).wounded, { [unit]: 3 });
      assert.equal(status.totalWounded, 7);
      assert.equal(status.entries.find(entry => entry.id === eventWounds).status, "event");

      const garrison = () => JSON.parse(game.runtime(userId).army)[unit] || 0;
      const before = garrison();
      assert.deepEqual(await treat(), { healsAt: now + 3 * duration, startsAt: now, queued: false, cost: free });
      const second = game.recordHospitalWounds(userId, "player-defense", 401, { [unit]: 2 });
      assert.deepEqual(await treat(), { healsAt: now + 5 * duration, startsAt: now + 3 * duration, queued: true, cost: free });
      now += 2 * duration;
      status = await hospital();
      assert.deepEqual(status.ready, { [unit]: 2 });
      assert.deepEqual(status.entries.find(entry => entry.id === wounds).wounded, { [unit]: 1 });
      assert.deepEqual(status.entries.find(entry => entry.id === second).wounded, { [unit]: 2 });
      assert.equal(garrison(), before);
      const mobilized = await request("/hospital/mobilize", { unit, amount: 1, requestId: randomUUID() });
      assert.deepEqual(mobilized.ready, { [unit]: 1 });
      assert.equal(garrison(), before + 1);

      now += 3 * duration;
      status = await hospital();
      assert.deepEqual(status.ready, { [unit]: 4 });
      assert.deepEqual(status.entries.map(entry => entry.id), [eventWounds]);
      assert.match((await request("/hospital/treat", {}, 400)).message, /no wounded troops waiting/i);
      assert.equal(game.recoverEventHospital("mothership", 999, now), 1);
      assert.equal(garrison(), before + 5);
    }
  } finally {
    Date.now = realNow;
    await new Promise(resolve => server.close(resolve));
    game.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
