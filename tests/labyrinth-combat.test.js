const assert=require("node:assert/strict");
const {test}=require("node:test");
const {createBattle,labyrinthMonster,strike,strikeAutomatically,counterattackPower}=require("../database/labyrinthCombat");

const knight={maxHp:33247,attack:1000,healing:0,enemyAttackReduction:0,enemyHpReduction:0,enemyHealingReduction:0};

test("all supported snapshots survive the historical cutoffs with positive HP",()=>{
  for(const combatVersion of [undefined,1,2,3,4,5]){
    const monster={...labyrinthMonster(50),damage:1,hp:500000,heal:0};
    const battle={...createBattle(monster,knight,0),combatVersion};
    for(let round=1;round<=151;round++){
      assert.deepEqual(strike(battle),{victory:false,defeat:false},`version ${combatVersion}, round ${round}`);
      assert.equal(battle.round,round);
      assert.equal(battle.knightHp,33247-2*round);
    }
  }
});

test("new fights use the original passive healing formulas and v4 snapshots retain theirs",()=>{
  const monster={...labyrinthMonster(104),damage:1000,heal:15,healingCap:1200};
  const equipped={...knight,healing:50,enemyAttackReduction:50,enemyHealingReduction:50};
  const fresh=createBattle(monster,equipped,0);
  const saved=JSON.parse(JSON.stringify({...fresh,combatVersion:4}));
  assert.equal(fresh.combatVersion,5);
  assert.equal(counterattackPower(monster,equipped),1000);
  strikeAutomatically(fresh);
  strikeAutomatically(saved);
  assert.equal(fresh.log[0].damage,2000);
  assert.equal(saved.log[0].damage,2000);
  assert.equal(fresh.log[1].knightRegen,949);
  assert.equal(fresh.log[1].regen,600);
  assert.equal(saved.log[1].knightRegen,550);
  assert.equal(saved.log[1].regen,150);
  assert.equal(saved.log[1].netHpLost,450);
  assert.equal(fresh.log[1].grossDamage,undefined);
});

test("ordinary HP damage alone determines victory or defeat",()=>{
  const monster={...labyrinthMonster(50),damage:10,heal:0};
  const battle=createBattle(monster,knight,0);
  battle.knightHp=5;
  assert.deepEqual(strike(battle),{victory:false,defeat:true});
  assert.equal(battle.log.at(-1).damage,5);
  assert.equal(battle.knightHp,0);
  const finishing=createBattle(monster,knight,0);
  finishing.monsterHp=1;
  assert.deepEqual(strike(finishing),{victory:true,defeat:false});
  assert.equal(finishing.monsterHp,0);
});

test("legacy floor 30 stats and current rewards retain their existing values",()=>{
  const names=["Spore Mutant","Xeno Stalker","Plasma Beast","Cave Reaper","Void Sentinel","Alien Warden","Abyss Predator","Crystal Devourer","Nightmare Guardian","Alien Overlord"];
  for(let chamber=1;chamber<=10;chamber++){
    const monster=labyrinthMonster(290+chamber,3);
    const hp=291000+(chamber-1)*500+(chamber===10?4500:0);
    assert.equal(monster.boss,chamber===10);
    assert.equal(monster.name,names[chamber-1]);
    assert.equal(monster.hp,hp);
    assert.equal(monster.damage,Math.round(Math.round((65+17*chamber)*8*Math.pow(1.22,28))*1.2));
    assert.equal(monster.heal,15);
    assert.equal(monster.rewardHp,Math.floor(hp/100));
    assert.equal(labyrinthMonster(290+chamber).rewardHp,monster.rewardHp);
  }
});

test("automatic special abilities use the existing strike, threshold and per-battle limits",()=>{
  const monster={...labyrinthMonster(1),hp:50000,damage:1,heal:0};
  const hero={...knight,maxHp:10000};
  const battle=createBattle(monster,hero,0);
  strikeAutomatically(battle);
  assert.equal(battle.log[0].action,"critical");
  assert.equal(battle.log[0].damage,2000);
  battle.knightHp=2000;
  strikeAutomatically(battle);
  assert.equal(battle.log.at(-2).action,"attack");
  assert.ok(battle.knightHp<2000);
  strikeAutomatically(battle);
  assert.equal(battle.log.at(-2).action,"regen");
  assert.equal(battle.log.at(-2).heal,5000);
  battle.knightHp=1999;
  strikeAutomatically(battle);
  assert.equal(battle.log.at(-2).action,"attack");

  const legacy=createBattle(monster,hero,0);
  legacy.combatVersion=2;
  legacy.knightHp=1000;
  assert.deepEqual(strikeAutomatically(legacy),{victory:false,defeat:false});
  assert.equal(legacy.criticalUsed,false);
  assert.equal(legacy.regenUsed,false);

  const manual=createBattle(monster,hero,0);
  manual.knightHp=1900;
  strike(manual);
  assert.equal(manual.log[0].action,"attack");
  strike(manual,"critical");
  assert.match(strike(manual,"critical").error,/already used/);
  manual.knightHp=5000;
  strike(manual,"regen");
  assert.equal(manual.log.at(-2).heal,5000);
  assert.match(strike(manual,"regen").error,/already used/);
  manual.knightHp=0;
  assert.deepEqual(strikeAutomatically(manual),{victory:false,defeat:true});
});

test("automatic batches persist a live battle beyond round 100 and match manual resolution",()=>{
  const {mkdtempSync,rmSync}=require("node:fs");
  const {tmpdir}=require("node:os");
  const {join}=require("node:path");
  const SQLite=require("better-sqlite3");
  const folder=mkdtempSync(join(tmpdir(),"labyrinth-long-combat-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const Game=require("../database/database");
  const game=new Game(),sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const player=(username,room,bonus)=>{
      const {userId}=game.createUser(username+"@example.test",username,"fixture");
      sql.prepare("INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,7)").run(userId);
      game.getLabyrinthStatus(userId);
      sql.prepare("UPDATE labyrinth_players SET combat_room=?,combat_hp_bonus=? WHERE user_id=?").run(room,bonus,userId);
      return userId;
    };
    const manualId=player("ManualKnight",50,23247);
    const autoId=player("AutoKnight",50,23247);
    const otherId=player("OtherKnight",54,23195);
    const otherBefore=game.getLabyrinthStatus(otherId);
    const roomMonster=game.labyrinthMonster(50);
    game.labyrinthMonster=room=>room===50?{...roomMonster,hp:150500,damage:1,heal:0}:labyrinthMonster(room);
    const started=game.labyrinthBattle(manualId,"start");
    assert.ok(started.battle);
    let manual=started;
    for(let round=1;round<=150;round++){
      manual=game.labyrinthBattle(manualId,round===1?"critical":"strike");
    }
    assert.equal(manual.victory,true);

    const first=game.runLabyrinthMission(autoId);
    const automaticId=first.battle.automaticId;
    assert.equal(first.battle.round,64);
    assert.ok(first.battle.knightHp>0&&first.battle.monsterHp>0);
    assert.equal(first.status.knight.bonusHp,23247);
    assert.equal(first.status.room,50);
    assert.equal(first.status.missionsToday,1);
    assert.equal(game.labyrinthBattle(autoId,"status").battle.round,64);
    assert.match(game.runLabyrinthMission(autoId,{automaticId:"wrong"}).error,/no longer active/);

    assert.equal(first.battle.log[0].action,"critical");
    const second=game.runLabyrinthMission(autoId,{automaticId});
    assert.equal(second.battle.round,128);
    assert.ok(second.battle.knightHp>0&&second.battle.monsterHp>0);
    assert.equal(second.status.missionsToday,1);
    const final=game.runLabyrinthMission(autoId,{automaticId});
    assert.equal(final.battle,null);
    assert.equal(final.victory,true);
    assert.equal(final.status.room,51);
    assert.equal(final.status.knight.bonusHp,23747);
    assert.equal(final.status.missionsToday,1);
    assert.deepEqual(final.log,manual.log);
    assert.match(game.runLabyrinthMission(autoId,{automaticId}).error,/Start a battle first/);
    // A replay activates regeneration after crossing the threshold in the next chunk.
    const originalKnight=game.labyrinthKnight.bind(game);
    game.labyrinthKnight=id=>id===autoId?{...originalKnight(id),maxHp:10000,healing:0}:originalKnight(id);
    game.labyrinthMonster=room=>room===50?{...roomMonster,hp:100500,damage:62.5,heal:0}:labyrinthMonster(room);
    const replay=game.runLabyrinthMission(autoId,{room:50});
    assert.equal(replay.battle.round,64);
    assert.equal(replay.battle.knightHp,2000);
    assert.equal(replay.battle.regenUsed,false);
    const replayDone=game.runLabyrinthMission(autoId,{automaticId:replay.battle.automaticId});
    assert.equal(replayDone.victory,true);
    assert.equal(replayDone.status.room,51);
    assert.equal(replayDone.status.missionsToday,2);
    assert.deepEqual(replayDone.log.filter(({action})=>action==="critical"||action==="regen")
      .map(({action,round})=>[action,round]),[["critical",1],["regen",66]]);
    game.labyrinthKnight=originalKnight;
    const guardedId=player("GuardedKnight",50,23247);
    const individualId=player("IndividualKnight",50,23247);
    let guarded=game.labyrinthBattle(guardedId,"start");
    let individual=game.labyrinthBattle(individualId,"start");
    const expectation=({battleId,startedAt,room,round})=>({battleId,startedAt,room,round});
    const expectedBattle=expectation(guarded.battle);
    assert.match(game.labyrinthBattle(guardedId,"strike",{strikes:10}).error,/Invalid strike batch/);
    assert.match(game.labyrinthBattle(guardedId,"strike",{expectedBattle,strikes:11}).error,/Invalid strike batch/);
    guarded=game.labyrinthBattle(guardedId,"strike",{expectedBattle,strikes:10});
    for(let i=0;i<10;i++)individual=game.labyrinthBattle(individualId,"strike");
    assert.equal(guarded.battle.round,10);
    assert.equal(guarded.status.missionsToday,1);
    assert.deepEqual(guarded.battle.log,individual.battle.log);
    assert.equal(guarded.battle.knightHp,individual.battle.knightHp);
    assert.equal(guarded.battle.monsterHp,individual.battle.monsterHp);
    const duplicate=game.labyrinthBattle(guardedId,"strike",{expectedBattle,strikes:10});
    assert.match(duplicate.error,/battle changed/);
    assert.equal(duplicate.battle.round,10);
    const previous=expectation(guarded.battle);
    game.labyrinthBattle(guardedId,"retreat");
    assert.equal(game.labyrinthBattle(guardedId,"strike",{expectedBattle:previous}).battle,null);
    const replacement=game.labyrinthBattle(guardedId,"start").battle;
    assert.notEqual(replacement.battleId,previous.battleId);
    const wrongBattle=game.labyrinthBattle(guardedId,"strike",{expectedBattle:{...previous,round:0}});
    assert.equal(wrongBattle.battle.round,0);
    assert.equal(wrongBattle.battle.battleId,replacement.battleId);

    const otherAfter=game.getLabyrinthStatus(otherId);
    assert.equal(otherAfter.room,otherBefore.room);
    assert.equal(otherAfter.knight.bonusHp,otherBefore.knight.bonusHp);
    assert.deepEqual(otherAfter.crystals,otherBefore.crystals);
  }finally{
    sql.close();
    game.close();
    rmSync(folder,{recursive:true,force:true});
  }
});
