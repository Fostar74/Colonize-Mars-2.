const {test}=require("node:test");
const assert=require("node:assert/strict");
const {mkdtempSync,rmSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const {randomUUID}=require("node:crypto");
const SQLite=require("better-sqlite3");
const {periodAt}=require("../src/shared/hiddenFortress");
const {compensateXenoReaper}=require("../database/fortressAttemptCredits");

test("Issue 287 grants one date-bound attempt while preserving Fortress progress and reports",()=>{
  const directory=mkdtempSync(join(tmpdir(),"fortress-287-"));
  process.env.DATABASE_PATH=join(directory,"game.sqlite");
  const game=new(require("../database/database"))();
  const sql=new SQLite(process.env.DATABASE_PATH);
  const now=Date.UTC(2026,11,4,21,30);
  const {week,day,nextDay}=periodAt(now);
  try{
    const target=game.createUser("target@example.test","XenoReaper","fixture").userId;
    const other=game.createUser("other@example.test","OtherPlayer","fixture").userId;
    const insert=sql.prepare(`INSERT INTO fortress_attempts(entrant,player_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
      VALUES (?,?,?,?,?,?,1,?,?,?)`);
    for(const user of [target,other]){
      sql.prepare("INSERT INTO alien_rewards(user_id,knight_level) VALUES (?,10)").run(user);
      for(let i=0;i<5;i++)insert.run("player-"+user,user,randomUUID(),week,day,now-120000+i,Number(i===0),0,JSON.stringify({fixture:i}));
    }
    const before=sql.prepare("SELECT * FROM fortress_attempts ORDER BY id").all();
    const ranking=game.fortressStatus(target,now).leaderboard;
    assert.equal(game.fortressStatus(target,now).attemptsRemaining,0);
    assert.equal(compensateXenoReaper(sql,day-1).status,"outside authorized UTC day");
    const result=compensateXenoReaper(sql,now);
    assert.deepEqual([result.status,result.userId,result.before,result.after],["applied",target,0,1]);
    assert.equal(compensateXenoReaper(sql,now+1000).status,"already applied");
    const status=game.fortressStatus(target,now);
    assert.equal(status.attemptsRemaining,1);
    assert.equal(status.cleared,1);
    assert.deepEqual(status.leaderboard,ranking);
    assert.equal(game.fortressStatus(other,now).attemptsRemaining,0);
    assert.deepEqual(sql.prepare("SELECT * FROM fortress_attempts ORDER BY id").all(),before);
    const started=game.fortressAttempt(target,{requestId:randomUUID(),week,day,obstacle:2,attempt:5,
      units:["Explorer Trooper","Pulse Sniper","Mech Walker","Gene Warrior"],opponentId:status.offers[0].id},now);
    assert.ok(started.battle,started.error);
    assert.equal(game.fortressStatus(target,now).attemptsRemaining,0);
    assert.equal(sql.prepare("SELECT attempt FROM fortress_draft_offers WHERE entrant=?").get("player-"+target).attempt,6);
    assert.equal(game.fortressStatus(target,nextDay).attemptsRemaining,5);
  }finally{sql.close();game.close();rmSync(directory,{recursive:true,force:true});}
});
