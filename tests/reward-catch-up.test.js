const assert=require("node:assert/strict");
const {test}=require("node:test");
const {DatabaseSync}=require("node:sqlite");
const {initializeDailyLogin,dailyLoginReward,dailyLoginState}=require("../database/dailyLoginCalendar");
const {extendedLoginReward}=require("../src/shared/extendedLoginRewards");
const {secondaryReward,landingTokenReward,crystalRewardQuantity,crystalRewardColor}=require("../database/alienMissionRules");

// Exercise the production migration and calendar queries using real SQLite.
function memoryDatabase(){
  const sqlite=new DatabaseSync(":memory:");
  sqlite.transaction=fn=>({immediate:()=>{
    sqlite.exec("BEGIN IMMEDIATE");
    try{const result=fn();sqlite.exec("COMMIT");return result;}
    catch(error){sqlite.exec("ROLLBACK");throw error;}
  }});
  sqlite.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, created_at TEXT)");
  return sqlite;
}

test("every Alien Base level has fivefold secondary rewards and its own landing-token reward",()=>{
  for(let level=1;level<=20;level++){
    assert.deepEqual(secondaryReward(level,1),{type:"crafting",amount:5*(20+5*(level-1))});
    assert.deepEqual(secondaryReward(level,2),{type:"resources",amount:5*750*level});
    assert.deepEqual(secondaryReward(level,3),{type:"army",unit:"Explorer Trooper",amount:50*level});
    assert.equal(landingTokenReward(level),level);
    assert.equal(crystalRewardQuantity(level),level>=9?1:0);
    assert.equal(crystalRewardColor(level),level===20?"red":level>=9?"green":null);
  }
});

test("all calendar cycles multiply the previously configured amount by five",()=>{
  for(let day=1;day<=120;day++){
    const previous=day>30?extendedLoginReward(day):{amount:day%7===0?5:day%5===0?(5+day)*5:(250+day*100)*5};
    assert.equal(dailyLoginReward(day).amount,previous.amount*5);
    if(day>30)assert.equal(dailyLoginReward(day).type,["green","red"].includes(previous.type)?"crystals":previous.type);
  }
});

test("world calendar preserves legacy claims and lets returning and new players collect missed days",()=>{
  const db=memoryDatabase();
  try{
    db.exec(`INSERT INTO users VALUES (1,'2026-11-01 20:00:00'),(2,'2026-12-10 01:00:00');
      CREATE TABLE daily_login_claims (user_id INTEGER NOT NULL REFERENCES users(id), day INTEGER NOT NULL CHECK(day >= 1),
        claimed_date TEXT NOT NULL, claimed_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,day), UNIQUE(user_id,claimed_date));
      INSERT INTO daily_login_claims VALUES (1,1,'2026-11-03','2026-11-03 07:00:00'),(1,2,'2026-11-05','2026-11-05 01:00:00');`);
    initializeDailyLogin(db);
    assert.deepEqual({...db.prepare("SELECT * FROM daily_login_claims WHERE user_id=1 AND day=1").get()},
      {user_id:1,day:1,claimed_date:"2026-11-03",claimed_at:"2026-11-03 07:00:00"});
    const now=Date.parse("2026-12-10T00:00:00.000Z");
    assert.equal(dailyLoginState(db,1,now).availableCount,38);
    assert.equal(dailyLoginState(db,2,now).availableCount,40);
    assert.equal(dailyLoginState(db,2,now-1).availableCount,39);
    const insert=db.prepare("INSERT INTO daily_login_claims(user_id,day,claimed_date) VALUES (?,?,?)");
    for(let day=3;day<=40;day++){
      const state=dailyLoginState(db,1,now);
      assert.equal(state.nextDay,day);
      assert.equal(state.availableCount,41-day);
      insert.run(1,state.nextDay,state.today);
    }
    const collected=dailyLoginState(db,1,now);
    assert.equal(collected.availableCount,0);
    assert.equal(collected.claimedToday,true);
    assert.equal(collected.days[9].claimed,true);
    assert.equal(collected.days[10].available,false);
    assert.throws(()=>insert.run(1,40,collected.today));
    assert.equal(dailyLoginState(db,1,now+86400000).availableCount,1);
    initializeDailyLogin(db);
    assert.equal(dailyLoginState(db,1,now).availableCount,0);
    db.exec("DELETE FROM daily_login_claims WHERE user_id=1; DELETE FROM users WHERE id=1;");
    assert.equal(dailyLoginState(db,2,now).availableCount,40);
  }finally{db.close();}
});

test("fresh worlds begin when the first account registers, not before",()=>{
  const db=memoryDatabase();
  try{
    initializeDailyLogin(db);
    db.exec("INSERT INTO users VALUES(1,'2026-12-19 01:00:00')");
    assert.equal(dailyLoginState(db,1,Date.parse("2026-12-19T02:00:00Z")).availableCount,1);
    assert.equal(dailyLoginState(db,1,Date.parse("2026-12-22T02:00:00Z")).availableCount,4);
  }finally{db.close();}
});
