const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const SQLite=require("better-sqlite3");
const {periodAt,weekMs}=require("../src/shared/hiddenFortress");
const rules=require("../database/earthStationRules");
const race=require("../database/orangeEmpireRace");

test("Orange Empire earns normal rewards and races under the same station costs and timers",()=>{
  const dir=mkdtempSync(join(tmpdir(),"earth-race-291-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  process.env.ORANGE_EMPIRE_ENABLED="true";
  const realNow=Date.now;
  let now=Date.UTC(2027,0,4);
  Date.now=()=>now;
  const game=new(require("../database/database"))(),sql=new SQLite(process.env.DATABASE_PATH);
  const chapter=require("../database/earthChapter");
  try{
    const human=game.createUser("earth@example.test","EarthPilot","fixture").userId;
    assert.ok(!game.createAlliance(human,"Earth Alliance").error);
    const alliance=game.allianceState(human).alliance.id;
    game.advanceOrangeEmpire(now);
    const week=periodAt(now).week;
    const attempt=sql.prepare(`INSERT INTO fortress_attempts
      (entrant,player_id,commander_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
      VALUES (?,?,?, ?,?,?,?, ?,1,1000,'{"fixture":true}')`);
    attempt.run("orange-1",null,1,"historical",week-weekMs,week-weekMs,week-weekMs,5);
    game.tickFortress(now);
    assert.equal(sql.prepare("SELECT amount FROM fortress_rewards").get().amount,0);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM orange_empire_crystal_wallets").get().n,0);
    const winnerRows=[["orange-1",null,1,5],["player-"+human,human,null,4],["orange-2",null,2,3],["orange-3",null,3,2]];
    for(const [entrant,id,npc,cleared] of winnerRows)attempt.run(entrant,id,npc,"current",week,week,week,cleared);
    now+=weekMs;
    game.tickFortress(now);
    game.tickFortress(now);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM orange_empire_crystal_wallets").get().n,0);
    const status=game.fortressStatus(human,now);
    assert.equal(status.previousWeek,week);
    assert.equal(status.previousLeaderboard.find(row=>row.isYou).rank,2);
    assert.equal(status.leaderboard.some(row=>row.isYou),false);
    const receipts=()=>sql.prepare("SELECT body FROM player_messages WHERE recipient_id=? AND message_type='system' ORDER BY id").pluck().all(human);
    assert.equal(receipts().length,1);
    assert.match(receipts()[0],/#2.*130 green crystals/);
    assert.equal(sql.prepare("SELECT balance FROM player_green_crystals WHERE user_id=?").get(human).balance,130);

    const legacyWeek=Date.UTC(2026,10,30);
    sql.prepare("INSERT INTO fortress_settled_weeks VALUES (?)").run(legacyWeek);
    sql.prepare("INSERT INTO fortress_rewards VALUES (?,?,1,150)").run(legacyWeek,"player-"+human);
    sql.prepare("UPDATE player_green_crystals SET balance=0,total_earned=280 WHERE user_id=?").run(human);
    const fortress=require("../database/hiddenFortress");
    fortress.migrate(sql);
    fortress.migrate(sql);
    assert.equal(receipts().length,2);
    assert.match(receipts()[1],/#1.*150 green crystals/);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM player_notifications WHERE recipient_id=? AND kind='game_message'").get(human).n,2);
    assert.deepEqual(sql.prepare("SELECT balance,total_earned FROM player_green_crystals WHERE user_id=?").get(human),{balance:0,total_earned:280});

    const save=sql.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?");
    for(const row of sql.prepare("SELECT id,state FROM orange_empire_commanders").all()){
      const state=JSON.parse(row.state);
      state.army=row.id<=4?{"Explorer Trooper":row.id===4?1:2000}:{};
      state.alienHighestDefeated=row.id===1?8:row.id===2?19:0;
      save.run(JSON.stringify(state),row.id);
    }
    const get=id=>JSON.parse(sql.prepare("SELECT state FROM orange_empire_commanders WHERE id=?").get(id).state);
    const originalFight=game.fightOrangeAlienBase.bind(game);
    const battles=[];
    game.fightOrangeAlienBase=(state,level,army,formation)=>{
      battles.push(level);
      if(level===1)return originalFight(state,level,army,formation);
      return {victory:true,survivors:{"Explorer Trooper":1900}};
    };
    game.advanceOrangeEmpireRace(now);
    assert.deepEqual(battles,[9,20,1,1]);
    assert.equal(get(1).army["Explorer Trooper"],1900);
    assert.equal(get(1).alienHospital[0].count,30);
    assert.equal(get(3).alienHighestDefeated,1);
    assert.equal(get(4).alienHighestDefeated,0);
    assert.equal(get(4).army["Explorer Trooper"],0);
    const current=()=>race.progress(sql);
    assert.equal(current().green,1);
    assert.equal(current().red,1);
    game.advanceOrangeEmpireRace(now+1000);
    assert.equal(battles.length,4);

    // Controlled funding below and above the exact human unlock threshold.
    sql.prepare("UPDATE orange_empire_crystal_bank SET green_balance=9999,red_balance=100").run();
    game.advanceOrangeEmpireRace(now+1000);
    assert.equal(current().stationId,null);
    race.earn(sql,10,{green:100,red:0});
    game.advanceOrangeEmpireRace(now+1000);
    assert.ok(current().stationId);
    assert.equal(current().green,99);
    assert.match(game.unlockAlienStation(human,current().stationId).error,/already been claimed/);
    const station=()=>sql.prepare("SELECT * FROM orange_empire_station").get();
    assert.equal(station().protection_until-station().unlocked_at,rules.wallDuration);
    game.advanceOrangeEmpireRace(now+1000);
    assert.equal(current().wallCompletesAt,null);

    for(const row of sql.prepare("SELECT id,state FROM orange_empire_commanders").all()){
      const state=JSON.parse(row.state);
      state.army={};
      delete state.alienHospital;
      save.run(JSON.stringify(state),row.id);
    }
    sql.prepare("UPDATE orange_empire_station SET plasma_wall_level=19").run();
    sql.prepare("UPDATE orange_empire_crystal_bank SET green_balance=3100,red_balance=99").run();
    game.advanceOrangeEmpireRace(now);
    assert.equal(current().wallCompletesAt,now+rules.wallDuration);
    assert.equal(current().green,3000);
    game.advanceOrangeEmpireRace(now+rules.wallDuration-1);
    assert.equal(current().plasmaWallLevel,19);
    now+=rules.wallDuration;
    game.advanceOrangeEmpireRace(now);
    assert.equal(current().plasmaWallLevel,20);
    assert.equal(current().spaceportStatus,"not_started");
    race.earn(sql,10,{green:0,red:1});
    game.advanceOrangeEmpireRace(now);
    assert.equal(current().spaceportCompletesAt,now+rules.spaceshipDuration);
    assert.equal(current().green,0);
    assert.equal(current().red,0);
    const npcFinished=now+rules.spaceshipDuration;
    const npcStation=current().stationId;
    const humanStation=npcStation===1?2:1;
    sql.prepare("INSERT INTO alliance_crystal_bank(alliance_id,green_balance,red_balance) VALUES (?,13100,100)").run(alliance);
    now++;
    assert.ok(game.unlockAlienStation(human,humanStation).success);
    const humanWall=game.buildAlienStation(human,"plasma-wall");
    assert.equal(humanWall.durationMs,rules.wallDuration);
    assert.deepEqual(humanWall.cost,{green:100,red:0});
    sql.prepare("UPDATE alliance_space_stations SET plasma_wall_level=20,plasma_wall_status='built',plasma_wall_started_at=NULL WHERE station_id=?").run(humanStation);
    const humanBase=game.buildAlienStation(human,"spaceport");
    assert.equal(humanBase.completesAt,npcFinished+1);
    assert.deepEqual(humanBase.cost,{green:3000,red:100});
    chapter.completeSpaceships(sql,npcFinished-1);
    assert.equal(chapter.winner(sql),null);
    chapter.completeSpaceships(sql,npcFinished+2);
    assert.deepEqual(chapter.winner(sql),{stationId:npcStation,allianceName:"The Orange Empire",completedAt:npcFinished,
      allianceId:rules.orangeId,humanityDefeated:true});
    assert.equal(sql.prepare("SELECT spaceport_status FROM alliance_space_stations").get().spaceport_status,"built");
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM users").get().n,1);
    assert.equal(game.getAlienStationStatus(human).earthWinner.humanityDefeated,true);
    // A failed debit leaves no history. Successful donations update both balances and the log.
    assert.ok(game.donateAlienCrystals(human,"green",1).error);
    assert.equal(game.allianceCrystalDonations(human).history.length,0);
    sql.prepare("UPDATE player_green_crystals SET balance=60 WHERE user_id=?").run(human);
    sql.prepare("INSERT INTO player_red_crystals(user_id,balance,total_earned) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET balance=excluded.balance").run(human,4,4);
    const bank=game.allianceState(human).crystalBank;
    assert.equal(game.donateAlienCrystals(human,"green",3).allianceGreen,bank.green+3);
    assert.equal(game.donateAlienCrystals(human,"red",2).allianceRed,bank.red+2);
    for(let i=0;i<50;i++)assert.equal(game.donateAlienCrystals(human,"green",1).success,true);
    const donations=game.allianceCrystalDonations(human);
    assert.deepEqual(donations.totals,[{userId:human,username:"EarthPilot",green:53,red:2}]);
    assert.equal(donations.history.length,50);
    assert.equal(donations.history[0].at,now);
    assert.deepEqual(game.allianceCrystalDonations(human,donations.next).history.map(({kind,amount})=>[kind,amount]),[["red",2],["green",3]]);
    assert.equal(game.allianceCrystalDonations(-1),null);
  }finally{
    Date.now=realNow;
    sql.close();game.close();rmSync(dir,{recursive:true,force:true});
  }
});
