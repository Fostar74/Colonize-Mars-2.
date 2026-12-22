const {extendedLoginReward}=require("../src/shared/extendedLoginRewards");
const dayMs=86400000;
const loginClaimSchema="CREATE TABLE IF NOT EXISTS daily_login_claims (user_id INTEGER NOT NULL REFERENCES users(id), day INTEGER NOT NULL CHECK(day >= 1), claimed_date TEXT NOT NULL, claimed_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id, day))";

function initializeDailyLogin(db) {
  const existing=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='daily_login_claims'").get();
  if(/day\s+between\s+1\s+and\s+30|unique\s*\(\s*user_id\s*,\s*claimed_date\s*\)/i.test(existing?.sql||"")){
    db.transaction(()=>{
      db.exec("ALTER TABLE daily_login_claims RENAME TO daily_login_claims_legacy");
      db.exec(loginClaimSchema);
      db.exec(`INSERT INTO daily_login_claims(user_id,day,claimed_date,claimed_at)
        SELECT user_id,day,claimed_date,claimed_at FROM daily_login_claims_legacy;
        DROP TABLE daily_login_claims_legacy`);
    }).immediate();
  }else db.exec(loginClaimSchema);
  db.exec("CREATE TABLE IF NOT EXISTS daily_login_calendar (id INTEGER PRIMARY KEY CHECK(id=1), start_date TEXT NOT NULL)");
  ensureCalendarStart(db);
}

// The world calendar is shared, not reset by registration or deletion of an old account.
function ensureCalendarStart(db) {
  const existing=db.prepare("SELECT start_date FROM daily_login_calendar WHERE id=1").get();
  if(existing)return existing.start_date;
  const registered=db.prepare("SELECT MIN(date(created_at)) AS date FROM users").get().date;
  const claimed=db.prepare("SELECT MIN(date(claimed_date, '-' || (day-1) || ' days')) AS date FROM daily_login_claims").get().date;
  const start=[registered,claimed].filter(Boolean).sort()[0];
  if(!start)return null;
  db.prepare("INSERT OR IGNORE INTO daily_login_calendar(id,start_date) VALUES (1,?)").run(start);
  return db.prepare("SELECT start_date FROM daily_login_calendar WHERE id=1").get().start_date;
}

function dailyLoginReward(day) {
  if(day>30){
    const reward=extendedLoginReward(day);
    if(reward.type==="green"||reward.type==="red")return {type:"crystals",amount:reward.amount*5};
    return {...reward,amount:reward.amount*5};
  }
  // The existing first-month rewards already used a factor of five.
  const multiplier=25;
  if(day%7===0)return {type:"equipment",label:"Cyber Knight Armor",amount:multiplier,item:{id:"login-armor-"+day,name:"Cyber Knight Armor",slot:"ARMOR",rarity:"Rare",level:1,stats:["+5 Defense"]}};
  if(day%5===0)return {type:"army",label:"Explorer Trooper",amount:(5+day)*multiplier};
  return {type:"resources",label:"Gold, Iron, Water, Solar",amount:(250+day*100)*multiplier};
}

function dailyLoginState(db,userId,now=Date.now()) {
  const today=new Date(now).toISOString().slice(0,10);
  const start=ensureCalendarStart(db)||today;
  const availableThrough=Math.max(0,Math.floor((Date.parse(today)-Date.parse(start))/dayMs)+1);
  const lastDay=db.prepare("SELECT COALESCE(MAX(day),0) AS day FROM daily_login_claims WHERE user_id=?").get(userId).day;
  const claimedToday=Boolean(db.prepare("SELECT 1 FROM daily_login_claims WHERE user_id=? AND claimed_date=?").get(userId,today));
  const nextDay=lastDay+1,availableCount=Math.max(0,availableThrough-lastDay);
  const firstDay=Math.floor(((availableCount?nextDay:Math.max(1,lastDay))-1)/30)*30+1;
  const claimed=new Set(db.prepare("SELECT day FROM daily_login_claims WHERE user_id=? AND day BETWEEN ? AND ?").all(userId,firstDay,firstDay+29).map(row=>row.day));
  return {today,nextDay,claimedToday,availableThrough,availableCount,days:Array.from({length:30},(_,i)=>{
    const day=firstDay+i;
    return {day,reward:dailyLoginReward(day),claimed:claimed.has(day),available:day<=availableThrough&&!claimed.has(day)};
  })};
}

module.exports={initializeDailyLogin,dailyLoginReward,dailyLoginState};
