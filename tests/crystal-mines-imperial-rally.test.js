const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const SQLite = require("better-sqlite3");
const {mineNames} = require("../src/shared/mineSynthesis");
const {buildingPrice,buildingMaxLevel,baseProductionPerHour} = require("../src/shared/unitEconomy");
const empire = require("../database/orangeEmpire");
const legacy = require("../database/orangeEmpireCombat");
const rally = require("../database/imperialRally");

test("crystal synthesis, station reinforcement and Imperial Rally account for each owner independently", () => {
  const folder = mkdtempSync(join(tmpdir(),"crystal-mines-"));
  process.env.DATABASE_PATH = join(folder,"game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED = "true";
  const game = new (require("../database/database"))();
  const sql = new SQLite(process.env.DATABASE_PATH);
  try {
    const player = game.createUser("owner@example.test","Mine Owner","fixture").userId;
    const ally = game.createUser("ally@example.test","Station Ally","fixture").userId;
    const outsider = game.createUser("outsider@example.test","Station Outsider","fixture").userId;
    for (const id of [player,ally,outsider]) game.runtime(id);
    const mine = mineNames[0];
    const structures = {...game.syncGame(player).structures,[mine]:30};
    sql.prepare("UPDATE game_progress SET structures=? WHERE user_id=?").run(JSON.stringify(structures),player);
    const wallet = {yellow:25,blue:25,orange:25,purple:25,green:7};
    sql.prepare("INSERT INTO labyrinth_players(user_id,mission_day,crystals,maze,current_room) VALUES (?,'',?,'{}','')").run(player,JSON.stringify(wallet));
    assert.equal(buildingMaxLevel(mine),40);
    assert.ok(buildingPrice(mine,30));
    assert.equal(buildingPrice(mine,31),null);
    for(let level=1;level<=30;level++) assert.equal(baseProductionPerHour(level),level*360);
    for(let level=31;level<=40;level++) assert.equal(baseProductionPerHour(level),10800+(level-30)*1080);
    assert.ok(game.upgradeBuilding(player,mine).error);
    assert.ok(game.synthesizeMine(player,mine,32).error);
    assert.equal(game.synthesizeMine(player,mine,31).structures[mine],31);
    assert.ok(game.synthesizeMine(player,mine,31).error);
    for (let level=32;level<=40;level++) assert.equal(game.synthesizeMine(player,mine,level).structures[mine],level);
    assert.ok(game.synthesizeMine(player,mine,41).error);
    const balance = JSON.parse(sql.prepare("SELECT crystals FROM labyrinth_players WHERE user_id=?").pluck().get(player));
    assert.deepEqual(balance,{yellow:0,blue:0,orange:0,purple:0,green:7});

    const savedAt = sql.prepare("SELECT production_at FROM game_runtime WHERE user_id=?").pluck().get(player);
    const gold = game.syncGame(player,savedAt).resources.Gold;
    assert.equal(game.syncGame(player,savedAt+10000).resources.Gold-gold,60);

    const alliance = Number(sql.prepare("INSERT INTO alliances(name,leader_id) VALUES ('NOVA LEGION',?)").run(player).lastInsertRowid);
    for (const id of [player,ally]) sql.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,?)").run(id,alliance,id===player?"Leader":"Member");
    sql.prepare("INSERT INTO alliance_space_stations(station_id,alliance_id,unlocked_at) VALUES (1,?,0)").run(alliance);
    const unit = "Explorer Trooper";
    const setArmy = sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?");
    const troops = count => ({[unit]:count});
    for (const id of [player,ally,outsider]) setArmy.run(JSON.stringify(troops(160000)),id);
    assert.ok(game.sendStationDefense(outsider,1,troops(1)).error);
    assert.ok(game.sendStationDefense(player,1,troops(50001)).error);
    const insertIncoming = sql.prepare(`INSERT INTO alliance_station_defenders
      (station_id,alliance_id,user_id,army,sent_at,arrives_at)
      VALUES (1,?,?,?,0,?)`);
    const incoming = [];
    for(let i=0;i<20;i++) incoming.push(insertIncoming.run(alliance,ally,JSON.stringify(troops(50000)),Date.now()+3600000).lastInsertRowid);
    assert.match(game.sendStationDefense(player,1,troops(1)).error,/insufficient space/);
    for(const id of incoming) sql.prepare("DELETE FROM alliance_station_defenders WHERE id=?").run(id);
    const first = game.sendStationDefense(player,1,troops(50000),true);
    assert.ok(first.success);
    assert.ok(game.sendStationDefense(player,1,troops(1),true).error);
    for(let i=0;i<2;i++) assert.ok(game.sendStationDefense(player,1,troops(50000)).success);
    assert.ok(game.sendStationDefense(player,1,troops(1)).error);
    assert.ok(game.sendStationDefense(ally,1,troops(50000),true).success);
    assert.ok(game.recallStationDefense(ally,1,first.marchId).error);
    assert.ok(game.recallStationDefense(player,1,first.marchId).success);
    assert.ok(game.recallStationDefense(player,1,first.marchId).error);
    assert.equal(game.syncGame(player).army[unit],60000);

    const veteran = sql.prepare("INSERT INTO alien_rewards(user_id,knight_level,prestige) VALUES (?,20,?) ON CONFLICT(user_id) DO UPDATE SET knight_level=20,prestige=excluded.prestige");
    veteran.run(player,50);
    veteran.run(ally,51);
    assert.ok(game.sendStationDefense(player,1,troops(1),true).success);

    const now = Date.now();
    game.advanceOrangeEmpire(now);
    const commanders = () => sql.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all()
      .map(({id,state})=>({id,...JSON.parse(state)}));
    assert.equal(commanders().length,10);
    for(const state of commanders()) for(const name of mineNames) assert.equal(state.structures[name],40);
    const insertLegacy = sql.prepare(`INSERT INTO orange_empire_attacks
      (commander_id,player_id,week_start,slot,origin_x,origin_y,x,y,launched_at,arrives_at,army,combat)
      VALUES (1,?,0,1,3,3,4,4,?,?,?,'{}')`);
    const attackId = insertLegacy.run(player,now-1000,now+1000,JSON.stringify(troops(5))).lastInsertRowid;
    const beforeLegacy = commanders()[0].army[unit];
    legacy.retireLegacyMarches(sql,now);
    legacy.retireLegacyMarches(sql,now+1000);
    game.advanceCampaignTimeline(now+1000);
    assert.equal(commanders()[0].army[unit],beforeLegacy+5);
    assert.ok(sql.prepare("SELECT returned_at FROM orange_empire_attacks WHERE id=?").pluck().get(attackId));

    // Seed small independent NPC armies and let the actual station defenders fight them.
    for (const {id,...state} of commanders()) {
      state.army = troops(100);
      sql.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state),id);
    }
    const launch = now+120000;
    const plan = {dispatchKey:"test",stationId:1,arrivesAt:launch+1000,returnMs:1000,populationCap:40};
    const rallyId = rally.reserve(sql,plan,launch);
    assert.ok(rallyId);
    assert.equal(rally.reserve(sql,{...plan,dispatchKey:"overlap"},launch),null);
    assert.ok(commanders().every(state=>state.army[unit]===60));
    game.advanceCampaignTimeline(launch+2000);
    const report = JSON.parse(sql.prepare("SELECT result FROM orange_empire_rallies WHERE id=?").pluck().get(rallyId));
    assert.equal(Object.keys(report.attackingSurvivors).length,9);
    assert.equal(report.commander.userId,ally);
    assert.equal(report.defendingArmies.filter(force=>force.knight).length,1);
    assert.equal(sql.prepare("SELECT COUNT(*) FROM hospital_entries WHERE source='imperial-rally'").pluck().get(),0);
    const after = commanders();
    for(const state of after) assert.equal(state.army[unit],60+(state.id===10?report.survivors:report.attackingSurvivors[state.id])[unit]);
    game.advanceCampaignTimeline(launch+3000);
    assert.deepEqual(commanders(),after);
    assert.equal(rally.reserve(sql,{...plan,arrivesAt:launch+4000},launch+3000),null);

    const slot = rally.firstFutureSlot(launch+3000);
    assert.equal(rally.schedule(sql,slot,slot-1),null);
    assert.equal(rally.schedule(sql,slot,slot+60000),null);
    for(const {id,...state} of commanders()) {
      state.army = troops(id===10 ? 10 : id===9 ? 0 : 60000);
      sql.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?").run(JSON.stringify(state),id);
    }
    const dispatch = rally.schedule(sql,slot,slot+1000);
    assert.ok(dispatch.rallyId);
    const [latest]=rally.reports(sql,alliance);
    assert.equal(latest.participants.length,9);
    assert.equal(latest.participants.find(item=>item.id===10).population,10);
    assert.equal(latest.participants.reduce((sum,item)=>sum+item.population,0),400010);
    assert.equal(rally.schedule(sql,slot,slot+2000),null);
    assert.equal(rally.schedule(sql,rally.firstFutureSlot(slot+3000),slot+3000),null);
    assert.equal(sql.prepare("SELECT COUNT(*) FROM orange_empire_rally_slots").pluck().get(),1);
  } finally {
    sql.close();
    game.close();
    rmSync(folder,{recursive:true,force:true});
  }
});
