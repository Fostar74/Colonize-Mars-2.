const {createHash} = require("node:crypto");
const {isDeepStrictEqual} = require("node:util");
const {gamingUsername} = require("../src/shared/playerUsername");
const {playerLevelFromXp} = require("../src/shared/playerTargeting");

const day=86400000;
const inactivity=14*day;
const initialResources={Gold:10000,Iron:10000,Water:10000,Solar:10000};
const runtimeDefaults={
  building_job:null, training_job:null, army:{}, unit_upgrades:{}, quest_claimed:0,
  quest2_claimed:0, queued_building_job:null, upgrade_jobs:[], training_queues:{},
  barracks_reserve:{}, production_carry:{},
};
const ownedTables=["login_sessions","player_activity","player_talents","game_runtime","game_progress","game_stats","base_positions"];
const userColumns=new Set([
  "user_id","target_user_id","player_id","owner_id","attacker_id","defender_id","sender_id",
  "recipient_id","requester_id","helper_id","leader_id","seller_id","accepted_by","claimed_by","started_by",
]);
const quoted=name=>'"'+name.replaceAll('"','""')+'"';
const timestamp=value=>{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value))return NaN;
  const iso=value.replace(" ","T")+".000Z";
  const time=Date.parse(iso);
  return Number.isFinite(time)&&new Date(time).toISOString()===iso?time:NaN;
};
const integersBetween=(values,min,max)=>values.every(v=>Number.isSafeInteger(v)&&v>=min&&v<=max);
const exactJson=(value,expected)=>{
  if(typeof value!=="string")return false;
  try{return isDeepStrictEqual(JSON.parse(value),expected);}catch{return false;}
};
const protectedName=/^(?:admin|system|npc|orange[\s_-]*empire|emperor|moderator|support|root)/iu;

function hasExternalEvidence(db) {
  return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()
    .filter(({name})=>name!=="users"&&!ownedTables.includes(name))
    .flatMap(({name})=>{
      const table=quoted(name);
      const references=new Set(db.pragma("foreign_key_list("+table+")").filter(fk=>fk.table==="users").map(fk=>fk.from));
      const columns=db.pragma("table_info("+table+")").filter(c=>references.has(c.name)||userColumns.has(c.name));
      if(!columns.length)return [];
      const predicate=columns.map(c=>quoted(c.name)+"=@id").join(" OR ");
      return [db.prepare("SELECT 1 FROM "+table+" WHERE "+predicate+" LIMIT 1")];
    });
}

function listUntouchedAccounts(db,{now=Date.now(),protectedIds=[]}={}) {
  const cutoff=now-inactivity;
  if(!Number.isSafeInteger(now)||cutoff<=0)throw Error("Invalid cleanup time");
  // This schema has only player logins in users. Any new account-kind or role column requires a review.
  const userFields=db.pragma("table_info(users)").map(column=>column.name);
  if(!isDeepStrictEqual(userFields,["id","email","username","password","created_at"]))throw Error("Unreviewed account schema");
  const runtimeFields=db.pragma("table_info(game_runtime)").map(column=>column.name).filter(name=>name!=="user_id"&&name!=="production_at").sort();
  if(!isDeepStrictEqual(runtimeFields,Object.keys(runtimeDefaults).sort()))throw Error("Unreviewed runtime schema");
  if(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='trigger' LIMIT 1").get())throw Error("Unreviewed database triggers");
  const candidates=db.prepare(`SELECT u.id,u.username,u.email,u.password,u.created_at,
    a.last_seen_at,a.last_login_at,b.x,b.y,t.xp,t.talents,t.user_id AS talent_id
    FROM users u JOIN player_activity a ON a.user_id=u.id
    JOIN base_positions b ON b.user_id=u.id LEFT JOIN player_talents t ON t.user_id=u.id
    WHERE a.last_seen_at<=? AND a.last_login_at<=? ORDER BY u.id`).all(cutoff,cutoff);
  const progress=db.prepare("SELECT * FROM game_progress WHERE user_id=?");
  const stats=db.prepare("SELECT * FROM game_stats WHERE user_id=?");
  const runtime=db.prepare("SELECT * FROM game_runtime WHERE user_id=?");
  const liveSession=db.prepare("SELECT 1 FROM login_sessions WHERE user_id=? AND (typeof(expires_at)<>'integer' OR expires_at>?)");
  const evidence=hasExternalEvidence(db);
  const excluded=new Set(protectedIds);
  const eligible=[];
  for(const u of candidates){
    const registered=timestamp(u.created_at);
    if(excluded.has(u.id)||gamingUsername(u.username)!==u.username||protectedName.test(u.username)||
      typeof u.email!=="string"||!/^\S+@\S+\.\S+$/.test(u.email)||
      protectedName.test(u.email.split("@")[0])||!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(u.password))continue;
    if(!integersBetween([registered],1,cutoff)||
      !integersBetween([u.last_login_at,u.last_seen_at],registered,cutoff)||u.last_login_at>u.last_seen_at)continue;
    const xp=u.talent_id===null?0:u.xp;
    if(xp!==0||playerLevelFromXp(xp)!==1||(u.talent_id!==null&&!exactJson(u.talents,{})))continue;
    const p=progress.all(u.id),s=stats.all(u.id),r=runtime.get(u.id);
    if(p.length!==1||s.length!==1||
      !exactJson(p[0].castle_data,{username:u.username,x:u.x,y:u.y})||
      !exactJson(p[0].resources,initialResources)||!exactJson(p[0].structures,{})||
      !integersBetween([timestamp(p[0].last_saved),timestamp(s[0].last_updated)],registered,cutoff)||
      s[0].total_play_time!==0||s[0].total_resources_mined!==0||s[0].structures_built!==0)continue;
    if(r&&(!integersBetween([r.production_at],registered,cutoff)||
      Object.entries(runtimeDefaults).some(([key,initial])=>
        initial!==null&&typeof initial==="object"?!exactJson(r[key],initial):r[key]!==initial)))continue;
    if(liveSession.get(u.id,now)||evidence.some(query=>query.get({id:u.id})))continue;
    eligible.push({id:u.id,username:u.username,registeredAt:new Date(registered).toISOString(),
      lastActivityAt:new Date(u.last_seen_at).toISOString(),lastLoginAt:new Date(u.last_login_at).toISOString()});
  }
  return eligible;
}

const digest=candidates=>createHash("sha256").update(JSON.stringify(candidates)).digest("hex");

function approvalRecorded(db,approval) {
  const exists=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='untouched_cleanup_approval'").get();
  return Boolean(exists&&db.prepare("SELECT 1 FROM untouched_cleanup_approval WHERE approval=?").get(approval));
}

function deleteUntouchedAccounts(db,{now,protectedIds,approval,preview,backup}) {
  if(!Array.isArray(protectedIds)||!/^[a-f0-9]{64}$/.test(approval||"")||!preview.length||
    backup?.integrity!=="ok"||backup.skipped===true||!Number.isSafeInteger(backup.createdAt)||
    backup.createdAt>now||now-backup.createdAt>10*60*1000||!db.pragma("foreign_keys",{simple:true})){
    throw Error("Cleanup requires approval and a fresh verified backup");
  }
  return db.transaction(()=>{
    const current=listUntouchedAccounts(db,{now,protectedIds});
    const batch=digest(preview);
    if(digest(current)!==batch||(!approvalRecorded(db,approval)&&approval!==batch)){
      throw Error("Cleanup candidates changed or the first list is not approved");
    }
    const removeRecords=ownedTables.map(table=>db.prepare("DELETE FROM "+quoted(table)+" WHERE user_id=?"));
    const removeUser=db.prepare("DELETE FROM users WHERE id=?");
    for(const {id} of current){
      for(const remove of removeRecords)remove.run(id);
      if(removeUser.run(id).changes!==1)throw Error("Cleanup account changed");
    }
    db.exec("CREATE TABLE IF NOT EXISTS untouched_cleanup_approval (approval TEXT PRIMARY KEY)");
    db.prepare("INSERT OR IGNORE INTO untouched_cleanup_approval(approval) VALUES (?)").run(approval);
    return current.length;
  }).immediate();
}

module.exports={day,listUntouchedAccounts,digest,approvalRecorded,deleteUntouchedAccounts};
