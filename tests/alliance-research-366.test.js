const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {execFileSync}=require("node:child_process");
const SQLite=require("better-sqlite3");
const research=require("../src/shared/allianceResearch");
const {defenseGridLevels,unitTrainingDuration,unitRequirement}=require("../src/shared/unitEconomy");
const {fight}=require("../shared/combatEngine");

test("mixed prices, legacy migration, simultaneous settlement and development bonuses",()=>{
  const folder=mkdtempSync(join(tmpdir(),"mars-366-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  const game=new(require("../database/database"))();
  const sql=new SQLite(process.env.DATABASE_PATH);
  const clock=Date.now;
  let now=clock();
  Date.now=()=>now;
  try{
    assert.deepEqual(research.splitPrice(15000),{Gold:1000,Iron:1000,Water:1000,Solar:12000});
    const odd=research.splitPrice(1000);
    assert.deepEqual(odd,{Gold:67,Iron:67,Water:66,Solar:800});
    const leader=game.createUser("research@example.test","Researcher","fixture").userId;
    const peer=game.createUser("deputy@example.test","Deputy","fixture").userId;
    game.createAlliance(leader,"Research Fleet");
    const id=game.allianceState(leader).alliance.id;
    sql.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,'Co-Leader')").run(peer,id);
    const treasury=()=>game.allianceEconomy(leader,id,now).treasury;
    const setStock=resources=>sql.prepare("UPDATE alliance_treasury SET resources=? WHERE alliance_id=?").run(JSON.stringify(resources),id);
    const setBonuses=bonuses=>sql.prepare("UPDATE alliance_treasury SET bonuses=? WHERE alliance_id=?").run(JSON.stringify(bonuses),id);
    const attack=research.combatKey("attack",research.units[0]),health=research.combatKey("health",research.units[0]);
    const stock={Gold:10000,Iron:10000,Water:65,Solar:10000};
    setStock(stock);
    assert.match(game.upgradeAllianceBonus(leader,attack).error,/lacks resources/);
    assert.deepEqual(treasury(),stock);
    setStock({...stock,Water:10000});
    assert.ok(game.upgradeAllianceBonus(leader,attack).economy.researchJobs.attack);
    assert.match(game.upgradeAllianceBonus(leader,attack).error,/occupied/);
    assert.ok(game.upgradeAllianceBonus(peer,health).economy.researchJobs.health);
    const jobs=game.upgradeAllianceBonus(leader,"growth2").economy.researchJobs;
    assert.deepEqual(Object.keys(jobs).sort(),["attack","development","health"]);
    assert.deepEqual(treasury(),{Gold:9799,Iron:9799,Water:9802,Solar:7600});

    const end=jobs.development.endsAt;
    sql.prepare("UPDATE game_progress SET structures=?,resources=? WHERE user_id=?")
      .run('{"Gold Synthesizer":1}','{"Gold":0}',leader);
    game.runtime(leader);
    sql.prepare("UPDATE game_runtime SET production_at=?,production_carry='{}' WHERE user_id=?").run(end-5000,leader);
    now=end+10000;
    const snapshot=game.syncGame(leader,now);
    assert.equal(snapshot.resources.Gold,1);
    assert.equal(JSON.parse(game.runtime(leader).production_carry).Gold,.52);
    assert.deepEqual(game.researchState(id,now),{bonuses:{[attack]:1,[health]:1,growth2:1},researchJobs:{}});

    setBonuses({growth:10,growth2:10,gridHealth:10,gridAttack:10,training:10,transport:10});
    assert.equal(game.activeAllianceBonuses(leader,now).growth,40);
    assert.deepEqual(game.tradeLimits(leader,3,now),{transaction:30000,daily:60000});
    sql.prepare("INSERT INTO player_vip_periods VALUES (?,?,?)").run(leader,now,now+3600000);
    assert.deepEqual(game.tradeLimits(leader,3,now),{transaction:30000,daily:120000});
    const unit="Explorer Trooper", requirement=unitRequirement(unit);
    sql.prepare("UPDATE game_progress SET structures=?,resources=? WHERE user_id=?")
      .run(JSON.stringify({[requirement.building]:requirement.level,"Cargo Depot":3}),
        JSON.stringify({Gold:100000,Iron:100000,Water:100000,Solar:100000}),leader);
    const trained=game.trainUnits(leader,unit,1);
    assert.equal(trained.error,undefined);
    const training=Object.values(trained.trainingQueues).flat()[0];
    assert.equal(training.endsAt-training.startsAt,Math.max(1000,Math.ceil(unitTrainingDuration(unit)*1000*(1-requirement.level*.03)*.8)));
    const battle=fight({"Alien Infantry":20},{},null,{},{
      attackerIsAlien:true,playerDefense:true,maxRounds:1,random:()=>0,trace:true,
      defenseGridLevel:1,defenseGridBonuses:game.activeAllianceBonuses(leader,now),
    });
    assert.equal(battle.report[0].grid.startHealth,defenseGridLevels[1].health*1.2);
    assert.equal(battle.report[0].events.find(event=>event.kind==="grid-shot").baseDamage,defenseGridLevels[1].attack*1.2);

    sql.exec(`DROP TABLE alliance_research_jobs;
      CREATE TABLE alliance_research_jobs (alliance_id INTEGER PRIMARY KEY REFERENCES alliances(id) ON DELETE CASCADE,
        kind TEXT NOT NULL, level INTEGER NOT NULL, ends_at INTEGER NOT NULL)`);
    const future=now+86400000;
    sql.prepare("INSERT INTO alliance_research_jobs VALUES (?,?,?,?)").run(id,attack,2,future);
    const restored=JSON.parse(execFileSync(process.execPath,["-e",
      `const Game=require("./database/database"); const game=new Game(); console.log(JSON.stringify(game.researchState(${id},${now}))); game.close();`
    ],{encoding:"utf8"}).trim().split("\n").at(-1));
    assert.deepEqual(restored.researchJobs.attack,{kind:attack,level:2,endsAt:future});
    assert.equal(restored.bonuses.transport,10);
    assert.deepEqual(treasury(),{Gold:9799,Iron:9799,Water:9802,Solar:7600});
  }finally{
    Date.now=clock;sql.close();game.close();rmSync(folder,{force:true,recursive:true});
  }
});
