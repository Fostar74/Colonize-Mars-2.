const assert=require("node:assert/strict");
const {test}=require("node:test");
const {labyrinthMonster,createBattle,strike,strikeAutomatically,repairFinalFloorBattle}=require("../database/labyrinthCombat");
const {restoreLabyrinthAttempts}=require("../scripts/restore-labyrinth-30-attempts");
const SQLite=require("better-sqlite3");
const knight={maxHp:728081,attack:1500,healing:50,enemyAttackReduction:50,enemyHpReduction:50,enemyHealingReduction:50};

test("room 30-5 resolves simultaneous damage and regeneration, not an intermediate death",()=>{
  const monster={...labyrinthMonster(295),damage:377083};
  const battle=createBattle(monster,knight,0);
  battle.knightHp=350000;
  assert.deepEqual(strike(battle),{victory:false,defeat:false});
  assert.equal(battle.knightHp,336957);
  assert.equal(battle.log.at(-1).grossDamage,377083);
  assert.equal(battle.log.at(-1).knightRegen,364040);
  assert.equal(battle.log.at(-1).netHpLost,13043);
  battle.knightHp=13043;
  assert.deepEqual(strike(battle),{victory:false,defeat:true});
  assert.equal(battle.knightHp,0);
});

test("all final floor rooms have smoothly rising attack and achievable ordinary combat",()=>{
  let previous=labyrinthMonster(290).damage;
  for(let room=291;room<=300;room++){
    const m=labyrinthMonster(room);
    assert.ok(m.damage>previous && m.damage-previous<8000, String(room));
    assert.equal(m.hp,labyrinthMonster(room,5).hp);
    assert.equal(m.rewardHp,labyrinthMonster(room,5).rewardHp);
    previous=m.damage;
    for(const play of [strike,strikeAutomatically]){
      const b=createBattle(m,knight,0);
      let result;
      for(let i=0;i<500;i++){
        result=play(b);
        if(result.victory||result.defeat)break;
      }
      assert.equal(result.victory,true,`room ${room}, ${play.name}`);
      assert.ok(b.knightHp>0);
    }
  }
});

test("only existing floor 30 v5 snapshots are repaired without losing health or history",()=>{
  const battle=createBattle(labyrinthMonster(295,5),knight,0);
  battle.combatVersion=5;
  battle.knightHp=350000;
  battle.log=[{round:47,actor:"monster"}];
  battle.round=47;
  battle.regenUsed=true;
  assert.ok(repairFinalFloorBattle(battle));
  assert.equal(battle.combatVersion,6);
  assert.equal(battle.knightHp,350000);
  assert.deepEqual(battle.log,[{round:47,actor:"monster"}]);
  assert.equal(battle.round,47);
  assert.equal(battle.regenUsed,true);
  assert.equal(battle.monster.damage,labyrinthMonster(295).damage);
  assert.equal(repairFinalFloorBattle(battle),false);
  assert.equal(repairFinalFloorBattle(createBattle(labyrinthMonster(290),knight,0)),false);
});

test("exactly six compensation attempts are granted once to verified account, no reset of other data",()=>{
  const sql=new SQLite(":memory:");
  try{
    sql.exec("CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT); CREATE TABLE labyrinth_players(user_id INTEGER PRIMARY KEY, combat_room INTEGER, bonus_battles INTEGER, missions_today INTEGER, combat_hp_bonus INTEGER); INSERT INTO users VALUES(1,'MazeRunner'),(2,'KakaMarianka'); INSERT INTO labyrinth_players VALUES(1,295,2,10,123),(2,295,4,9,789)");
    assert.equal(restoreLabyrinthAttempts(sql).after,8);
    assert.equal(restoreLabyrinthAttempts(sql).status,"already applied");
    assert.deepEqual(sql.prepare("SELECT * FROM labyrinth_players ORDER BY user_id").all(),[
      {user_id:1,combat_room:295,bonus_battles:8,missions_today:10,combat_hp_bonus:123},
      {user_id:2,combat_room:295,bonus_battles:4,missions_today:9,combat_hp_bonus:789}
    ]);
  }finally{sql.close();}
});

test("server requires a final door and only victory against Helen completes the labyrinth",()=>{
  const {mkdtempSync,rmSync}=require("node:fs");
  const folder=mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"labyrinth-doors-"));
  process.env.DATABASE_PATH=require("node:path").join(folder,"game.sqlite");
  const Game=require("../database/database");
  const db=new Game(), sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const {userId}=db.createUser("door@example.test","DoorKnight","fixture");
    sql.prepare("INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,50)").run(userId);
    db.getLabyrinthStatus(userId);
    sql.prepare("UPDATE labyrinth_players SET combat_room=300 WHERE user_id=?").run(userId);
    db.labyrinthMonster=room=>({...labyrinthMonster(room),hp:1});
    const status=db.getLabyrinthStatus(userId);
    assert.deepEqual(status.finalDoors.map(d=>d.id),["left","center","right"]);
    assert.match(db.labyrinthBattle(userId,"start").error,/Choose/);
    assert.match(db.runLabyrinthMission(userId,{door:"fake"}).error,/Choose/);
    assert.equal(db.getLabyrinthStatus(userId).missionsToday,0);
    const left=db.labyrinthBattle(userId,"start",{door:"left"});
    assert.equal(left.battle.monster.name,"Void Sentinel");
    const side=db.labyrinthBattle(userId,"strike");
    assert.equal(side.victory,true);
    assert.equal(side.status.room,300);
    assert.equal(side.medicineFound,false);
    const right=db.runLabyrinthMission(userId,{door:"right"});
    assert.equal(right.victory,true);
    assert.equal(right.status.room,300);
    assert.equal(right.monster.name,"Alien Overlord");
    const center=db.labyrinthBattle(userId,"start",{door:"center"});
    assert.equal(center.battle.monster.name,"Helen of Troy");
    const win=db.labyrinthBattle(userId,"strike");
    assert.equal(win.victory,true);
    assert.equal(win.status.room,301);
    assert.equal(win.medicineFound,true);
    assert.equal(win.status.missionsToday,3);
  }finally{sql.close();db.close();rmSync(folder,{recursive:true,force:true});}
});
