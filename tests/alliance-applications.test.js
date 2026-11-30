const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const SQLite=require("better-sqlite3");

test("pending membership count follows applications and existing officer permissions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"cm-205-"));
  process.env.DATABASE_PATH=join(dir,"game.sqlite");
  const Game=require("../database/database"),game=new Game(),db=new SQLite(process.env.DATABASE_PATH);
  try{
    const [leader,deputy,diplomat,member,rival,first,second,third]=Array.from({length:8},(_,i)=>
      game.createUser("pilot"+i+"@example.test","Pilot"+i,"fixture").userId);
    game.createAlliance(leader,"Blue Fleet");
    game.createAlliance(rival,"Red Fleet");
    const allianceId=game.allianceState(leader).alliance.id;
    const redId=game.allianceState(rival).alliance.id;
    const add=db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,?)");
    add.run(deputy,allianceId,"Co-Leader");
    add.run(diplomat,allianceId,"Diplomat");
    add.run(member,allianceId,"Treasurer");
    const count=id=>game.listPlayerNotifications(id).pendingAllianceApplications;
    assert.equal(count(leader),0);
    for(const applicant of [first,second,third])assert.ok(game.joinAlliance(applicant,"Blue Fleet").applied);
    assert.ok(game.joinAlliance(first,"Blue Fleet").applied);
    assert.deepEqual([leader,deputy,diplomat,member,rival,first].map(count),[3,3,3,0,0,0]);
    assert.deepEqual(game.allianceState(member).applications,[]);
    assert.match(game.allianceApplication(member,first,true).error,/cannot process/);
    assert.equal(game.allianceApplication(diplomat,first,false).pendingAllianceApplications,2);
    assert.equal(game.allianceApplication(deputy,second,true).pendingAllianceApplications,1);
    db.prepare("INSERT INTO alliance_invitations(user_id,alliance_id) VALUES (?,?)").run(third,redId);
    assert.equal(game.respondToAllianceInvite(third,redId,true).message,"Invitation accepted.");
    assert.deepEqual([leader,deputy,diplomat].map(count),[0,0,0]);
  }finally{db.close();game.close();rmSync(dir,{recursive:true,force:true});}
});
