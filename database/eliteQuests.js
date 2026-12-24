const {randomInt}=require("node:crypto");
const {armyPopulation}=require("../src/shared/unitProfiles");
const sideQuestCount=require("./sideQuestCatalog").length;
const labyrinthColors=["yellow","blue","orange","purple"];
const colors=["green","red",...labyrinthColors];
const catalog=[
  ["alienVictory",2,[["hospital",100],["green",100]],20],
  ["alienVictory",3,[["hospital",150],["green",100]],20],
  ["alienVictory",5,[["hospital",500],["green",100]],20],
  ["labyrinthFloor",25,[["random",10]]],
  ["labyrinthFloor",26,[["random",10]]],
  ["population",200000,[["resources",1000000]]],
  ["population",300000,[["resources",2000000]]],
  ["heal",50000,[["hospital",500]]],
  ["labyrinthFloor",27,[["white",20]]],
  ["labyrinthFloor",28,[["random",20]]],
  ["labyrinthFloor",29,[["random",30]]],
  ["labyrinthFloor",30,[["white",50]]],
  ["mothership",100000000,[["alliance",50000]]],
  ["fortress",20,[["alliance",100000]]],
  ["population",500000,[["resources",3000000]]],
  ["heal",100000,[["hospital",1000]]],
].map(([kind,target,rewards,detail],i)=>({id:i+1,kind,target,rewards,detail}));

function migrate(db,now=Date.now()){
  db.transaction(()=>{
    db.exec(`
      CREATE TABLE IF NOT EXISTS player_elite_quests (
        user_id INTEGER PRIMARY KEY REFERENCES users(id),
        mission INTEGER NOT NULL DEFAULT 1,
        progress INTEGER NOT NULL DEFAULT 0,
        unlocked_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS elite_quest_reward_reads (
        user_id INTEGER NOT NULL REFERENCES users(id),
        mission INTEGER NOT NULL,
        PRIMARY KEY(user_id,mission)
      );
      CREATE TABLE IF NOT EXISTS player_universal_crystals (
        user_id INTEGER PRIMARY KEY REFERENCES users(id),
        balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0)
      );
      CREATE TABLE IF NOT EXISTS elite_crystal_conversions (
        user_id INTEGER NOT NULL REFERENCES users(id),
        request_id TEXT NOT NULL,
        color TEXT NOT NULL,
        amount INTEGER NOT NULL,
        PRIMARY KEY(user_id,request_id)
      );
    `);
    db.prepare("INSERT OR IGNORE INTO player_elite_quests(user_id,unlocked_at) SELECT user_id,? FROM player_side_quests WHERE mission>?").run(now,sideQuestCount);
  }).immediate();
}

class EliteQuests {
  constructor(db,game){this.db=db;this.game=game;}
  unlock(userId,now=Date.now()){
    this.db.prepare("INSERT OR IGNORE INTO player_elite_quests(user_id,unlocked_at) SELECT user_id,? FROM player_side_quests WHERE user_id=? AND mission>?").run(now,userId,sideQuestCount);
  }
  row(userId){return this.db.prepare("SELECT * FROM player_elite_quests WHERE user_id=?").get(userId);}
  white(userId){return this.db.prepare("SELECT balance FROM player_universal_crystals WHERE user_id=?").get(userId)?.balance||0;}
  recordHeal(userId,amount){
    const row=this.row(userId),quest=row&&catalog[row.mission-1];
    if(quest?.kind!=="heal"||!Number.isSafeInteger(amount)||amount<=0)return;
    this.db.prepare("UPDATE player_elite_quests SET progress=MIN(?,progress+?) WHERE user_id=? AND mission=?").run(quest.target,amount,userId,quest.id);
  }
  progress(userId,quest,row){
    const {db,game}=this;
    switch(quest.kind){
      case "alienVictory":
        return db.prepare(`SELECT COUNT(*) FROM alien_missions WHERE user_id=? AND level=? AND resolved_at>?
          AND CASE WHEN json_valid(result) THEN json_extract(result,'$.victory')=1 ELSE 0 END`).pluck().get(userId,quest.detail,row.unlocked_at);
      case "mothership":
        return db.prepare("SELECT COALESCE(SUM(damage),0) FROM mothership_attacks WHERE user_id=? AND resolved_at>?").pluck().get(userId,row.unlocked_at);
      case "fortress":
        return db.prepare("SELECT COUNT(*) FROM fortress_attempts WHERE player_id=? AND victory=1 AND fought_at>?").pluck().get(userId,row.unlocked_at);
      case "labyrinthFloor":
        return Math.min(30,Math.ceil((db.prepare("SELECT combat_room FROM labyrinth_players WHERE user_id=?").get(userId)?.combat_room||0)/10));
      case "population": {
        const current=armyPopulation(game.syncGame(userId)?.army||{});
        // Once a milestone is observed, losing or dispatching troops cannot revoke it.
        const progress=Math.min(quest.target,Math.max(row.progress,current));
        if(progress>row.progress)db.prepare("UPDATE player_elite_quests SET progress=MAX(progress,?) WHERE user_id=? AND mission=?").run(progress,userId,quest.id);
        return progress;
      }
      default:return row.progress;
    }
  }
  unreadReward(userId){
    const row=this.row(userId),quest=row&&catalog[row.mission-1];
    if(!quest||this.db.prepare("SELECT 1 FROM elite_quest_reward_reads WHERE user_id=? AND mission=?").get(userId,quest.id))return null;
    return this.progress(userId,quest,row)>=quest.target?quest.id:null;
  }
  acknowledgeReward(userId,ids){
    this.db.transaction(()=>{
      const mission=this.unreadReward(userId);
      if(mission!==null&&ids.includes(mission))
        this.db.prepare("INSERT OR IGNORE INTO elite_quest_reward_reads(user_id,mission) VALUES (?,?)").run(userId,mission);
    }).immediate();
  }
  state(userId){
    const row=this.row(userId);
    if(!row)return {unlocked:false,missions:[],universalCrystals:0};
    return {unlocked:true,universalCrystals:this.white(userId),missions:catalog.map(quest=>{
      if(quest.id>row.mission)return {id:quest.id,status:"locked"};
      if(quest.id<row.mission)return {...quest,status:"claimed"};
      const progress=Math.min(quest.target,this.progress(userId,quest,row));
      return {...quest,progress,status:progress>=quest.target?"complete":"active"};
    })};
  }
  addColor(userId,color,amount){
    const {db}=this;
    if(color==="green"||color==="red"){
      db.prepare(`INSERT INTO player_${color}_crystals(user_id,balance,total_earned) VALUES (?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance,total_earned=total_earned+excluded.total_earned`).run(userId,amount,amount);
    }else if(labyrinthColors.includes(color)){
      const row=db.prepare("SELECT crystals FROM labyrinth_players WHERE user_id=?").get(userId);
      if(!row)throw Error("Labyrinth record is missing.");
      const crystals=JSON.parse(row.crystals);
      crystals[color]=(Number(crystals[color])||0)+amount;
      db.prepare("UPDATE labyrinth_players SET crystals=? WHERE user_id=?").run(JSON.stringify(crystals),userId);
    }else throw Error("Invalid crystal color.");
  }
  reward(userId,kind,amount){
    const {db,game}=this;
    switch(kind){
      case "hospital":
        game.sideQuests.reward(userId,"items","hospital_1h",amount);
        break;
      case "resources":
        game.sideQuests.reward(userId,"allResources",null,amount);
        break;
      case "green":
        this.addColor(userId,"green",amount);
        break;
      case "random": {
        // These are Labyrinth milestone rewards; independently draw an existing Labyrinth color.
        const counts=Object.fromEntries(labyrinthColors.map(color=>[color,0]));
        for(let i=0;i<amount;i++)counts[labyrinthColors[randomInt(labyrinthColors.length)]]++;
        for(const [color,count] of Object.entries(counts))if(count)this.addColor(userId,color,count);
        break;
      }
      case "white":
        db.prepare("INSERT INTO player_universal_crystals(user_id,balance) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance").run(userId,amount);
        break;
      case "alliance":
        db.prepare("INSERT INTO alliance_wallets(user_id,points) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET points=points+excluded.points").run(userId,amount);
        break;
      default:throw Error("Unknown elite reward.");
    }
  }
  claim(userId,missionId){
    return this.db.transaction(()=>{
      const row=this.row(userId),quest=row&&catalog[row.mission-1];
      if(!quest||quest.id!==missionId||this.progress(userId,quest,row)<quest.target)return {error:"This elite quest reward is unavailable."};
      for(const [kind,amount] of quest.rewards)this.reward(userId,kind,amount);
      this.db.prepare("UPDATE player_elite_quests SET mission=mission+1,progress=0,unlocked_at=? WHERE user_id=? AND mission=?").run(Date.now(),userId,missionId);
      return this.state(userId);
    }).immediate();
  }
  convert(userId,color,amount,requestId){
    if(!colors.includes(color)||!Number.isSafeInteger(amount)||amount<1||typeof requestId!=="string"||!/^[-\w]{1,80}$/.test(requestId))return {error:"Invalid crystal conversion."};
    return this.db.transaction(()=>{
      const db=this.db;
      if(!this.row(userId))return {error:"Elite quests are locked."};
      const previous=db.prepare("SELECT color,amount FROM elite_crystal_conversions WHERE user_id=? AND request_id=?").get(userId,requestId);
      if(previous)return previous.color===color&&previous.amount===amount?this.state(userId):{error:"Invalid crystal conversion."};
      if(this.white(userId)<amount)return {error:"Not enough universal crystals."};
      if(labyrinthColors.includes(color)&&!db.prepare("SELECT 1 FROM labyrinth_players WHERE user_id=?").get(userId))return {error:"Labyrinth is locked."};
      db.prepare("UPDATE player_universal_crystals SET balance=balance-? WHERE user_id=?").run(amount,userId);
      this.addColor(userId,color,amount);
      db.prepare("INSERT INTO elite_crystal_conversions(user_id,request_id,color,amount) VALUES (?,?,?,?)").run(userId,requestId,color,amount);
      return this.state(userId);
    }).immediate();
  }
}
module.exports={EliteQuests,migrate,catalog};
