const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");
const {commanderXpThresholds}=require("../src/shared/playerTargeting");

test("verified staff IDs protect both sides of PvP and stay outside the Orange Empire queue",()=>{
  const folder=mkdtempSync(join(tmpdir(),"staff-209-"));
  process.env.DATABASE_PATH=join(folder,"game.sqlite");
  process.env.RENDER="true";
  process.env.ORANGE_EMPIRE_ENABLED="true";
  process.env.ORANGE_EMPIRE_ATTACKS_ENABLED="true";
  const game=new(require("../database/database"))(),db=new SQLite(process.env.DATABASE_PATH);
  const now=Date.UTC(2026,11,1,10),old="2020-01-01 00:00:00",army={"Explorer Trooper":30,"Rover Scout":4};
  const make=(id,username)=>{
    db.prepare("INSERT INTO sqlite_sequence(name,seq) SELECT 'users',? WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='users')").run(id-1);
    db.prepare("UPDATE sqlite_sequence SET seq=? WHERE name='users'").run(id-1);
    const player=game.createUser(username+"@example.test",username,"fixture");
    assert.equal(player.userId,id);
    db.prepare("UPDATE users SET created_at=? WHERE id=?").run(old,id);
    game.awardPlayerXp(id,commanderXpThresholds.at(-1));
    game.runtime(id);
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(army),id);
    return {username,...player.position};
  };
  try{
    const staff=make(22,"RenamedAdmin"),staff2=make(24,"CyberAdminka"),player=make(25,"CyberAdmin");
    db.prepare("INSERT INTO alliances(id,name,leader_id) VALUES (4,'Colonize Mars 2',22)").run();
    db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (22,4,'Leader'),(24,4,'Co-Leader'),(25,4,'Member')").run();
    for(const [source,target] of [[22,player],[25,staff],[24,player],[25,staff2]]){
      assert.match(game.launchPlayerAttack(source,{"Explorer Trooper":1},null,target,false,true).error,/Staff test accounts/);
      assert.match(game.launchPlayerScout(source,target,1).error,/Staff test accounts/);
      assert.deepEqual(JSON.parse(game.runtime(source).army),army);
    }
    assert.equal(db.prepare("SELECT COUNT(*) FROM player_missions").pluck().get(),0);
    assert.equal(db.prepare("SELECT COUNT(*) FROM player_scout_missions").pluck().get(),0);
    const base=id=>game.getPublicBases().find(row=>row.user_id===id);
    assert.equal(base(22).staffTest,"male");
    assert.equal(base(24).staffTest,"female");
    assert.equal(base(25).staffTest,undefined);
    const alliance=game.allianceState(25).alliance;
    assert.ok(alliance.officialAdministration);
    assert.match(alliance.description,/Official Colonize Mars 2/);
    assert.match(alliance.descriptionBg,/Официалната администрация/);
    assert.equal(game.getPlayerProfile(22).staffTest,"male");
    assert.equal(game.rankings(25).players.find(row=>row.id===24).staffTest,"female");
    game.advanceOrangeEmpire(now);
    game.scheduleOrangeEmpireAttacks(now);
    assert.deepEqual(db.prepare("SELECT player_id FROM orange_empire_dispatch_queue").pluck().all(),[25]);
    assert.deepEqual(db.prepare("SELECT player_id FROM orange_empire_attacks").pluck().all(),[25]);
  }finally{db.close();game.close();rmSync(folder,{recursive:true,force:true});}
});
