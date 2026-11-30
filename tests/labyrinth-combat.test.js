const assert=require("node:assert/strict");
const {test}=require("node:test");
const {createBattle,labyrinthMonster,strike,updateFormerBoss,counterattackPower}=require("../database/labyrinthCombat");

const knight={maxHp:33247,attack:1000,healing:0,enemyAttackReduction:0,enemyHpReduction:0,enemyHealingReduction:0};

test("all supported snapshots survive the historical cutoffs with positive HP",()=>{
  for(const combatVersion of [undefined,1,2,3]){
    const monster={...labyrinthMonster(50),damage:1,hp:500000,heal:0};
    const battle={...createBattle(monster,knight,0),combatVersion};
    for(let round=1;round<=151;round++){
      assert.deepEqual(strike(battle),{victory:false,defeat:false},`version ${combatVersion}, round ${round}`);
      assert.equal(battle.round,round);
      assert.equal(battle.knightHp,33247-2*round);
    }
  }
});

test("a 5-10 snapshot with MazeRunner’s reported bonus survives round 20 and can regenerate",()=>{
  const monster={...labyrinthMonster(50),hp:50000,damage:5121,heal:3,boss:true,name:"Alien Overlord"};
  const equipped={...knight,healing:50,enemyAttackReduction:50};
  assert.equal(counterattackPower(monster,equipped),5121);
  const battle=updateFormerBoss({...createBattle(monster,equipped,0),round:19,knightHp:10000,monsterHp:20000});
  assert.equal(battle.monster.boss,false);
  assert.equal(battle.knightHp,10000);
  assert.ok(battle.monsterHp>0);
  assert.deepEqual(strike(battle),{victory:false,defeat:false});
  assert.equal(battle.round,20);
  const counter=battle.log.at(-1);
  assert.equal(counter.damage,2271);
  assert.ok(counter.damage-counter.knightRegen<1000);
  assert.equal(battle.regenUsed,false);
  const hp=battle.knightHp;
  assert.deepEqual(strike(battle,"regen"),{victory:false,defeat:false});
  assert.equal(battle.log.at(-2).heal,16623);
  assert.ok(battle.knightHp>hp);
  assert.match(strike(battle,"regen").error,/already used/);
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

test("floor 30 retains its existing monster stats and rewards",()=>{
  const names=["Spore Mutant","Xeno Stalker","Plasma Beast","Cave Reaper","Void Sentinel","Alien Warden","Abyss Predator","Crystal Devourer","Nightmare Guardian","Alien Overlord"];
  for(let chamber=1;chamber<=10;chamber++){
    const monster=labyrinthMonster(290+chamber);
    const hp=291000+(chamber-1)*500+(chamber===10?4500:0);
    assert.equal(monster.boss,chamber===10);
    assert.equal(monster.name,names[chamber-1]);
    assert.equal(monster.hp,hp);
    assert.equal(monster.damage,Math.round(Math.round((65+17*chamber)*8*Math.pow(1.22,28))*1.2));
    assert.equal(monster.heal,15);
    assert.equal(monster.rewardHp,Math.floor(hp/100));
  }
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
    for(let round=1;round<=151;round++){
      if(round===65)manual=game.labyrinthBattle(manualId,"regen");
      manual=game.labyrinthBattle(manualId,"strike");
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

    const regenerated=game.labyrinthBattle(autoId,"regen");
    assert.equal(regenerated.battle.round,65);
    assert.equal(regenerated.battle.regenUsed,true);
    assert.equal(regenerated.battle.log.at(-2).heal,128);
    const second=game.runLabyrinthMission(autoId,{automaticId});
    assert.equal(second.battle.round,129);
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
    const guardedId=player("GuardedKnight",50,23247);
    const individualId=player("IndividualKnight",50,23247);
    let guarded=game.labyrinthBattle(guardedId,"start");
    let individual=game.labyrinthBattle(individualId,"start");
    const expectation=({battleId,startedAt,room,round})=>({battleId,startedAt,room,round});
    for(let i=0;i<10;i++){
      const expectedBattle=expectation(guarded.battle);
      guarded=game.labyrinthBattle(guardedId,"strike",{expectedBattle});
      individual=game.labyrinthBattle(individualId,"strike");
      assert.deepEqual(guarded.battle.log,individual.battle.log);
      assert.equal(guarded.battle.knightHp,individual.battle.knightHp);
      assert.equal(guarded.battle.monsterHp,individual.battle.monsterHp);
      const duplicate=game.labyrinthBattle(guardedId,"strike",{expectedBattle});
      assert.match(duplicate.error,/battle changed/);
      assert.equal(duplicate.battle.round,i+1);
    }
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
