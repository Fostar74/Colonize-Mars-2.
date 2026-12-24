const {isDeepStrictEqual:equal} = require("node:util");
const {gamingUsername} = require("../src/shared/playerUsername");
const {staffTestIdentity}=require("./staffTesting");
const {playerLevelFromXp} = require("../src/shared/playerTargeting");

const day=86400000;
const snapshot=Date.parse("2026-11-30T16:04:00Z");
const approvedAccounts=[
  [5,"Feniks","2026-11-15 02:00:13"],[6,"tester","2026-11-15 08:13:38"],
  [7,"Schmillen","2026-11-15 08:17:26"],[9,"DARKORBIT","2026-11-15 08:33:28"],
  [10,"Dark- Orbit","2026-11-15 09:13:19"],[12,"Moyaz","2026-11-16 05:06:23"],
  [16,"Стамова","2026-11-23 20:31:59"],[18,"hellinacell","2026-11-24 07:28:41"],
  [19,"Youmustburn","2026-11-25 06:17:31",1795587514231],
];
const resources={Gold:10000,Iron:10000,Water:10000,Solar:10000};
const runtimeDefaults={
  building_job:null,training_job:null,army:{},unit_upgrades:{},quest_claimed:0,quest2_claimed:0,
  queued_building_job:null,upgrade_jobs:[],training_queues:{},barracks_reserve:{},production_carry:{},
};
const baseTables=["login_sessions","player_activity","report_reads","player_talents","game_runtime","game_progress","game_stats","base_positions"];
const privateTables=[
  ...baseTables,"account_cleanup_observations","alliance_invitations","alliance_applications",
  "commander_username_aliases","player_username_changes","player_notifications","alliance_message_receipts",
  "inventory_reserves","player_formations","player_tokens","player_green_crystals","player_red_crystals",
  "user_equipment","player_profiles","player_avatar_images","alien_campaign","alien_rewards",
  "beginner_protection_forfeits","ranking_points","alliance_wallets","alliance_market_buffs","market_boost_windows",
  "password_resets","password_reset_sends","player_side_quests","side_quest_reward_reads","elite_quest_reward_reads",
  "mobilization_requests","hospital_mobilization","alien_recon","alien_side_quests",
  "labyrinth_players","labyrinth_green_wallet_sync","tutorial_claims","daily_login_claims",
];
const userColumns=new Set([
  "user_id","target_user_id","player_id","owner_id","attacker_id","defender_id","sender_id",
  "recipient_id","requester_id","helper_id","leader_id","seller_id","accepted_by","claimed_by","started_by",
]);
const passive={
  player_missions:"attacker_id=@id",player_scout_missions:"user_id=@id",
  player_messages:"sender_id=@id AND message_type<>'system'",
  player_notifications:"0",alliance_invitations:"0",alliance_message_receipts:"0",
  orange_empire_attacks:"0",saturday_invasion_reward_ledger:"0",
  inventory_reserves:"0",account_cleanup_observations:"0",
};
const activeChecks=[
  ["player_missions","(attacker_id=@id OR defender_id=@id) AND (returned_at IS NULL OR resolved_at IS NULL OR result IS NULL)"],
  ["player_scout_missions","(user_id=@id OR target_user_id=@id) AND returned_at IS NULL"],
  ["alliance_reinforcements","(sender_id=@id OR recipient_id=@id) AND returned_at IS NULL"],
  ["player_battle_support","owner_id=@id AND returned_at IS NULL"],
  ["orange_empire_support","sender_id=@id AND returned_at IS NULL"],
  ["orange_empire_attacks","player_id=@id AND returned_at IS NULL"],
  ["alien_missions","user_id=@id AND returned_at IS NULL"],
  ["scout_missions","user_id=@id AND returned_at IS NULL"],
  ["mothership_attacks","user_id=@id AND resolved_at IS NULL"],
  ["alliance_mine_marches","user_id=@id AND returned_at IS NULL"],
  ["resource_mines","claimed_by=@id"],
  ["alliance_station_defenders","user_id=@id"],
  ["market_offers","seller_id=@id AND status='open'"],
  ["saturday_invasion_members","user_id=@id AND run_id IN (SELECT id FROM saturday_invasion_runs WHERE status='active')"],
  ["saturday_invasion_attacks","user_id=@id AND resolved_at IS NULL"],
];
const quoted=name=>'"'+name.replaceAll('"','""')+'"';
const timestamp=value=>{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value))return NaN;
  const iso=value.replace(" ","T")+".000Z";
  const time=Date.parse(iso);
  return Number.isFinite(time)&&new Date(time).toISOString()===iso?time:NaN;
};
const between=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const json=value=>{try{return JSON.parse(value);}catch{return undefined;}};
const protectedName=/^(?:admin|cyber[\s_-]*admin|system|npc|orange[\s_-]*empire|emperor|moderator|support|root)/iu;

function initializeAccountCleanup(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS account_cleanup_observations (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, observed_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS retired_accounts (
    user_id INTEGER PRIMARY KEY REFERENCES users(id), username TEXT NOT NULL
  );
  CREATE VIEW IF NOT EXISTS player_history_names AS SELECT u.id,COALESCE(r.username,u.username) AS username
    FROM users u LEFT JOIN retired_accounts r ON r.user_id=u.id;
  CREATE TABLE IF NOT EXISTS approved_account_cleanup_201 (user_id INTEGER PRIMARY KEY, outcome TEXT NOT NULL);`);
}

function observeExistingAccounts(db,now) {
  db.prepare(`INSERT OR IGNORE INTO account_cleanup_observations(user_id,observed_at)
    SELECT u.id,? FROM users u LEFT JOIN player_activity a ON a.user_id=u.id
    WHERE a.user_id IS NULL AND u.id NOT IN (SELECT user_id FROM retired_accounts)`).run(now);
}

function evidenceQueries(db,{automatic=false}={}) {
  const ignored=automatic?baseTables:privateTables;
  return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()
    .filter(({name})=>name!=="users"&&!ignored.includes(name))
    .flatMap(({name})=>{
      const table=quoted(name);
      const references=new Set(db.pragma("foreign_key_list("+table+")").filter(fk=>fk.table==="users").map(fk=>fk.from));
      const columns=db.pragma("table_info("+table+")").filter(c=>references.has(c.name)||userColumns.has(c.name));
      if(!columns.length)return [];
      const predicate=(automatic&&Object.hasOwn(passive,name))?passive[name]:columns.map(c=>quoted(c.name)+"=@id").join(" OR ");
      return predicate==="0"?[]:[db.prepare("SELECT 1 FROM "+table+" WHERE "+predicate+" LIMIT 1")];
    });
}

function eligibilityQueries(db) {
  const schema=db.pragma("table_info(users)").map(c=>c.name);
  if(!equal(schema,["id","email","username","password","created_at"])||
     db.prepare("SELECT 1 FROM sqlite_schema WHERE type='trigger' LIMIT 1").get())throw Error("Unreviewed account schema");
  return {
    active:activeChecks.map(([table,predicate])=>db.prepare("SELECT 1 FROM "+quoted(table)+" WHERE "+predicate+" LIMIT 1")),
    member:db.prepare("SELECT 1 FROM alliance_members WHERE user_id=? UNION ALL SELECT 1 FROM alliances WHERE leader_id=? LIMIT 1"),
    session:db.prepare("SELECT 1 FROM login_sessions WHERE user_id=? AND (typeof(expires_at)<>'integer' OR expires_at>?)"),
  };
}
const accountRows=`SELECT u.id,u.username,u.email,u.password,u.created_at,a.last_seen_at,a.last_login_at,
  b.x,b.y,t.xp,t.talents,t.user_id AS talent_id,o.observed_at
  FROM users u LEFT JOIN player_activity a ON a.user_id=u.id LEFT JOIN base_positions b ON b.user_id=u.id
  LEFT JOIN player_talents t ON t.user_id=u.id LEFT JOIN account_cleanup_observations o ON o.user_id=u.id`;

function accountBlock(u,checks,excluded,now) {
  if(!u)return "not found";
  const xp=u.talent_id===null?0:u.xp;
  if(xp!==0||playerLevelFromXp(xp)!==1)return "commander progress changed";
  if(excluded.has(u.id)||staffTestIdentity(u.id)||gamingUsername(u.username)!==u.username||protectedName.test(u.username)||
    typeof u.email!=="string"||!/^\S+@\S+\.\S+$/.test(u.email)||protectedName.test(u.email.split("@")[0])||
    !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(u.password))return "protected or uncertain identity";
  if(checks.member.get(u.id,u.id))return "alliance membership";
  if(checks.session.get(u.id,now))return "active session";
  if(checks.active.some(query=>query.get({id:u.id})))return "active march or unsettled assets";
  return null;
}

function passiveResources(db,id,value) {
  const current=json(value);
  if(equal(current,resources))return true;
  const balance={...resources};
  const battles=db.prepare(`SELECT result FROM player_missions WHERE defender_id=? AND result IS NOT NULL
    UNION ALL SELECT result FROM orange_empire_attacks WHERE player_id=? AND result IS NOT NULL`).all(id,id);
  for(const {result} of battles){
    const data=json(result);
    if(!data||typeof data!=="object")return false;
    for(const [name,amount] of Object.entries(data.loot||{})){
      if(!Object.hasOwn(balance,name)||!between(amount,0,Number.MAX_SAFE_INTEGER))return false;
      balance[name]-=amount;
    }
  }
  return equal(current,balance);
}

function listUntouchedAccounts(db,{now=Date.now(),protectedIds=[]}={}) {
  const cutoff=now-14*day;
  if(!between(cutoff,1,Number.MAX_SAFE_INTEGER))throw Error("Invalid cleanup time");
  const runtimeFields=db.pragma("table_info(game_runtime)").map(c=>c.name).filter(c=>c!=="user_id"&&c!=="production_at").sort();
  if(!equal(runtimeFields,Object.keys(runtimeDefaults).sort()))throw Error("Unreviewed runtime schema");
  const checks=eligibilityQueries(db),excluded=new Set(protectedIds),evidence=evidenceQueries(db,{automatic:true});
  const progress=db.prepare("SELECT * FROM game_progress WHERE user_id=?");
  const stats=db.prepare("SELECT * FROM game_stats WHERE user_id=?");
  const runtime=db.prepare("SELECT * FROM game_runtime WHERE user_id=?");
  const inventory=db.prepare("SELECT resources,army,items FROM inventory_reserves WHERE user_id=?");
  const awards=db.prepare("SELECT COALESCE(SUM(amount_each),0) AS amount FROM saturday_invasion_reward_ledger WHERE user_id=?");
  const candidates=db.prepare(accountRows+` WHERE b.user_id IS NOT NULL AND (t.user_id IS NULL OR t.xp=0)
    AND u.id NOT IN (SELECT user_id FROM retired_accounts) ORDER BY u.id`).all();
  return candidates.filter(u=>{
    const registered=timestamp(u.created_at);
    const activity=[u.last_seen_at,u.last_login_at].filter(value=>value!==null);
    if(!activity.length)activity.push(u.observed_at);
    if(!between(registered,1,cutoff)||!activity.every(value=>between(value,registered,cutoff))||
      accountBlock(u,checks,excluded,now)||(u.talent_id!==null&&!equal(json(u.talents),{})))return false;
    const p=progress.all(u.id),s=stats.all(u.id),r=runtime.get(u.id),stored=inventory.get(u.id);
    if(p.length!==1||s.length!==1||!equal(json(p[0].castle_data),{username:u.username,x:u.x,y:u.y})||
      !equal(json(p[0].structures),{})||!passiveResources(db,u.id,p[0].resources)||
      !between(timestamp(p[0].last_saved),registered,now)||!between(timestamp(s[0].last_updated),registered,now)||
      s[0].total_play_time!==0||s[0].total_resources_mined!==0||s[0].structures_built!==0)return false;
    if(r&&(!between(r.production_at,registered,now)||Object.entries(runtimeDefaults).some(([key,initial])=>
      !equal(initial!==null&&typeof initial==="object"?json(r[key]):r[key],initial))))return false;
    if(stored){
      const {amount}=awards.get(u.id);
      const expected=Object.fromEntries(Object.keys(resources).map(key=>[key,resources[key]+amount]));
      if(!between(amount,0,Number.MAX_SAFE_INTEGER)||!equal(json(stored.resources),expected)||
        !equal(json(stored.army),{})||!equal(json(stored.items),{}))return false;
    }
    return !evidence.some(query=>query.get({id:u.id}));
  }).map(({id,username})=>({id,username}));
}

function requireBackup(db,backup,now) {
  if(backup?.integrity!=="ok"||backup.skipped===true||!between(backup.createdAt,now-10*60*1000,now)||
    !db.pragma("foreign_keys",{simple:true}))throw Error("Cleanup requires a fresh verified backup");
}

function removalQueries(db) {
  const available=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").pluck().all());
  const remove=privateTables.filter(table=>available.has(table)).map(table=>{
    const key=table==="player_notifications"||table==="alliance_message_receipts"?"recipient_id":"user_id";
    return db.prepare("DELETE FROM "+quoted(table)+" WHERE "+key+"=?");
  });
  const history=evidenceQueries(db);
  const deleteUser=db.prepare("DELETE FROM users WHERE id=?");
  const remember=db.prepare("INSERT INTO retired_accounts(user_id,username) VALUES (?,?)");
  const retire=db.prepare("UPDATE users SET username=?,email=?,password='' WHERE id=?");
  return ({id,username})=>{
    for(const query of remove)query.run(id);
    if(!history.some(query=>query.get({id}))){
      if(deleteUser.run(id).changes!==1)throw Error("Cleanup account changed");
      return "deleted";
    }
    // Keep only an inert identity for foreign keys and display names in historical records.
    remember.run(id,username);
    if(retire.run("~retired-"+id+"@invalid","~retired-"+id,id).changes!==1)throw Error("Cleanup account changed");
    return "retired; historical links retained";
  };
}

function deleteUntouchedAccounts(db,{now,protectedIds,preview,backup}) {
  requireBackup(db,backup,now);
  return db.transaction(()=>{
    const selected=new Set(preview.map(row=>row.id));
    const remove=removalQueries(db);
    return listUntouchedAccounts(db,{now,protectedIds}).filter(row=>selected.has(row.id)).map(row=>({...row,outcome:remove(row)}));
  }).immediate();
}

function deleteApprovedAccounts(db,{now,protectedIds,backup,accounts=approvedAccounts}) {
  requireBackup(db,backup,now);
  return db.transaction(()=>{
    const checks=eligibilityQueries(db),excluded=new Set(protectedIds);
    const already=db.prepare("SELECT outcome FROM approved_account_cleanup_201 WHERE user_id=?");
    const record=db.prepare("INSERT INTO approved_account_cleanup_201(user_id,outcome) VALUES (?,?)");
    const lookup=db.prepare(accountRows+" WHERE u.id=?");
    const remove=removalQueries(db),results=[];
    for(const [id,username,createdAt,lastSeen=null] of accounts){
      if(already.get(id))continue;
      const u=lookup.get(id);
      let reason=accountBlock(u,checks,excluded,now);
      if(!reason&&(u.username!==username||u.created_at!==createdAt||!u.x||!u.y))reason="identity changed";
      if(!reason&&(u.last_seen_at!==lastSeen||u.last_login_at!==null||lastSeen>snapshot))reason="activity changed since snapshot";
      const outcome=reason?"skipped: "+reason:remove(u);
      record.run(id,outcome);
      results.push({id,username,outcome});
    }
    return results;
  }).immediate();
}

module.exports={day,initializeAccountCleanup,observeExistingAccounts,listUntouchedAccounts,deleteUntouchedAccounts,deleteApprovedAccounts};
