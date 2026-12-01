const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const SQLite = require("better-sqlite3");
const {commanderXpThresholds} = require("../src/shared/playerTargeting");
const maxXp = commanderXpThresholds.at(-1);
const {armyPopulation} = require("../src/shared/unitProfiles");

const directory = mkdtempSync(join(tmpdir(),"orange-empire-combat-"));
process.env.DATABASE_PATH = join(directory,"game.sqlite");
process.env.ORANGE_EMPIRE_ENABLED = "true";
delete process.env.ORANGE_EMPIRE_ATTACKS_ENABLED;
const Game = require("../database/database");

test("weekly dispatch, protected players, per-owner defense, and station gates", () => {
  const game = new Game();
  const sql = new SQLite(process.env.DATABASE_PATH);
  const monday = Date.UTC(2030,0,7);
  const day = 86400000;
  const dispatchStep=30*60000,dispatchStart=10*3600000;
  const tuesday = monday + day + dispatchStart;
  const attacks = id => sql.prepare("SELECT * FROM orange_empire_attacks WHERE player_id=? ORDER BY id").all(id);
  const troops = id => JSON.parse(sql.prepare("SELECT army FROM game_runtime WHERE user_id=?").get(id).army);
  const addPlayer = (name,xp,starter=false,army={"Explorer Trooper":1000}) => {
    const {userId:id} = game.createUser(name+"@example.test",name,"fixture");
    if (!starter) sql.prepare("UPDATE users SET created_at='2020-01-01 00:00:00' WHERE id=?").run(id);
    else sql.prepare("UPDATE users SET created_at='2030-01-07 00:00:00' WHERE id=?").run(id);
    game.awardPlayerXp(id,xp);
    game.runtime(id);
    sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(army),id);
    return id;
  };
  try {
    const leader = addPlayer("Leader",maxXp,false,{"Explorer Trooper":900000});
    const solo = addPlayer("Solo",maxXp,false,{});
    const lower = addPlayer("Lower",maxXp-1);
    const beginner = addPlayer("Beginner",maxXp,true);
    const shielded = addPlayer("Shielded",maxXp);
    sql.prepare("INSERT INTO alliance_market_buffs(user_id,kind,expires_at) VALUES (?,'protection',?)").run(shielded,monday+30*day);
    game.createAlliance(leader,"Defenders");
    const allianceId = game.allianceState(leader).alliance.id;
    const allies = ["Alpha","Bravo","Charlie","Delta"].map(name => addPlayer(name,0));
    for (const ally of allies) sql.prepare("INSERT INTO alliance_members(user_id,alliance_id) VALUES (?,?)").run(ally,allianceId);
    game.advanceOrangeEmpire(monday);
    assert.deepEqual(game.getOrangeEmpireBases().map(base=>[base.level,base.knightLevel]),Array(10).fill([45,50]));
    sql.prepare("UPDATE base_positions SET x=99,y=99 WHERE user_id=?").run(leader);
    sql.prepare("UPDATE orange_empire_commanders SET x=1,y=1 WHERE id=1").run();

    game.scheduleOrangeEmpireAttacks(monday);
    assert.equal(attacks(leader).length,0);
    assert.deepEqual(game.getOrangeEmpireCombat(leader),{});
    process.env.ORANGE_EMPIRE_ATTACKS_ENABLED = "true";
    game.scheduleOrangeEmpireAttacks(tuesday);
    game.scheduleOrangeEmpireAttacks(tuesday);
    game.scheduleOrangeEmpireAttacks(tuesday+dispatchStep);
    game.scheduleOrangeEmpireAttacks(tuesday+2*dispatchStep);
    assert.equal(attacks(leader).length,1);
    assert.equal(attacks(solo).length,1);
    assert.equal(attacks(lower).length,0);
    assert.equal(attacks(beginner).length,0);
    assert.equal(attacks(shielded).length,1);

    const first = attacks(leader)[0];
    assert.equal(first.commander_id,1);
    assert.equal(first.slot,1);
    assert.equal(first.arrives_at-first.launched_at,60000*Math.max(1,Math.abs(first.x-first.origin_x),Math.abs(first.y-first.origin_y)));
    assert.ok(armyPopulation(JSON.parse(first.army))<=50000);
    assert.ok(game.getOrangeEmpireCombat(allies[0]).orangeEmpireAttacks.some(attack=>attack.id===first.id));
    assert.match(game.sendOrangeEmpireSupport(solo,first.id,{"Explorer Trooper":100},tuesday).error,/ally/);
    assert.match(game.sendOrangeEmpireSupport(allies[0],first.id,{"Explorer Trooper":100},first.arrives_at-1).error,/late/);
    for (const ally of allies.slice(0,3)) {
      assert.ok(game.sendOrangeEmpireSupport(ally,first.id,{"Explorer Trooper":100},tuesday).missionId);
      assert.equal(troops(ally)["Explorer Trooper"],900);
    }
    assert.match(game.sendOrangeEmpireSupport(allies[3],first.id,{"Explorer Trooper":100},tuesday).error,/slot/);

    const setEliteSnapshot = id => sql.prepare("UPDATE orange_empire_attacks SET combat=json_set(combat,'$.protocols',json(?),'$.knight.equippedItems',json('{}')) WHERE id=?")
      .run('{"Battle Command":3}',id);
    setEliteSnapshot(first.id);
    const soloAttack = attacks(solo)[0];
    sql.prepare("INSERT INTO alliance_market_buffs(user_id,kind,expires_at) VALUES (?,'protection',?)").run(solo,monday+2*day);
    const initialGold=new Map([leader,...allies].map(id=>[id,game.getInventory(id).resources.Gold||0]));
    game.advanceCampaignTimeline(monday+2*day);
    const resolved = JSON.parse(attacks(leader)[0].result);
    assert.equal(resolved.victory,false);
    assert.ok(resolved.defenderSurvivors["Explorer Trooper"]>50000);
    assert.equal(Object.keys(resolved.contingentSurvivors).length,3);
    assert.ok(resolved.combatXp.defender>0);
    const rewards=resolved.defenseRewards;
    assert.equal(rewards.length,4);
    for(const resource of ["Gold","Iron","Water","Solar"])
      assert.equal(rewards.reduce((sum,reward)=>sum+reward.resources[resource],0),100000);
    assert.equal(rewards.reduce((sum,reward)=>sum+reward.creditedPopulation,0),
      armyPopulation(JSON.parse(first.army))-armyPopulation(resolved.survivors));
    assert.equal(rewards.reduce((sum,reward)=>sum+reward.alliancePoints,0),
      Math.min(50000,rewards.reduce((sum,reward)=>sum+reward.creditedPopulation,0)));
    assert.deepEqual(rewards.map(reward=>reward.equipment.effects.length),[5,4,4,4]);
    assert.ok(rewards.every(reward=>reward.damage<=rewards[0].damage));
    for(const reward of rewards){
      assert.equal(game.getInventory(reward.userId).resources.Gold,initialGold.get(reward.userId)+reward.resources.Gold);
      assert.ok(game.getUserEquipment(reward.userId).gearInventory.some(item=>item.id===reward.equipment.id));
      assert.equal(game.getOrangeEmpireReports(reward.userId).find(report=>report.id===first.id).result.defenseRewards.length,4);
    }
    const desertions = resolved.report[0].events.filter(event=>event.deserted>0);
    assert.equal(desertions.find(event=>event.contingentId===undefined).deserted,54000);
    assert.deepEqual(desertions.filter(event=>event.contingentId!==undefined).map(event=>event.deserted),[6,6,6]);
    assert.deepEqual(game.getOrangeEmpireReports(leader).find(report=>report.id===first.id).result.report[0].events,desertions);
    const xp = id=>sql.prepare("SELECT xp FROM player_talents WHERE user_id=?").get(id).xp;
    assert.equal(xp(leader),maxXp+resolved.combatXp.defender);
    assert.ok(sql.prepare("SELECT 1 FROM orange_empire_lessons WHERE lesson='plan:balanced'").get());
    for (const row of sql.prepare("SELECT * FROM orange_empire_support WHERE attack_id=?").all(first.id)) {
      const returned = JSON.parse(row.army)["Explorer Trooper"];
      assert.equal(troops(row.sender_id)["Explorer Trooper"],900+returned);
      assert.ok(returned>=6);
      const wound = sql.prepare("SELECT wounded FROM hospital_entries WHERE user_id=? AND source=? AND source_id=?")
        .get(row.sender_id,"orange-empire-defense",first.id);
      assert.equal(wound ? JSON.parse(wound.wounded)["Explorer Trooper"] : 0,Math.floor((100-returned)*0.3));
      assert.ok(row.returned_at);
    }
    assert.notEqual(JSON.parse(attacks(solo)[0].result).cancelled,true);
    assert.equal(attacks(solo)[0].id,soloAttack.id);
    const after = troops(allies[0]);
    const credited = xp(leader);
    game.advanceCampaignTimeline(monday+2*day);
    assert.deepEqual(troops(allies[0]),after);
    assert.equal(xp(leader),credited);
    for(const reward of rewards){
      assert.equal(game.getInventory(reward.userId).resources.Gold,initialGold.get(reward.userId)+reward.resources.Gold);
      assert.equal(game.getUserEquipment(reward.userId).gearInventory.filter(item=>item.id===reward.equipment.id).length,1);
    }

    sql.prepare(`INSERT INTO alliance_space_stations(station_id,alliance_id,unlocked_at,spaceport_status)
      VALUES (1,?,?,'building')`).run(allianceId,monday);
    game.scheduleOrangeEmpireAttacks(monday+2*day);
    assert.equal(attacks(leader).length,1);
    assert.equal(attacks(solo).length,1);
    sql.prepare("UPDATE orange_empire_commanders SET state=json_set(state,'$.army',json(?)) WHERE id=2")
      .run('{"Mech Walker":30000}');
    const stationArmy = '{"Explorer Trooper":1000}';
    for (const member of [leader,...allies]) {
      sql.prepare(`INSERT INTO alliance_station_defenders(station_id,alliance_id,user_id,army,status,sent_at,arrives_at)
        VALUES (1,?,?,?,'garrison',?,?)`).run(allianceId,member,stationArmy,monday,monday);
    }
    const stationHomes = new Map([leader,...allies].map(id=>[id,troops(id)["Explorer Trooper"]]));
    game.scheduleOrangeEmpireAttacks(monday+3*day+dispatchStart);
    const second = attacks(leader)[1];
    assert.equal(second.commander_id,2);
    assert.equal(second.slot,2);
    assert.equal(second.station_id,1);
    assert.equal(armyPopulation(JSON.parse(second.army)),50000);
    setEliteSnapshot(second.id);
    for(let index=1;index<3;index++)game.scheduleOrangeEmpireAttacks(monday+3*day+dispatchStart+index*dispatchStep);
    assert.equal(attacks(solo)[1].slot,2);
    game.scheduleOrangeEmpireAttacks(monday+4*day);
    const stationResult = JSON.parse(attacks(leader)[1].result);
    assert.deepEqual(Object.keys(stationResult.contingentSurvivors).map(Number),allies.slice(0,3));
    const stationDesertions = stationResult.report.flatMap(round=>round.events.filter(event=>event.deserted>0));
    const readStation = id => JSON.parse(sql.prepare("SELECT army FROM alliance_station_defenders WHERE user_id=?").get(id).army);
    for (const id of [leader,...allies.slice(0,3)]) {
      const owner = id===leader ? undefined : id;
      const deserters = stationDesertions.filter(event=>event.contingentId===owner).reduce((n,event)=>n+event.deserted,0);
      const survivors = id===leader ? stationResult.defenderSurvivors : stationResult.contingentSurvivors[id];
      assert.ok(deserters>=60);
      assert.equal(troops(id)["Explorer Trooper"],stationHomes.get(id)+deserters);
      assert.equal(readStation(id)["Explorer Trooper"]+deserters,survivors["Explorer Trooper"]);
    }
    assert.ok(game.getOrangeEmpireReports(allies[0]).find(report=>report.id===second.id).result.report.length);
    assert.ok(!game.getOrangeEmpireReports(allies[3]).some(report=>report.id===second.id));
    assert.equal(sql.prepare("SELECT army FROM alliance_station_defenders WHERE user_id=?").get(allies[3]).army,stationArmy);
    assert.equal(attacks(leader).length,2);
    assert.equal(attacks(solo).length,2);

    // Seven earlier weeks bring both players to the Emperor's turn.
    const history = sql.prepare(`INSERT INTO orange_empire_attacks
      (commander_id,player_id,week_start,slot,origin_x,origin_y,x,y,launched_at,arrives_at,army,combat,result,returned_at)
      VALUES (1,?,?,1,1,1,2,2,0,0,'{}','{}','{}',0)`);
    for (let week=1;week<=7;week++) for (const id of [leader,solo]) history.run(id,monday-week*7*day);
    sql.prepare("UPDATE orange_empire_commanders SET x=99,y=1 WHERE id=10").run();
    for(let index=0;index<2;index++)game.scheduleOrangeEmpireAttacks(monday+8*day+dispatchStart+index*dispatchStep);
    assert.equal(attacks(leader).at(-1).commander_id,10);
    assert.equal(attacks(solo).at(-1).commander_id,9);

    delete process.env.ORANGE_EMPIRE_ATTACKS_ENABLED;
    game.advanceCampaignTimeline(monday+9*day);
    assert.deepEqual(JSON.parse(attacks(leader).at(-1).result),{cancelled:true});
    assert.ok(attacks(leader).at(-1).returned_at);
  } finally {
    sql.close();
    game.close();
    rmSync(directory,{force:true,recursive:true});
  }
});
