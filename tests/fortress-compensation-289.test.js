const {test}=require("node:test");
const assert=require("node:assert/strict");
const {mkdtempSync,rmSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const {randomUUID}=require("node:crypto");
const SQLite=require("better-sqlite3");
const {periodAt}=require("../src/shared/hiddenFortress");
const {compensateXenoReaper}=require("../database/fortressAttemptCredits");
const {compensateXenoReaperVictories}=require("../database/hiddenFortress");

test("Issue 289 credits only the missing win and withdraws only an unused attempt credit",()=>{
  const directory=mkdtempSync(join(tmpdir(),"fortress-289-"));
  process.env.DATABASE_PATH=join(directory,"game.sqlite");
  const game=new(require("../database/database"))();
  const sql=new SQLite(process.env.DATABASE_PATH);
  const now=Date.UTC(2026,11,4,21,40), {week,day}=periodAt(now);
  try{
    const other=game.createUser("other@example.test","OtherPlayer","fixture").userId;
    const target=game.createUser("target@example.test","XenoReaper","fixture").userId;
    assert.equal(target,2);
    const insert=sql.prepare(`INSERT INTO fortress_attempts(entrant,player_id,request_id,week,day,fought_at,obstacle,victory,strength,report)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const start=(who,obstacle,victory)=>insert.run("player-"+who,who,randomUUID(),week,day,now-120000,obstacle,victory,123,JSON.stringify({fixture:true}));
    for(let obstacle=1;obstacle<=4;obstacle++)start(target,obstacle,1);
    start(target,5,0);
    start(other,1,1);
    assert.equal(compensateXenoReaper(sql,now-5000).after,1);
    const attempts=()=>sql.prepare("SELECT * FROM fortress_attempts ORDER BY id").all();
    const original=attempts();
    const beforeOther=game.fortressStatus(other,now).attemptsRemaining;
    const result=compensateXenoReaperVictories(sql,now);
    assert.deepEqual(result.before,{victories:4,obstacle:4,attemptsRemaining:1,leaderboard:{rank:1,cleared:4,strength:123}});
    assert.deepEqual(result.after,{victories:5,obstacle:5,attemptsRemaining:0,leaderboard:{rank:1,cleared:5,strength:0}});
    assert.equal(result.granted,1);
    assert.equal(result.unusedAttemptWithdrawn,true);
    assert.deepEqual(attempts(),original);
    assert.equal(game.fortressStatus(other,now).attemptsRemaining,beforeOther);
    const status=game.fortressStatus(target,now);
    assert.equal(status.cleared,5);
    assert.deepEqual(status.progressCredit,{victories:1});
    assert.equal(status.nextObstacle.number,6);
    assert.equal(status.leaderboard.find(row=>row.isYou).cleared,5);
    assert.equal(compensateXenoReaperVictories(sql,now+5000).status,"already applied");

    sql.prepare("DELETE FROM fortress_progress_credits WHERE issue=289").run();
    start(target,5,1);
    const alreadyWon=compensateXenoReaperVictories(sql,now);
    assert.equal(alreadyWon.granted,0);
    assert.equal(alreadyWon.unusedAttemptWithdrawn,false);
    assert.deepEqual(alreadyWon.before,alreadyWon.after);
    assert.equal(alreadyWon.after.victories,5);
    assert.equal(alreadyWon.after.attemptsRemaining,0);
    assert.equal(game.fortressStatus(target,now).progressCredit,undefined);
  }finally{sql.close();game.close();rmSync(directory,{recursive:true,force:true});}
});
