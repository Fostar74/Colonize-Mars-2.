const {awardCrystals}=require("./crystalRewards");
const {forgeConversionRate,maxForgeConversion}=require("../src/shared/forgeConversion");
const alienBattleItems=require("../src/shared/alienBattleItems");
const crystalTrade=require("./crystalTrade");
const {assignableAllianceRoles,canManageAlliance,canAssignAllianceRole} = require("../src/shared/alliancePermissions");
const genesisPlanning = require("./genesisPlanning");
const imperialRally = require("./imperialRally");
const stationReinforcements = require("./stationReinforcements");
const {initializeReportReads,unreadReports,readReports,inboxKeys}=require("./reportReads");
const {mobilizationSources,manualTreatmentSources}=require("../src/shared/hospitalTreatment");
const applicationManagerRoles=["Leader","Co-Leader","Diplomat"];
const {staffFields,staffCombatBlocked,staffCombatMessage,officialAllianceProfile}=require("./staffTesting");
const {initializeAccountCleanup}=require("./untouchedAccounts");
const {campaignFormation}=require("../src/shared/campaignArmy");
const {gamingUsername,usernameMessage,emailUsername,legacyAliasId,legacyAlias}=require("../src/shared/playerUsername");
const invasionBattle = require("./invasionBattle");
const allianceDefense = require("./allianceDefense");
const playerBattleSupport = require("./playerBattleSupport");
const {neuralCommandTiers} = require("../shared/neuralCommand");
const {recoveryEnabled, initializeRecovery, reserveEmailReset, redeemRecoveryToken} = require("./passwordRecovery");
const migrateAllianceMines = require("./allianceMineSchema");
const allianceMineLimit = 2;
const {hour, constructionTarget, constructionApUnit, firstTime, gatheringStart, cargoFullAt, settleWork} = require("./allianceMineWork");
const {isBulkConsumable}=require("../src/shared/inventoryActivation");
const marketProducts = require("../src/shared/allianceMarket");
const {initializeDailyLogin,dailyLoginReward,dailyLoginState}=require("./dailyLoginCalendar");
const {boostedDuration} = require("./marketBoosts");
const {FINAL_DOORS,finalDoorMonster,repairFinalFloorBattle,labyrinthMonster,createBattle,strike,strikeAutomatically} = require("./labyrinthCombat");
const {replenishMissingMines,releaseMine,refillIdleMines} = require("./externalMines");
const {legacyShipSite}=require("../src/shared/mothershipSite");
const {terrainAt,suitableBase} = require("../src/shared/earthGeography");
const {placedMapObjects,getMothershipSite,reserveMothershipSite}=require("./mapObjects");
const {calculateCargoCapacity,calculateLoot,resourceNames,unprotectedResources} = require("./pvpLoot");
const {xpForKills,awardHuman} = require("./combatXp");
const playerAvatars = require("./playerAvatars");
const earthChapter = require("./earthChapter");
const stationRules=require("./earthStationRules");
const orangeRace=require("./orangeEmpireRace");
const alienMissionRules=require("./alienMissionRules");
const vip=require("./vip");
const fortress = require("./hiddenFortress");
const orangeEmpire = require("./orangeEmpire");
const orangeEmpireCombat = require("./orangeEmpireCombat");
const orangeEmpireMines = require("./orangeEmpireMines");
const {tileKey,touchesTile,blockedMapTiles}=require("../src/shared/mapSpacing");
const {unitUpgradeMaxLevel,armyPopulation,unitCombatStats,combatProfileVersion,legacyCombatProfileVersion} = require("../src/shared/unitProfiles");
const research = require("../src/shared/allianceResearch");
const craftingCosts = require("../src/shared/craftingCosts");
const alienBases = require("../src/shared/alienBases");
const alienBaseCombat = require("./alienBaseCombat");
const {rarityByStars,rarityBonusPercent,rarityUnlockLevel,rollEquipmentBonuses,normalizeEquipmentItem,equipmentCombatBonuses,forgeSlotPercent} = require("../src/shared/cyberKnightEquipment");
const spaceStations = require("../src/shared/spaceStations");
const {units: formationUnits, marchLimit, defaultFormation, normalizeFormation, customFormationSlots, attackFormationSlots, attackFormationTypes, builtInAttackNames} = require("../src/shared/formations");
const {cargoDepotLimits,baseProductionPerHour,mineProductionPerTick,unitUpgradeLabReduction,specialUnitCombatBonuses,unitPrice,upgradePrice,unitRequirement,buildingMaxLevel,buildingRequirements,buildingDuration,buildingPrice,unitTrainingDuration,unitUpgradeDetails,armyTravelDuration} = require("../src/shared/unitEconomy");
const tutorialMissions = require("../shared/tutorialMissions");
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
const migrateSideQuests = require("./sideQuestSchema");
const {EliteQuests,migrate:migrateEliteQuests}=require("./eliteQuests");
const SideQuests = require("./sideQuests");
const {playerLevelFromXp,nextPlayerLevelXp,hasPvpLevelGap,maxPlayerLevel}=require("../src/shared/playerTargeting");

const dbDir = path.join(__dirname);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const persistentDbPath = process.env.DATABASE_PATH || (process.env.RENDER ? "/var/data/colonize_mars.db" : null);
const dbPath = persistentDbPath || path.join(dbDir, "colonize_mars.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

if (persistentDbPath && !fs.existsSync(dbPath)) {
  const previousDbPath = path.join(dbDir, "colonize_mars.db");
  if (fs.existsSync(previousDbPath)) {
    for (const suffix of ["", "-wal", "-shm"]) {
      const source = previousDbPath + suffix;
      if (fs.existsSync(source)) fs.copyFileSync(source, dbPath + suffix);
    }
  }
}
const db = new Database(dbPath);
db.pragma("busy_timeout = 5000");
db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

function equippedProtocolValue(base,name,own,opponent) {
  const added=Number(own.protocolBoosts?.[name]?.value)||0;
  const removed=Number(opponent.enemyProtocolDebuffs?.[name]?.value)||0;
  return Math.max(0,Math.min(100,base+added-removed));
}

function combatProtocolBonuses(value) {
  return {rangedAttack:value("Precision Fire"),allHealth:value("Reinforced Armor"),infantryAttack:value("Infantry Command"),infantryHealth:value("Infantry Command"),desertion:value("Battle Command"),dodge:value("Evasion Protocol"),revive:value("Combat Recovery"),mobileAttack:value("Mobile Warfare"),artilleryAttack:value("Heavy Artillery")};
}

function settleDueUnitUpgrades(unitUpgrades,upgradeJobs,now) {
  const earned=[];
  const queue=upgradeJobs.filter(Boolean);
  // Honor old independent upgrade deadlines during the transition to a queue.
  if(queue[1]?.endsAt!=null&&queue[1].endsAt<=now&&queue[1].endsAt<queue[0].endsAt){
    [queue[0],queue[1]]=[queue[1],queue[0]];
  }
  while(queue[0]?.endsAt<=now){
    const {unit,stat,level,completionXp,endsAt}=queue.shift();
    const stats=unitUpgrades[unit]||{attack:1,defense:1};
    stats[stat]=Math.max(Number(stats[stat]||1),level);
    unitUpgrades[unit]=stats;
    earned.push(completionXp);
    if(queue[0]&&queue[0].endsAt==null)queue[0].endsAt=endsAt+queue[0].durationMs;
  }
  upgradeJobs.splice(0,upgradeJobs.length,...queue);
  while(upgradeJobs.length<2)upgradeJobs.push(null);
  return earned;
}

function writeTradeNotification(tradeId,senderId,recipientId,senderName,resources,sentAt){
  const keys=["Gold","Iron","Water","Solar"];
  const english=keys.filter(key=>Number(resources[key]||0)>0).map(key=>`${Number(resources[key]).toLocaleString("en-US")} ${key}`).join(", ");
  const bulgarian=keys.filter(key=>Number(resources[key]||0)>0).map(key=>`${Number(resources[key]).toLocaleString("bg-BG")} ${{Gold:"злато",Iron:"желязо",Water:"вода",Solar:"слънчева енергия"}[key]}`).join(", ");
  const body=`Trade received from ${senderName}: ${english}. Resources were added to your base. / Получена търговия от ${senderName}: ${bulgarian}. Ресурсите са добавени към базата ти.`;
  const result=db.prepare("INSERT INTO player_messages(sender_id,recipient_id,alliance_id,body,sent_at,message_type) VALUES (?,?,?,?,?, 'trade')")
    .run(senderId,recipientId,null,body,sentAt);
  db.prepare("INSERT INTO trade_message_notifications(trade_id,message_id) VALUES (?,?)").run(tradeId,Number(result.lastInsertRowid));
}

function readSpyReport(serialized) {
  const report = JSON.parse(serialized);
  if (report.resources && !report.resourcesUnprotected) report.resources = unprotectedResources(report.resources);
  return report;
}

function missionRandom(mission) {
  let state = require("crypto").createHash("sha256")
    .update(`${mission.id}:${mission.attacker_id}:${mission.defender_id}:${mission.launched_at}`).digest().readUInt32LE(0);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function archiveInvasionRun(runId){
  db.prepare(`INSERT OR IGNORE INTO saturday_invasion_reports(id,week_start,defender_id,wave,resolved_at,result)
    SELECT a.id,r.week_start,a.user_id,a.level,a.resolved_at,a.result
    FROM saturday_invasion_attacks a JOIN saturday_invasion_runs r ON r.id=a.run_id
    WHERE a.run_id=? AND a.resolved_at IS NOT NULL AND a.result IS NOT NULL`).run(runId);
  db.prepare(`INSERT OR IGNORE INTO saturday_invasion_report_viewers(report_id,user_id)
    SELECT r.id,r.defender_id FROM saturday_invasion_reports r JOIN saturday_invasion_attacks a ON a.id=r.id
    WHERE a.run_id=?`).run(runId);
}

function disbandEmptyAlliance(allianceId,game){
  const alliance=db.prepare("SELECT 1 FROM alliances WHERE id=?").get(allianceId);
  if(!alliance||db.prepare("SELECT 1 FROM alliance_members WHERE alliance_id=? LIMIT 1").get(allianceId))return false;
  const runs=db.prepare("SELECT id FROM saturday_invasion_runs WHERE alliance_id=?").all(allianceId);
  if(runs.length&&!game)return false;
  const stationMarches = db.prepare("SELECT id,user_id,station_id FROM alliance_station_defenders WHERE alliance_id=?").all(allianceId);
  if (stationMarches.length && !game) return false;
  for (const row of stationMarches) {
    const result = game.recallStationDefense(row.user_id,row.station_id,row.id);
    if (!result?.success) throw new Error("Station reinforcement could not return before disbanding");
  }
  db.prepare("DELETE FROM alliance_space_stations WHERE alliance_id=?").run(allianceId);
  const returning=db.prepare(`SELECT sender_id,units FROM alliance_reinforcements WHERE alliance_id=? AND returned_at IS NULL
    AND (delivered_at IS NULL OR stationed=1)`).all(allianceId);
  for(const {sender_id,units} of returning){
    const runtime=db.prepare("SELECT army FROM game_runtime WHERE user_id=?").get(sender_id);
    if(!runtime)throw new Error("Reinforcement has no troop owner");
    const army=JSON.parse(runtime.army);
    for(const [unit,count] of Object.entries(JSON.parse(units)))army[unit]=(army[unit]||0)+count;
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(army),sender_id);
  }
  db.prepare("DELETE FROM alliance_reinforcements WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_help_clicks WHERE request_id IN (SELECT id FROM alliance_help WHERE alliance_id=?)").run(allianceId);
  db.prepare("DELETE FROM alliance_help WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_help_history WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_invitations WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_applications WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM player_messages WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_crystal_bank WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_treasury WHERE alliance_id=?").run(allianceId);
  db.prepare("DELETE FROM alliance_research_jobs WHERE alliance_id=?").run(allianceId);
  for(const run of runs){
    game.recoverEventHospital("saturday-invasion",run.id);
    archiveInvasionRun(run.id);
    db.prepare("DELETE FROM saturday_invasion_attacks WHERE run_id=?").run(run.id);
  }
  db.prepare("DELETE FROM saturday_invasion_members WHERE run_id IN (SELECT id FROM saturday_invasion_runs WHERE alliance_id=?)").run(allianceId);
  db.prepare("DELETE FROM saturday_invasion_runs WHERE alliance_id=?").run(allianceId);
  return db.prepare("DELETE FROM alliances WHERE id=?").run(allianceId).changes>0;
}

function initializeDatabase() {
  vip.migrate(db);
  try {
    console.log("Initializing database...");

    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("Users table created/verified");
    db.exec(`CREATE TABLE IF NOT EXISTS player_username_changes (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      previous_username TEXT NOT NULL
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS commander_username_aliases (
      name_key TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS login_sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS login_sessions_expiry ON login_sessions(expires_at);`);
    if (recoveryEnabled()) initializeRecovery(db);
    db.exec("CREATE TABLE IF NOT EXISTS player_activity (user_id INTEGER PRIMARY KEY REFERENCES users(id), last_seen_at INTEGER NOT NULL)");
    if(!db.prepare("PRAGMA table_info(player_activity)").all().some(column=>column.name==="last_login_at"))
      db.exec("ALTER TABLE player_activity ADD COLUMN last_login_at INTEGER");
    initializeAccountCleanup(db);

    db.exec("CREATE TABLE IF NOT EXISTS beginner_protection_forfeits (user_id INTEGER PRIMARY KEY REFERENCES users(id), forfeited_at INTEGER NOT NULL)");
    db.exec("CREATE TABLE IF NOT EXISTS player_profiles (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, avatar_id TEXT NOT NULL DEFAULT 'pilot-m')");

    db.exec(`
      CREATE TABLE IF NOT EXISTS game_stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        total_play_time INTEGER DEFAULT 0,
        total_resources_mined INTEGER DEFAULT 0,
        structures_built INTEGER DEFAULT 0,
        last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("Game stats table created/verified");

    db.exec(`
      CREATE TABLE IF NOT EXISTS game_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        castle_data TEXT NOT NULL,
        resources TEXT NOT NULL,
        structures TEXT NOT NULL,
        last_saved DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);
    console.log("Game progress table created/verified");

    db.exec(`
      CREATE TABLE IF NOT EXISTS user_equipment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        equipped_items TEXT NOT NULL,
        gear_inventory TEXT NOT NULL,
        crafting_points TEXT NOT NULL,
        last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);
    console.log("User equipment table created/verified");

    db.exec(`
      CREATE TABLE IF NOT EXISTS base_positions (
        user_id INTEGER PRIMARY KEY REFERENCES users(id),
        x INTEGER NOT NULL CHECK(x BETWEEN 1 AND 200),
        y INTEGER NOT NULL CHECK(y BETWEEN 1 AND 200),
        UNIQUE(x, y)
      )
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS game_runtime (
        user_id INTEGER PRIMARY KEY REFERENCES users(id),
        production_at INTEGER NOT NULL,
        building_job TEXT,
        training_job TEXT,
        army TEXT NOT NULL DEFAULT '{}',
        unit_upgrades TEXT NOT NULL DEFAULT '{}',
        quest_claimed INTEGER NOT NULL DEFAULT 0,
        quest2_claimed INTEGER NOT NULL DEFAULT 0
      )
    `);
    if (!db.prepare("PRAGMA table_info(game_runtime)").all().some(c => c.name === "quest2_claimed")) {
      db.exec("ALTER TABLE game_runtime ADD COLUMN quest2_claimed INTEGER NOT NULL DEFAULT 0");
    }
    if (!db.prepare("PRAGMA table_info(game_runtime)").all().some(c => c.name === "queued_building_job")) {
      db.exec("ALTER TABLE game_runtime ADD COLUMN queued_building_job TEXT");
    }
    if (!db.prepare("PRAGMA table_info(game_runtime)").all().some(c => c.name === "upgrade_jobs")) db.exec("ALTER TABLE game_runtime ADD COLUMN upgrade_jobs TEXT NOT NULL DEFAULT '[]'");
    if (!db.prepare("PRAGMA table_info(game_runtime)").all().some(c => c.name === "training_queues")) db.exec("ALTER TABLE game_runtime ADD COLUMN training_queues TEXT NOT NULL DEFAULT '{}'");
    if (!db.prepare("PRAGMA table_info(game_runtime)").all().some(c => c.name === "barracks_reserve")) db.exec("ALTER TABLE game_runtime ADD COLUMN barracks_reserve TEXT NOT NULL DEFAULT '{}'");
    if (!db.prepare("PRAGMA table_info(game_runtime)").all().some(c => c.name === "production_carry")) {
      db.exec("ALTER TABLE game_runtime ADD COLUMN production_carry TEXT NOT NULL DEFAULT '{}'");
    }
    db.exec("CREATE TABLE IF NOT EXISTS tutorial_claims (user_id INTEGER NOT NULL REFERENCES users(id), mission_id INTEGER NOT NULL, claimed_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id, mission_id))");
    db.exec("CREATE TABLE IF NOT EXISTS alien_campaign (user_id INTEGER PRIMARY KEY REFERENCES users(id), highest_defeated INTEGER NOT NULL DEFAULT 0)");
    initializeDailyLogin(db);
    db.exec("CREATE TABLE IF NOT EXISTS inventory_reserves (user_id INTEGER PRIMARY KEY REFERENCES users(id), resources TEXT NOT NULL, army TEXT NOT NULL, items TEXT NOT NULL DEFAULT '{}')");
    if (!db.prepare("PRAGMA table_info(inventory_reserves)").all().some(column => column.name === "items")) db.exec("ALTER TABLE inventory_reserves ADD COLUMN items TEXT NOT NULL DEFAULT '{}'");
    db.exec(`CREATE TABLE IF NOT EXISTS alien_base_defenses (
      level INTEGER PRIMARY KEY CHECK(level BETWEEN 1 AND 20), snapshot TEXT NOT NULL
    )`);
    alienBaseCombat.resizeFinalGarrison(db);
    db.exec("CREATE TABLE IF NOT EXISTS alien_missions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), level INTEGER NOT NULL, army TEXT NOT NULL, launched_at INTEGER NOT NULL, arrives_at INTEGER NOT NULL, resolved_at INTEGER, result TEXT)");
    db.exec(`CREATE TABLE IF NOT EXISTS battle_simulations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      level INTEGER NOT NULL,
      army TEXT NOT NULL,
      formation TEXT NOT NULL,
      simulated_at INTEGER NOT NULL,
      result TEXT NOT NULL
    )`);
    db.exec("CREATE INDEX IF NOT EXISTS battle_simulations_user ON battle_simulations(user_id,simulated_at)");
    db.exec(`CREATE TABLE IF NOT EXISTS player_missions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attacker_id INTEGER NOT NULL REFERENCES users(id),
      defender_id INTEGER NOT NULL REFERENCES users(id),
      army TEXT NOT NULL,
      launched_at INTEGER NOT NULL,
      arrives_at INTEGER NOT NULL,
      resolved_at INTEGER,
      returns_at INTEGER,
      returned_at INTEGER,
      result TEXT,
      seen_at INTEGER,
      attacker_seen_at INTEGER,
      defender_seen_at INTEGER
    )`);
    if (!db.prepare("PRAGMA table_info(player_missions)").all().some(column => column.name === "seen_at")) {
      db.exec("ALTER TABLE player_missions ADD COLUMN seen_at INTEGER");
      db.prepare("UPDATE player_missions SET seen_at=? WHERE seen_at IS NULL AND resolved_at IS NOT NULL").run(Date.now());
    }
    const playerMissionColumns=new Set(db.prepare("PRAGMA table_info(player_missions)").all().map(column=>column.name));
    if(!playerMissionColumns.has("attacker_seen_at"))db.exec("ALTER TABLE player_missions ADD COLUMN attacker_seen_at INTEGER");
    if(!playerMissionColumns.has("defender_seen_at"))db.exec("ALTER TABLE player_missions ADD COLUMN defender_seen_at INTEGER");
    db.prepare("UPDATE player_missions SET attacker_seen_at=COALESCE(attacker_seen_at,seen_at),defender_seen_at=COALESCE(defender_seen_at,seen_at) WHERE seen_at IS NOT NULL").run();
    db.exec(`CREATE TABLE IF NOT EXISTS interbase_trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL REFERENCES users(id),
      recipient_id INTEGER NOT NULL REFERENCES users(id),
      resources TEXT NOT NULL,
      traded_at INTEGER NOT NULL
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS market_offers (id INTEGER PRIMARY KEY AUTOINCREMENT,seller_id INTEGER NOT NULL REFERENCES users(id),offered_resources TEXT NOT NULL,requested_resources TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',accepted_by INTEGER REFERENCES users(id),created_at INTEGER NOT NULL,resolved_at INTEGER)`);
    if(!db.prepare("PRAGMA table_info(market_offers)").all().some(column=>column.name==="crystal_trade"))
      db.exec("ALTER TABLE market_offers ADD COLUMN crystal_trade TEXT");
    db.exec("CREATE INDEX IF NOT EXISTS market_offers_status ON market_offers(status,id DESC)");
    db.exec("CREATE INDEX IF NOT EXISTS player_missions_attacker ON player_missions(attacker_id,id)");
    db.exec("CREATE INDEX IF NOT EXISTS player_missions_defender ON player_missions(defender_id,id)");
    if(!db.prepare("PRAGMA table_info(alien_missions)").all().some(c=>c.name==="returns_at")) db.exec("ALTER TABLE alien_missions ADD COLUMN returns_at INTEGER");
    if(!db.prepare("PRAGMA table_info(alien_missions)").all().some(c=>c.name==="returned_at")) db.exec("ALTER TABLE alien_missions ADD COLUMN returned_at INTEGER");
    db.exec("CREATE TABLE IF NOT EXISTS player_formations (user_id INTEGER PRIMARY KEY REFERENCES users(id), presets TEXT NOT NULL, defense_slot INTEGER NOT NULL DEFAULT 0)");
    if(!db.prepare("PRAGMA table_info(player_formations)").all().some(c=>c.name==="names")) db.exec("ALTER TABLE player_formations ADD COLUMN names TEXT NOT NULL DEFAULT '{}' ");
    db.exec("CREATE TABLE IF NOT EXISTS alien_rewards (user_id INTEGER PRIMARY KEY REFERENCES users(id), victories INTEGER NOT NULL DEFAULT 0, knight_level INTEGER NOT NULL DEFAULT 1)");
    const alienRewardColumns=db.prepare("PRAGMA table_info(alien_rewards)").all().map(c=>c.name);
    if(!alienRewardColumns.includes("prestige"))db.exec("ALTER TABLE alien_rewards ADD COLUMN prestige INTEGER NOT NULL DEFAULT 0");
    if(!alienRewardColumns.includes("reserve_missions"))db.exec("ALTER TABLE alien_rewards ADD COLUMN reserve_missions INTEGER NOT NULL DEFAULT 0");
    if(!alienRewardColumns.includes("bonus_missions"))db.exec("ALTER TABLE alien_rewards ADD COLUMN bonus_missions INTEGER NOT NULL DEFAULT 0");
    db.exec("UPDATE alien_rewards SET prestige=victories WHERE prestige=0 AND victories>0");
    db.exec("UPDATE alien_rewards SET knight_level=MIN(50,knight_level)");
    db.exec("CREATE TABLE IF NOT EXISTS mothership_events (id INTEGER PRIMARY KEY AUTOINCREMENT, week_start INTEGER NOT NULL UNIQUE, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, hp_remaining INTEGER NOT NULL, rewards_distributed INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS mothership_attacks (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER NOT NULL REFERENCES mothership_events(id), user_id INTEGER NOT NULL REFERENCES users(id), army TEXT NOT NULL, formation TEXT NOT NULL, origin_x INTEGER NOT NULL, origin_y INTEGER NOT NULL, knight_level INTEGER NOT NULL DEFAULT 1, launched_at INTEGER NOT NULL, arrives_at INTEGER NOT NULL, resolved_at INTEGER, damage INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0)");
    if(!db.prepare("PRAGMA table_info(mothership_attacks)").all().some(c=>c.name==="knight_level"))db.exec("ALTER TABLE mothership_attacks ADD COLUMN knight_level INTEGER NOT NULL DEFAULT 1");
    if(!db.prepare("PRAGMA table_info(mothership_attacks)").all().some(c=>c.name==="combat_profile_version"))db.exec("ALTER TABLE mothership_attacks ADD COLUMN combat_profile_version INTEGER");
    if(!db.prepare("PRAGMA table_info(mothership_attacks)").all().some(c=>c.name==="knight_snapshot"))db.exec("ALTER TABLE mothership_attacks ADD COLUMN knight_snapshot TEXT");
    const shipAttackColumns=new Set(db.pragma("table_info(mothership_attacks)").map(column=>column.name));
    for(const column of ["target_x","target_y"]){
      if(!shipAttackColumns.has(column))db.exec("ALTER TABLE mothership_attacks ADD COLUMN "+column+" INTEGER");
    }
    db.exec("CREATE INDEX IF NOT EXISTS mothership_attacks_event ON mothership_attacks(event_id,id)");
    db.exec("CREATE TABLE IF NOT EXISTS mothership_hospital (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), event_id INTEGER NOT NULL REFERENCES mothership_events(id), wounded TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', healing_cost TEXT NOT NULL, created_at INTEGER NOT NULL, heals_at INTEGER)");
    db.exec("CREATE TABLE IF NOT EXISTS hospital_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), source TEXT NOT NULL, source_id INTEGER NOT NULL, wounded TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', healing_cost TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, heals_at INTEGER, recovered_at INTEGER)");
    db.exec("CREATE INDEX IF NOT EXISTS hospital_entries_user_status ON hospital_entries(user_id,status,created_at)");
    db.exec("CREATE INDEX IF NOT EXISTS hospital_entries_event ON hospital_entries(source,source_id,status)");
    db.exec("CREATE TABLE IF NOT EXISTS saturday_invasion_seasons (week_start INTEGER PRIMARY KEY, ends_at INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS saturday_invasion_reward_ledger (week_start INTEGER NOT NULL, alliance_id INTEGER NOT NULL, user_id INTEGER NOT NULL, rank INTEGER NOT NULL, amount_each INTEGER NOT NULL, credited_at INTEGER NOT NULL, PRIMARY KEY(week_start,user_id))");
    db.exec("CREATE INDEX IF NOT EXISTS saturday_invasion_reward_player ON saturday_invasion_reward_ledger(user_id,week_start)");
    if(!db.prepare("PRAGMA table_info(saturday_invasion_seasons)").all().some(column=>column.name==="test_only"))
      db.exec("ALTER TABLE saturday_invasion_seasons ADD COLUMN test_only INTEGER NOT NULL DEFAULT 0");
    db.exec("CREATE TABLE IF NOT EXISTS saturday_invasion_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, week_start INTEGER NOT NULL REFERENCES saturday_invasion_seasons(week_start), alliance_id INTEGER NOT NULL REFERENCES alliances(id), started_by INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL DEFAULT 'active', started_at INTEGER NOT NULL, completed_at INTEGER, UNIQUE(week_start,alliance_id))");
    db.exec("CREATE TABLE IF NOT EXISTS saturday_invasion_members (run_id INTEGER NOT NULL REFERENCES saturday_invasion_runs(id), user_id INTEGER NOT NULL REFERENCES users(id), score INTEGER NOT NULL DEFAULT 0, waves INTEGER NOT NULL DEFAULT 0, eliminated INTEGER NOT NULL DEFAULT 0, next_attack_at INTEGER NOT NULL, last_battle TEXT, PRIMARY KEY(run_id,user_id))");
    db.exec("CREATE TABLE IF NOT EXISTS saturday_invasion_attacks (id INTEGER PRIMARY KEY AUTOINCREMENT,run_id INTEGER NOT NULL REFERENCES saturday_invasion_runs(id),user_id INTEGER NOT NULL REFERENCES users(id),level INTEGER NOT NULL,origin_x INTEGER NOT NULL,origin_y INTEGER NOT NULL,launched_at INTEGER NOT NULL,arrives_at INTEGER NOT NULL,resolved_at INTEGER,result TEXT)");
    const invasionMemberColumns=new Set(db.prepare("PRAGMA table_info(saturday_invasion_members)").all().map(row=>row.name));
    if(!invasionMemberColumns.has("defeats")){
      db.exec("ALTER TABLE saturday_invasion_members ADD COLUMN defeats INTEGER DEFAULT 0");
      db.exec("UPDATE saturday_invasion_members SET defeats=NULL WHERE eliminated=1");
    }
    if(!invasionMemberColumns.has("support_only"))db.exec("ALTER TABLE saturday_invasion_members ADD COLUMN support_only INTEGER NOT NULL DEFAULT 0");
    db.exec(`CREATE TABLE IF NOT EXISTS saturday_invasion_reports (
      id INTEGER PRIMARY KEY, week_start INTEGER NOT NULL, defender_id INTEGER NOT NULL, wave INTEGER NOT NULL,
      resolved_at INTEGER NOT NULL, result TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS saturday_invasion_report_viewers (
      report_id INTEGER NOT NULL REFERENCES saturday_invasion_reports(id), user_id INTEGER NOT NULL,
      PRIMARY KEY(user_id,report_id)
    );
    CREATE TABLE IF NOT EXISTS invasion_hospital_ready (
      run_id INTEGER NOT NULL, user_id INTEGER NOT NULL, unit TEXT NOT NULL, quantity INTEGER NOT NULL,
      PRIMARY KEY(run_id,user_id,unit)
    );`);
    if(!db.prepare("PRAGMA table_info(saturday_invasion_attacks)").all().some(c=>c.name==="combat_profile_version"))db.exec("ALTER TABLE saturday_invasion_attacks ADD COLUMN combat_profile_version INTEGER");
    db.exec("CREATE INDEX IF NOT EXISTS saturday_invasion_attacks_due ON saturday_invasion_attacks(resolved_at,arrives_at)");
    db.exec("CREATE INDEX IF NOT EXISTS saturday_invasion_attacks_run ON saturday_invasion_attacks(run_id,user_id,resolved_at)");
    db.exec("CREATE INDEX IF NOT EXISTS saturday_invasion_members_due ON saturday_invasion_members(run_id,eliminated,next_attack_at)");
    db.exec("CREATE INDEX IF NOT EXISTS saturday_invasion_runs_week ON saturday_invasion_runs(week_start,status)");
    db.exec("CREATE TABLE IF NOT EXISTS labyrinth_players (user_id INTEGER PRIMARY KEY REFERENCES users(id), mission_day TEXT NOT NULL, missions_today INTEGER NOT NULL DEFAULT 0, crystal_mission INTEGER NOT NULL DEFAULT 0, last_mission_at INTEGER NOT NULL DEFAULT 0, crystals TEXT NOT NULL DEFAULT '{\"yellow\":0,\"blue\":0,\"orange\":0,\"purple\":0}', maze TEXT NOT NULL, current_room TEXT NOT NULL, visited TEXT NOT NULL DEFAULT '[]', rooms_opened INTEGER NOT NULL DEFAULT 1, deepest_depth INTEGER NOT NULL DEFAULT 0, total_moves INTEGER NOT NULL DEFAULT 0, medicine_found INTEGER NOT NULL DEFAULT 0, completed_at INTEGER)");
    db.exec("CREATE INDEX IF NOT EXISTS labyrinth_rank ON labyrinth_players(medicine_found,deepest_depth,rooms_opened,total_moves)");
    db.exec("CREATE TABLE IF NOT EXISTS labyrinth_world (id INTEGER PRIMARY KEY CHECK(id=1), maze TEXT NOT NULL)");
    // Movement is limited separately from equipment missions.
    const labyrinthColumns=db.prepare("PRAGMA table_info(labyrinth_players)").all().map(column=>column.name);
    if(!labyrinthColumns.includes("moves_day"))db.exec("ALTER TABLE labyrinth_players ADD COLUMN moves_day TEXT NOT NULL DEFAULT ''");
    if(!labyrinthColumns.includes("moves_today"))db.exec("ALTER TABLE labyrinth_players ADD COLUMN moves_today INTEGER NOT NULL DEFAULT 0");
    // Combat labyrinth v4: preserve legacy records but use independent battle progress.
    for(const [name,definition] of Object.entries({
      combat_room:"INTEGER NOT NULL DEFAULT 1",
      combat_hp_bonus:"INTEGER NOT NULL DEFAULT 0",
      combat_reward_day:"TEXT NOT NULL DEFAULT ''",
      combat_level_day:"TEXT NOT NULL DEFAULT ''",
      combat_log:"TEXT NOT NULL DEFAULT '[]'",
      combat_active:"TEXT NOT NULL DEFAULT ''",
      combat_one_time_reset:"INTEGER NOT NULL DEFAULT 0",
    })){
      if(!labyrinthColumns.includes(name))db.exec("ALTER TABLE labyrinth_players ADD COLUMN "+name+" "+definition);
    }

    db.exec("CREATE TABLE IF NOT EXISTS alien_side_quests (user_id INTEGER NOT NULL REFERENCES users(id), milestone INTEGER NOT NULL, PRIMARY KEY(user_id,milestone))");
    db.exec(`CREATE TABLE IF NOT EXISTS scout_missions (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), level INTEGER NOT NULL,
      quantity INTEGER NOT NULL, origin TEXT NOT NULL, target TEXT NOT NULL, launched_at INTEGER NOT NULL,
      arrives_at INTEGER NOT NULL, returns_at INTEGER NOT NULL, report TEXT, returned_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS scout_missions_user ON scout_missions(user_id,id);`);
    db.exec(`CREATE TABLE IF NOT EXISTS player_scout_missions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, target_user_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL, origin TEXT NOT NULL, target TEXT NOT NULL,
      launched_at INTEGER NOT NULL, arrives_at INTEGER NOT NULL, returns_at INTEGER NOT NULL,
      report TEXT, returned_at INTEGER
    ); CREATE INDEX IF NOT EXISTS player_scout_missions_user ON player_scout_missions(user_id,id);`);
    db.exec("CREATE TABLE IF NOT EXISTS alien_recon (user_id INTEGER NOT NULL REFERENCES users(id), level INTEGER NOT NULL, scouted_at INTEGER NOT NULL, PRIMARY KEY(user_id,level))");
    db.exec("CREATE TABLE IF NOT EXISTS player_talents (user_id INTEGER PRIMARY KEY REFERENCES users(id), xp INTEGER NOT NULL DEFAULT 0, talents TEXT NOT NULL DEFAULT '{}')");
    db.transaction(()=>{
      db.exec("CREATE TABLE IF NOT EXISTS commander_xp_migrations (version INTEGER PRIMARY KEY)");
      if(db.prepare("SELECT version FROM commander_xp_migrations WHERE version=1").get())return;
      db.exec("CREATE TABLE IF NOT EXISTS commander_protocol_rebalance_snapshot (user_id INTEGER PRIMARY KEY, xp INTEGER NOT NULL, talents TEXT NOT NULL)");
      const snapshot=db.prepare("INSERT INTO commander_protocol_rebalance_snapshot(user_id,xp,talents) VALUES (?,?,?)");
      const reset=db.prepare("UPDATE player_talents SET talents='{}' WHERE user_id=?");
      for(const row of db.prepare("SELECT user_id,xp,talents FROM player_talents").all()){
        const oldLevel=Math.min(40,1+Math.floor(Math.max(0,row.xp)/1000));
        if(playerLevelFromXp(row.xp)<oldLevel){
          snapshot.run(row.user_id,row.xp,row.talents);
          reset.run(row.user_id);
        }
      }
      db.prepare("INSERT INTO commander_xp_migrations(version) VALUES (1)").run();
    }).immediate();
    db.exec("CREATE TABLE IF NOT EXISTS resource_mines (id INTEGER PRIMARY KEY AUTOINCREMENT, resource TEXT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, amount INTEGER NOT NULL DEFAULT 5000, claimed_by INTEGER REFERENCES users(id), launched_at INTEGER, arrives_at INTEGER, origin_x INTEGER, origin_y INTEGER, gathering_started_at INTEGER, gathering_rate REAL)");
    db.exec("CREATE TABLE IF NOT EXISTS resource_gathering_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), mine_id INTEGER NOT NULL, resource TEXT NOT NULL, amount INTEGER NOT NULL, units TEXT NOT NULL DEFAULT '{}', returned_at INTEGER NOT NULL, reason TEXT NOT NULL, x INTEGER, y INTEGER)");
    db.exec("CREATE INDEX IF NOT EXISTS resource_gathering_reports_user ON resource_gathering_reports(user_id,id)");
    if (!db.prepare("PRAGMA table_info(resource_mines)").all().some(column => column.name === "combat_profile_version")) db.exec("ALTER TABLE resource_mines ADD COLUMN combat_profile_version INTEGER");
    if (!db.prepare("PRAGMA table_info(resource_mines)").all().some(column => column.name === "gathering_units")) db.exec("ALTER TABLE resource_mines ADD COLUMN gathering_units TEXT NOT NULL DEFAULT '{}' ");
    db.exec("CREATE INDEX IF NOT EXISTS resource_mines_claimed ON resource_mines(claimed_by,arrives_at)");
    db.exec("CREATE TABLE IF NOT EXISTS player_tokens (user_id INTEGER PRIMARY KEY REFERENCES users(id), balance INTEGER NOT NULL DEFAULT 0, last_free_spin INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS wheel_spins (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), spun_at INTEGER NOT NULL, reward_id INTEGER NOT NULL, free INTEGER NOT NULL)");
    db.exec("CREATE TABLE IF NOT EXISTS ranking_points (user_id INTEGER PRIMARY KEY REFERENCES users(id), construction_points INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS alliances (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, leader_id INTEGER NOT NULL REFERENCES users(id))");
    if (!db.prepare("PRAGMA table_info(alliances)").all().some(column => column.name === "description")) db.exec("ALTER TABLE alliances ADD COLUMN description TEXT NOT NULL DEFAULT ''");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_members (user_id INTEGER PRIMARY KEY REFERENCES users(id), alliance_id INTEGER NOT NULL REFERENCES alliances(id))");
    db.exec("CREATE TABLE IF NOT EXISTS player_green_crystals (user_id INTEGER PRIMARY KEY REFERENCES users(id), balance INTEGER NOT NULL DEFAULT 0, total_earned INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS player_red_crystals (user_id INTEGER PRIMARY KEY REFERENCES users(id), balance INTEGER NOT NULL DEFAULT 0, total_earned INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_crystal_donations (id INTEGER PRIMARY KEY, alliance_id INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE, user_id INTEGER NOT NULL, username TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('green','red')), amount INTEGER NOT NULL CHECK(amount>0), donated_at INTEGER NOT NULL)");
    db.exec("CREATE INDEX IF NOT EXISTS alliance_crystal_donations_history ON alliance_crystal_donations(alliance_id,id DESC)");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_crystal_bank (alliance_id INTEGER PRIMARY KEY REFERENCES alliances(id), green_balance INTEGER NOT NULL DEFAULT 0, red_balance INTEGER NOT NULL DEFAULT 0)");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_space_stations (station_id INTEGER PRIMARY KEY CHECK(station_id BETWEEN 1 AND 4), alliance_id INTEGER NOT NULL UNIQUE REFERENCES alliances(id), unlocked_at INTEGER NOT NULL)");
    const stationColumns=db.prepare("PRAGMA table_info(alliance_space_stations)").all().map(column=>column.name);
    if(!stationColumns.includes("protection_until"))db.exec("ALTER TABLE alliance_space_stations ADD COLUMN protection_until INTEGER NOT NULL DEFAULT 0");
    if(!stationColumns.includes("plasma_wall_status"))db.exec("ALTER TABLE alliance_space_stations ADD COLUMN plasma_wall_status TEXT NOT NULL DEFAULT 'not_started'");
    if(!stationColumns.includes("plasma_wall_started_at"))db.exec("ALTER TABLE alliance_space_stations ADD COLUMN plasma_wall_started_at INTEGER");
    if(!stationColumns.includes("plasma_wall_level")){db.exec("ALTER TABLE alliance_space_stations ADD COLUMN plasma_wall_level INTEGER NOT NULL DEFAULT 0");db.exec("UPDATE alliance_space_stations SET plasma_wall_level=1,plasma_wall_status='not_started' WHERE plasma_wall_status='built'");}
    if(!stationColumns.includes("spaceport_status"))db.exec("ALTER TABLE alliance_space_stations ADD COLUMN spaceport_status TEXT NOT NULL DEFAULT 'not_started'");
    if(!stationColumns.includes("spaceport_started_at"))db.exec("ALTER TABLE alliance_space_stations ADD COLUMN spaceport_started_at INTEGER");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_station_defenders (station_id INTEGER NOT NULL REFERENCES alliance_space_stations(station_id), alliance_id INTEGER NOT NULL REFERENCES alliances(id), user_id INTEGER NOT NULL REFERENCES users(id), army TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'travelling', sent_at INTEGER NOT NULL, arrives_at INTEGER NOT NULL, PRIMARY KEY(station_id,user_id))");
    db.exec("CREATE INDEX IF NOT EXISTS station_defenders_user ON alliance_station_defenders(user_id,status)");
    db.exec(`CREATE TABLE IF NOT EXISTS player_messages (
      id INTEGER PRIMARY KEY, sender_id INTEGER NOT NULL REFERENCES users(id),
      recipient_id INTEGER REFERENCES users(id), alliance_id INTEGER REFERENCES alliances(id),
      body TEXT NOT NULL, sent_at INTEGER NOT NULL, message_type TEXT NOT NULL DEFAULT 'private',
      CHECK ((recipient_id IS NULL) != (alliance_id IS NULL)));
      CREATE INDEX IF NOT EXISTS messages_sender ON player_messages(sender_id,id);
      CREATE INDEX IF NOT EXISTS messages_recipient ON player_messages(recipient_id,id);
      CREATE INDEX IF NOT EXISTS messages_alliance ON player_messages(alliance_id,id);`);
    db.exec(`CREATE TABLE IF NOT EXISTS alliance_message_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message_id INTEGER NOT NULL REFERENCES player_messages(id) ON DELETE CASCADE,
      read_at INTEGER,
      UNIQUE(message_id,recipient_id)
    );
    CREATE INDEX IF NOT EXISTS alliance_message_unread ON alliance_message_receipts(recipient_id,id) WHERE read_at IS NULL;`);
    db.exec("CREATE TABLE IF NOT EXISTS trade_message_notifications (trade_id INTEGER PRIMARY KEY REFERENCES interbase_trades(id), message_id INTEGER NOT NULL REFERENCES player_messages(id))");
    db.exec(`CREATE TABLE IF NOT EXISTS player_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      alliance_name TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      read_at INTEGER
    )`);
    db.exec("CREATE INDEX IF NOT EXISTS player_notifications_unread ON player_notifications(recipient_id,read_at,id)");
    const messageColumns=db.prepare("PRAGMA table_info(player_messages)").all().map(column=>column.name);
    if(!messageColumns.includes("reply_to"))db.exec("ALTER TABLE player_messages ADD COLUMN reply_to INTEGER REFERENCES player_messages(id)");
    if(!messageColumns.includes("battle_report_type")) db.exec("ALTER TABLE player_messages ADD COLUMN battle_report_type TEXT");
    if(!messageColumns.includes("battle_report_id")) db.exec("ALTER TABLE player_messages ADD COLUMN battle_report_id INTEGER");
    if(!messageColumns.includes("message_type"))db.exec("ALTER TABLE player_messages ADD COLUMN message_type TEXT NOT NULL DEFAULT 'private'");
    db.exec("UPDATE player_messages SET message_type='trade' WHERE id IN (SELECT message_id FROM trade_message_notifications) OR body LIKE 'Marketplace offer #% accepted by%' OR body LIKE 'Marketplace purchase completed from%'");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_invitations (user_id INTEGER NOT NULL REFERENCES users(id), alliance_id INTEGER NOT NULL REFERENCES alliances(id), PRIMARY KEY(user_id, alliance_id))");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_applications (user_id INTEGER NOT NULL REFERENCES users(id), alliance_id INTEGER NOT NULL REFERENCES alliances(id), applied_at INTEGER NOT NULL, PRIMARY KEY(user_id,alliance_id))");
    try { db.exec("ALTER TABLE alliance_members ADD COLUMN role TEXT NOT NULL DEFAULT 'Member'"); } catch(e) { if(!String(e.message).includes("duplicate column"))throw e; }
    db.exec("CREATE TABLE IF NOT EXISTS alliance_help (id INTEGER PRIMARY KEY AUTOINCREMENT, requester_id INTEGER NOT NULL REFERENCES users(id), alliance_id INTEGER NOT NULL REFERENCES alliances(id), building_name TEXT NOT NULL, building_level INTEGER NOT NULL, requested_at INTEGER NOT NULL, job_ends_at INTEGER NOT NULL)");
    if (!db.prepare("PRAGMA table_info(alliance_help)").all().some(c=>c.name==="job_key")) db.exec("ALTER TABLE alliance_help ADD COLUMN job_key TEXT");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_help_clicks (request_id INTEGER NOT NULL REFERENCES alliance_help(id), helper_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(request_id,helper_id))");
    const missingTradeMessages=db.prepare(`SELECT t.id,t.sender_id,t.recipient_id,t.resources,t.traded_at,s.username AS sender_name
      FROM interbase_trades t JOIN player_history_names s ON s.id=t.sender_id
      LEFT JOIN trade_message_notifications n ON n.trade_id=t.id WHERE n.trade_id IS NULL ORDER BY t.id`).all();
    for(const trade of missingTradeMessages){
      writeTradeNotification(trade.id,trade.sender_id,trade.recipient_id,trade.sender_name,JSON.parse(trade.resources),trade.traded_at);
    }
    playerBattleSupport.migrate(db);
    if(!db.prepare("PRAGMA table_info(player_battle_support)").all().some(column=>column.name==="combat_profile_version"))db.exec("ALTER TABLE player_battle_support ADD COLUMN combat_profile_version INTEGER");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_reinforcements (id INTEGER PRIMARY KEY AUTOINCREMENT, alliance_id INTEGER NOT NULL REFERENCES alliances(id), sender_id INTEGER NOT NULL REFERENCES users(id), recipient_id INTEGER NOT NULL REFERENCES users(id), units TEXT NOT NULL, launched_at INTEGER NOT NULL, arrives_at INTEGER NOT NULL, recall_at INTEGER, returned_at INTEGER)");
    const reinforcementColumns=new Set(db.prepare("PRAGMA table_info(alliance_reinforcements)").all().map(column=>column.name));
    if(!reinforcementColumns.has("combat_profile_version"))db.exec("ALTER TABLE alliance_reinforcements ADD COLUMN combat_profile_version INTEGER");
    if(!reinforcementColumns.has("stationed"))db.exec("ALTER TABLE alliance_reinforcements ADD COLUMN stationed INTEGER NOT NULL DEFAULT 0");
    if(!reinforcementColumns.has("recall_started_at"))db.exec("ALTER TABLE alliance_reinforcements ADD COLUMN recall_started_at INTEGER");
    if(!reinforcementColumns.has("delivered_at"))db.exec("ALTER TABLE alliance_reinforcements ADD COLUMN delivered_at INTEGER");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_treasury (alliance_id INTEGER PRIMARY KEY REFERENCES alliances(id), resources TEXT NOT NULL DEFAULT '{}', bonuses TEXT NOT NULL DEFAULT '{}')");
    db.transaction(()=>{
      const legacy=db.prepare("PRAGMA table_info(alliance_research_jobs)").all().some(column=>column.name==="kind"&&column.pk===0);
      if(legacy)db.exec("ALTER TABLE alliance_research_jobs RENAME TO alliance_research_jobs_legacy");
      db.exec(`CREATE TABLE IF NOT EXISTS alliance_research_jobs (
        alliance_id INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE,
        kind TEXT NOT NULL, level INTEGER NOT NULL, ends_at INTEGER NOT NULL,
        PRIMARY KEY(alliance_id,kind)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS alliance_research_slot ON alliance_research_jobs(alliance_id,
        CASE WHEN kind GLOB 'attack:*' THEN 'attack' WHEN kind GLOB 'health:*' THEN 'health' ELSE 'development' END)`);
      if(legacy)db.exec(`INSERT INTO alliance_research_jobs SELECT alliance_id,kind,level,ends_at FROM alliance_research_jobs_legacy;
        DROP TABLE alliance_research_jobs_legacy`);
    }).immediate();
    db.exec("CREATE TABLE IF NOT EXISTS alliance_wallets (user_id INTEGER PRIMARY KEY REFERENCES users(id), points INTEGER NOT NULL DEFAULT 0, donations_today INTEGER NOT NULL DEFAULT 0, donation_date TEXT NOT NULL DEFAULT '')");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_market_buffs (user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL, expires_at INTEGER NOT NULL, PRIMARY KEY(user_id,kind))");
    db.exec(`CREATE TABLE IF NOT EXISTS market_boost_windows (
      user_id INTEGER NOT NULL REFERENCES users(id), effect TEXT NOT NULL, percent INTEGER NOT NULL,
      starts_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, PRIMARY KEY(user_id,effect,percent,starts_at)
    ); CREATE INDEX IF NOT EXISTS market_boost_period ON market_boost_windows(user_id,effect,expires_at);`);
    if (!labyrinthColumns.includes("bonus_battles")) db.exec("ALTER TABLE labyrinth_players ADD COLUMN bonus_battles INTEGER NOT NULL DEFAULT 0");
    db.exec("CREATE TABLE IF NOT EXISTS alliance_help_history (id INTEGER PRIMARY KEY AUTOINCREMENT, alliance_id INTEGER NOT NULL REFERENCES alliances(id), requester_id INTEGER NOT NULL REFERENCES users(id), helper_id INTEGER NOT NULL REFERENCES users(id), building_name TEXT NOT NULL, building_level INTEGER NOT NULL, reduction_ms INTEGER NOT NULL, helped_at INTEGER NOT NULL)");
    const replacedSingleMineIndex = migrateAllianceMines(db);
    initializeReportReads(db);
    db.exec(`
      CREATE INDEX IF NOT EXISTS player_missions_due ON player_missions(arrives_at) WHERE resolved_at IS NULL;
      CREATE INDEX IF NOT EXISTS player_missions_return_due ON player_missions(returns_at) WHERE resolved_at IS NOT NULL AND returned_at IS NULL;
      CREATE INDEX IF NOT EXISTS alien_missions_due ON alien_missions(arrives_at) WHERE resolved_at IS NULL;
      CREATE INDEX IF NOT EXISTS alien_missions_return_due ON alien_missions(returns_at) WHERE resolved_at IS NOT NULL AND returned_at IS NULL;
      CREATE INDEX IF NOT EXISTS mothership_attacks_due ON mothership_attacks(arrives_at) WHERE resolved_at IS NULL;
      CREATE INDEX IF NOT EXISTS reinforcements_due ON alliance_reinforcements(arrives_at) WHERE delivered_at IS NULL AND recall_at IS NULL AND returned_at IS NULL;
      CREATE INDEX IF NOT EXISTS reinforcements_return_due ON alliance_reinforcements(recall_at) WHERE recall_at IS NOT NULL AND returned_at IS NULL;
      CREATE INDEX IF NOT EXISTS player_scout_missions_due ON player_scout_missions(CASE WHEN report IS NULL THEN arrives_at ELSE returns_at END) WHERE returned_at IS NULL;
      CREATE INDEX IF NOT EXISTS scout_missions_due ON scout_missions(CASE WHEN report IS NULL THEN arrives_at ELSE returns_at END) WHERE returned_at IS NULL;
    `);

    db.transaction(()=>db.prepare("SELECT id FROM alliances WHERE NOT EXISTS (SELECT 1 FROM alliance_members WHERE alliance_id=alliances.id)").all().forEach(row=>disbandEmptyAlliance(row.id)))();
    console.log("Database initialized successfully");
    return replacedSingleMineIndex;
  } catch (error) {
    console.error("Error initializing database:", error);
    throw error;
  }
}

const novaInvasionTestStart=Date.UTC(2026,10,29);
const novaInvasionTestEnd=Date.UTC(2026,10,30);
const novaInvasionTestTotal=3;

function novaInvasionTestState(alliance,now) {
  if(alliance?.name.toUpperCase()!=="NOVA LEGION"||now<novaInvasionTestStart||now>=novaInvasionTestEnd)return null;
  const runs=db.prepare(`SELECT r.id,r.week_start,r.status FROM saturday_invasion_runs r
    JOIN saturday_invasion_seasons s ON s.week_start=r.week_start AND s.test_only=1
    WHERE r.alliance_id=? AND r.week_start>=? AND r.week_start<? ORDER BY r.week_start DESC`)
    .all(alliance.id,novaInvasionTestStart,novaInvasionTestStart+novaInvasionTestTotal);
  const blocked=!!db.prepare("SELECT 1 FROM saturday_invasion_runs WHERE alliance_id=? AND status='active'").get(alliance.id);
  return {run:runs[0]||null,remaining:novaInvasionTestTotal-runs.length,total:novaInvasionTestTotal,blocked};
}

class DatabaseManager {
  constructor() {
    const replacedSingleMineIndex = initializeDatabase();
    if (replacedSingleMineIndex && process.env.RENDER==="true") {
      try {
        const audit = new Database(dbPath,{readonly:true,fileMustExist:true});
        try {
          console.info("Orange Empire personal mine audit #348",JSON.stringify(orangeEmpire.personalMineAudit(audit,this.talentCatalog())));
        } finally {
          audit.close();
        }
      } catch (error) {
        console.error("Orange Empire personal mine audit #348 failed:",error.code || error.name);
      }
    }
    this.initializeQueries();
    this.mineProductionCutover = require("./mineSynthesis").productionCutover(db);
    migrateSideQuests(db);
    migrateEliteQuests(db);
    orangeEmpire.migrate(db);
    imperialRally.migrate(db);
    genesisPlanning.migrate(db);
    orangeEmpireCombat.retireLegacyMarches(db,Date.now());
    if(!db.prepare("PRAGMA table_info(orange_empire_support)").all().some(column=>column.name==="combat_profile_version"))db.exec("ALTER TABLE orange_empire_support ADD COLUMN combat_profile_version INTEGER");
    fortress.migrate(db);
    for(const table of ["alliance_reinforcements","player_battle_support","orange_empire_support"]){
      const columns=db.prepare(`PRAGMA table_info(${table})`).all();
      if(table!=="alliance_reinforcements"&&!columns.some(column=>column.name==="recall_started_at"))
        db.exec(`ALTER TABLE ${table} ADD COLUMN recall_started_at INTEGER`);
      if(!columns.some(column=>column.name==="knight_level"))db.exec(`ALTER TABLE ${table} ADD COLUMN knight_level INTEGER`);
      if(!columns.some(column=>column.name==="formation_snapshot"))db.exec(`ALTER TABLE ${table} ADD COLUMN formation_snapshot TEXT`);
    }

    if(!db.pragma("table_info(alliance_station_defenders)").some(column=>column.name==="knight_level"))
      db.exec("ALTER TABLE alliance_station_defenders ADD COLUMN knight_level INTEGER");
    stationReinforcements.migrate(db);
    orangeRace.migrate(db);
    earthChapter.migrate(db);
    playerAvatars.migrate(db);
    orangeEmpireMines.migrate(db);
    db.transaction(()=>{reserveMothershipSite(db);refillIdleMines(db);replenishMissingMines(db);}).immediate();
    this.sideQuests = new SideQuests(db,this);
    this.eliteQuests = new EliteQuests(db,this);
    if(process.env.RENDER==="true"&&Date.now()>=novaInvasionTestStart&&Date.now()<novaInvasionTestEnd){
      const alliance=db.prepare("SELECT id,name FROM alliances WHERE name='NOVA LEGION' COLLATE NOCASE").get();
      const test=novaInvasionTestState(alliance,Date.now());
      if(test){
        const leadership=db.prepare("SELECT COUNT(*) FROM alliance_members WHERE alliance_id=? AND role IN ('Leader','Co-Leader')").pluck().get(alliance.id);
        console.info(`NOVA LEGION invasion test availability: ${test.remaining}/${test.total}, canStart=${leadership>0&&test.remaining>0&&!test.blocked}`);
      }else console.warn("NOVA LEGION invasion test availability: alliance not found");
    }

  }

  genesisPreview(userId) { return genesisPlanning.preview(db,userId); }

  trainGenesis(userId,defender) { return genesisPlanning.train(db,this,userId,defender); }

  saveGenesisPlan(userId,defender) { return genesisPlanning.savePlan(db,userId,defender); }

  initializeQueries() {
    this.userQueries = {
      createUser: db.prepare(`
        INSERT INTO users (email, username, password) 
        VALUES (?, ?, ?)
      `),

      findByEmail: db.prepare(`
        SELECT * FROM users WHERE email = ? COLLATE NOCASE AND id NOT IN (SELECT user_id FROM retired_accounts) ORDER BY (email = ?) DESC, id
      `),

      findByUsername: db.prepare(`
        SELECT * FROM users WHERE username = ? COLLATE NOCASE AND id NOT IN (SELECT user_id FROM retired_accounts)
      `),

      findById: db.prepare(`
        SELECT * FROM users WHERE id = ? AND id NOT IN (SELECT user_id FROM retired_accounts)
      `),
    };

    this.progressQueries = {
      saveProgress: db.prepare(`
        INSERT INTO game_progress 
        (user_id, castle_data, resources, structures) 
        VALUES (?, ?, ?, ?)
      `),

      getProgress: db.prepare(`
        SELECT * FROM game_progress WHERE user_id = ? ORDER BY last_saved DESC, id DESC LIMIT 1
      `),

      updateProgress: db.prepare(`
        UPDATE game_progress 
        SET castle_data = ?, resources = ?, structures = ?, last_saved = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `),
    };

    this.statsQueries = {
      createStats: db.prepare(`
        INSERT INTO game_stats (user_id) VALUES (?)
      `),

      updateStats: db.prepare(`
        UPDATE game_stats 
        SET total_play_time = ?, total_resources_mined = ?, structures_built = ?, last_updated = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `),

      getStats: db.prepare(`
        SELECT * FROM game_stats WHERE user_id = ?
      `),
    };

    this.equipmentQueries = {
      saveEquipment: db.prepare(`
        INSERT INTO user_equipment 
        (user_id, equipped_items, gear_inventory, crafting_points) 
        VALUES (?, ?, ?, ?)
      `),

      getEquipment: db.prepare(`
        SELECT * FROM user_equipment WHERE user_id = ? ORDER BY id DESC LIMIT 1
      `),

      updateEquipment: db.prepare(`
        UPDATE user_equipment 
        SET equipped_items = ?, gear_inventory = ?, crafting_points = ?, last_updated = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `),
    };
  }

  chooseSpawn(objects=placedMapObjects(db)) {
    const blocked=blockedMapTiles([...objects,...alienBases,...spaceStations]);
    const bases=db.prepare("SELECT x,y FROM base_positions").all();
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='orange_empire_commanders'").get()){
      bases.push(...db.prepare("SELECT x,y FROM orange_empire_commanders").all());
    }
    const clearance=new Set(bases.flatMap(({x,y})=>Array.from({length:25},(_,index)=>
      tileKey(x+index%5-2,y+Math.floor(index/5)-2))));
    const plains=[], otherLand=[];
    for(let x=1;x<=100;x++){
      for(let y=1;y<=100;y++){
        if(x>15&&x<86&&y>15&&y<86)continue;
        const key=tileKey(x,y);
        if(blocked.has(key)||clearance.has(key)||!suitableBase(x,y))continue;
        (terrainAt(x,y)==="p"?plains:otherLand).push({x,y});
      }
    }
    const candidates=plains.length?plains:otherLand;
    if(!candidates.length)throw new Error("No suitable peripheral base position is available.");
    return candidates[require("crypto").randomInt(candidates.length)];
  }

  // Allocates a unique base tile within a transaction; existing saved bases are respected.
  ensureBase(userId, username) {
    return db.transaction(() => {
      const existing = db.prepare("SELECT x, y FROM base_positions WHERE user_id = ?").get(userId);
      if (existing && existing.x <= 100 && existing.y <= 100) return { username, ...existing };
      if (existing) {
        const moved = this.chooseSpawn();
        db.prepare("UPDATE base_positions SET x = ?, y = ? WHERE user_id = ?").run(moved.x,moved.y,userId);
        return {username,...moved};
      }
      const progress = this.progressQueries.getProgress.get(userId);
      const old = progress && JSON.parse(progress.castle_data);
      const preferred = old && Number.isInteger(old.x) && Number.isInteger(old.y) ? old : null;
      // A saved legacy position is already placed. Preserve it if its exact tile is free.
      const exactConflict = preferred && (
        db.prepare("SELECT 1 FROM base_positions WHERE x=? AND y=? UNION ALL SELECT 1 FROM resource_mines WHERE x=? AND y=? LIMIT 1")
          .get(preferred.x,preferred.y,preferred.x,preferred.y) ||
        db.prepare("SELECT 1 FROM alliance_mines WHERE x=? AND y=? AND status<>'closed' AND alliance_id IS NOT NULL")
          .get(preferred.x,preferred.y) ||
        db.prepare("SELECT 1 FROM orange_empire_commanders WHERE x=? AND y=? UNION ALL SELECT 1 FROM orange_empire_alliance_mine WHERE x=? AND y=?")
          .get(preferred.x,preferred.y,preferred.x,preferred.y)
      );
      const selected = preferred && !exactConflict && preferred.x>=1 && preferred.x<=100 && preferred.y>=1 && preferred.y<=100
        ? {x:preferred.x,y:preferred.y} : this.chooseSpawn();
      if (!selected) throw new Error("Map is full");
      db.prepare("INSERT INTO base_positions(user_id, x, y) VALUES (?, ?, ?)").run(userId, selected.x, selected.y);
      const castle = { username, ...selected };
      if (!progress) this.progressQueries.saveProgress.run(userId, JSON.stringify(castle), JSON.stringify({ Gold: 10000, Iron: 10000, Water: 10000, Solar: 10000 }), JSON.stringify({}));
      return castle;
    })();
  }

  createUser(email, username, hashedPassword) {
    return db.transaction(() => {
      if(this.findUserByEmail(email)||this.usernameTaken(username)){
        const error=new Error("Account identifier already in use");
        error.code="SQLITE_CONSTRAINT_UNIQUE";
        throw error;
      }
      const result = this.userQueries.createUser.run(email, username, hashedPassword);
      const userId = Number(result.lastInsertRowid);
      this.statsQueries.createStats.run(userId);
      const position = this.chooseSpawn();
      db.prepare("INSERT INTO base_positions (user_id,x,y) VALUES (?,?,?)").run(userId,position.x,position.y);
      db.prepare(`INSERT INTO game_progress
        (user_id, castle_data, resources, structures) VALUES (?, ?, ?, ?)`)
        .run(userId, JSON.stringify({ username, ...position }),
          JSON.stringify({ Gold: 10000, Iron: 10000, Water: 10000, Solar: 10000 }), JSON.stringify({}));
      this.markPlayerActive(userId);
      return { success: true, userId, position };
    }).immediate();
  }

  initializeLogin(userId, username) {
    db.transaction(() => {
      const castle=this.ensureBase(userId,username);
      if(!this.progressQueries.getProgress.get(userId)){
        this.progressQueries.saveProgress.run(userId,JSON.stringify(castle),
          JSON.stringify({Gold:10000,Iron:10000,Water:10000,Solar:10000}),"{}");
      }
      if(!this.statsQueries.getStats.get(userId))this.statsQueries.createStats.run(userId);
    }).immediate();
    return this.getGameProgress(userId);
  }

  storeLoginSession(tokenHash,userId,expiresAt,now,verifiedPasswordHash){
    return db.transaction(()=>{
      db.prepare("DELETE FROM login_sessions WHERE expires_at<=?").run(now);
      return db.prepare(`INSERT INTO login_sessions(token_hash,user_id,expires_at)
        SELECT ?,id,? FROM users WHERE id=? AND password=COALESCE(?,password)
        AND id NOT IN (SELECT user_id FROM retired_accounts)`)
        .run(tokenHash,expiresAt,userId,verifiedPasswordHash ?? null).changes === 1;
    })();
  }

  reservePasswordResetEmail(email) {
    return reserveEmailReset(db, email);
  }

  hasActivePasswordReset(hash) {
    return Boolean(db.prepare("SELECT 1 FROM password_resets WHERE token_hash=? AND expires_at>?")
      .get(hash, Date.now()));
  }

  redeemPasswordReset(hash, passwordHash) {
    return redeemRecoveryToken(db, hash, passwordHash);
  }

  findLoginSession(tokenHash,now){
    return db.prepare("SELECT user_id AS userId FROM login_sessions WHERE token_hash=? AND expires_at>?").get(tokenHash,now);
  }

  revokeLoginSession(tokenHash){
    db.prepare("DELETE FROM login_sessions WHERE token_hash=?").run(tokenHash);
  }

  findUserByEmail(email) {
    return this.userQueries.findByEmail.get(email,email);
  }

  legacyPublicNames() {
    return db.prepare(`SELECT id,username FROM users WHERE instr(username,'@')>0
      UNION ALL SELECT user_id,previous_username FROM player_username_changes`).all();
  }

  canChangeUsername(userId) {
    const user=db.prepare(`SELECT username FROM users WHERE id=?
      AND NOT EXISTS (SELECT 1 FROM player_username_changes WHERE user_id=users.id)`).get(userId);
    return emailUsername(user?.username);
  }

  usernameTaken(name,userId=null) {
    const key=name.normalize("NFC").toUpperCase().toLowerCase();
    const alias=db.prepare("SELECT user_id FROM commander_username_aliases WHERE name_key=?").get(key);
    if(alias&&alias.user_id!==userId)return true;
    return db.prepare("SELECT id,username FROM users").all().some(user=>
      user.id!==userId&&user.username.normalize("NFC").toUpperCase().toLowerCase()===key);
  }

  changeUsername(userId,value,{consumeItem=false}={}) {
    const name=gamingUsername(value);
    if(!name)return {error:usernameMessage,status:400};
    return db.transaction(()=>{
      const user=this.findUserById(userId);
      if(!user||(!consumeItem&&!this.canChangeUsername(userId)))return {error:"This account is not eligible to change its username.",status:403};
      const oldKey=user.username.normalize("NFC").toUpperCase().toLowerCase();
      if(oldKey===name.normalize("NFC").toUpperCase().toLowerCase())return {error:"Choose a different username.",status:400};
      if(this.usernameTaken(name,userId))return {error:"Username is already taken.",status:409};
      const inventory=consumeItem?this.getInventory(userId):null;
      if(consumeItem&&!(inventory.items.rename_commander>0))return {error:"You do not have that many items.",status:400};
      if(emailUsername(user.username)){
        db.prepare("INSERT OR IGNORE INTO player_username_changes(user_id,previous_username) VALUES (?,?)").run(userId,user.username);
      }else{
        db.prepare("INSERT OR IGNORE INTO commander_username_aliases(name_key,user_id) VALUES (?,?)").run(oldKey,userId);
      }
      db.prepare("UPDATE users SET username=? WHERE id=?").run(name,userId);
      db.prepare("UPDATE game_progress SET castle_data=json_set(castle_data,'$.username',?) WHERE user_id=?").run(name,userId);
      if(inventory){
        if(--inventory.items.rename_commander===0)delete inventory.items.rename_commander;
        db.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run(JSON.stringify(inventory.items),userId);
      }
      return {username:name,canChangeUsername:false,...(inventory?{inventory}:{})};
    }).immediate();
  }

  findUserByPreviousUsername(username) {
    return db.prepare(`SELECT u.* FROM player_username_changes c JOIN users u ON u.id=c.user_id
      WHERE c.previous_username=? COLLATE NOCASE ORDER BY (c.previous_username=?) DESC,u.id`).all(username,username);
  }

  findPublicPlayer(name) {
    if(typeof name!=="string")return undefined;
    const id=legacyAliasId(name);
    if(id!==null){
      const user=this.findUserById(id);
      return emailUsername(user?.username)||db.prepare("SELECT 1 FROM player_username_changes WHERE user_id=?").get(id)?user:undefined;
    }
    const current=this.findUserByUsername(name);
    if(current)return current;
    const key=name.normalize("NFC").toUpperCase().toLowerCase();
    const alias=db.prepare("SELECT user_id FROM commander_username_aliases WHERE name_key=?").get(key);
    return alias?this.findUserById(alias.user_id):undefined;
  }

  findUserByUsername(username) {
    return this.userQueries.findByUsername.get(username);
  }

  findUserById(id) {
    return this.userQueries.findById.get(id);
  }

  saveGameProgress(userId, castleData, resources, structures) {
    return db.transaction(() => {
      const existing = this.progressQueries.getProgress.get(userId);
      if (!existing) throw new Error("Progress not initialized");
      const originalCastle = JSON.parse(existing.castle_data);
      const safeCastle = { ...castleData, x: originalCastle.x, y: originalCastle.y };
      db.prepare(`
        UPDATE game_progress SET castle_data = ?, resources = ?, structures = ?,
          last_saved = CURRENT_TIMESTAMP WHERE id = ?
      `).run(JSON.stringify(safeCastle), JSON.stringify(resources),
        JSON.stringify(structures), existing.id);
      return { success: true };
    })();
  }

  // All economy changes are server-authoritative and performed in SQLite transactions.
  vipExpiry(userId,at=Date.now()) { return vip.expiry(db,userId,at); }
  vipBonus(userId,at) { return this.vipExpiry(userId,at)?10:0; }
  vipTravel(userId,duration,at) {
    return this.vipExpiry(userId,at)?Math.ceil(duration/1.2):duration;
  }
  vipActivity(viewerId,targetId) {
    return this.vipExpiry(viewerId)
      ? {lastSeenAt:db.prepare("SELECT last_seen_at FROM player_activity WHERE user_id=?").get(targetId)?.last_seen_at??null}
      : {};
  }

  runtime(userId) {
    db.prepare("INSERT OR IGNORE INTO game_runtime(user_id, production_at) VALUES (?, ?)").run(userId, Date.now());
    return db.prepare("SELECT * FROM game_runtime WHERE user_id = ?").get(userId);
  }

  syncGame(userId, now = Date.now(), {settlePlayerScouts=true,productionBoundary=false}={}) {
    if (arguments.length === 1 && !db.inTransaction) this.advanceCampaignTimeline(now);
    return db.transaction(() => {
      const allianceBonuses = this.activeAllianceBonuses(userId,now);
      const row = this.progressQueries.getProgress.get(userId);
      if (!row) return null;
      const state = this.runtime(userId);
      const resources = JSON.parse(row.resources);
      const structures = JSON.parse(row.structures);
      const army = JSON.parse(state.army);
      this.settleScoutMissions(userId, now, army);
      if(settlePlayerScouts)this.settlePlayerScoutMissions(userId, now, army);
      const barracksReserve = JSON.parse(state.barracks_reserve || "{}");
      const upgradeJobs=JSON.parse(state.upgrade_jobs || "[]");
      const unitUpgrades=JSON.parse(state.unit_upgrades);
      let buildingJob = state.building_job ? JSON.parse(state.building_job) : null;
      let trainingJob = state.training_job ? JSON.parse(state.training_job) : null;
      const trainingQueues = JSON.parse(state.training_queues || "{}");
      const {categories:trainingCategories}=require("../src/shared/unitEconomy");
      const categoryForUnit=unit=>Object.keys(trainingCategories).find(cat=>trainingCategories[cat].includes(unit));
      // Preserve existing pre-upgrade training without duplicating or discarding it.
      if(trainingJob){const category=categoryForUnit(trainingJob.unit);if(category){trainingQueues[category]=[trainingJob,...(trainingQueues[category]||[])];trainingJob=null;}}
      const storedBuildingQueue = state.queued_building_job ? JSON.parse(state.queued_building_job) : null;
      let buildingQueue = Array.isArray(storedBuildingQueue) ? storedBuildingQueue : (storedBuildingQueue ? [storedBuildingQueue] : []);
      let changed = false;
      // Resource production is calculated from server time, including while logged out.
      const availableTicks=Math.max(0,now-state.production_at)/10000;
      const elapsedTicks=productionBoundary?availableTicks:Math.floor(availableTicks);
      const economyBonus = this.protocolBonus(userId, "Resource Management") / 100;
      const productionCarry = JSON.parse(state.production_carry || "{}");
      const productionMultiplier = (1 + economyBonus) * (1 + allianceBonuses.growth / 100);
      const productionEnd = state.production_at + elapsedTicks * 10000;
      const productionWindows = elapsedTicks ? this.marketBoostWindows(userId,"production",state.production_at,productionEnd) : [];
      const boostedTicks = elapsedTicks ? boostedDuration(state.production_at,productionEnd,productionWindows)/10000 : 0;
      const oldTicks = Math.max(0,Math.min(elapsedTicks,Math.floor((this.mineProductionCutover-state.production_at)/10000)));
      const oldBoostedTicks = oldTicks ? boostedDuration(state.production_at,state.production_at+oldTicks*10000,productionWindows)/10000 : 0;
      const rates = { Gold: "Gold Synthesizer", Iron: "Iron Driller", Water: "Water Extractor", Solar: "Solar Array" };
      for (const [resource, name] of Object.entries(rates)) {
        const level = Number(structures[name] || 0);
        if (level > 0 && elapsedTicks > 0) {
          // Preserve sub-unit production between 10-second ticks; otherwise frequent polling
          // silently discards most of the Resource Management protocol bonus.
          const produced = (level * oldBoostedTicks + mineProductionPerTick(level) * (boostedTicks-oldBoostedTicks)) * productionMultiplier + (Number(productionCarry[resource]) || 0);
          const whole = Math.floor(produced + 1e-9);
          productionCarry[resource] = Math.max(0, Math.round((produced - whole) * 1000000) / 1000000);
          resources[resource] = (Number(resources[resource]) || 0) + whole;
          changed = true;
        }
      }
      while (buildingJob && buildingJob.endsAt <= now) {
        structures[buildingJob.name] = buildingJob.level;
        const finishedAt = buildingJob.endsAt;
        const nextBuilding = buildingQueue.shift();
        buildingJob = nextBuilding
          ? {...nextBuilding, startedAt: finishedAt, endsAt: finishedAt + nextBuilding.duration}
          : null;
        changed = true;
      }
      for(const category of Object.keys(trainingCategories)){
        const queue=trainingQueues[category]||[];
        // One-time migration of existing training queues to the normal x10 speed.
        // Preserve completed jobs and elapsed progress; never re-charge resources.
        let previousEnd = now;
        for (const [index, job] of queue.entries()) {
          if (job.trainingSpeedVersion !== 10) {
            const oldStart = Number(job.startsAt) || now;
            const oldEnd = Number(job.endsAt) || oldStart;
            const oldDuration = Math.max(0, oldEnd - oldStart);
            if (oldEnd > now) {
              if (index === 0 && oldStart <= now) {
                const remaining = Math.max(0, oldEnd - now);
                job.startsAt = now;
                job.endsAt = now + Math.max(1000, Math.ceil(remaining / 10));
              } else {
                job.startsAt = Math.max(now, previousEnd);
                job.endsAt = job.startsAt + Math.max(1000, Math.ceil(oldDuration / 10));
              }
            }
            job.trainingSpeedVersion = 10;
          }
          previousEnd = Number(job.endsAt) || previousEnd;
        }
        // Transfer trained soldiers incrementally to the barracks reserve.
        // Keep the original finish time for the remainder of the group.
        while(queue.length){
          const job=queue[0];
          if(Number(job.endsAt)<=now){
            queue.shift();
            barracksReserve[job.unit]=(Number(barracksReserve[job.unit])||0)+Number(job.quantity||0);
            changed=true;
            continue;
          }
          const start=Number(job.startsAt),end=Number(job.endsAt),quantity=Number(job.quantity);
          if(start<=now&&end>start&&Number.isSafeInteger(quantity)&&quantity>1){
            const trained=Math.min(quantity-1,Math.floor(quantity*(now-start)/(end-start)));
            if(trained>0){
              barracksReserve[job.unit]=(Number(barracksReserve[job.unit])||0)+trained;
              job.quantity=quantity-trained;
              job.startsAt=start+(end-start)*trained/quantity;
              changed=true;
            }
          }
          break;
        }
        trainingQueues[category]=queue;
      }
      // One-time 10x speed migration for upgrades already in progress.
      // Keep elapsed progress and rewards; do not charge resources again.
      for (const job of upgradeJobs) {
        if (!job || job.upgradeSpeedVersion === 10) continue;
        const previousDuration = Number(job.durationMs);
        if (Number.isFinite(previousDuration) && previousDuration > 0) {
          job.durationMs = Math.max(1000, Math.ceil(previousDuration / 10));
        }
        if (job.endsAt != null) {
          const remaining = Math.max(0, Number(job.endsAt) - now);
          if (Number.isFinite(remaining)) {
            job.endsAt = now + (remaining === 0 ? 0 : Math.max(1000, Math.ceil(remaining / 10)));
          }
        }
        job.upgradeSpeedVersion = 10;
        changed = true;
      }
      const upgradeXp = settleDueUnitUpgrades(unitUpgrades,upgradeJobs,now);
      for(const xp of upgradeXp)this.awardPlayerXp(userId,xp);
      if(upgradeXp.length)changed=true;
      db.prepare("UPDATE game_runtime SET production_at=?, production_carry=?, building_job=?, queued_building_job=?, training_job=?, army=?, barracks_reserve=?, training_queues=?, upgrade_jobs=?, unit_upgrades=? WHERE user_id=?")
        .run(state.production_at + elapsedTicks * 10000, JSON.stringify(productionCarry), buildingJob ? JSON.stringify(buildingJob) : null, buildingQueue.length ? JSON.stringify(buildingQueue) : null, trainingJob ? JSON.stringify(trainingJob) : null, JSON.stringify(army), JSON.stringify(barracksReserve), JSON.stringify(trainingQueues),JSON.stringify(upgradeJobs),JSON.stringify(unitUpgrades), userId);
      if (changed) db.prepare("UPDATE game_progress SET resources=?, structures=?, last_saved=CURRENT_TIMESTAMP WHERE id=?")
        .run(JSON.stringify(resources), JSON.stringify(structures), row.id);
      return {
        castle: JSON.parse(row.castle_data), resources, structures, army,
        buildingJob, buildingQueue, queuedBuildingJob: buildingQueue[0] || null, trainingJob, trainingQueues, barracksReserve, upgradeJobs, unitUpgrades,
        questClaimed: !!state.quest_claimed, quest2Claimed: !!state.quest2_claimed,
        allianceBonuses,
        labyrinthCrystals: this.getPersonalLabyrinthCrystals(userId),
        productionPerHour: Object.fromEntries(Object.entries(rates).map(([key, name]) => [key, baseProductionPerHour(structures[name]) * productionMultiplier])),
        productionRates: Object.fromEntries(Object.entries(rates).map(([key,name]) => [key, Math.round(mineProductionPerTick(structures[name]) * productionMultiplier * 10) / 100])),
        cargoLimits:this.tradeLimits(userId,structures["Cargo Depot"],now,allianceBonuses.transport),
        vipExpiresAt:this.vipExpiry(userId,now),
        serverTime: now
      };
    })();
  }

  synthesizeMine(userId,name,targetLevel) {
    return require("./mineSynthesis").synthesizeMine(db,this,userId,name,targetLevel);
  }

  upgradeBuilding(userId, name) {
    const maxLevel = typeof name === "string" ? buildingMaxLevel(name) : 0;
    if (!maxLevel) return { error: "Unknown building." };
    return db.transaction(() => {
      const current = this.syncGame(userId);
      if (!current) return { error: "Player progress not found." };
      const buildingQueue = current.buildingQueue || (current.queuedBuildingJob ? [current.queuedBuildingJob] : []);
      if (current.buildingJob && buildingQueue.length >= (current.vipExpiresAt?3:2)) return { error: "Construction queue is full." };
      const queuedLevels = buildingQueue.filter(job => job.name === name).length;
      const level = Number(current.structures[name] || 0) + (current.buildingJob?.name === name ? 1 : 0) + queuedLevels;
      if (level >= maxLevel) return { error: "Maximum building level reached." };
      const cost = buildingPrice(name, level + 1, current.allianceBonuses.discount);
      if (!cost) return { error: "Construction data for this level is not available yet." };
      const requirements = buildingRequirements(name, level + 1);
      if (Object.entries(requirements).some(([building, minimum]) => {
        const prerequisiteLevel = building === name ? level : Number(current.structures[building] || 0);
        return prerequisiteLevel < minimum;
      })) {
        return { error: "Building requirements are not met." };
      }
      if (Object.keys(cost).some(key => current.resources[key] < cost[key])) return { error: "Not enough resources." };
      for (const key of Object.keys(cost)) current.resources[key] -= cost[key];
      const duration = buildingDuration(name, level + 1, current.allianceBonuses.speed);
      const startedAt=Date.now();
      const job = { name, level: level + 1, duration, startedAt, endsAt: startedAt + duration };
      if (current.buildingJob) {
        buildingQueue.push({name,level:level+1,duration});
        db.prepare("UPDATE game_runtime SET queued_building_job=? WHERE user_id=?").run(JSON.stringify(buildingQueue),userId);
      } else {
        db.prepare("UPDATE game_runtime SET building_job=? WHERE user_id=?").run(JSON.stringify(job),userId);
      }
      db.prepare("UPDATE game_progress SET resources=?, last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
        .run(JSON.stringify(current.resources), userId);
      const spent=Object.values(cost).reduce((sum,n)=>sum+Number(n),0);
      db.prepare("INSERT INTO ranking_points(user_id,construction_points) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET construction_points=construction_points+excluded.construction_points").run(userId,spent);
      this.awardPlayerXp(userId,spent);
      return { ...current, resources: current.resources, buildingJob: current.buildingJob || job, buildingQueue: current.buildingQueue || buildingQueue, queuedBuildingJob: current.buildingJob ? buildingQueue[0] || null : null };
    })();
  }

  trainUnits(userId, unit, quantity) {
    if (!unitPrice(unit) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000)
      return { error: "Invalid unit or quantity." };
    return db.transaction(() => {
      const current = this.syncGame(userId);
      if (!current) return { error: "Player progress not found." };
      const {categories}=require("../src/shared/unitEconomy");
      const category=Object.keys(categories).find(key=>categories[key].includes(unit));
      if(!category)return {error:"Unknown troop category."};
      const queue=current.trainingQueues[category]||[];
      if(queue.length>=5)return {error:"This category has five training groups queued."};
      const requirement = unitRequirement(unit);
      if (Number(current.structures[requirement.building] || 0) < requirement.level) return {error: `Requires ${requirement.building} level ${requirement.level}.`};
      const cost = Object.fromEntries(Object.entries(unitPrice(unit)).map(([resource,value])=>[resource,value*quantity]));
      if (Object.keys(cost).some(key => current.resources[key] < cost[key])) return { error: "Not enough resources." };
      for (const key of Object.keys(cost)) current.resources[key] -= cost[key];
      const trainingBonus = this.protocolBonus(userId, "Accelerated Training") / 100;
      // Each level of the unit's required military building reduces training time by 3%.
      const buildingLevel=Math.max(0,Number(current.structures[requirement.building])||0);
      const buildingTrainingBonus=Math.min(0.9,buildingLevel*0.03);
      const duration=Math.max(1000,Math.ceil(quantity*unitTrainingDuration(unit)*1000*(1-trainingBonus)*(1-buildingTrainingBonus)*(1-current.allianceBonuses.training/100)));
      const startsAt=Math.max(Date.now(),queue.length?queue[queue.length-1].endsAt:0);
      const job={unit,quantity,startsAt,endsAt:startsAt+duration,trainingSpeedVersion:10,resourceCost:{...cost}};
      const trainingQueues={...current.trainingQueues,[category]:[...queue,job]};
      db.prepare("UPDATE game_runtime SET training_queues=? WHERE user_id=?").run(JSON.stringify(trainingQueues),userId);
      db.prepare("UPDATE game_progress SET resources=?, last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
        .run(JSON.stringify(current.resources), userId);
      return { ...current, trainingQueues };
    })();
  }

  validMobilizationRequest(requestId){
    return typeof requestId==="string"&&/^[a-f0-9-]{36}$/i.test(requestId);
  }

  hasMobilized(userId,origin,requestId){
    return requestId&&db.prepare("SELECT 1 FROM mobilization_requests WHERE user_id=? AND origin=? AND request_id=?")
      .get(userId,origin,requestId);
  }

  recordMobilization(userId,origin,requestId){
    if(requestId)db.prepare("INSERT INTO mobilization_requests(user_id,origin,request_id) VALUES (?,?,?)")
      .run(userId,origin,requestId);
  }

  mobilizeBarracks(userId,unit,amount,requestId) {
    if(requestId!==undefined&&!this.validMobilizationRequest(requestId))return {error:"Invalid mobilization request."};
    if(typeof unit!=="string" || (unit!=="ALL"&&!unitPrice(unit)))return {error:"Invalid unit."};
    return db.transaction(()=>{
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      if(this.hasMobilized(userId,"training",requestId))return current;
      const reserve={...current.barracksReserve};
      const units=unit==="ALL"?Object.keys(reserve):[unit];
      if(unit!=="ALL"&&(!Number.isSafeInteger(amount)||amount<1||amount>Number(reserve[unit]||0)))return {error:"Invalid mobilization quantity."};
      let trainingXp=0;
      for(const name of units){
        const n=unit==="ALL"?Number(reserve[name]||0):amount;
        if(!Number.isSafeInteger(n)||n<0)return {error:"Invalid reserve quantity."};
        current.army[name]=(Number(current.army[name])||0)+n;
        reserve[name]=(Number(reserve[name])||0)-n;
        const unitCost=Object.values(unitPrice(name)||{}).reduce((total,cost)=>total+cost,0);
        trainingXp+=3*n*unitCost;
        this.sideQuests.record(userId,"train",name,n);
      }
      db.prepare("UPDATE game_runtime SET army=?,barracks_reserve=? WHERE user_id=?").run(JSON.stringify(current.army),JSON.stringify(reserve),userId);
      this.awardPlayerXp(userId,trainingXp);
      this.recordMobilization(userId,"training",requestId);
      return {...current,barracksReserve:reserve};
    }).immediate();
  }

  upgradeUnit(userId,unit,stat,slot){
    const {categories,upgradeDuration,unitUpgradeDetails}=require("../src/shared/unitEconomy");
    if(!Object.values(categories).some(group=>group.includes(unit))||!["attack","defense"].includes(stat)||![0,1,2].includes(slot))return {error:"Invalid upgrade selection."};
    return db.transaction(()=>{
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      const jobs=[...current.upgradeJobs];
      const nextSlot=jobs.filter(Boolean).length;
      if(nextSlot>=(current.vipExpiresAt?3:2))return {error:"This upgrade slot is occupied."};
      if(jobs.some(j=>j&&j.unit===unit&&j.stat===stat))return {error:"This unit stat is already upgrading."};
      const level=Number(current.unitUpgrades[unit]?.[stat]||1);
      const specific=unitUpgradeDetails(unit,stat,level,current.allianceBonuses.discount,current.allianceBonuses.speed);
      if(level>=unitUpgradeMaxLevel(unit,stat))return {error:"Maximum upgrade level."};
      const price=specific?.cost||upgradePrice(level,current.allianceBonuses.discount);
      if(Object.entries(price).some(([resource,n])=>Number(current.resources[resource]||0)<n))return {error:"Not enough resources."};
      for(const [resource,n] of Object.entries(price))current.resources[resource]-=n;
      const completionXp=2*Object.values(price).reduce((total,cost)=>total+cost,0);
      // Upgrade Lab: 1.5% shorter unit upgrade duration per building level.
      // Apply to both profile-specific and generic unit upgrade timers.
      const labLevel=Math.max(0,Math.min(30,Number(current.structures["Upgrade Lab"])||0));
      const labSpeedMultiplier=1-unitUpgradeLabReduction(labLevel)/100;
      const durationMs=Math.max(1000,Math.ceil((specific?.durationMs||upgradeDuration(level,current.allianceBonuses.speed))*labSpeedMultiplier));
      const job = {unit,stat,level:level+1,completionXp,durationMs,resourceCost:{...price},upgradeSpeedVersion:10};
      if (nextSlot === 0) job.endsAt = Date.now() + durationMs;
      jobs[nextSlot] = job;
      db.prepare("UPDATE game_runtime SET upgrade_jobs=? WHERE user_id=?").run(JSON.stringify(jobs),userId);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(current.resources),userId);
      return {...current,upgradeJobs:jobs};
    })();
  }

  refundCancelledMilitaryJob(userId, current, paidCost) {
    // Cancellation settlement follows the market's donation rules:
    // 90% returned, 10% to alliance treasury (or lost without an alliance).
    const resources = ["Gold","Iron","Water","Solar"];
    const refund = {};
    const donation = {};
    for (const [resource, raw] of Object.entries(paidCost)) {
      const paid = Number(raw);
      if (!resources.includes(resource) || !Number.isSafeInteger(paid) || paid < 0)
        return {error:"Invalid original resource cost."};
      donation[resource] = Math.ceil(paid / 10);
      refund[resource] = paid - donation[resource];
    }
    const member = db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
    let pointsEarned = 0;
    if (member) {
      const treasuryRow = db.prepare("SELECT resources FROM alliance_treasury WHERE alliance_id=?").get(member.alliance_id);
      const treasury = treasuryRow ? JSON.parse(treasuryRow.resources) : {Gold:0,Iron:0,Water:0,Solar:0};
      for (const [resource, amount] of Object.entries(donation))
        treasury[resource] = (Number(treasury[resource]) || 0) + amount;
      db.prepare("INSERT OR IGNORE INTO alliance_treasury(alliance_id,resources,bonuses) VALUES (?,?,?)")
        .run(member.alliance_id,JSON.stringify({Gold:0,Iron:0,Water:0,Solar:0}),"{}");
      db.prepare("UPDATE alliance_treasury SET resources=? WHERE alliance_id=?")
        .run(JSON.stringify(treasury),member.alliance_id);
      const donatedTotal = Object.values(donation).reduce((sum,n)=>sum+n,0);
      pointsEarned = Math.floor(donatedTotal / 100) * 10;
      if (pointsEarned) {
        db.prepare("INSERT OR IGNORE INTO alliance_wallets(user_id) VALUES (?)").run(userId);
        db.prepare("UPDATE alliance_wallets SET points=points+? WHERE user_id=?").run(pointsEarned,userId);
      }
    }
    for (const [resource, amount] of Object.entries(refund))
      current.resources[resource] = (Number(current.resources[resource]) || 0) + amount;
    return {refund,donation,pointsEarned,donatedToAlliance:!!member};
  }

  cancelTrainingGroup(userId, category, index) {
    const {categories} = require("../src/shared/unitEconomy");
    if (!Object.hasOwn(categories,category) || !Number.isInteger(index) || index < 0)
      return {error:"Invalid training group."};
    return db.transaction(() => {
      const current = this.syncGame(userId);
      if (!current) return {error:"Player not found."};
      const queue = [...(current.trainingQueues[category] || [])];
      const job = queue[index];
      if (!job) return {error:"Training group not found."};
      const paidCost = job.resourceCost || Object.fromEntries(
        Object.entries(unitPrice(job.unit)).map(([resource,price])=>[resource,price*job.quantity])
      );
      const refund = this.refundCancelledMilitaryJob(userId,current,paidCost);
      if (refund.error) return refund;
      queue.splice(index,1);
      // Preserve progress for the active group; bring later queued groups forward.
      const now = Date.now();
      let previousEnd = now;
      for (let i=0;i<queue.length;i++) {
        const item = queue[i];
        const duration = Math.max(1000,Number(item.endsAt)-Number(item.startsAt) || 1000);
        if (i===0 && Number(item.startsAt)<=now && Number(item.endsAt)>now) {
          previousEnd = item.endsAt;
        } else {
          item.startsAt = previousEnd;
          item.endsAt = previousEnd + duration;
          previousEnd = item.endsAt;
        }
      }
      const trainingQueues = {...current.trainingQueues,[category]:queue};
      db.prepare("UPDATE game_runtime SET training_queues=? WHERE user_id=?").run(JSON.stringify(trainingQueues),userId);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
        .run(JSON.stringify(current.resources),userId);
      return {...current,trainingQueues,resources:current.resources};
    })();
  }

  cancelUnitUpgrade(userId, slot) {
    if (![0, 1, 2].includes(slot)) return {error:"Invalid upgrade slot."};
    return db.transaction(() => {
      const current = this.syncGame(userId);
      if (!current) return {error:"Player not found."};
      const jobs = [...(current.upgradeJobs || [])];
      const job = jobs[slot];
      if (!job) return {error:"No upgrade in this slot."};
      // The original cost is persisted on all new jobs. For legacy jobs,
      // reconstruct the paid amount from their stored completion XP.
      let refund = job.resourceCost;
      if (!refund) {
        const {unitUpgradeDetails,upgradePrice} = require("../src/shared/unitEconomy");
        const previousLevel = Math.max(1, Number(job.level) - 1);
        const estimate = unitUpgradeDetails(job.unit,job.stat,previousLevel,current.allianceBonuses.discount,0)?.cost ||
          upgradePrice(previousLevel,current.allianceBonuses.discount,job.unit,job.stat);
        const totalPaid = Math.round((Number(job.completionXp)||0)/2);
        const estimateTotal = Object.values(estimate).reduce((a,b)=>a+b,0);
        if (!totalPaid || !estimateTotal) return {error:"Cannot verify the original resource cost for this upgrade."};
        const entries = Object.entries(estimate);
        let allocated = 0;
        refund = Object.fromEntries(entries.map(([resource, amount], index) => {
          const value = index === entries.length-1 ? totalPaid-allocated : Math.round(totalPaid*amount/estimateTotal);
          allocated += value;
          return [resource,value];
        }));
      }
      const cancellation = this.refundCancelledMilitaryJob(userId,current,refund);
      if (cancellation.error) return cancellation;
      jobs.splice(slot,1);
      if(jobs[0]&&jobs[0].endsAt==null)jobs[0].endsAt=Date.now()+jobs[0].durationMs;
      db.prepare("UPDATE game_runtime SET upgrade_jobs=? WHERE user_id=?").run(JSON.stringify(jobs),userId);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(current.resources),userId);
      return {...current,upgradeJobs:jobs,resources:current.resources};
    })();
  }

  claimFirstQuest(userId) {
    return db.transaction(() => {
      const current = this.syncGame(userId);
      if (!current) return { error: "Player progress not found." };
      if (current.questClaimed) return { error: "Reward already claimed." };
      if (!["Gold Synthesizer", "Iron Driller", "Water Extractor", "Solar Array"].every(name => Number(current.structures[name] || 0) >= 3))
        return { error: "Quest is not complete." };
      for (const key of ["Gold", "Iron", "Water", "Solar"]) this.addInventoryReward(userId,"resources",key,3000);
      db.prepare("UPDATE game_runtime SET quest_claimed=1 WHERE user_id=?").run(userId);
      this.creditTokens(userId,100);
      return { ...current, questClaimed: true, inventory: this.getInventory(userId) };
    })();
  }

  claimSecondQuest(userId) {
    return db.transaction(() => {
      const current = this.syncGame(userId);
      if (!current) return { error: "Player progress not found." };
      if (current.quest2Claimed) return { error: "Reward already claimed." };
      if (!current.questClaimed) return { error: "Complete mission 1 first." };
      if (Number(current.structures["Training Center"] || 0) < 1 ||
          Object.values(current.army).reduce((sum, count) => sum + Number(count || 0), 0) < 10)
        return { error: "Build a Training Center and train 10 soldiers." };
      for (const key of ["Gold", "Iron", "Water", "Solar"]) this.addInventoryReward(userId,"resources",key,5000);
      db.prepare("UPDATE game_runtime SET quest2_claimed=1 WHERE user_id=?").run(userId);
      this.creditTokens(userId,100);
      return { ...current, quest2Claimed: true, inventory: this.getInventory(userId) };
    })();
  }

  protocolBonus(userId,name){
    const row=db.prepare("SELECT talents FROM player_talents WHERE user_id=?").get(userId);
    if(!row)return 0;
    const tier=Math.max(0,Math.min(3,Number(JSON.parse(row.talents||"{}")[name])||0));
    const protocol=this.talentCatalog().find(item=>item.name===name);
    return tier&&protocol?protocol.values[tier-1]:0;
  }
  battleParticipant(userId,coordinates) {
    const row=db.prepare(`SELECT n.username,a.name AS alliance,COALESCE(p.xp,0) AS xp,p.talents,profile.avatar_id AS avatarId
      FROM users u JOIN player_history_names n ON n.id=u.id LEFT JOIN alliance_members m ON m.user_id=u.id LEFT JOIN alliances a ON a.id=m.alliance_id
      LEFT JOIN player_talents p ON p.user_id=u.id LEFT JOIN player_profiles profile ON profile.user_id=u.id WHERE u.id=?`).get(userId);
    if(!row)return null;
    return {name:row.username,alliance:row.alliance,avatarId:row.avatarId,level:this.playerLevel(row.xp),
      coordinates:{x:coordinates?.x,y:coordinates?.y},protocolTiers:JSON.parse(row.talents||"{}")};
  }

  knightLevelForReport(userId) {
    return Number(db.prepare("SELECT knight_level FROM alien_rewards WHERE user_id=?").get(userId)?.knight_level)||1;
  }
  equipmentBonuses(userId){return equipmentCombatBonuses(this.getUserEquipment(userId)?.equippedItems||{});}
  protocolBonusWithEquipment(userId,name,own={},opponent={}){
    return equippedProtocolValue(this.protocolBonus(userId,name),name,own,opponent);
  }
  protocolCombatBonuses(userId,own={},opponent={}){
    return combatProtocolBonuses(name=>this.protocolBonusWithEquipment(userId,name,own,opponent));
  }
  talentCatalog(){
    return [
      ["Rapid Deployment",[20,40,60],"% army speed"],["Resource Management",[10,20,30],"% economy"],
      ["Mining Operations",[20,50,100],"% external mine gathering speed"],["Precision Fire",[20,40,60],"% ranged attack"],
      ["Reinforced Armor",[10,20,30],"% unit HP"],["Infantry Command",[10,25,40],"% infantry attack and HP"],
      ["Battle Command",neuralCommandTiers,"% enemy desertion per round"],["Advanced Recon",[10,30,50],"% reconnaissance resource discount"],
      ["Evasion Protocol",[5,10,15],"% evade"],["Combat Recovery",[5,10,15],"% revive"],
      ["Mobile Warfare",[10,25,40],"% mobile attack"],["Heavy Artillery",[10,20,30],"% siege attack"],
      ["Advanced Research",[10,20,30],"% XP"],["Accelerated Training",[10,20,30],"% training speed"],
      ["Forward Operations",[1,3,6],"extra camps"]
    ].map(([name,values,description])=>({name,values,description}));
  }
  playerLevel(xp){return playerLevelFromXp(xp);}
  markPlayerActive(userId,isLogin=false){
    if(!Number.isSafeInteger(Number(userId))||Number(userId)<1)return;
    const now=Date.now();
    db.prepare(`INSERT INTO player_activity(user_id,last_seen_at,last_login_at) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET last_seen_at=MAX(last_seen_at,excluded.last_seen_at),
      last_login_at=CASE WHEN excluded.last_login_at IS NULL THEN last_login_at
        ELSE MAX(COALESCE(last_login_at,0),excluded.last_login_at) END`).run(Number(userId),now,isLogin?now:null);
  }
  lastPlayerActivity(userId){
    const row=db.prepare("SELECT a.last_seen_at,CAST(strftime('%s',u.created_at) AS INTEGER)*1000 AS registered FROM users u LEFT JOIN player_activity a ON a.user_id=u.id WHERE u.id=?").get(userId);
    return Number(row?.last_seen_at||row?.registered||0);
  }
  isAbandonedBase(userId,now=Date.now()){
    const last=this.lastPlayerActivity(userId);
    return last>0&&now-last>=7*86400000;
  }
  levelGapBlocked(attackerLevel,targetLevel,targetId){
    return hasPvpLevelGap(attackerLevel,targetLevel,this.isAbandonedBase(targetId));
  }
  pvpPlayerLevel(userId){
    const row=db.prepare("SELECT COALESCE(xp,0) AS xp FROM player_talents WHERE user_id=?").get(userId);
    return this.playerLevel(Number(row?.xp||0));
  }
  beginnerProtectionUntil(userId,now=Date.now()){
    const row=db.prepare("SELECT CAST(strftime('%s',created_at) AS INTEGER)*1000 AS registered FROM users WHERE id=?").get(userId);
    if(!row?.registered||db.prepare("SELECT 1 FROM beginner_protection_forfeits WHERE user_id=?").get(userId))return 0;
    const expires=Number(row.registered)+7*86400000;
    return expires>now?expires:0;
  }
  playerTalents(userId){
    db.prepare("INSERT OR IGNORE INTO player_talents(user_id) VALUES (?)").run(userId);
    const row=db.prepare("SELECT xp,talents FROM player_talents WHERE user_id=?").get(userId);
    const level=this.playerLevel(row.xp),talents=JSON.parse(row.talents);
    const earned=Array.from({length:level},(_,i)=>i+1).reduce((sum,n)=>sum+(n%5===0?2:1),0);
    const spent=Object.values(talents).reduce((sum,t)=>sum+([0,1,3,6][Math.max(0,Math.min(3,Number(t)||0))]||0),0);
    return {level,xp:row.xp,nextLevelXp:nextPlayerLevelXp(level),skillPoints:Math.max(0,earned-spent),talents,catalog:this.talentCatalog()};
  }
  awardPlayerXp(userId,amount){
    if(!Number.isSafeInteger(amount)||amount<1)return 0;
    db.prepare("INSERT OR IGNORE INTO player_talents(user_id) VALUES (?)").run(userId);
    const bonus=this.protocolBonus(userId,"Advanced Research")/100;
    const earned=Math.max(1,Math.floor(amount*(1+bonus)));
    db.prepare("UPDATE player_talents SET xp=xp+? WHERE user_id=?").run(earned,userId);
    return earned;
  }
  upgradePlayerTalent(userId,name){
    const activeProtocols = new Set(["Resource Management", "Accelerated Training", "Advanced Research", "Rapid Deployment", "Evasion Protocol", "Combat Recovery", "Precision Fire", "Reinforced Armor", "Infantry Command", "Mobile Warfare", "Heavy Artillery", "Mining Operations", "Battle Command", "Advanced Recon"]);
    if(!this.talentCatalog().some(t=>t.name===name))return {error:"Unknown player protocol."};
    if(!activeProtocols.has(name))return {error:"This protocol is not active yet. Protocol Points have not been spent."};
    return db.transaction(()=>{
      const state=this.playerTalents(userId),tier=state.talents[name]||0;
      if(tier>=3)return {error:"Protocol already at Elite."};
      if(state.skillPoints<tier+1)return {error:"Not enough Protocol Points."};
      const talents={...state.talents,[name]:tier+1};
      db.prepare("UPDATE player_talents SET talents=? WHERE user_id=?").run(JSON.stringify(talents),userId);
      return this.playerTalents(userId);
    })();
  }

  getTokens(userId){
    db.prepare("INSERT OR IGNORE INTO player_tokens(user_id) VALUES (?)").run(userId);
    return db.prepare("SELECT balance,last_free_spin FROM player_tokens WHERE user_id=?").get(userId);
  }
  creditTokens(userId,amount){
    if(!Number.isSafeInteger(amount)||amount<=0)throw Error("Invalid token reward");
    this.getTokens(userId);
    db.prepare("UPDATE player_tokens SET balance=balance+? WHERE user_id=?").run(amount,userId);
  }
  wheelPrizes(){
    return [
      {label:"Gold × 3,000",kind:"resources",name:"Gold",amount:3000},
      {label:"Iron × 3,000",kind:"resources",name:"Iron",amount:3000},
      {label:"Water × 3,000",kind:"resources",name:"Water",amount:3000},
      {label:"Solar × 3,000",kind:"resources",name:"Solar",amount:3000},
      {label:"Gold × 7,500",kind:"resources",name:"Gold",amount:7500},
      {label:"Iron × 7,500",kind:"resources",name:"Iron",amount:7500},
      {label:"Explorer Trooper × 25",kind:"army",name:"Explorer Trooper",amount:25},
      {label:"Railgunner × 15",kind:"army",name:"Railgunner",amount:15},
      {label:"Rover Scout × 10",kind:"army",name:"Rover Scout",amount:10},
      {label:"Universal Forge × 20",kind:"crafting",amount:20},
      {label:"Water × 15,000",kind:"resources",name:"Water",amount:15000},
      {label:"Gold × 15,000",kind:"resources",name:"Gold",amount:15000}
    ];
  }
  getWheel(userId,now=Date.now()){
    const state=this.getTokens(userId);
    const hour=3600000, day=24*hour;
    const dayStart=Math.floor(now/day)*day;
    const hourStart=Math.floor(now/hour)*hour;
    const prizes=this.wheelPrizes();
    const today=db.prepare("SELECT spun_at,reward_id,free FROM wheel_spins WHERE user_id=? AND spun_at>=? AND spun_at<? ORDER BY id").all(userId,dayStart,dayStart+day);
    const opened=Array(prizes.length).fill(null);
    for(const spin of today.slice(0,prizes.length)){
      // Each crater keeps its original position for the entire UTC day.
      if(Number.isInteger(spin.reward_id) && spin.reward_id>=0 && spin.reward_id<prizes.length){
        opened[spin.reward_id]=prizes[spin.reward_id];
      }
    }
    // The daily limit is based on recorded landings, not visually empty craters.
    const remaining=Math.max(0,prizes.length-today.length);
    const freeHours=new Set(today.filter(spin=>spin.free).map(spin=>Math.floor((spin.spun_at-dayStart)/hour)));
    const currentHour=(hourStart-dayStart)/hour;
    const freeReady=remaining>0&&!freeHours.has(currentHour);
    const missedHours=currentHour-[...freeHours].filter(slot=>slot<currentHour).length;
    const paidUsed=today.filter(spin=>!spin.free).length;
    const paidAvailable=Math.max(0,Math.min(remaining-Number(freeReady),missedHours-paidUsed));
    return {
      tokens:state.balance,freeReady,freeAvailableAt:freeReady?now:remaining?hourStart+hour:dayStart+day,
      serverTime:now,spinCost:50,prizes,opened,remaining,paidAvailable,
      recent:db.prepare("SELECT spun_at,reward_id,free FROM wheel_spins WHERE user_id=? ORDER BY id DESC LIMIT 8").all(userId)
    };
  }
  spinWheel(userId,paid){
    return db.transaction(()=>{
      const now=Date.now(),wheel=this.getWheel(userId,now);
      if(!wheel.remaining)return {error:"All 12 craters have been opened today."};
      if(paid){
        if(!wheel.paidAvailable)return {error:"There are no missed free landings available."};
        if(wheel.tokens<wheel.spinCost)return {error:"Not enough tokens (50 required)."};
        db.prepare("UPDATE player_tokens SET balance=balance-? WHERE user_id=?").run(wheel.spinCost,userId);
      }else if(!wheel.freeReady){
        return {error:"Free spin is not ready yet."};
      }
      const unopened=wheel.opened.flatMap((prize,index)=>prize===null?[index]:[]);
      const index=unopened[require("crypto").randomInt(unopened.length)];
      const prize=wheel.prizes[index];
      db.prepare("INSERT INTO wheel_spins(user_id,spun_at,reward_id,free) VALUES (?,?,?,?)").run(userId,now,index,paid?0:1);
      if(prize.kind==="resources"||prize.kind==="army")this.addInventoryReward(userId,prize.kind,prize.name,prize.amount);
      if(prize.kind==="crafting"){
        const gear=this.getUserEquipment(userId);
        const points={...(gear?.craftingPoints||{})};
        points.Universal=(Number(points.Universal)||0)+prize.amount;
        this.saveUserEquipment(userId,gear?.equippedItems||{},gear?.gearInventory||[],points);
      }
      if(prize.kind==="equipment"){
        const gear=this.getUserEquipment(userId),slots=["HELMET","SHIELD","BOOTS","WEAPON","ARMOR","GLOVES"],slot=slots[require("crypto").randomInt(slots.length)];
        const item={id:"wheel-"+now+"-"+userId,name:"Wheel "+slot,slot,rarity:"Common",level:1,stats:[],obtainedFrom:"Activity Wheel"};
        this.saveUserEquipment(userId,gear?.equippedItems||{},[...(gear?.gearInventory||[]),item],gear?.craftingPoints||{});
      }
      return {index,prize,wheel:this.getWheel(userId,now)};
    }).immediate();
  }

  searchReportRecipients(userId,query){
    const term=String(query||"").trim();
    if(term.length<3||term.length>32)return [];
    const rows=db.prepare("SELECT id,username FROM users WHERE id<>? AND id NOT IN (SELECT user_id FROM retired_accounts) ORDER BY username").all(userId);
    const search=term.toLowerCase();
    return rows.map(row=>emailUsername(row.username)?{...row,username:legacyAlias(row.id)}:row)
      .filter(row=>row.username.toLowerCase().includes(search)).slice(0,15);
  }

  previewReportShare(userId,type,id,language) {
    const text=require("./reportSharing").snapshot(db,this,userId,type,id,language);
    if(text==null)return null;
    const alliance=db.prepare(`SELECT a.id,a.name FROM alliances a
      JOIN alliance_members m ON m.alliance_id=a.id WHERE m.user_id=?`).get(userId);
    return {text,alliance:alliance||null};
  }

  sendReportSnapshot(userId,type,id,scope,recipientName,language,destinationId) {
    if(!["en","bg","ru"].includes(language)||!["alliance","private"].includes(scope))
      return {error:"Invalid report or destination."};
    return db.transaction(()=>{
      const preview=this.previewReportShare(userId,type,id,language);
      if(!preview)return {error:"Report not found."};
      const now=Date.now();
      const latest=db.prepare("SELECT sent_at FROM player_messages WHERE sender_id=? ORDER BY id DESC LIMIT 1").get(userId);
      if(latest&&now-latest.sent_at<1000)return {error:"Wait a moment before sending another message."};
      const {combatTypes,snapshot}=require("./reportSharing");
      const visual=snapshot(db,this,userId,type,id,language,true);
      const compact=visual&&combatTypes.has(type)?preview.text.split("\n").slice(0,4).join("\n"):preview.text;
      const attachment=visual?{type:"visual:"+type,id}:null;
      if(scope==="alliance"){
        if(preview.alliance?.id!==destinationId)return {error:"Your alliance has changed. Preview the report again."};
        this.storeAllianceMessage(userId,destinationId,compact,now,"alliance",attachment);
      }else{
        const recipient=this.findPublicPlayer(String(recipientName||"").trim());
        if(!recipient||recipient.id===userId||recipient.id!==destinationId)return {error:"Select an existing player."};
        db.prepare("INSERT INTO player_messages(sender_id,recipient_id,body,sent_at,message_type,battle_report_type,battle_report_id) VALUES (?,?,?,?,'private',?,?)")
          .run(userId,recipient.id,compact,now,attachment?.type??null,attachment?.id??null);
        db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?,'player_message','',?)")
          .run(recipient.id,now);
      }
      return {success:true};
    }).immediate();
  }

  shareBattleReport(userId,reportType,reportId,scope,recipientName){
    if(!["player","scout","alien"].includes(reportType)||!["alliance","private"].includes(scope)||!Number.isSafeInteger(reportId)||reportId<1)return {error:"Invalid report or destination."};
    return db.transaction(()=>{
      const member=scope==="alliance"?db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId):null;
      if(scope==="alliance"&&!member)return {error:"Join an alliance to share reports."};
      const recipient=scope==="private"?this.findPublicPlayer(String(recipientName||"").trim()):null;
      if(scope==="private"&&(!recipient||recipient.id===userId))return {error:"Select an existing player."};
      let body="", attachment=null;
      const formatArmy=(army,names)=>Object.entries(army||{}).filter(([,n])=>Number(n)>0).map(([name,n])=>(names?.[name]?.join(" / ")||name)+": "+Number(n).toLocaleString()).join(", ")||"0";
      if(reportType==="player"){
        const row=db.prepare("SELECT * FROM player_missions WHERE id=? AND resolved_at IS NOT NULL AND (attacker_id=? OR defender_id=?)").get(reportId,userId,userId);
        if(!row)return {error:"Battle report not found."};
        const result=JSON.parse(row.result||"{}"),data=JSON.parse(row.army||"{}");
        attachment={type:"player",id:row.id};
        const names=db.prepare("SELECT id,username FROM player_history_names WHERE id IN (?,?)").all(row.attacker_id,row.defender_id);
        const name=id=>names.find(x=>x.id===id)?.username||"Unknown";
        body="⚔️ Battle report / Боен доклад #"+row.id+"\n"+name(row.attacker_id)+" → "+name(row.defender_id)+" ("+(data.target?.x??"?")+":"+(data.target?.y??"?")+")\n"+(result.victory?"Victory / Победа":"Defeat / Поражение")+" · Rounds / Рундове: "+(result.rounds??0)+"\nAttackers / Нападатели: "+formatArmy(data.units)+"\nAttacker survivors / Оцелели нападатели: "+formatArmy(result.survivors)+"\nDefender survivors / Оцелели защитници: "+formatArmy(result.defenderSurvivors)+"\nLoot / Плячка: "+Object.entries(result.loot||{}).map(([k,v])=>k+": "+v).join(", ");
        for(const round of result.report||[])for(const side of ["attacker","defender"]){
          const events=round.events.filter(event=>event.deserted>0&&event.side===side);
          if(!events.length)continue;
          const title=side==="attacker"?"Attacker desertion / Дезертирали нападатели":"Defender desertion / Дезертирали защитници";
          body+="\nRound "+round.round+" / Рунд "+round.round+" · "+title+": "+events.map(event=>event.unit+": "+event.deserted).join(", ");
        }
      }else if(reportType==="alien"){
        const row=db.prepare("SELECT * FROM alien_missions WHERE id=? AND user_id=? AND resolved_at IS NOT NULL AND result IS NOT NULL").get(reportId,userId);
        if(!row)return {error:"Battle report not found."};
        const result=JSON.parse(row.result),data=JSON.parse(row.army);
        attachment={type:"alien",id:row.id};
        body="⚔️ Alien base report / Доклад за извънземна база #"+row.id
          +"\nAlien Base level / Ниво на извънземна база: "+row.level
          +"\n"+(result.victory?"Victory / Победа":"Defeat / Поражение")+" · Rounds / Рундове: "+(result.rounds??0)
          +"\nAttackers / Нападатели: "+formatArmy(data.units)
          +"\nAttacker survivors / Оцелели нападатели: "+formatArmy(result.survivors)
          +"\nDefender survivors / Оцелели защитници: "+formatArmy(result.defenderSurvivors,result.alienDefense?.unitNames);
      }else{
        const row=db.prepare("SELECT * FROM player_scout_missions WHERE id=? AND user_id=? AND report IS NOT NULL").get(reportId,userId);
        if(!row)return {error:"Espionage report not found."};
        const report=readSpyReport(row.report),target=JSON.parse(row.target||"{}");
        body="🔎 Espionage / Шпионаж #"+row.id+" · "+target.username+" ("+target.x+":"+target.y+")\nScouts / Разузнавачи: "+row.quantity+" · Survivors / Оцелели: "+(report.survivors??0)+"\nUnprotected resources / Незащитени ресурси: "+Object.entries(report.resources||{}).map(([k,v])=>k+": "+v).join(", ")+"\nDefenders / Защитници: "+formatArmy(report.army)+"\nBuildings / Сгради: "+Object.entries(report.structures||{}).map(([k,v])=>k+": "+v).join(", ");
      }
      const now=Date.now();
      if(scope==="private"){
        db.prepare("INSERT INTO player_messages(sender_id,recipient_id,body,sent_at,message_type,battle_report_type,battle_report_id) VALUES (?,?,?,?,'private',?,?)")
          .run(userId,recipient.id,body,now,attachment?.type??null,attachment?.id??null);
        db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?,'player_message','',?)")
          .run(recipient.id,now);
      }else this.storeAllianceMessage(userId,member.alliance_id,body,now,"alliance",attachment);
      return {success:true};
    })();
  }

  storeAllianceMessage(userId, allianceId, body, now, type, attachment=null){
    const message=db.prepare("INSERT INTO player_messages(sender_id,alliance_id,body,sent_at,message_type,battle_report_type,battle_report_id) VALUES (?,?,?,?,?,?,?)")
      .run(userId,allianceId,body,now,type,attachment?.type??null,attachment?.id??null);
    // A message body is shared. Receipts contain only delivery and read state.
    return db.prepare(`INSERT INTO alliance_message_receipts(recipient_id,message_id)
      SELECT user_id,? FROM alliance_members WHERE alliance_id=? AND user_id<>?`)
      .run(message.lastInsertRowid,allianceId,userId).changes;
  }

  getSharedBattleReport(userId,messageId) {
    const attachment=db.prepare(`SELECT battle_report_type AS type,battle_report_id AS id,sender_id AS sender
      FROM player_messages m WHERE m.id=? AND ((m.recipient_id IS NOT NULL AND (m.sender_id=? OR m.recipient_id=?))
      OR (m.recipient_id IS NULL AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=m.alliance_id AND user_id=?)
        AND (m.battle_report_type NOT LIKE 'visual:%' OR m.sender_id=? OR EXISTS(
           SELECT 1 FROM alliance_message_receipts WHERE message_id=m.id AND recipient_id=?))))`)
      .get(messageId,userId,userId,userId,userId,userId);
    if(attachment?.type?.startsWith("visual:")){
      const battle=require("./reportSharing").snapshot(db,this,attachment.sender,attachment.type.slice(7),attachment.id,"en",true);
      return battle?{battle}:null;
    }
    const table=attachment?.type==="player"?"player_missions":attachment?.type==="alien"?"alien_missions":null;
    if(!table)return null;
    const row=db.prepare(`SELECT result,army FROM ${table} WHERE id=? AND resolved_at IS NOT NULL`).get(attachment.id);
    if(!row?.result)return null;
    const result=JSON.parse(row.result);
    return {
      combatProfileVersion:result.combatProfileVersion,knights:result.knights??null,traceVersion:result.traceVersion,report:result.traceVersion?result.report:[],
      participants:Object.fromEntries(["attacker","defender"].map((side,index)=>{
        const participant=result.participants?.[side];
        const march=JSON.parse(row.army||"{}");
        const position=index===0?march.origin:march.target;
        return [side,{...participant,name:participant?.name??position?.username,coordinates:position??participant?.coordinates}];
      })),
      units:JSON.parse(row.army||"{}").units,
      combatXp:result.combatXp,xpEarned:result.xpEarned,
      killXp:result.killXp,victoryXp:result.victoryXp,equipmentReward:result.equipmentReward,
      bonusEquipmentReward:result.bonusEquipmentReward,medicHealed:result.medicHealed,
      permanentDeaths:result.permanentDeaths,wounded:result.wounded,
      reward:result.reward,secondaryRewards:result.secondaryRewards,
      victory:result.victory,loot:result.loot,alienDefense:result.alienDefense,defendingArmies:result.defendingArmies,
      ...(result.alienDefense?{survivors:result.survivors,defenderSurvivors:result.defenderSurvivors}:{})
    };
  }

  listMessages(userId, scope,limit=50){
    if(!["private","trade","alliance"].includes(scope))return {error:"Unknown message channel."};
    if(scope==="alliance"){
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance to view its chat."};
      // Keep retired broadcasts and their reply threads in storage only.
      const messages=db.prepare(`WITH recent AS (
          SELECT id FROM player_messages WHERE alliance_id=@allianceId AND recipient_id IS NULL
            AND reply_to IS NULL AND message_type NOT IN ('alliance_broadcast','alliance_reply')
          ORDER BY id DESC LIMIT 50
        )
        SELECT m.id,m.body,m.battle_report_type IS NOT NULL AS hasBattleReport,m.sent_at AS sentAt,m.sender_id AS senderId,
        sender.username AS sender,m.message_type AS messageType,p.avatar_id AS senderAvatarId,avatar.version AS senderAvatarVersion,
        CASE WHEN receipt.read_at IS NULL THEN receipt.id END AS unreadId
        FROM player_messages m JOIN player_history_names sender ON sender.id=m.sender_id
        LEFT JOIN player_profiles p ON p.user_id=m.sender_id LEFT JOIN player_avatar_images avatar ON avatar.user_id=m.sender_id
        LEFT JOIN alliance_message_receipts receipt ON receipt.message_id=m.id AND receipt.recipient_id=@userId
        WHERE m.alliance_id=@allianceId AND m.recipient_id IS NULL AND m.reply_to IS NULL
          AND m.message_type NOT IN ('alliance_broadcast','alliance_reply')
          AND ((receipt.id IS NOT NULL AND receipt.read_at IS NULL) OR m.id IN (SELECT id FROM recent))
        ORDER BY m.id DESC`).all({userId,allianceId:member.alliance_id});
      return {messages};
    }
    const filter=scope==="trade" ? "m.recipient_id=? AND m.message_type='trade'" : "(m.recipient_id=? OR (m.sender_id=? AND m.recipient_id IS NOT NULL)) AND m.message_type IN ('private','system')";
    const params=scope==="trade" ? [userId] : [userId,userId];
    const messages=db.prepare(`SELECT m.id,m.body,m.battle_report_type IS NOT NULL AS hasBattleReport,m.sent_at AS sentAt,m.sender_id AS senderId,m.recipient_id AS recipientId,m.message_type AS messageType,
      CASE WHEN m.message_type='system' THEN 'Game System' ELSE sender.username END AS sender,recipient.username AS recipient,
      sp.avatar_id AS senderAvatarId,sa.version AS senderAvatarVersion,
      rp.avatar_id AS recipientAvatarId,ra.version AS recipientAvatarVersion FROM player_messages m
      JOIN player_history_names sender ON sender.id=m.sender_id LEFT JOIN player_history_names recipient ON recipient.id=m.recipient_id
      LEFT JOIN player_profiles sp ON sp.user_id=m.sender_id LEFT JOIN player_avatar_images sa ON sa.user_id=m.sender_id
      LEFT JOIN player_profiles rp ON rp.user_id=m.recipient_id LEFT JOIN player_avatar_images ra ON ra.user_id=m.recipient_id
      WHERE ${filter} ORDER BY m.id DESC LIMIT ?`).all(...params,limit);
    return {messages};
  }

  acknowledgeAllianceMessages(userId, ids){
    if(!Array.isArray(ids)||ids.length<1||ids.length>200||ids.some(id=>!Number.isSafeInteger(id)||id<1))
      return {error:"Choose valid alliance message receipts."};
    db.prepare(`UPDATE alliance_message_receipts SET read_at=?
      WHERE recipient_id=? AND read_at IS NULL AND id IN (SELECT value FROM json_each(?))`)
      .run(Date.now(),userId,JSON.stringify(ids));
    return {success:true};
  }

  sendMessage(userId, scope, recipient, body,replyTo){
    if(!["private","alliance"].includes(scope)||(scope==="alliance"&&replyTo!=null))return {error:"Unknown message channel."};
    const content=typeof body==="string" ? body.trim() : "";
    if(!content || content.length>500)return {error:"Enter a message between 1 and 500 characters."};
    return db.transaction(()=>{
      const now=Date.now();
      const latest=db.prepare("SELECT sent_at FROM player_messages WHERE sender_id=? ORDER BY id DESC LIMIT 1").get(userId);
      if(latest && now-latest.sent_at<1000)return {error:"Wait a moment before sending another message."};
      const member=scope==="alliance"&&db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(scope==="alliance"&&!member)return {error:"Join an alliance to use this channel."};
      const target=scope==="private" && typeof recipient==="string" && this.findPublicPlayer(recipient.trim());
      if(scope==="private"&&(!target||target.id===userId))return {error:"Choose another existing player."};
      if(scope==="alliance")this.storeAllianceMessage(userId,member.alliance_id,content,now,"alliance");
      else {
        db.prepare("INSERT INTO player_messages(sender_id,recipient_id,body,sent_at,message_type) VALUES (?,?,?,?,'private')")
          .run(userId,target.id,content,now);
        db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?,'player_message','',?)")
          .run(target.id,now);
      }
      return {message:"Message sent."};
    }).immediate();
  }

  listPlayerNotifications(userId){
    const notifications=db.prepare("SELECT id,kind,alliance_name AS allianceName,created_at AS createdAt FROM player_notifications WHERE recipient_id=? AND read_at IS NULL ORDER BY (kind='espionage_report') DESC,id LIMIT 20").all(userId);
    const gathering=db.prepare(`SELECT id,kind,alliance_name AS allianceName,created_at AS createdAt
      FROM player_notifications WHERE recipient_id=? AND read_at IS NULL
      AND kind IN ('gathering_return','alliance_mine_recalled') ORDER BY id LIMIT 20`).all(userId);
    const included=new Set(notifications.map(row=>row.id));
    notifications.push(...gathering.filter(row=>!included.has(row.id)));
    const allianceUnread=db.prepare(`SELECT receipt.id,
      CASE WHEN message.battle_report_id IS NOT NULL THEN 'reports' ELSE 'chat' END AS category
      FROM alliance_message_receipts receipt
      JOIN player_messages message ON message.id=receipt.message_id
      JOIN alliance_members member ON member.user_id=receipt.recipient_id AND member.alliance_id=message.alliance_id
      WHERE receipt.recipient_id=? AND receipt.read_at IS NULL AND message.recipient_id IS NULL
        AND message.reply_to IS NULL AND message.message_type NOT IN ('alliance_broadcast','alliance_reply')
      ORDER BY receipt.id`).all(userId);
    const allianceUnreadIds=allianceUnread.map(receipt=>receipt.id);
    const pendingAllianceApplications=db.prepare(`SELECT COUNT(*) FROM alliance_members officer
      JOIN alliance_applications application ON application.alliance_id=officer.alliance_id
      WHERE officer.user_id=? AND officer.role IN (?,?,?)`).pluck().get(userId,...applicationManagerRoles);
    return {notifications,allianceUnreadIds,allianceUnread,pendingAllianceApplications};
  }

  markPlayerNotificationRead(userId, notificationId){
    const result=db.prepare("UPDATE player_notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND recipient_id=? RETURNING id")
      .get(Date.now(),notificationId,userId);
    return {success:Boolean(result)};
  }

  rankings(userId){
    const earthWinner = earthChapter.winner(db);
    const players=db.prepare("SELECT u.id,u.username,COALESCE(a.name,'') AS alliance,COALESCE(r.xp,0) AS points,COALESCE(p.avatar_id,'pilot-m') AS avatarId,avatar.version AS avatarVersion FROM users u LEFT JOIN alliance_members m ON m.user_id=u.id LEFT JOIN alliances a ON a.id=m.alliance_id LEFT JOIN player_talents r ON r.user_id=u.id LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_avatar_images avatar ON avatar.user_id=u.id WHERE u.id NOT IN (SELECT user_id FROM retired_accounts) ORDER BY points DESC,u.username COLLATE NOCASE").all();
    const alliances=db.prepare("SELECT a.id,a.name,a.description,u.username AS leader,COUNT(m.user_id) AS memberCount,COALESCE(SUM(r.xp),0) AS points FROM alliances a JOIN users u ON u.id=a.leader_id LEFT JOIN alliance_members m ON m.alliance_id=a.id LEFT JOIN player_talents r ON r.user_id=m.user_id GROUP BY a.id ORDER BY points DESC,memberCount DESC,a.name COLLATE NOCASE").all();
    const member=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
    const pending=new Set(db.prepare("SELECT alliance_id FROM alliance_applications WHERE user_id=?").all(userId).map(a=>a.alliance_id));
    const cyberKnights=db.prepare("SELECT u.id,u.username,COALESCE(ar.knight_level,1) AS knightLevel,COALESCE(ar.prestige,0) AS prestige,p.avatar_id AS avatarId,avatar.version AS avatarVersion FROM users u LEFT JOIN alien_rewards ar ON ar.user_id=u.id LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_avatar_images avatar ON avatar.user_id=u.id WHERE u.id NOT IN (SELECT user_id FROM retired_accounts) ORDER BY knightLevel DESC,prestige DESC,u.username COLLATE NOCASE").all();
    for(const row of players)row.commanderLevel=this.playerLevel(row.points);
    for(const row of [...players,...cyberKnights]){
      Object.assign(row,staffFields(row.id),this.vipActivity(userId,row.id));
      if(row.id===earthWinner?.userId)row.earthDefender=true;
    }
    if(process.env.ORANGE_EMPIRE_ENABLED==="true"){
      const npcs=db.prepare("SELECT id,state FROM orange_empire_commanders ORDER BY id").all().map(row=>{
        const state=JSON.parse(row.state);
        return {id:"orange-empire-"+row.id,commanderId:row.id,npc:true,emperor:row.id===10,commanderLevel:orangeEmpire.maxCommanderLevel,username:row.id===10?"Emperor":"Commander "+row.id,alliance:"The Orange Empire",points:Number(state.xp)||0,avatarId:"pilot-m",knightLevel:Number(state.knight?.level)||1,nextLevelAt:state.knight?.nextLevelAt??null,prestige:0};
      });
      players.push(...npcs);
      cyberKnights.push(...npcs);
      if(npcs.length)alliances.push({id:"orange-empire",npc:true,name:"The Orange Empire",leader:"Emperor",memberCount:npcs.length,points:npcs.reduce((sum,p)=>sum+p.points,0),description:"Autonomous alien civilization."});
      players.sort((a,b)=>b.points-a.points||a.username.localeCompare(b.username));
      cyberKnights.sort((a,b)=>b.knightLevel-a.knightLevel||b.prestige-a.prestige||a.username.localeCompare(b.username));
      alliances.sort((a,b)=>b.points-a.points||b.memberCount-a.memberCount||a.name.localeCompare(b.name));
    }
    return {players,earthWinner,orangeEmpireRace:process.env.ORANGE_EMPIRE_ENABLED==="true"?orangeRace.progress(db):null,canInvite:canManageAlliance(member?.role),alliances:alliances.map(a=>({...officialAllianceProfile(a),pending:pending.has(a.id),joined:!!member})),cyberKnights};
  }
  inviteToAlliance(userId, targetId){
    if(!Number.isSafeInteger(targetId)||targetId<1||targetId===userId)return {error:"Invalid player."};
    return db.transaction(()=>{
      const officer=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      if(!officer||!canManageAlliance(officer.role))return {error:"You do not have permission to invite players."};
      if(!this.findUserById(targetId))return {error:"Player not found."};
      if(db.prepare("SELECT 1 FROM alliance_members WHERE user_id=?").get(targetId))return {error:"That player already belongs to an alliance."};
      const sent=db.prepare("INSERT OR IGNORE INTO alliance_invitations(user_id,alliance_id) VALUES (?,?)").run(targetId,officer.alliance_id);
      return {message:sent.changes?"Invitation sent.":"Invitation already pending."};
    })();
  }
  respondToAllianceInvite(userId, allianceId, accept){
    if(!Number.isSafeInteger(allianceId)||allianceId<1||typeof accept!=="boolean")return {error:"Invalid invitation response."};
    return db.transaction(()=>{
      const invite=db.prepare("SELECT 1 FROM alliance_invitations WHERE user_id=? AND alliance_id=?").get(userId,allianceId);
      if(!invite)return {error:"Invitation is no longer available."};
      if(accept){
        if(db.prepare("SELECT 1 FROM alliance_members WHERE user_id=?").get(userId))return {error:"Leave your current alliance first."};
        if(!this.allianceHasRoom(allianceId))return {error:"This alliance is at capacity."};
        this.syncGame(userId);
        db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,'Member')").run(userId,allianceId);
        db.prepare("DELETE FROM alliance_applications WHERE user_id=?").run(userId);
      }
      db.prepare("DELETE FROM alliance_invitations WHERE user_id=? AND (alliance_id=? OR ?)").run(userId,allianceId,Number(accept));
      return {message:accept?"Invitation accepted.":"Invitation declined."};
    }).immediate();
  }
  allianceDirectory(userId){
    const alliances=db.prepare("SELECT a.id,a.name,u.username AS leader,(SELECT COUNT(*) FROM alliance_members m WHERE m.alliance_id=a.id) AS memberCount FROM alliances a JOIN users u ON u.id=a.leader_id ORDER BY memberCount DESC,a.name COLLATE NOCASE").all();
    const pending=db.prepare("SELECT alliance_id FROM alliance_applications WHERE user_id=?").all(userId).map(x=>x.alliance_id);
    return {alliances:alliances.map(a=>({...officialAllianceProfile(a),pending:pending.includes(a.id)}))};
  }
  allianceJobKey(job){return job?String(job.startedAt??(job.endsAt-job.duration)):null;}
  allianceRequestMatches(h,job){
    if(!job||job.endsAt<=Date.now())return false;
    if(String(h.job_key||"").startsWith("upgrade:"))
      return h.building_name===("Upgrade: "+job.unit+" "+job.stat)&&Number(h.building_level)===Number(job.level)&&h.job_key===this.allianceUpgradeKey(job);
    return job.name===h.building_name&&job.level===h.building_level&&String(h.job_key??(h.job_ends_at-(job.duration||0)))===this.allianceJobKey(job);
  }
  allianceUpgradeKey(job){return "upgrade:"+job.unit+":"+job.stat+":"+job.level;}
  allianceHelpJob(userId,request){
    const current=this.syncGame(userId);
    if(String(request.job_key||"").startsWith("upgrade:"))return current?.upgradeJobs?.find(job=>job?.endsAt!=null&&this.allianceRequestMatches(request,job))||null;
    return current?.buildingJob||null;
  }
  settleAllianceReinforcements(userId,now=Date.now()){
    if (!this.advancingCampaignTimeline) this.advanceCampaignTimeline(now);
    const returning=db.prepare("SELECT id,sender_id,units,recall_at,delivered_at,stationed FROM alliance_reinforcements WHERE sender_id=? AND recall_at IS NOT NULL AND returned_at IS NULL AND recall_at<=?").all(userId,now);
    for(const mission of returning){
      if(mission.delivered_at==null||mission.stationed){
        const progress=this.syncGame(mission.sender_id,mission.recall_at);
        if(!progress)throw new Error("Reinforcements have no sender progress");
        for(const [unit,n] of Object.entries(JSON.parse(mission.units)))progress.army[unit]=(Number(progress.army[unit])||0)+n;
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(progress.army),mission.sender_id);
      }
      db.prepare("UPDATE alliance_reinforcements SET returned_at=? WHERE id=? AND returned_at IS NULL").run(mission.recall_at,mission.id);
    }
    // Older deliveries were already credited to the recipient’s home army.
    db.prepare(`UPDATE alliance_reinforcements SET delivered_at=arrives_at,stationed=1
      WHERE recipient_id=? AND recall_at IS NULL AND returned_at IS NULL AND delivered_at IS NULL AND arrives_at<=?`).run(userId,now);
  }
  reinforcementFormation(userId,army,slot) {
    if(slot===undefined)return null;
    const {defensePresets,defenseNames}=this.getFormations(userId);
    const rows=defensePresets[slot];
    if(slot!=="default"&&(!/^[1-5]$/.test(String(slot))||!rows))return {error:"Choose a saved defense formation."};
    return {slot,name:defenseNames[slot]||null,groups:campaignFormation(army,rows,true)};
  }

  invasionSupportArrival(recipientId,now) {
    return !!db.prepare(`SELECT 1 FROM saturday_invasion_members m JOIN saturday_invasion_runs r ON r.id=m.run_id
      JOIN saturday_invasion_seasons s ON s.week_start=r.week_start
      WHERE m.user_id=? AND m.eliminated=0 AND m.support_only=0 AND r.status='active' AND s.week_start<=? AND s.ends_at>?`)
      .get(recipientId,now,now);
  }

  campaignReinforcements(userId) {
    const stationed=db.prepare(`SELECT r.id,r.sender_id,r.recipient_id,r.units,r.launched_at,r.arrives_at,r.recall_at,
      r.recall_started_at,r.formation_snapshot,r.combat_profile_version,s.username AS sender,t.username AS recipient,
      sb.x AS originX,sb.y AS originY,tb.x AS targetX,tb.y AS targetY
      FROM alliance_reinforcements r JOIN users s ON s.id=r.sender_id JOIN users t ON t.id=r.recipient_id
      JOIN base_positions sb ON sb.user_id=r.sender_id JOIN base_positions tb ON tb.user_id=r.recipient_id
      WHERE r.returned_at IS NULL AND (r.delivered_at IS NULL OR r.stationed=1)
      AND (r.sender_id=@userId OR r.recipient_id=@userId)
      ORDER BY r.id DESC`).all({userId});
    const targeted=db.prepare(`SELECT 'pvp' AS variant,r.id,r.owner_id AS sender_id,m.defender_id AS recipient_id,
      r.army AS units,r.launched_at,r.arrives_at,r.returns_at AS recall_at,COALESCE(r.recall_started_at,m.arrives_at) AS recall_started_at,
      r.formation_snapshot,r.combat_profile_version,s.username AS sender,t.username AS recipient,
      sb.x AS originX,sb.y AS originY,tb.x AS targetX,tb.y AS targetY
      FROM player_battle_support r JOIN player_missions m ON m.id=r.mission_id
      JOIN users s ON s.id=r.owner_id JOIN users t ON t.id=m.defender_id
      JOIN base_positions sb ON sb.user_id=r.owner_id JOIN base_positions tb ON tb.user_id=m.defender_id
      WHERE r.returned_at IS NULL AND (r.owner_id=@userId OR m.defender_id=@userId)
      UNION ALL
      SELECT 'orange',r.id,r.sender_id,m.player_id,r.army,r.arrives_at-r.travel_ms,r.arrives_at,r.returns_at,COALESCE(r.recall_started_at,m.arrives_at),
      r.formation_snapshot,r.combat_profile_version,s.username,t.username,sb.x,sb.y,tb.x,tb.y
      FROM orange_empire_support r JOIN orange_empire_attacks m ON m.id=r.attack_id
      JOIN users s ON s.id=r.sender_id JOIN users t ON t.id=m.player_id
      JOIN base_positions sb ON sb.user_id=r.sender_id JOIN base_positions tb ON tb.user_id=m.player_id
      WHERE r.returned_at IS NULL AND (r.sender_id=@userId OR m.player_id=@userId)`).all({userId});
    return [...stationed,...targeted].map(({formation_snapshot,...row})=>({
      ...row,units:JSON.parse(row.units),formationSnapshot:JSON.parse(formation_snapshot||"null"),
      canRecall:row.sender_id===userId&&row.recall_at==null,
    }));
  }

  sendAllianceReinforcement(userId,recipientId,units,formationSlot,includeCyberKnight=false){
    if(!Number.isSafeInteger(recipientId)||recipientId<1||recipientId===userId)return {error:"Choose another alliance member."};
    if(!units||typeof units!=="object"||Array.isArray(units))return {error:"Invalid troop selection."};
    return db.transaction(()=>{
      const members=db.prepare("SELECT user_id,alliance_id FROM alliance_members WHERE user_id IN (?,?)").all(userId,recipientId);
      if(members.length!==2||members[0].alliance_id!==members[1].alliance_id)return {error:"Recipient must be in your alliance."};
      if(allianceDefense.reserved(db,recipientId)+allianceDefense.reservedForAttack(db,recipientId)>=allianceDefense.maxSupport)
        return {error:"No reinforcement slot available."};
      const progress=this.syncGame(userId);
      if(!progress)return {error:"Player not found."};
      const {playerTypes}=require("../shared/combatEngine");
      let total=0;
      for(const [unit,n] of Object.entries(units)){
        if(!Object.hasOwn(playerTypes,unit)||!Number.isSafeInteger(n)||n<1||n>Number(progress.army[unit]||0))return {error:"Invalid troop count."};
        total+=n;
      }
      if(!total)return {error:"Select troops to send."};
      if(armyPopulation(units)>marchLimit)return {error:"Choose available troops within the march population limit."};
      if(includeCyberKnight&&this.knightMissionBusy(userId))return {error:"Cyber Knight is already on a mission."};
      const snapshot=this.reinforcementFormation(userId,units,formationSlot);
      if(snapshot?.error)return snapshot;
      for(const [unit,n] of Object.entries(units))progress.army[unit]-=n;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(progress.army),userId);
      const now=Date.now();
      const travelMs=this.invasionSupportArrival(recipientId,now)?30000:this.vipTravel(userId,armyTravelDuration(60000,units,this.protocolBonus(userId,"Rapid Deployment")),now);
      const result=db.prepare(`INSERT INTO alliance_reinforcements(alliance_id,sender_id,recipient_id,units,launched_at,arrives_at,formation_snapshot,knight_level,combat_profile_version)
        VALUES (?,?,?,?,?,?,?,?,?)`).run(members[0].alliance_id,userId,recipientId,JSON.stringify(units),now,now+travelMs,snapshot?JSON.stringify(snapshot):null,includeCyberKnight?this.knightLevelForReport(userId):0,combatProfileVersion);
      this.sideQuests.record(userId,"path","defender");
      return {missionId:Number(result.lastInsertRowid),arrivesAt:now+travelMs};
    }).immediate();
  }
  recallAllianceReinforcement(userId,missionId,variant){
    if(!Number.isSafeInteger(missionId)||missionId<1)return {error:"Invalid reinforcement."};
    return db.transaction(()=>{
      if(variant){
        const config={
          pvp:{table:"player_battle_support",owner:"owner_id",attack:"player_missions",key:"mission_id",unresolved:"resolved_at"},
          orange:{table:"orange_empire_support",owner:"sender_id",attack:"orange_empire_attacks",key:"attack_id",unresolved:"result"},
        };
        if(typeof variant!=="string"||!Object.hasOwn(config,variant))return {error:"Invalid reinforcement."};
        const {table,owner,attack,key,unresolved}=config[variant];
        const now=Date.now();
        const march=db.prepare(`SELECT r.travel_ms FROM ${table} r JOIN ${attack} a ON a.id=r.${key}
          WHERE r.id=? AND r.${owner}=? AND r.returns_at IS NULL AND r.returned_at IS NULL
          AND a.${unresolved} IS NULL AND a.arrives_at>?`).get(missionId,userId,now);
        if(!march)return {error:"Reinforcement unavailable for recall."};
        const returnsAt=now+march.travel_ms;
        db.prepare(`UPDATE ${table} SET returns_at=?,recall_started_at=? WHERE id=?`).run(returnsAt,now,missionId);
        return {missionId,returnsAt};
      }
      const mission=db.prepare("SELECT * FROM alliance_reinforcements WHERE id=? AND sender_id=? AND recall_at IS NULL AND returned_at IS NULL AND (delivered_at IS NULL OR stationed=1)").get(missionId,userId);
      if(!mission)return {error:"Reinforcement unavailable for recall."};
      const now=Date.now(),travelMs=armyTravelDuration(60000,JSON.parse(mission.units||"{}"),this.protocolBonus(userId,"Rapid Deployment"));
      db.prepare("UPDATE alliance_reinforcements SET recall_at=?,recall_started_at=? WHERE id=? AND recall_at IS NULL").run(now+travelMs,now,missionId);
      return {missionId,returnsAt:now+travelMs};
    }).immediate();
  }
  activeAllianceBonuses(userId,now=Date.now()){
    const membership = db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
    const levels = membership ? this.researchState(membership.alliance_id,now).bonuses : {};
    return {
      ...Object.fromEntries(["attack","health","speed","discount","gridHealth","gridAttack","training","transport"].map(kind=>[kind,research.effect(kind,levels[kind]||0)])),
      growth:research.effect("growth",(levels.growth||0)+(levels.growth2||0)),
      units: Object.fromEntries(research.units.map(unit => [unit, {
        attack: research.bonusPerLevel * (levels[research.combatKey("attack", unit)] || 0),
        health: research.bonusPerLevel * (levels[research.combatKey("health", unit)] || 0)
      }]))
    };
  }
  researchState(allianceId,now=Date.now()) {
    return db.transaction(() => {
      const treasury = db.prepare("SELECT bonuses FROM alliance_treasury WHERE alliance_id=?").get(allianceId);
      const bonuses = treasury ? JSON.parse(treasury.bonuses) : {};
      const jobs = db.prepare("SELECT kind,level,ends_at AS endsAt FROM alliance_research_jobs WHERE alliance_id=? ORDER BY ends_at,kind").all(allianceId);
      const due=jobs.filter(job=>job.endsAt<=now);
      for(const endsAt of new Set(due.map(job=>job.endsAt))){
        const completing=due.filter(job=>job.endsAt===endsAt);
        db.prepare("DELETE FROM alliance_research_jobs WHERE alliance_id=? AND ends_at=?").run(allianceId,endsAt);
        if(completing.some(job=>research.isProduction(job.kind))){
          const members=db.prepare("SELECT user_id FROM alliance_members WHERE alliance_id=?").all(allianceId);
          for(const member of members)this.syncGame(member.user_id,endsAt,{productionBoundary:true,settlePlayerScouts:false});
        }
        for(const job of completing)bonuses[job.kind]=job.level;
        db.prepare("UPDATE alliance_treasury SET bonuses=? WHERE alliance_id=?").run(JSON.stringify(bonuses),allianceId);
      }
      return {bonuses,researchJobs:Object.fromEntries(jobs.filter(job=>job.endsAt>now).map(job=>[research.researchSlot(job.kind),job]))};
    }).immediate();
  }
  allianceEconomy(userId,allianceId,now=Date.now()){
    db.prepare("INSERT OR IGNORE INTO alliance_treasury(alliance_id,resources,bonuses) VALUES (?,?,?)").run(allianceId,JSON.stringify({Gold:0,Iron:0,Water:0,Solar:0}),"{}");
    db.prepare("INSERT OR IGNORE INTO alliance_wallets(user_id) VALUES (?)").run(userId);
    const wallet=db.prepare("SELECT points,donations_today,donation_date FROM alliance_wallets WHERE user_id=?").get(userId);
    const today=new Date(now).toISOString().slice(0,10);
    const treasury=db.prepare("SELECT resources FROM alliance_treasury WHERE alliance_id=?").get(allianceId);
    const buffs=db.prepare("SELECT kind,expires_at FROM alliance_market_buffs WHERE user_id=? AND expires_at>?").all(userId,now);
    buffs.push(...db.prepare(`SELECT effect || '_' || percent AS kind,expires_at FROM market_boost_windows
      WHERE user_id=? AND starts_at<=? AND expires_at>?`).all(userId,now,now));
    return {vipExpiresAt:this.vipExpiry(userId,now),fortressRecoverable:fortress.catchup(db,userId,now).buyable,points:wallet.points,donationsRemaining:20-(wallet.donation_date===today?wallet.donations_today:0),treasury:JSON.parse(treasury.resources),...this.researchState(allianceId),buffs};
  }
  donateAlliance(userId,resource,amount=100){
    if(amount!==100&&amount!==1000)return {error:"Choose a donation amount of 100 or 1,000."};
    if(!["Gold","Iron","Water","Solar"].includes(resource))return {error:"Invalid donation resource."};
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance first."};
      const now=Date.now();
      const economy=this.allianceEconomy(userId,member.alliance_id,now);
      if(economy.donationsRemaining<=0)return {error:"Daily donation limit reached (20)."};
      const progress=this.syncGame(userId);
      if(!progress||Number(progress.resources[resource]||0)<amount)return {error:"Not enough resources for donation."};
      progress.resources[resource]-=amount;
      economy.treasury[resource]=(economy.treasury[resource]||0)+amount;
      const today=new Date(now).toISOString().slice(0,10);
      db.prepare("UPDATE game_progress SET resources=? WHERE user_id=?").run(JSON.stringify(progress.resources),userId);
      db.prepare("UPDATE alliance_treasury SET resources=? WHERE alliance_id=?").run(JSON.stringify(economy.treasury),member.alliance_id);
      db.prepare("UPDATE alliance_wallets SET points=points+?,donations_today=CASE WHEN donation_date=? THEN donations_today+1 ELSE 1 END,donation_date=? WHERE user_id=?").run(amount,today,today,userId);
      this.sideQuests.record(userId,"donate");
      return {pointsEarned:amount,resource,amount,economy:this.allianceEconomy(userId,member.alliance_id,now)};
    }).immediate();
  }
  exchangeAllianceResource(userId,from,to,amount){
    const resources=["Gold","Iron","Water","Solar"];
    if(!resources.includes(from)||!resources.includes(to)||from===to)return {error:"Choose two different resources."};
    if(!Number.isSafeInteger(amount)||amount<5||amount%5!==0)return {error:"Amount must be a positive multiple of 5."};
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance first."};
      const progress=this.syncGame(userId);
      if(!progress||Number(progress.resources[from]||0)<amount)return {error:"Not enough resources to exchange."};
      const received=amount*4/5,donated=amount/5;
      const treasuryRow=db.prepare("SELECT resources FROM alliance_treasury WHERE alliance_id=?").get(member.alliance_id);
      const treasury=treasuryRow?JSON.parse(treasuryRow.resources):{};
      progress.resources[from]-=amount;
      progress.resources[to]=(Number(progress.resources[to])||0)+received;
      treasury[from]=(Number(treasury[from])||0)+donated;
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(progress.resources),userId);
      db.prepare("INSERT OR IGNORE INTO alliance_treasury(alliance_id,resources,bonuses) VALUES (?,?,?)").run(member.alliance_id,JSON.stringify({Gold:0,Iron:0,Water:0,Solar:0}),"{}");
      db.prepare("UPDATE alliance_treasury SET resources=? WHERE alliance_id=?").run(JSON.stringify(treasury),member.alliance_id);
      const pointsEarned=Math.floor(donated/10);
      db.prepare("INSERT OR IGNORE INTO alliance_wallets(user_id) VALUES (?)").run(userId);
      db.prepare("UPDATE alliance_wallets SET points=points+? WHERE user_id=?").run(pointsEarned,userId);
      return {from,to,amount,received,donated,pointsEarned,economy:this.allianceEconomy(userId,member.alliance_id)};
    }).immediate();
  }
  upgradeAllianceBonus(userId,kind){
    if (!Object.hasOwn(research.catalog, kind)) return {error:"Unknown alliance bonus."};
    const item = research.catalog[kind];
    return db.transaction(() => {
      const member = db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      if (!member || !canManageAlliance(member.role)) return {error:"Alliance leadership required."};
      const now=Date.now();
      const economy = this.allianceEconomy(userId, member.alliance_id,now);
      const level = economy.bonuses[kind] || 0;
      if (economy.researchJobs[research.researchSlot(kind)]) return {error:"This alliance research slot is occupied."};
      if (level >= research.maxLevel) return {error:"Maximum alliance bonus level."};
      if (item.parent && (economy.bonuses[item.parent] || 0) < research.prerequisiteLevel) return {error:"Research prerequisite is locked."};
      const {cost,durationMs}=research.nextResearch(item,level);
      if(Object.entries(cost).some(([resource,amount])=>(economy.treasury[resource]||0)<amount))return {error:"Alliance treasury lacks resources."};
      for(const [resource,amount] of Object.entries(cost))economy.treasury[resource]-=amount;
      db.prepare("UPDATE alliance_treasury SET resources=? WHERE alliance_id=?").run(JSON.stringify(economy.treasury), member.alliance_id);
      db.prepare("INSERT INTO alliance_research_jobs(alliance_id,kind,level,ends_at) VALUES (?,?,?,?)")
        .run(member.alliance_id, kind, level + 1, now + durationMs);
      return {economy:this.allianceEconomy(userId, member.alliance_id)};
    }).immediate();
  }
  convertAllianceForge(userId,amount,requestId){
    if(!Number.isSafeInteger(amount)||amount<1||amount>maxForgeConversion)return {error:"Enter a valid Forge Point quantity."};
    if(!this.validMobilizationRequest(requestId))return {error:"Invalid conversion request."};
    return db.transaction(()=>{
      const origin="alliance:forge-conversion";
      if(this.hasMobilized(userId,origin,requestId))return {alreadyConverted:true};
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance first."};
      const gear=db.prepare("SELECT crafting_points FROM user_equipment WHERE user_id=?").get(userId);
      const points=JSON.parse(gear?.crafting_points||"{}");
      const balance=points.Universal??0;
      if(!Number.isSafeInteger(balance)||balance<amount)return {error:"Not enough Universal Forge Points."};
      const earned=amount*forgeConversionRate;
      db.prepare("INSERT OR IGNORE INTO alliance_wallets(user_id) VALUES (?)").run(userId);
      const current=db.prepare("SELECT points FROM alliance_wallets WHERE user_id=?").pluck().get(userId);
      if(!Number.isFinite(current)||current>Number.MAX_SAFE_INTEGER-earned)return {error:"Alliance Points balance limit exceeded."};
      points.Universal=balance-amount;
      db.prepare("UPDATE user_equipment SET crafting_points=?,last_updated=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(points),userId);
      db.prepare("UPDATE alliance_wallets SET points=points+? WHERE user_id=?").run(earned,userId);
      this.recordMobilization(userId,origin,requestId);
      return {amount,pointsEarned:earned,universalForgePoints:points.Universal};
    }).immediate();
  }
  buyAllianceMarket(userId,item){
    if(!Object.hasOwn(marketProducts,item))return {error:"Unknown market item."};
    const product=marketProducts[item];
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance first."};
      this.settleAllianceMines();
      const e=this.allianceEconomy(userId,member.alliance_id);
      if(e.points<product.cost)return {error:"Not enough alliance points."};
      const now=Date.now();
      if(item==="fortress_attempt"){
        if(!fortress.addCatchup(db,userId,now))return {error:"No missed Fortress attempts are available."};
      }else if(item==="vip"){
        vip.extend(db,userId,now);
      }else{
        const inventory=this.getInventory(userId);
        inventory.items[item]=(inventory.items[item]||0)+1;
        db.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run(JSON.stringify(inventory.items),userId);
      }
      db.prepare("UPDATE alliance_wallets SET points=points-? WHERE user_id=?").run(product.cost,userId);
      return {item,inventory:this.getInventory(userId),economy:this.allianceEconomy(userId,member.alliance_id)};
    }).immediate();
  }
  marketBoostWindows(userId,effect,start,end){
    return db.prepare("SELECT percent,starts_at,expires_at FROM market_boost_windows WHERE user_id=? AND effect=? AND starts_at<? AND expires_at>?")
      .all(userId,effect,end,start);
  }
  useInventoryItem(userId,item,amount,requestId){
    const catalog={landing:"token",attack:"buff",health:"buff",protection:"buff",protocol_reset:"reset"};
    if(item==="alien_double_reward"||alienBattleItems.keys.includes(item))return {error:"Select this item when sending an Alien Base attack."};
    if(item==="vip"||item==="rename_commander"||item!=="landing"&&!Object.hasOwn(marketProducts,item))return {error:"This item cannot be used."};
    const {effect,percent,tokens,hours}=marketProducts[item]||{};
    const bulk=isBulkConsumable(item);
    if(!Number.isSafeInteger(amount)||amount<1||(effect!=="alien"&&amount>10000))return {error:"Enter a valid item quantity."};
    if(!bulk&&amount!==1)return {error:"Activate one item at a time."};
    if((amount>1||requestId!==undefined)&&!this.validMobilizationRequest(requestId))return {error:"Invalid activation request."};
    const origin=effect==="alien"?"alien_attempt":"inventory:"+item;
    return db.transaction(()=>{
      const result=alreadyActivated=>({item,amount:alreadyActivated?0:amount,inventory:this.getInventory(userId,true),
        ...(alreadyActivated?{alreadyActivated:true}:{})});
      if(this.hasMobilized(userId,origin,requestId))return result(true);
      this.advanceCampaignTimeline();
      if(effect==="fortress"){
        if(!fortress.addCatchup(db,userId,Date.now(),true,amount))return {error:"Not enough Fortress recovery items are available this week."};
        this.recordMobilization(userId,origin,requestId);
        return result(false);
      }
      const inventory=this.getInventory(userId);
      if(Number(inventory.items[item]||0)<amount)return {error:"You do not have that many items."};
      if(item==="protocol_reset"){
        if(amount!==1)return {error:"Activate one Protocol Reset at a time."};
        this.resolvePlayerMissions(userId);
        this.resolveAlienMissions(userId);
        this.getMothershipEvent(userId);
        this.resolveSaturdayAllianceInvasions();
        this.syncGame(userId);
        if(this.hasActiveCombatMission(userId))return {error:"Protocol Reset is unavailable during active combat missions."};
        if(!Object.values(this.playerTalents(userId).talents).some(tier=>Number(tier)>0))return {error:"No Commander Protocol points are allocated."};
        db.prepare("UPDATE player_talents SET talents='{}' WHERE user_id=?").run(userId);
      }
      if(effect==="healing"){
        this.getHospital(userId);
        const now=Date.now(),duration=hours*hour;
        const remaining=this.hospitalQueueRemaining(userId,now);
        if(!remaining)return {error:"No hospital treatment is in progress."};
        if(amount>Math.ceil(remaining/duration))return {error:"That many speedups cannot be used on the current treatment."};
        db.prepare("UPDATE hospital_entries SET heals_at=heals_at-? WHERE user_id=? AND status='healing' AND heals_at>?")
          .run(Math.min(remaining,duration*amount),userId,now);
        this.getHospital(userId);
      }else if (percent) {
        const now=Date.now();
        if (db.prepare("SELECT 1 FROM market_boost_windows WHERE user_id=? AND effect=? AND percent=? AND expires_at>?").get(userId,effect,percent,now))
          return {error:"This booster is already active."};
        db.prepare("INSERT INTO market_boost_windows(user_id,effect,percent,starts_at,expires_at) VALUES (?,?,?,?,?)")
          .run(userId,effect,percent,now,now+8*hour);
      } else if (effect==="alien") {
        const bonus=db.prepare("SELECT bonus_missions FROM alien_rewards WHERE user_id=?").get(userId)?.bonus_missions||0;
        if(!Number.isSafeInteger(bonus+amount))return {error:"Enter a valid item quantity."};
        db.prepare("INSERT INTO alien_rewards(user_id,bonus_missions) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET bonus_missions=bonus_missions+excluded.bonus_missions").run(userId,amount);
      } else if (effect==="labyrinth") {
        const status=this.getLabyrinthStatus(userId);
        if (!status.unlocked || status.medicineFound) return {error:"Labyrinth battle is unavailable."};
        if(!Number.isSafeInteger(status.bonusBattles+amount))return {error:"Enter a valid item quantity."};
        db.prepare("UPDATE labyrinth_players SET bonus_battles=bonus_battles+? WHERE user_id=?").run(amount,userId);
      }
      inventory.items[item]-=amount;
      if(inventory.items[item]<=0)delete inventory.items[item];
      db.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run(JSON.stringify(inventory.items),userId);
      if(item==="landing"||tokens)this.creditTokens(userId,amount*(tokens||1));
      else if(catalog[item]==="buff"){
        const duration=(item==="protection"?86400000:3600000)*amount;
        const now=Date.now();
        db.prepare("INSERT INTO alliance_market_buffs(user_id,kind,expires_at) VALUES (?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET expires_at=MAX(expires_at,excluded.expires_at-?)+?")
          .run(userId,item,now+duration,duration,duration);
      }
      this.recordMobilization(userId,origin,requestId);
      return result(false);
    }).immediate();
  }
  knightOnReinforcement(userId) {
    return !!db.prepare(`SELECT 1 WHERE
      EXISTS (SELECT 1 FROM alliance_reinforcements WHERE sender_id=@id AND knight_level>0 AND returned_at IS NULL)
      OR EXISTS (SELECT 1 FROM player_battle_support WHERE owner_id=@id AND knight_level>0 AND returned_at IS NULL)
      OR EXISTS (SELECT 1 FROM orange_empire_support WHERE sender_id=@id AND knight_level>0 AND returned_at IS NULL)
      OR EXISTS (SELECT 1 FROM alliance_station_defenders WHERE user_id=@id AND knight_level>0)`).get({id:userId});
  }

  knightMissionBusy(userId) {
    return this.knightOnReinforcement(userId)||!!db.prepare(`SELECT 1 WHERE
      EXISTS (SELECT 1 FROM alien_missions WHERE user_id=@id AND returned_at IS NULL)
      OR EXISTS (SELECT 1 FROM mothership_attacks WHERE user_id=@id AND resolved_at IS NULL)
      OR EXISTS (SELECT 1 FROM player_missions WHERE attacker_id=@id AND returned_at IS NULL
        AND json_extract(army,'$.includeCyberKnight')=1)`).get({id:userId});
  }

  hasActiveCombatMission(userId) {
    return !!db.prepare(`SELECT 1 WHERE
      EXISTS (SELECT 1 FROM alien_missions WHERE user_id=@userId AND returned_at IS NULL)
      OR EXISTS (SELECT 1 FROM player_missions WHERE
        (attacker_id=@userId AND returned_at IS NULL) OR (defender_id=@userId AND resolved_at IS NULL))
      OR EXISTS (SELECT 1 FROM mothership_attacks WHERE user_id=@userId AND resolved_at IS NULL)
      OR EXISTS (SELECT 1 FROM saturday_invasion_attacks WHERE user_id=@userId AND resolved_at IS NULL)
      OR EXISTS (SELECT 1 FROM player_scout_missions WHERE user_id=@userId AND returned_at IS NULL)`).get({userId});
  }

  saveAllianceDescription(userId,description){
    if(typeof description!=="string"||description.trim().length>600)return {error:"Alliance profile message must be 600 characters or fewer."};
    const membership=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
    if(!membership||!canManageAlliance(membership.role))return {error:"Only the leader or co-leader can edit the alliance profile."};
    const alliance=db.prepare("SELECT id,name FROM alliances WHERE id=?").get(membership.alliance_id);
    if(alliance&&officialAllianceProfile(alliance).officialAdministration)return {error:"The official alliance profile is managed by the game."};
    const clean=description.trim();
    db.prepare("UPDATE alliances SET description=? WHERE id=?").run(clean,membership.alliance_id);
    return {description:clean};
  }
  allianceHasRoom(allianceId) {
    const count=db.prepare("SELECT COUNT(*) FROM alliance_members WHERE alliance_id=?").pluck().get(allianceId);
    return count<research.allianceCapacity(this.researchState(allianceId).bonuses);
  }

  allianceState(userId){
    this.settleAllianceReinforcements(userId);
    const membership=db.prepare("SELECT a.id,a.name,a.description,a.leader_id,m.role FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.user_id=?").get(userId);
    if(!membership){
      const invitations=db.prepare("SELECT a.id,a.name FROM alliance_invitations i JOIN alliances a ON a.id=i.alliance_id WHERE i.user_id=? ORDER BY a.name").all(userId);
      return {alliance:null,requests:[],invitations,...this.allianceDirectory(userId)};
    }
    const members=db.prepare("SELECT u.id,u.username,m.role,p.avatar_id AS avatarId,avatar.version AS avatarVersion FROM alliance_members m JOIN users u ON u.id=m.user_id LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_avatar_images avatar ON avatar.user_id=u.id WHERE m.alliance_id=? ORDER BY CASE WHEN m.role='Leader' THEN 0 WHEN m.role='Co-Leader' THEN 1 ELSE 2 END,u.username").all(membership.id);
    for(const row of members)Object.assign(row,staffFields(row.id));
    if(canManageAlliance(membership.role)){
      const activity=db.prepare(`SELECT a.user_id,a.last_seen_at,a.last_login_at FROM player_activity a
        JOIN alliance_members m ON m.user_id=a.user_id WHERE m.alliance_id=?`).all(membership.id);
      const records=new Map(activity.map(row=>[row.user_id,row]));
      const now=Date.now();
      for(const member of members){
        const record=records.get(member.id);
        member.activity={lastSeenAt:record?.last_seen_at??null,lastLoginAt:record?.last_login_at??null,
          online:record?now-record.last_seen_at<5*60000:null};
      }
    }
    const applications=applicationManagerRoles.includes(membership.role)
      ?db.prepare("SELECT u.id,u.username,a.applied_at FROM alliance_applications a JOIN users u ON u.id=a.user_id WHERE a.alliance_id=? ORDER BY a.applied_at").all(membership.id)
      :[];
    const requests=db.prepare("SELECT h.id,h.requester_id,h.building_name,h.building_level,h.requested_at,h.job_key,h.job_ends_at,u.username FROM alliance_help h JOIN users u ON u.id=h.requester_id WHERE h.alliance_id=? ORDER BY h.id DESC LIMIT 30").all(membership.id).filter(h=>{
      const job=this.allianceHelpJob(h.requester_id,h);
      return this.allianceRequestMatches(h,job);
    }).map(h=>({...h,helped:!!db.prepare("SELECT 1 FROM alliance_help_clicks WHERE request_id=? AND helper_id=?").get(h.id,userId),helperCount:db.prepare("SELECT COUNT(*) AS n FROM alliance_help_clicks WHERE request_id=?").get(h.id).n}));
    const helpHistory=db.prepare("SELECT h.id,h.building_name,h.building_level,h.reduction_ms,h.helped_at,requester.username AS requester,helper.username AS helper FROM alliance_help_history h JOIN users requester ON requester.id=h.requester_id JOIN users helper ON helper.id=h.helper_id WHERE h.alliance_id=? ORDER BY h.helped_at DESC,h.id DESC LIMIT 50").all(membership.id);
    const helpStats=db.prepare("SELECT COUNT(*) AS totalHelps,COALESCE(SUM(reduction_ms),0) AS totalTimeSavedMs FROM alliance_help_history WHERE alliance_id=?").get(membership.id);
    const reinforcements=db.prepare("SELECT r.id,r.sender_id,r.recipient_id,r.units,r.launched_at,r.arrives_at,r.recall_at,r.returned_at,s.username AS sender,t.username AS recipient FROM alliance_reinforcements r JOIN users s ON s.id=r.sender_id JOIN users t ON t.id=r.recipient_id WHERE r.alliance_id=? AND r.returned_at IS NULL AND (r.delivered_at IS NULL OR r.stationed=1) AND (r.sender_id=? OR r.recipient_id=?) ORDER BY r.id DESC LIMIT 100").all(membership.id,userId,userId).map(r=>({...r,units:JSON.parse(r.units)}));
    const bank=db.prepare("SELECT green_balance,red_balance FROM alliance_crystal_bank WHERE alliance_id=?").get(membership.id)||{green_balance:0,red_balance:0};
    const crystals={green:Number(db.prepare("SELECT balance FROM player_green_crystals WHERE user_id=?").get(userId)?.balance||0),red:Number(db.prepare("SELECT balance FROM player_red_crystals WHERE user_id=?").get(userId)?.balance||0)};
    const economy=this.allianceEconomy(userId,membership.id);
    return {alliance:{...officialAllianceProfile(membership),capacity:research.allianceCapacity(economy.bonuses)},allianceMine:this.getAllianceMine(userId),members,applications,pendingAllianceApplications:applications.length,requests,helpHistory,helpStats,reinforcements,crystals,crystalBank:{green:Number(bank.green_balance||0),red:Number(bank.red_balance||0)},crystalDonations:this.allianceCrystalDonations(userId),universalForgePoints:Number(JSON.parse(db.prepare("SELECT crafting_points FROM user_equipment WHERE user_id=?").pluck().get(userId)||"{}").Universal||0),economy,...this.allianceDirectory(userId)};
  }
  createAlliance(userId,name){
    if(typeof name!=="string"||name.trim().length<3||name.trim().length>32)return {error:"Alliance name must be 3–32 characters."};
    return db.transaction(()=>{
      if(db.prepare("SELECT 1 FROM alliance_members WHERE user_id=?").get(userId))return {error:"Leave your current alliance first."};
      if(db.prepare("SELECT 1 FROM alliances WHERE name=? COLLATE NOCASE").get(name.trim()))return {error:"Alliance name already exists."};
      const id=db.prepare("INSERT INTO alliances(name,leader_id) VALUES (?,?)").run(name.trim(),userId).lastInsertRowid;
      db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,'Leader')").run(userId,id);
      db.prepare("DELETE FROM alliance_applications WHERE user_id=?").run(userId);
      db.prepare("DELETE FROM alliance_invitations WHERE user_id=?").run(userId);
      return this.allianceState(userId);
    })();
  }
  joinAlliance(userId,name){
    if(typeof name!=="string"||!name.trim())return {error:"Choose an alliance."};
    return db.transaction(()=>{
      if(db.prepare("SELECT 1 FROM alliance_members WHERE user_id=?").get(userId))return {error:"Already in an alliance."};
      const a=db.prepare("SELECT id FROM alliances WHERE name=? COLLATE NOCASE").get(name.trim());
      if(!a)return {error:"Alliance not found."};
      if(!this.allianceHasRoom(a.id))return {error:"This alliance is at capacity."};
      const memberCount=db.prepare("SELECT COUNT(*) AS n FROM alliance_members WHERE alliance_id=?").get(a.id).n;
      if(memberCount===0){
        db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,'Leader')").run(userId,a.id);
        db.prepare("UPDATE alliances SET leader_id=? WHERE id=?").run(userId,a.id);
        db.prepare("DELETE FROM alliance_applications WHERE user_id=?").run(userId);
        db.prepare("DELETE FROM alliance_invitations WHERE user_id=?").run(userId);
        return {joined:true,message:"The alliance had no members. You joined as its new leader."};
      }
      db.prepare("INSERT OR IGNORE INTO alliance_applications(user_id,alliance_id,applied_at) VALUES (?,?,?)").run(userId,a.id,Date.now());
      return {applied:true,message:"Application sent. Wait for alliance leadership to accept."};
    }).immediate();
  }
  allianceApplication(userId,applicantId,accept){
    return db.transaction(()=>{
      const officer=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      if(!officer||!applicationManagerRoles.includes(officer.role))return {error:"You cannot process applications."};
      const application=db.prepare("SELECT 1 FROM alliance_applications WHERE user_id=? AND alliance_id=?").get(applicantId,officer.alliance_id);
      if(!application)return {error:"Application not found."};
      if(accept){
        if(db.prepare("SELECT 1 FROM alliance_members WHERE user_id=?").get(applicantId))return {error:"Applicant is already in an alliance."};
        if(!this.allianceHasRoom(officer.alliance_id))return {error:"This alliance is at capacity."};
        this.syncGame(applicantId);
        db.prepare("INSERT INTO alliance_members(user_id,alliance_id,role) VALUES (?,?,'Member')").run(applicantId,officer.alliance_id);
        db.prepare("DELETE FROM alliance_applications WHERE user_id=?").run(applicantId);
        db.prepare("DELETE FROM alliance_invitations WHERE user_id=?").run(applicantId);
      }else db.prepare("DELETE FROM alliance_applications WHERE user_id=? AND alliance_id=?").run(applicantId,officer.alliance_id);
      return this.allianceState(userId);
    }).immediate();
  }
  allianceRole(userId,targetId,role){
    if(!assignableAllianceRoles.includes(role))return {error:"Invalid alliance role."};
    return db.transaction(()=>{
      const officer=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      const target=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(targetId);
      if(!officer||!target||officer.alliance_id!==target.alliance_id||!canAssignAllianceRole(officer.role,target.role,role))return {error:"You do not have permission to assign this alliance role."};
      if(role!=="Member"&&db.prepare("SELECT 1 FROM alliance_members WHERE alliance_id=? AND role=? AND user_id<>?").get(officer.alliance_id,role,targetId))return {error:"This role is already assigned."};
      db.prepare("UPDATE alliance_members SET role=? WHERE user_id=?").run(role,targetId);
      return this.allianceState(userId);
    }).immediate();
  }
  allianceLeave(userId,targetId){
    return db.transaction(()=>{
      const actor=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      const target=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(targetId);
      if(!actor||!target||actor.alliance_id!==target.alliance_id)return {error:"Player is not in your alliance."};
      if(userId!==targetId&&!canManageAlliance(actor.role))return {error:"Insufficient permission to remove member."};
      if(target.role==="Leader"&&userId!==targetId)return {error:"The alliance leader cannot be removed by another member."};
      if(target.role==="Leader"){
        const successor=db.prepare(`SELECT user_id FROM alliance_members WHERE alliance_id=? AND user_id<>?
          ORDER BY CASE role WHEN 'Co-Leader' THEN 0 WHEN 'General' THEN 1 WHEN 'Strategist' THEN 2 WHEN 'Treasurer' THEN 3 WHEN 'Diplomat' THEN 4 ELSE 5 END,user_id LIMIT 1`)
          .get(actor.alliance_id,targetId);
        if(successor){
          db.prepare("UPDATE alliance_members SET role='Leader' WHERE user_id=?").run(successor.user_id);
          db.prepare("UPDATE alliances SET leader_id=? WHERE id=?").run(successor.user_id,actor.alliance_id);
        }
      }
      if(target.role==="Co-Leader"&&actor.role!=="Leader"&&userId!==targetId)return {error:"Only leader can remove co-leader."};
      for (const march of this.getAllianceMineMarches(targetId)) this.withdrawAllianceMine(targetId,march.mineId);
      this.syncGame(targetId);
      const leavingAt=Date.now();
      const recalls=db.prepare(`SELECT id,sender_id,units FROM alliance_reinforcements
        WHERE alliance_id=? AND (sender_id=? OR recipient_id=?) AND returned_at IS NULL AND recall_at IS NULL
          AND (delivered_at IS NULL OR stationed=1)`).all(actor.alliance_id,targetId,targetId);
      for(const row of recalls){
        const duration=armyTravelDuration(60000,JSON.parse(row.units),this.protocolBonus(row.sender_id,"Rapid Deployment"));
        db.prepare("UPDATE alliance_reinforcements SET recall_at=?,recall_started_at=? WHERE id=?").run(leavingAt+duration,leavingAt,row.id);
      }
      for (const row of db.prepare("SELECT id,station_id FROM alliance_station_defenders WHERE alliance_id=? AND user_id=?").all(actor.alliance_id,targetId)) {
        const result = this.recallStationDefense(targetId,row.station_id,row.id);
        if (!result.success) throw new Error("Station reinforcement could not return before leaving");
      }
      db.prepare("DELETE FROM alliance_members WHERE user_id=?").run(targetId);
      const disbanded=disbandEmptyAlliance(actor.alliance_id,this);
      return {success:true,disbanded};
    })();
  }
  allianceTransfer(userId,targetId){
    return db.transaction(()=>{
      const actor=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      const target=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(targetId);
      if(!actor||actor.role!=="Leader"||!target||target.alliance_id!==actor.alliance_id||targetId===userId)return {error:"Leadership transfer not allowed."};
      db.prepare("UPDATE alliance_members SET role='Member' WHERE user_id=?").run(userId);
      db.prepare("UPDATE alliance_members SET role='Leader' WHERE user_id=?").run(targetId);
      db.prepare("UPDATE alliances SET leader_id=? WHERE id=?").run(targetId,actor.alliance_id);
      return this.allianceState(userId);
    })();
  }
  requestAllianceHelp(userId,kind="all"){
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance first."};
      const now=Date.now(),current=this.syncGame(userId,now);
      const jobs=[];
      if(kind!=="upgrade"&&current?.buildingJob?.endsAt>now){
        const job=current.buildingJob;
        jobs.push({job,name:job.name,key:this.allianceJobKey(job)});
      }
      if(kind!=="building"){
        for(const job of current?.upgradeJobs||[]){
          if(job?.endsAt>now)jobs.push({job,name:"Upgrade: "+job.unit+" "+job.stat,key:this.allianceUpgradeKey(job)});
        }
      }
      if(!jobs.length)return {error:"No active construction or unit upgrade to request help for."};
      const existing=db.prepare("SELECT id FROM alliance_help WHERE requester_id=? AND building_name=? AND building_level=? AND (job_key=? OR (job_key IS NULL AND job_ends_at=?))");
      const insert=db.prepare("INSERT INTO alliance_help(requester_id,alliance_id,building_name,building_level,requested_at,job_ends_at,job_key) VALUES (?,?,?,?,?,?,?)");
      const requestIds=[];
      for(const {job,name,key} of jobs){
        if(!existing.get(userId,name,job.level,key,job.endsAt)){
          requestIds.push(Number(insert.run(userId,member.alliance_id,name,job.level,now,job.endsAt,key).lastInsertRowid));
        }
      }
      return requestIds.length?{requestId:requestIds[0],requestIds}:{error:"Help already requested for eligible jobs."};
    }).immediate();
  }
  helpAlliance(userId,requestId){
    if(!Number.isSafeInteger(requestId)||requestId<1)return {error:"Invalid help request."};
    return db.transaction(()=>{
      const h=db.prepare("SELECT * FROM alliance_help WHERE id=?").get(requestId);
      const m=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!h||!m||m.alliance_id!==h.alliance_id)return {error:"Help request unavailable."};
      if(h.requester_id===userId)return {error:"Cannot help your own construction."};
      if(db.prepare("SELECT 1 FROM alliance_help_clicks WHERE request_id=? AND helper_id=?").get(requestId,userId))return {error:"Already helped this construction."};
      const job=this.allianceHelpJob(h.requester_id,h);
      if(!this.allianceRequestMatches(h,job))return {error:"Help request already finished."};
      const now = Date.now();
      const remaining = job.endsAt - now;
      if (remaining <= 0) return {error:"Construction already finished."};
      const reduction = Math.min(remaining, Math.max(60000, Math.ceil(remaining * .01)));
      job.endsAt -= reduction;
      if(String(h.job_key||"").startsWith("upgrade:")){
        const current=this.syncGame(h.requester_id);
        const jobs=current.upgradeJobs;
        const index=jobs.findIndex(j=>j?.unit===job.unit&&j?.stat===job.stat&&j?.level===job.level&&j?.endsAt!=null);
        if(index<0)return {error:"Upgrade no longer active."};
        jobs[index]={...jobs[index],endsAt:job.endsAt};
        db.prepare("UPDATE game_runtime SET upgrade_jobs=? WHERE user_id=?").run(JSON.stringify(jobs),h.requester_id);
      }else db.prepare("UPDATE game_runtime SET building_job=? WHERE user_id=?").run(JSON.stringify(job),h.requester_id);
      db.prepare("INSERT INTO alliance_help_clicks(request_id,helper_id) VALUES (?,?)").run(requestId,userId);
      db.prepare("INSERT INTO alliance_help_history(alliance_id,requester_id,helper_id,building_name,building_level,reduction_ms,helped_at) VALUES (?,?,?,?,?,?,?)").run(h.alliance_id,h.requester_id,userId,h.building_name,h.building_level,reduction,now);
      this.creditTokens(userId,1);
      return {reductionMs:reduction,tokens:this.getTokens(userId).balance};
    })();
  }

  hospitalQueueRemaining(userId,now){
    const end=db.prepare("SELECT MAX(heals_at) AS end FROM hospital_entries WHERE user_id=? AND status='healing'").get(userId).end;
    return Math.max(0,(end??now)-now);
  }

  getInventory(userId,includeActivation=false) {
    db.prepare("INSERT OR IGNORE INTO inventory_reserves(user_id,resources,army,items) VALUES (?,?,?,?)").run(userId,JSON.stringify({Gold:10000,Iron:10000,Water:10000,Solar:10000}),"{}","{}");
    const row=db.prepare("SELECT resources,army,items FROM inventory_reserves WHERE user_id=?").get(userId);
    const now=Date.now(),recovery=fortress.catchup(db,userId,now);
    const inventory={resources:JSON.parse(row.resources),army:JSON.parse(row.army),items:JSON.parse(row.items||"{}"),
      fortressItems:recovery.inventory,boosters:{universalForge:this.getUserEquipment(userId)?.craftingPoints?.Universal||0}};
    if(includeActivation){
      const remaining=this.hospitalQueueRemaining(userId,now);
      const knight=db.prepare("SELECT knight_level FROM alien_rewards WHERE user_id=?").get(userId)?.knight_level||1;
      const labyrinth=db.prepare("SELECT combat_room,bonus_battles FROM labyrinth_players WHERE user_id=?").get(userId);
      inventory.activationLimits={fortress_attempt:recovery.eligible,hospital_1h:Math.ceil(remaining/hour),
        hospital_10h:Math.ceil(remaining/(10*hour)),labyrinth_attempt:knight>=7&&(labyrinth?.combat_room||1)<=300?10000:0};
      inventory.extraAttempts={labyrinth:labyrinth?.bonus_battles||0,fortress:recovery.available};
    }
    return inventory;
  }

  withdrawInventory(userId,kind,name,amount) {
    if(!["resources","army"].includes(kind)||!Number.isSafeInteger(amount)||amount<=0) return {error:"Invalid withdrawal."};
    if(kind==="resources"&&!["Gold","Iron","Water","Solar"].includes(name)) return {error:"Invalid resource."};
    if(kind==="army"&&!unitPrice(name)) return {error:"Invalid unit."};
    return db.transaction(()=>{
      const reserve=this.getInventory(userId),progress=this.syncGame(userId);
      if(!progress) return {error:"Player not found."};
      if((reserve[kind][name]||0)<amount) return {error:"Insufficient inventory reserve."};
      reserve[kind][name]-=amount;
      if(kind==="resources"){
        progress.resources[name]=(progress.resources[name]||0)+amount;
        db.prepare("UPDATE game_progress SET resources=? WHERE user_id=?").run(JSON.stringify(progress.resources),userId);
      } else {
        progress.army[name]=(progress.army[name]||0)+amount;
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(progress.army),userId);
      }
      db.prepare("UPDATE inventory_reserves SET resources=?,army=? WHERE user_id=?").run(JSON.stringify(reserve.resources),JSON.stringify(reserve.army),userId);
      return {inventory:reserve,resources:progress.resources,army:progress.army};
    })();
  }

  addInventoryReward(userId,kind,name,amount) {
    const reserve=this.getInventory(userId);
    reserve[kind][name]=(reserve[kind][name]||0)+amount;
    db.prepare("UPDATE inventory_reserves SET resources=?,army=? WHERE user_id=?").run(JSON.stringify(reserve.resources),JSON.stringify(reserve.army),userId);
  }

  getAlienArmy(level) {
    return this.getAlienDefense(level)?.army ?? null;
  }

  getAlienDefense(level) {
    if (!Number.isInteger(level) || !alienBaseCombat.levels[level]) return null;
    const select=db.prepare("SELECT snapshot FROM alien_base_defenses WHERE level=?");
    let row=select.get(level);
    if (!row) {
      db.prepare("INSERT OR IGNORE INTO alien_base_defenses(level,snapshot) VALUES (?,?)")
        .run(level,JSON.stringify(alienBaseCombat.generateDefense(level)));
      row=select.get(level);
    }
    return JSON.parse(row.snapshot);
  }

  alienDefenseDetails(level,knight,attackerGear={}) {
    const {military,unitUpgrades,protocolTiers}=alienBaseCombat.levels[level];
    const gear=equipmentCombatBonuses(knight?.equipped);
    const catalog=new Map(this.talentCatalog().map(({name,values})=>[name,values]));
    const effectiveProtocols=knight ? combatProtocolBonuses(name=>
      equippedProtocolValue(catalog.get(name)?.[(protocolTiers[name]||0)-1]||0,name,gear,attackerGear)
    ) : {};
    if(knight){
      const {maxDodgePercent,maxRevivePercent}=require("../shared/combatEngine");
      effectiveProtocols.dodge=Math.min(maxDodgePercent,effectiveProtocols.dodge);
      effectiveProtocols.revive=Math.min(maxRevivePercent,effectiveProtocols.revive);
    }
    return {gear,unitUpgrades,snapshot:{unitNames:alienBaseCombat.unitNames,military,protocolTiers,effectiveProtocols,knight}};
  }

  fightAlienBase(userId,level,army,formation,equipped,{allHealth=0,...military}={}) {
    return this.fightAlienBaseFor(level,army,formation,equipped,this.knightLevelForReport(userId),
      (own,opponent)=>this.protocolCombatBonuses(userId,own,opponent),{allHealth,...military});
  }

  fightAlienBaseFor(level,army,formation,equipped,knightLevel,protocolsFor,{allHealth=0,profileVersion=combatProfileVersion,...military}={}) {
    const defense=this.getAlienDefense(level);
    const gear=equipmentCombatBonuses(equipped);
    const alien=this.alienDefenseDetails(level,defense.knight,gear);
    const protocols=protocolsFor(gear,alien.gear);
    const defenderProtocols=alien.snapshot.effectiveProtocols;
    const {fight}=require("../shared/combatEngine");
    const result=fight(army,defense.army,formation,{
      ...military,...protocols,protocolTrace:protocols,allHealth:protocols.allHealth+allHealth,
      unitEffects:gear.unitEffects,enemyDebuffs:gear.enemyDebuffs,
    },{
      combatProfileVersion:profileVersion,trace:true,trackCasualties:true,alienBaseDefense:true,defenderFormation:alienBaseCombat.defenseFormation(defense.army),
      defenderBonuses:{
        ...defenderProtocols,protocolTrace:defenderProtocols,unitUpgrades:alien.unitUpgrades,
        unitEffects:alien.gear.unitEffects,enemyDebuffs:alien.gear.enemyDebuffs,
      },
    });
    const {knight,...alienDefense}=alien.snapshot;
    return {...result,alienDefense,knights:{attacker:{kind:"cyber",level:knightLevel,equipped},defender:knight}};
  }

  getLegacyAlienArmy(level) {
    // Orange Empire and the Saturday invasion retain their original balance.
    if (!Number.isInteger(level) || level < 1 || level > 20) return null;
    // Fixed garrisons adapted from the level 1–20 bandit-camp progression.
    // Columns: light infantry, heavy infantry, ranged, elite infantry,
    // mobile cavalry equivalents, artillery, elite guard.
    const garrisons = [[50,0,0,0,0,0,0],[75,0,0,0,0,0,0],[125,0,75,0,0,0,0],[350,175,150,0,0,0,0],[450,225,500,0,0,0,0],[550,275,800,275,0,0,0],[650,325,1200,325,25,0,0],[750,375,1700,375,75,25,0],[850,425,2300,425,200,85,0],[950,475,2900,475,325,145,0],[1050,525,3500,525,550,180,0],[1150,575,6300,575,850,240,0],[1250,625,7500,625,1250,290,0],[1350,675,8700,675,1700,405,0],[1450,725,9900,725,2250,545,200],[1550,775,10950,775,2800,615,400],[1650,825,11850,825,3350,690,550],[1750,875,12750,875,4050,765,700],[1850,925,13650,925,4700,840,850],[2200,1100,15300,1100,6500,920,1100]];
    const names = ["Alien Infantry","Xeno Warrior","Spore Archer","Plasma Stalker","War Drone","Siege Behemoth","Praetorian Guard"];
    const army = {};
    garrisons[level - 1].forEach((count, index) => { if (count > 0) army[names[index]] = count; });
    if (level === 20) army["Alien Overlord"] = 1;
    return army;
  }

  settleScoutMissions(userId, now, army) {
    const due = db.prepare("SELECT * FROM scout_missions WHERE user_id=? AND returned_at IS NULL AND arrives_at<=?").all(userId, now);
    for (const mission of due) {
      if (!mission.report) {
        db.prepare("UPDATE scout_missions SET report=? WHERE id=?").run(JSON.stringify({army:this.getAlienArmy(mission.level),unitNames:alienBaseCombat.unitNames}), mission.id);
        db.prepare(`INSERT INTO alien_recon(user_id,level,scouted_at) VALUES (?,?,?)
          ON CONFLICT(user_id,level) DO UPDATE SET scouted_at=MAX(scouted_at,excluded.scouted_at)`).run(userId, mission.level, mission.arrives_at);
      }
      if (now >= mission.returns_at) {
        army["Rover Scout"] = (Number(army["Rover Scout"]) || 0) + mission.quantity;
        db.prepare("UPDATE scout_missions SET returned_at=? WHERE id=?").run(now, mission.id);
      }
    }
  }

  launchPlayerScout(userId, targetCoords, quantity) {
    if(!targetCoords||typeof targetCoords.username!=="string")return {error:"Choose a player base."};
    const target=db.prepare("SELECT u.id,u.username,b.x,b.y FROM users u JOIN base_positions b ON b.user_id=u.id WHERE u.username=? AND b.x=? AND b.y=?").get(this.findPublicPlayer(targetCoords.username)?.username??targetCoords.username,targetCoords.x,targetCoords.y);
    if(!target||target.id===userId)return {error:"Invalid scouting target."};
    if(staffCombatBlocked(userId,target.id))return {error:staffCombatMessage};
    if(this.levelGapBlocked(this.pvpPlayerLevel(userId),this.pvpPlayerLevel(target.id),target.id))return {error:"Espionage requires a level difference of less than 6."};
    if(this.beginnerProtectionUntil(target.id))return {error:"This player has seven-day beginner protection."};
    if(db.prepare("SELECT 1 FROM alliance_market_buffs WHERE user_id=? AND kind='protection' AND expires_at>?").get(target.id,Date.now()))return {error:"Target is protected by a Plasma Shield."};
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>50000)return {error:"Select between 1 and 50,000 Rover Scouts."};
    return db.transaction(()=>{
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      if(Number(current.army["Rover Scout"]||0)<quantity)return {error:"Not enough Rover Scouts available."};
      current.army["Rover Scout"]-=quantity;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      const now=Date.now(),travelMs=this.vipTravel(userId,60000,now);
      const origin={username:current.castle.username,x:current.castle.x,y:current.castle.y};
      const destination={username:target.username,x:target.x,y:target.y};
      const result=db.prepare("INSERT INTO player_scout_missions(user_id,target_user_id,quantity,origin,target,launched_at,arrives_at,returns_at) VALUES(?,?,?,?,?,?,?,?)").run(userId,target.id,quantity,JSON.stringify(origin),JSON.stringify(destination),now,now+travelMs,now+travelMs*2);
      return {missionId:Number(result.lastInsertRowid),launchedAt:now,arrivesAt:now+travelMs,returnsAt:now+travelMs*2,origin,target:destination,quantity};
    })();
  }

  settlePlayerScoutMissions(userId,now,army) {
    const due=db.prepare("SELECT * FROM player_scout_missions WHERE user_id=? AND returned_at IS NULL AND arrives_at<=? ORDER BY arrives_at,id").all(userId,now);
    for(const mission of due){
      if(!mission.report&&staffCombatBlocked(userId,mission.target_user_id)){
        mission.report=JSON.stringify({cancelled:true,scoutedAt:mission.arrives_at,survivors:mission.quantity,error:staffCombatMessage});
        db.prepare("UPDATE player_scout_missions SET report=? WHERE id=?").run(mission.report,mission.id);
        db.prepare("INSERT INTO player_notifications(recipient_id,kind,created_at) VALUES (?,'espionage_report',?)").run(userId,mission.arrives_at);
      }
      if(!mission.report){
        // Bring the target's economy current at arrival. Defer their own
        // scout reports to the timeline to avoid re-entering reciprocal missions.
        const target=this.syncGame(mission.target_user_id,mission.arrives_at,{settlePlayerScouts:false});
        const targetArmy=target?.army||{};
        const defenders=Math.max(0,Number(targetArmy["Rover Scout"]||0));
        const casualties=Math.min(mission.quantity,defenders);
        const survivors=mission.quantity-casualties;
        const report={success:survivors>0&&!!target,scoutedAt:mission.arrives_at,
          abandoned:this.isAbandonedBase(mission.target_user_id,mission.arrives_at),
          sent:mission.quantity,attackerLost:casualties,defenderLost:casualties,survivors};
        if(casualties>0&&target){
          targetArmy["Rover Scout"]=defenders-casualties;
          db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(targetArmy),mission.target_user_id);
        }
        if(report.success){
          report.resources=unprotectedResources(target.resources,this.vipExpiry(mission.target_user_id,mission.arrives_at)?20000:10000);
          report.resourcesUnprotected=true;
          report.army=targetArmy;
          report.structures=target.structures;
        }else if(!target)report.error="Target unavailable";
        db.prepare("UPDATE player_scout_missions SET report=? WHERE id=?").run(JSON.stringify(report),mission.id);
        db.prepare("INSERT INTO player_notifications(recipient_id,kind,created_at) VALUES (?,'espionage_report',?)")
          .run(userId,mission.arrives_at);
        if(target)this.sideQuests.record(userId,"spy",null,1,mission.arrives_at);
      }
      if(now>=mission.returns_at){
        const result=JSON.parse(mission.report||db.prepare("SELECT report FROM player_scout_missions WHERE id=?").get(mission.id)?.report||"{}");
        army["Rover Scout"]=(Number(army["Rover Scout"])||0)+Math.max(0,Number(result.survivors??mission.quantity));
        db.prepare("UPDATE player_scout_missions SET returned_at=? WHERE id=?").run(now,mission.id);
      }
    }
  }

  getPlayerScoutMissions(userId,limit=30) {
    return db.prepare("SELECT * FROM player_scout_missions WHERE user_id=? ORDER BY id DESC LIMIT ?").all(userId,limit)
      .map(({origin,target,report,...mission})=>{
        const parsed=report?readSpyReport(report):null;
        if(parsed){
          delete parsed.lastSeenAt;
          Object.assign(parsed,this.vipActivity(userId,mission.target_user_id));
        }
        return {...mission,origin:JSON.parse(origin),target:JSON.parse(target),report:parsed};
      });
  }

  getFormations(userId) {
    const row=db.prepare("SELECT presets,defense_slot,names FROM player_formations WHERE user_id=?").get(userId);
    const stored = row ? JSON.parse(row.presets) : {};
    const storedNames = row?.names ? JSON.parse(row.names) : {};
    const hasSplitPresets = !!stored.attack || !!stored.defense;
    const legacyPresets = hasSplitPresets ? {} : stored;
    const legacyNames = storedNames.attack || storedNames.defense ? {} : storedNames;
    const normalizeSlots = source => Object.fromEntries(Object.entries(source || {})
      .map(([slot, formation]) => [slot, normalizeFormation(formation)]));
    const presets = normalizeSlots(hasSplitPresets ? stored.attack : legacyPresets);
    const defensePresets = normalizeSlots(stored.defense || {});
    const attackNames = hasSplitPresets ? (storedNames.attack || {}) : legacyNames;
    const defenseNames = hasSplitPresets ? (storedNames.defense || {}) : {};
    const defenseSlot = row?.defense_slot || 0;
    const attackPresets = {...presets};
    for(const slot of Object.keys(builtInAttackNames)){
      attackPresets[slot] ??= normalizeFormation(defaultFormation());
    }
    const defenseLayout = stored.defenseLayout || null;
    const attackQuantities = stored.attackQuantities || {};
    const attackPreferences = stored.attackPreferences || {};
    return {presets,names:attackNames,attackPresets,attackNames,attackQuantities,attackPreferences,defensePresets,defenseNames,defenseSlot,defenseLayout};
  }

  saveFormation(userId, slot, rows, defenseSlot, name, mode="attack", quantities, defenseLayout, attackPreference) {
    const validLayout=layout=>layout&&typeof layout==="object"&&!Array.isArray(layout)
      &&Object.keys(layout).every(key=>key==="columns"||formationUnits.includes(key))
      &&formationUnits.every(unit=>Number.isInteger(layout[unit])&&layout[unit]>=1&&layout[unit]<=4);
    return db.transaction(()=>{
      const settings=this.getFormations(userId);
      if(rows!==undefined){
        if(!["attack","defense"].includes(mode)) return {error:"Choose attack or defense formation."};
        const slots=mode==="attack"?attackFormationSlots:customFormationSlots;
        if(!slots.includes(slot)||!validLayout(rows)){
          return {error:"Choose a formation slot and a valid row for every unit."};
        }
        if(typeof name!=="string"||(!name.trim()&&!(mode==="attack"&&builtInAttackNames[slot]))||name.trim().length>32) return {error:"Enter a formation name up to 32 characters."};
        const presets = mode === "defense" ? settings.defensePresets : settings.attackPresets;
        const names = mode === "defense" ? settings.defenseNames : settings.attackNames;
        presets[slot]=normalizeFormation(rows);
        if(mode==="attack")settings.presets[slot]=presets[slot];
        if(name.trim())names[slot]=name.trim();
        else delete names[slot];
      }
      if(quantities!==undefined){
        if(mode!=="attack"||!attackFormationSlots.includes(slot)||!Object.hasOwn(settings.attackPresets,slot)
          ||!quantities||typeof quantities!=="object"||Array.isArray(quantities)
          ||Object.entries(quantities).some(([unit,count])=>!formationUnits.includes(unit)||!Number.isSafeInteger(count)||count<0)
          ||armyPopulation(quantities)>marchLimit){
          return {error:"Choose a saved attack formation and quantities within the march population limit."};
        }
        settings.attackQuantities[slot]=quantities;
      }
      if(defenseSlot!==undefined){
        if(defenseSlot!==0&&(!customFormationSlots.includes(defenseSlot)||!settings.defensePresets[defenseSlot])){
          return {error:"Choose the default defense or a saved defense formation."};
        }
        settings.defenseSlot=defenseSlot;
        settings.defenseLayout=null;
      }
      if(defenseLayout!==undefined){
        if(!validLayout(defenseLayout))return {error:"Choose a valid defense layout for every unit."};
        settings.defenseLayout=normalizeFormation(defenseLayout);
      }
      if(attackPreference!==undefined){
        const {campaign,slot:selectedSlot}=attackPreference||{};
        if(!Object.hasOwn(attackFormationTypes,campaign)||(selectedSlot!=="default"&&
          (!attackFormationSlots.includes(selectedSlot)||!Object.hasOwn(settings.attackPresets,selectedSlot)))){
          return {error:"Choose a saved attack formation."};
        }
        settings.attackPreferences[campaign]=selectedSlot;
      }
      const storedPresets={attack:settings.presets,defense:settings.defensePresets,
        attackQuantities:settings.attackQuantities,attackPreferences:settings.attackPreferences,defenseLayout:settings.defenseLayout};
      const storedNames={attack:settings.attackNames,defense:settings.defenseNames};
      db.prepare(`INSERT INTO player_formations(user_id,presets,defense_slot,names) VALUES (?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET presets=excluded.presets,defense_slot=excluded.defense_slot,names=excluded.names`)
        .run(userId,JSON.stringify(storedPresets),settings.defenseSlot,JSON.stringify(storedNames));
      return settings;
    }).immediate();
  }

    launchPlayerAttack(userId, selectedArmy, formation, targetCoords, includeCyberKnight=false, confirmProtectionLoss=false) {
    this.advanceCampaignTimeline();
    if (!targetCoords || typeof targetCoords.username !== "string") return {error:"Choose a player base on the map."};
    const target = db.prepare(`SELECT u.id,u.username,b.x,b.y,m.alliance_id
      FROM users u JOIN base_positions b ON b.user_id=u.id
      LEFT JOIN alliance_members m ON m.user_id=u.id
      WHERE u.username=? AND b.x=? AND b.y=?`).get(this.findPublicPlayer(targetCoords.username)?.username??targetCoords.username,targetCoords.x,targetCoords.y);
    if (!target) return {error:"Player base not found at those coordinates."};
    if(staffCombatBlocked(userId,target.id))return {error:staffCombatMessage};
    if (target.id === userId) return {error:"You cannot attack your own base."};
    const attackerLevel=this.pvpPlayerLevel(userId),defenderLevel=this.pvpPlayerLevel(target.id);
    if(this.levelGapBlocked(attackerLevel,defenderLevel,target.id))return {error:"PvP attacks require a level difference of less than 6 (your level: "+attackerLevel+", target: "+defenderLevel+")."};
    if(this.beginnerProtectionUntil(target.id))return {error:"This player has seven-day beginner protection."};
    const attackerAlliance=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId)?.alliance_id;
    if(attackerAlliance&&target.alliance_id&&Number(attackerAlliance)===Number(target.alliance_id))return {error:"You cannot attack a member of your alliance."};
    if(db.prepare("SELECT 1 FROM alliance_market_buffs WHERE user_id=? AND kind='protection' AND expires_at>?").get(target.id,Date.now()))
      return {error:"This player is protected by an active 24-hour Plasma Shield."};
    return db.transaction(()=>{
      const current=this.syncGame(userId);
      if (!current) return {error:"Player not found."};
      if(includeCyberKnight&&this.knightMissionBusy(userId))return {error:"Cyber Knight is already on a mission."};
      const protectionUntil=this.beginnerProtectionUntil(userId);
      if(protectionUntil&&!confirmProtectionLoss)return {error:"Attacking a player permanently ends your seven-day beginner protection. Confirm to continue.",requiresProtectionConfirmation:true,protectionUntil};
      if (!selectedArmy||typeof selectedArmy!=="object"||Array.isArray(selectedArmy)) return {error:"Choose an army."};
      const {playerTypes}=require("../shared/combatEngine");
      let total=0;
      for(const [unit,count] of Object.entries(selectedArmy)){
        if(!Object.hasOwn(playerTypes,unit)||!Number.isSafeInteger(count)||count<0||count>Number(current.army[unit]||0)) return {error:"Invalid troop selection."};
        total+=count;
      }
      if(!total) return {error:"Select at least one unit."};
      if(armyPopulation(selectedArmy)>marchLimit) return {error:"An attack can contain at most 50,000 population."};
      const selected=Object.fromEntries(Object.entries(selectedArmy).filter(([,count])=>count>0));
      const rows=defaultFormation();
      const battleFormation=formation||Object.entries(selected).map(([unit,count])=>({unit,count,row:rows[unit]}));
      if(!Array.isArray(battleFormation)||battleFormation.length>100) return {error:"Invalid formation."};
      const tally={};
      for(const group of battleFormation){
        if(!group||!playerTypes[group.unit]||!Number.isSafeInteger(group.count)||group.count<=0||!Number.isInteger(group.row)||group.row<1||group.row>4) return {error:"Invalid formation."};
        tally[group.unit]=(tally[group.unit]||0)+group.count;
      }
      if(Object.keys({...selected,...tally}).some(unit=>(selected[unit]||0)!==(tally[unit]||0))) return {error:"Formation does not match selected troops."};
      if(protectionUntil)db.prepare("INSERT OR IGNORE INTO beginner_protection_forfeits(user_id,forfeited_at) VALUES (?,?)").run(userId,Date.now());
      for(const [unit,count] of Object.entries(selected)) current.army[unit]-=count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      const now=Date.now();
      // PvP travel: 30 seconds per map square (diagonal movement counts as one square).
      const distance=Math.max(Math.abs(Number(current.castle.x)-Number(target.x)),Math.abs(Number(current.castle.y)-Number(target.y)));
      const travelMs=this.vipTravel(userId,Math.max(30000,distance*30000),now);
      const origin={username:this.findUserById(userId)?.username||current.castle.username,x:current.castle.x,y:current.castle.y};
      const destination={username:target.username,x:target.x,y:target.y};
      const armyData={combatProfileVersion,units:selected,formation:battleFormation,origin,target:destination,includeCyberKnight:includeCyberKnight===true,cyberKnightLevel:includeCyberKnight?Number(db.prepare("SELECT knight_level FROM alien_rewards WHERE user_id=?").get(userId)?.knight_level||1):null};
      const mission=db.prepare("INSERT INTO player_missions(attacker_id,defender_id,army,launched_at,arrives_at) VALUES (?,?,?,?,?)")
        .run(userId,target.id,JSON.stringify(armyData),now,now+travelMs);
      this.sideQuests.record(userId,"path","conqueror");
      return {combatProfileVersion,missionId:Number(mission.lastInsertRowid),launchedAt:now,arrivesAt:now+travelMs,origin,target:destination,units:selected,formation:battleFormation};
    })();
  }

  resolvePlayerMissions(_userId, now=Date.now()) {
    return this.advanceCampaignTimeline(now);
  }

  advanceCampaignTimeline(now=Date.now()) {
    if (this.advancingCampaignTimeline) return;
    return db.transaction(() => {
      this.advancingCampaignTimeline = true;
      try {
        let settledResourceMines = 0;
        const nextEvent = db.prepare(`SELECT MIN(at) AS at FROM (
          SELECT MIN(spaceport_started_at)+${earthChapter.spaceshipDuration} AS at FROM alliance_space_stations WHERE spaceport_status='building'
          UNION ALL
          SELECT MIN(spaceport_started_at)+${earthChapter.spaceshipDuration} FROM orange_empire_station WHERE spaceport_status='building'
          UNION ALL
          SELECT MIN(arrives_at) AS at FROM player_missions WHERE resolved_at IS NULL
          UNION ALL SELECT MIN(arrives_at) FROM orange_empire_rallies WHERE result IS NULL
          UNION ALL SELECT MIN(returns_at) FROM orange_empire_rallies WHERE returned_at IS NULL
          UNION ALL SELECT MIN(arrives_at) FROM orange_empire_attacks WHERE result IS NULL
          UNION ALL SELECT MIN(returns_at) FROM orange_empire_attacks WHERE returned_at IS NULL
          UNION ALL SELECT MIN(returns_at) FROM orange_empire_support WHERE returned_at IS NULL
          UNION ALL SELECT MIN(returns_at) FROM player_battle_support WHERE returned_at IS NULL
          UNION ALL SELECT MIN(returns_at) FROM player_missions WHERE resolved_at IS NOT NULL AND returned_at IS NULL
          UNION ALL SELECT MIN(arrives_at) FROM alien_missions WHERE resolved_at IS NULL
          UNION ALL SELECT MIN(returns_at) FROM alien_missions WHERE resolved_at IS NOT NULL AND returned_at IS NULL
          UNION ALL SELECT MIN(arrives_at) FROM mothership_attacks WHERE resolved_at IS NULL
          UNION ALL SELECT MIN(arrives_at) FROM alliance_reinforcements WHERE delivered_at IS NULL AND recall_at IS NULL AND returned_at IS NULL
          UNION ALL SELECT MIN(recall_at) FROM alliance_reinforcements WHERE recall_at IS NOT NULL AND returned_at IS NULL
          UNION ALL SELECT MIN(CASE WHEN report IS NULL THEN arrives_at ELSE returns_at END)
            FROM player_scout_missions WHERE returned_at IS NULL
          UNION ALL SELECT MIN(CASE WHEN report IS NULL THEN arrives_at ELSE returns_at END)
            FROM scout_missions WHERE returned_at IS NULL
          UNION ALL SELECT MIN(attack.arrives_at) FROM saturday_invasion_attacks attack
            JOIN saturday_invasion_runs run ON run.id=attack.run_id
            JOIN saturday_invasion_seasons season ON season.week_start=run.week_start
            WHERE run.status='active' AND season.settled=0 AND attack.resolved_at IS NULL
        )`);
        for (let at=nextEvent.get().at; at!==null && at<=now; at=nextEvent.get().at) {
          earthChapter.completeSpaceships(db,at);
          this.settleAllianceMines(at);
          settledResourceMines += this.settleResourceMines(at);
          const defenders=db.prepare(`SELECT recipient_id AS user_id FROM alliance_reinforcements
            WHERE arrives_at<=? AND delivered_at IS NULL AND recall_at IS NULL AND returned_at IS NULL
            UNION SELECT sender_id FROM alliance_reinforcements WHERE recall_at<=? AND returned_at IS NULL`).all(at,at);
          for (const {user_id} of defenders) this.settleAllianceReinforcements(user_id,at);
          const aliens=db.prepare(`SELECT DISTINCT user_id FROM alien_missions WHERE
            (resolved_at IS NULL AND arrives_at<=?) OR (resolved_at IS NOT NULL AND returned_at IS NULL AND returns_at<=?)`).all(at,at);
          for (const {user_id} of aliens) this.resolveAlienMissions(user_id,at);
          const ships=db.prepare("SELECT DISTINCT event_id FROM mothership_attacks WHERE resolved_at IS NULL AND arrives_at<=?").all(at);
          for (const {event_id} of ships) this.resolveMothershipAttacks(event_id,at);
          // Base arrivals and returns at the same instant are available for defense.
          const scouts=db.prepare(`SELECT user_id FROM player_scout_missions WHERE returned_at IS NULL
            AND CASE WHEN report IS NULL THEN arrives_at ELSE returns_at END<=?
            UNION SELECT user_id FROM scout_missions WHERE returned_at IS NULL
            AND CASE WHEN report IS NULL THEN arrives_at ELSE returns_at END<=?`).all(at,at);
          for (const {user_id} of scouts) {
            if (!this.syncGame(user_id,at)) throw new Error("Scout march has no player progress");
          }
          playerBattleSupport.returnDue(db,this,at);
          this.settlePlayerMissionsAt(at);
          orangeEmpireCombat.settle(db,this,at);
          imperialRally.settle(db,this,at);
          if (db.prepare(`SELECT 1 FROM saturday_invasion_attacks attack
            JOIN saturday_invasion_runs run ON run.id=attack.run_id AND run.status='active'
            JOIN saturday_invasion_seasons season ON season.week_start=run.week_start AND season.settled=0
            WHERE attack.resolved_at IS NULL AND attack.arrives_at<=? LIMIT 1`).get(at)) {
            this.resolveSaturdayAllianceInvasions(at,true);
          }
        }
        this.settleAllianceMines(now);
        return settledResourceMines + this.settleResourceMines(now);
      } finally {
        this.advancingCampaignTimeline = false;
      }
    }).immediate();
  }

  settlePlayerMissionsAt(now) {
    const returning=db.prepare("SELECT * FROM player_missions WHERE resolved_at IS NOT NULL AND returned_at IS NULL AND returns_at<=? ORDER BY returns_at,id").all(now);
    for(const mission of returning){
      const result=JSON.parse(mission.result||"{}");
      const current=this.syncGame(mission.attacker_id,mission.returns_at);
      if(current){
        for(const [unit,count] of Object.entries(result.survivors||{})) current.army[unit]=(Number(current.army[unit])||0)+count;
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),mission.attacker_id);
      }
      db.prepare("UPDATE player_missions SET returned_at=? WHERE id=?").run(mission.returns_at,mission.id);
    }
    const due=db.prepare("SELECT * FROM player_missions WHERE resolved_at IS NULL AND arrives_at<=? ORDER BY arrives_at,id").all(now);
    for(const mission of due){
      const at=mission.arrives_at;
      playerBattleSupport.finish(db,this,mission.id,at);
      const data=JSON.parse(mission.army);
      const attacker=this.syncGame(mission.attacker_id,at);
      const defender=this.syncGame(mission.defender_id,at);
      if(!attacker||!defender){
        const failed={victory:false,rounds:0,report:[],survivors:data.units||{},defenderSurvivors:{},defendersRemaining:0,error:"A player base is unavailable."};
        db.prepare("UPDATE player_missions SET resolved_at=?,returns_at=?,result=?,seen_at=NULL,attacker_seen_at=NULL,defender_seen_at=NULL WHERE id=?").run(at,at+Math.max(1000,mission.arrives_at-mission.launched_at),JSON.stringify(failed),mission.id);
        continue;
      }
      const shield=db.prepare("SELECT expires_at FROM alliance_market_buffs WHERE user_id=? AND kind='protection' AND expires_at>?").get(mission.defender_id,at);
      if(staffCombatBlocked(mission.attacker_id,mission.defender_id)||shield||this.beginnerProtectionUntil(mission.defender_id,at)){
        const travelMs=Math.max(1000,mission.arrives_at-mission.launched_at);
        const shielded={victory:false,rounds:0,report:[],survivors:data.units||{},defenderInitial:defender.army||{},defenderSurvivors:defender.army||{},
          defendersRemaining:Object.values(defender.army||{}).reduce((sum,count)=>sum+Number(count||0),0),
          loot:{Gold:0,Iron:0,Water:0,Solar:0},totalLoot:0,cargoCapacity:0,shielded:true};
        db.prepare("UPDATE player_missions SET resolved_at=?,returns_at=?,result=?,seen_at=NULL,attacker_seen_at=NULL,defender_seen_at=NULL WHERE id=?")
          .run(at,at+travelMs,JSON.stringify(shielded),mission.id);
        continue;
      }
      const defence=this.getFormations(mission.defender_id);
      const defenseRows=defence.defenseLayout || defence.defensePresets[defence.defenseSlot];
      const fallback=defaultFormation(true);
      const defenseFormation=Object.entries(defender.army).filter(([,count])=>Number(count)>0).map(([unit,count])=>({
        unit,count,row:defenseRows?.[unit]||fallback[unit]||1,column:defenseRows?.columns?.[unit]
      }));
      const {fight,playerTypes}=require("../shared/combatEngine");
      const validDefenders=Object.fromEntries(Object.entries(defender.army).filter(([unit,count])=>playerTypes[unit]&&Number(count)>0));
      const attackerEquipment=data.includeCyberKnight?this.getUserEquipment(mission.attacker_id)?.equippedItems||{}:{};
      const defenderEquipment=this.knightOnReinforcement(mission.defender_id)?{}:this.getUserEquipment(mission.defender_id)?.equippedItems||{};
      const attackerGear=equipmentCombatBonuses(attackerEquipment),defenderGear=equipmentCombatBonuses(defenderEquipment);
      const stationed=allianceDefense.stationed(db,this,mission.defender_id,at,attackerGear);
      const support=[...stationed,...playerBattleSupport.contingents(db,this,mission,at,attackerGear).slice(0,allianceDefense.maxSupport-stationed.length)];
      const attackerProtocols=this.protocolCombatBonuses(mission.attacker_id,attackerGear,allianceDefense.opponentProtocolGear(defenderGear,support));
      const defenderProtocols=this.protocolCombatBonuses(mission.defender_id,defenderGear,attackerGear);
      const attackerAlliance=data.allianceCombat||attacker.allianceBonuses||{},defenderAlliance=defender.allianceBonuses||{};
      const attackerCombat={...attackerProtocols,protocolTrace:attackerProtocols,unitUpgrades:data.unitUpgrades||attacker.unitUpgrades||{},unitResearch:attackerAlliance.units||{},allAttack:Number(attackerAlliance.attack)||0,allHealth:Number(attackerAlliance.health)||0,unitEffects:attackerGear.unitEffects,enemyDebuffs:attackerGear.enemyDebuffs};
      const defenderCombat={...defenderProtocols,protocolTrace:defenderProtocols,unitResearch:defenderAlliance.units||{},allAttack:Number(defenderAlliance.attack)||0,allHealth:Number(defenderAlliance.health)||0,unitEffects:defenderGear.unitEffects,enemyDebuffs:defenderGear.enemyDebuffs};
      const result=fight(data.units||{},validDefenders,data.formation,attackerCombat,{
        combatProfileVersion:data.combatProfileVersion??legacyCombatProfileVersion,
        defenderContingents:support.length?support:undefined,
        playerDefense:true,trackCasualties:true,recordEffectiveDamage:true,trace:true,hospitalSides:[0,1],
        defenseGridLevel:defender.structures["Defense Grid"],defenseGridBonuses:defender.allianceBonuses,
        random:missionRandom(mission),
        defenderUnitUpgrades:defender.unitUpgrades||{},
        defenderLayout:{...fallback,...defenseRows},
        defenderFormation:defenseFormation.filter(group=>validDefenders[group.unit]),
        defenderBonuses:defenderCombat
      });
      result.participants={
        attacker:this.battleParticipant(mission.attacker_id, data.origin),
        defender:this.battleParticipant(mission.defender_id, data.target),
      };
      result.combatXp = {attacker:xpForKills(result.creditedKills.attacker),defender:xpForKills(result.creditedKills.defender)};
      result.combatXp.attacker=awardHuman(db,mission.attacker_id,result.combatXp.attacker);
      result.combatXp.defender=awardHuman(db,mission.defender_id,result.combatXp.defender);
      if(support.length)result.defendingArmies=allianceDefense.summarize(this,result,[
        {ownerId:mission.defender_id,army:validDefenders,bonuses:defenderCombat,equipped:defenderEquipment},...support,
      ]);
      playerBattleSupport.finish(db,this,mission.id,at,support.filter(force=>!force.stationedId),result);
      for(const force of stationed){
        const survivors=result.contingentSurvivors[force.id],key="support:"+force.id;
        result.combatXp[key]=awardHuman(db,force.ownerId,xpForKills(result.creditedKills[key]));
        this.recordHospitalWounds(force.ownerId,"player-support",force.stationedId,allianceDefense.wounds(force.army,survivors,.3),"waiting",null,at);
        allianceDefense.saveStationed(db,force,survivors,at);
      }
      result.cyberKnightLevel=data.includeCyberKnight?data.cyberKnightLevel:null;
      result.knights={
        attacker:data.includeCyberKnight?{kind:"cyber",level:data.cyberKnightLevel,equipped:attackerEquipment}:false,
        defender:this.knightOnReinforcement(mission.defender_id)?false:{kind:"cyber",level:this.knightLevelForReport(mission.defender_id),equipped:defenderEquipment}
      };
      const defenderWounded={};
      for(const [unit,count] of Object.entries(validDefenders)){
        const killed=Math.max(0,Number(count||0)-Number(result.defenderSurvivors?.[unit]||0));
        const saved=Math.floor(killed*0.30);
        if(saved>0)defenderWounded[unit]=saved;
      }
      result.defenderInitial={...validDefenders};
      result.defenderWounded=defenderWounded;
      if(Object.keys(defenderWounded).length)this.recordHospitalWounds(mission.defender_id,"player-defense",mission.id,defenderWounded,"waiting",null,at);
      const attackerWounded={};
      for(const [unit,count] of Object.entries(data.units||{})){
        const saved=Math.floor(Math.max(0,Number(count||0)-Number(result.survivors?.[unit]||0))*0.30);
        if(saved>0)attackerWounded[unit]=saved;
      }
      result.attackerWounded=attackerWounded;
      if(Object.keys(attackerWounded).length)this.recordHospitalWounds(mission.attacker_id,"player-attack",mission.id,attackerWounded,"waiting",null,at);
      const cargo=calculateCargoCapacity(result.activeSurvivors)*(this.vipExpiry(mission.attacker_id,mission.launched_at)?2:1);
      const loot=result.victory ? calculateLoot(defender.resources,cargo,this.vipExpiry(mission.defender_id,at)?20000:10000) : {Gold:0,Iron:0,Water:0,Solar:0};
      result.cargoCapacity=cargo;
      result.loot=loot;
      result.totalLoot=Object.values(loot).reduce((sum,amount)=>sum+amount,0);
      if(result.totalLoot>0){
        for(const resource of ["Gold","Iron","Water","Solar"]){
          defender.resources[resource]=(Number(defender.resources[resource])||0)-loot[resource];
          attacker.resources[resource]=(Number(attacker.resources[resource])||0)+loot[resource];
        }
        db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(attacker.resources),mission.attacker_id);
        db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(defender.resources),mission.defender_id);
      }
      for(const [unit,count] of Object.entries(result.defenderSurvivors||{})) defender.army[unit]=count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(defender.army),mission.defender_id);
      const travelMs=Math.max(1000,mission.arrives_at-mission.launched_at);
      db.prepare("UPDATE player_missions SET resolved_at=?,returns_at=?,result=?,seen_at=NULL,attacker_seen_at=NULL,defender_seen_at=NULL WHERE id=?")
        .run(at,at+travelMs,JSON.stringify(result),mission.id);
    }
    return true;
  }

  recallPlayerAttack(userId, missionId) {
    const id=Number(missionId);
    if(!Number.isSafeInteger(id)||id<=0)return {error:"Invalid march."};
    return db.transaction(()=>{
      const now=Date.now();
      const mission=db.prepare("SELECT * FROM player_missions WHERE id=? AND attacker_id=? AND resolved_at IS NULL AND returned_at IS NULL").get(id,Number(userId));
      if(!mission)return {error:"This attack can no longer be recalled."};
      playerBattleSupport.finish(db,this,id,now);
      if(mission.arrives_at<=now)return {error:"The attack has already reached its target."};
      const data=JSON.parse(mission.army||"{}");
      const survivors=data.units||{};
      const defender=this.syncGame(mission.defender_id);
      const defenderArmy=defender?.army||{};
      const result={recalled:true,battleSkipped:true,victory:false,rounds:0,report:[],survivors,
        defenderInitial:{...defenderArmy},defenderSurvivors:{...defenderArmy},
        loot:{Gold:0,Iron:0,Water:0,Solar:0},totalLoot:0,cargoCapacity:0};
      const returnAt=now+Math.max(0,now-mission.launched_at);
      db.prepare("UPDATE player_missions SET resolved_at=?,returns_at=?,result=?,seen_at=NULL,attacker_seen_at=NULL,defender_seen_at=NULL WHERE id=?").run(now,returnAt,JSON.stringify(result),id);
      return {success:true,missionId:id,returnsAt:returnAt};
    })();
  }

  getReportInboxKeys(userId) { return inboxKeys(db,userId); }

  getUnreadReports(userId) { return unreadReports(db,userId); }

  markReportsRead(userId,selection) { return readReports(db,userId,selection); }

  getRecentInvasionImpacts(userId, since) {
    return db.prepare(`SELECT id FROM saturday_invasion_attacks
      WHERE resolved_at>=? AND user_id=? AND json_type(result,'$.level')='integer'`).pluck().all(since,userId);
  }

  getIncomingPlayerBattles(userId,now=Date.now()){
    return playerBattleSupport.inbound(db,userId,now);
  }

  sendPlayerBattleSupport(userId,missionId,army,formationSlot,includeCyberKnight=false){
    const now=Date.now();
    this.advanceCampaignTimeline(now);
    return playerBattleSupport.send(db,this,userId,missionId,army,now,formationSlot,includeCyberKnight);
  }

  getPlayerMissions(userId,limit=20) {
    return db.prepare(`SELECT m.*,a.username AS attacker_name,d.username AS defender_name
      FROM player_missions m
      JOIN player_history_names a ON a.id=m.attacker_id
      JOIN player_history_names d ON d.id=m.defender_id
      WHERE (m.attacker_id=@userId OR m.defender_id=@userId) AND (
        (m.attacker_id=@userId AND m.returned_at IS NULL)
        OR (m.defender_id=@userId AND m.resolved_at IS NULL)
        OR m.id IN (SELECT id FROM player_missions WHERE attacker_id=@userId OR defender_id=@userId ORDER BY id DESC LIMIT @limit)
      ) ORDER BY m.id DESC`).all({userId,limit}).map(({army,result,seen_at,attacker_seen_at,defender_seen_at,...mission})=>{
        const data=JSON.parse(army);
        const incoming=Number(mission.defender_id)===Number(userId);
        const parsed=result?JSON.parse(result):null;
        if(parsed&&!incoming){
          delete parsed.defenderInitial;
          delete parsed.defenderWounded;
        }
        return {...mission,...data,result:parsed,incoming,unread:incoming?defender_seen_at==null:attacker_seen_at==null};
      });
  }

  getCargoDepotLimits(userId) {
    const now=Date.now(),limits=this.tradeLimits(userId,this.syncGame(userId,now)?.structures?.["Cargo Depot"],now);
    return {...limits,used:this.resourcesSentToday(userId,now)};
  }

  tradeLimits(userId,level,now,transport=this.activeAllianceBonuses(userId,now).transport){
    const limits=cargoDepotLimits(level);
    const multiplier=1+transport/100;
    return {transaction:Math.round(limits.transaction*multiplier),daily:Math.round(limits.daily*multiplier)*(this.vipExpiry(userId,now)?2:1)};
  }

  getMarketOffers(userId) {
    return db.prepare("SELECT o.*,s.username AS seller_name FROM market_offers o JOIN users s ON s.id=o.seller_id WHERE o.status='open' ORDER BY o.id DESC LIMIT 100").all()
      .map(({crystal_trade,...o})=>({...o,offeredResources:JSON.parse(o.offered_resources),requestedResources:JSON.parse(o.requested_resources),
        ...(crystal_trade?{crystalTrade:JSON.parse(crystal_trade)}:{})}));
  }

  createMarketOffer(userId,offeredInput,requestedInput,crystals) {
    if(crystals!==undefined){
      if(offeredInput!==undefined||requestedInput!==undefined)return {error:"Crystal and resource offers must be separate."};
      return crystalTrade.post(db,this,userId,crystals);
    }
    const keys=["Gold","Iron","Water","Solar"];
    const normalize=input=>{
      if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!keys.includes(k)))return null;
      const result=Object.fromEntries(keys.map(k=>[k,Number(input[k]||0)]));
      return keys.every(k=>Number.isSafeInteger(result[k])&&result[k]>=0)?result:null;
    };
    const offered=normalize(offeredInput),requested=normalize(requestedInput);
    if(!offered||!requested)return {error:"Enter valid resource amounts."};
    const sum=obj=>Object.values(obj).reduce((a,n)=>a+n,0),offeredTotal=sum(offered),requestedTotal=sum(requested);
    if(!offeredTotal||!requestedTotal)return {error:"An offer must include both resources for sale and requested payment."};
    return db.transaction(()=>{
      const seller=this.syncGame(userId);if(!seller)return {error:"Player base not found."};
      const level=Number(seller.structures["Cargo Depot"]||0),now=Date.now();
      const {transaction:capacity,daily}=this.tradeLimits(userId,level,now);
      if(level<3)return {error:"Upgrade the Cargo Depot to level 3 to use the marketplace."};
      if(this.resourcesSentToday(userId,now)+offeredTotal>daily)return {error:"Daily Cargo Depot transfer limit exceeded."};
      if(offeredTotal>capacity||requestedTotal>capacity)return {error:"Each side of an offer is limited to "+capacity.toLocaleString()+" resources."};
      for(const k of keys)if(offered[k]>Number(seller.resources[k]||0))return {error:"Not enough resources to reserve this offer."};
      for(const k of keys)seller.resources[k]-=offered[k];
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(seller.resources),userId);
      const row=db.prepare("INSERT INTO market_offers(seller_id,offered_resources,requested_resources,created_at) VALUES (?,?,?,?)").run(userId,JSON.stringify(offered),JSON.stringify(requested),Date.now());
      return {offerId:Number(row.lastInsertRowid),offers:this.getMarketOffers(userId),remaining:seller.resources,capacity};
    })();
  }

  resourcesSentToday(userId,now) {
    const start=Math.floor(now/86400000)*86400000;
    return db.prepare(`WITH outgoing(resources) AS (
      SELECT resources FROM interbase_trades WHERE sender_id=@userId AND traded_at>=@start AND traded_at<@end
      UNION ALL SELECT requested_resources FROM market_offers WHERE accepted_by=@userId AND status='accepted' AND resolved_at>=@start AND resolved_at<@end
    ) SELECT COALESCE(SUM(MAX(0,CAST(j.value AS INTEGER))),0) AS total
      FROM outgoing,json_each(outgoing.resources) j WHERE j.key IN ('Gold','Iron','Water','Solar')`)
      .get({userId,start,end:start+86400000}).total;
  }

  sendPlayerResources(userId,recipientId,input) {
    const keys=["Gold","Iron","Water","Solar"];
    if(!Number.isSafeInteger(userId)||!Number.isSafeInteger(recipientId)||userId===recipientId)return {error:"Select another player."};
    if(!input||typeof input!=="object"||Array.isArray(input))return {error:"Invalid resources."};
    const amounts={};
    for(const key of keys){
      const value=input[key]===undefined?0:input[key];
      if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0)return {error:"Resource amounts must be nonnegative whole numbers."};
      amounts[key]=value;
    }
    const total=keys.reduce((sum,key)=>sum+amounts[key],0);
    if(!Number.isSafeInteger(total)||total<=0)return {error:"Enter at least one resource."};
    return db.transaction(()=>{
      const recipient=this.findUserById(recipientId);
      if(!recipient)return {error:"Recipient not found."};
      const sender=this.syncGame(userId),receiver=this.syncGame(recipientId);
      if(!sender||!receiver)return {error:"Player base not found."};
      const now=Date.now();
      const limits=this.tradeLimits(userId,sender.structures["Cargo Depot"],now);
      if(total>limits.transaction)return {error:"Cargo Depot transaction capacity exceeded.",capacity:limits.transaction};
      const sentToday=this.resourcesSentToday(userId,now);
      if(sentToday+total>limits.daily)return {error:"Daily Cargo Depot transfer limit exceeded.",dailyRemaining:Math.max(0,limits.daily-sentToday)};
      for(const key of keys)if(amounts[key]>Number(sender.resources[key]||0))return {error:"Not enough "+key+"."};
      for(const key of keys){sender.resources[key]-=amounts[key];receiver.resources[key]=Number(receiver.resources[key]||0)+amounts[key];}
      const update=db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?");
      update.run(JSON.stringify(sender.resources),userId);
      update.run(JSON.stringify(receiver.resources),recipientId);
      const trade=db.prepare("INSERT INTO interbase_trades(sender_id,recipient_id,resources,traded_at) VALUES (?,?,?,?)").run(userId,recipientId,JSON.stringify(amounts),now);
      const senderName=this.findUserById(userId)?.username||"Player";
      writeTradeNotification(Number(trade.lastInsertRowid),userId,recipientId,senderName,amounts,now);
      return {success:true,remaining:sender.resources,sentToday:sentToday+total,dailyRemaining:limits.daily-sentToday-total,recipient:recipient.username};
    })();
  }

  acceptMarketOffer(userId,offerId) {
    const keys=["Gold","Iron","Water","Solar"];
    return db.transaction(()=>{
      const offer=db.prepare("SELECT * FROM market_offers WHERE id=? AND status='open'").get(offerId);
      if(!offer)return {error:"This offer is no longer available."};
      if(Number(offer.seller_id)===Number(userId))return {error:"You cannot accept your own offer."};
      const seller=this.syncGame(offer.seller_id),buyer=this.syncGame(userId);
      if(!seller||!buyer)return {error:"Player base not found."};
      if(Number(seller.structures["Cargo Depot"]||0)<3||Number(buyer.structures["Cargo Depot"]||0)<3)return {error:"Both players need a level 3 Cargo Depot to trade."};
      if(offer.crystal_trade)return crystalTrade.accept(db,offer,userId,Date.now());
      const offered=JSON.parse(offer.offered_resources),requested=JSON.parse(offer.requested_resources);
      const now=Date.now();
      const outgoing=(resources,player,id)=>{
        const limits=this.tradeLimits(id,player.structures["Cargo Depot"],now);
        const amount=keys.reduce((sum,key)=>sum+(Number(resources[key])||0),0);
        return amount<=limits.transaction&&this.resourcesSentToday(id,now)+amount<=limits.daily;
      };
      if(!outgoing(offered,seller,offer.seller_id)||!outgoing(requested,buyer,userId)){
        return {error:"Cargo Depot transaction or daily transfer limit exceeded."};
      }
      for(const k of keys)if(Number(requested[k]||0)>Number(buyer.resources[k]||0))return {error:"You do not have enough resources to accept this offer."};
      for(const k of keys){buyer.resources[k]=(Number(buyer.resources[k])||0)+Number(offered[k]||0)-Number(requested[k]||0);seller.resources[k]=(Number(seller.resources[k])||0)+Number(requested[k]||0);}
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(buyer.resources),userId);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(seller.resources),offer.seller_id);
      const changed=db.prepare("UPDATE market_offers SET status='accepted',accepted_by=?,resolved_at=? WHERE id=? AND status='open'").run(userId,now,offerId);
      if(changed.changes!==1)throw new Error("Offer was accepted by another player.");
      const sellerName=this.findUserById(offer.seller_id)?.username||"Another player",buyerName=this.findUserById(userId)?.username||"Another player";
      const notify=(sender,recipient,body)=>db.prepare("INSERT INTO player_messages(sender_id,recipient_id,alliance_id,body,sent_at,message_type) VALUES (?,?,?,?,?, 'trade')").run(sender,recipient,null,body,now);
      const formatResources=resources=>keys.filter(key=>Number(resources[key]||0)>0).map(key=>Number(resources[key]).toLocaleString("en-US")+" "+({Gold:"злато",Iron:"желязо",Water:"вода",Solar:"слънчева енергия"}[key])).join(", ");
      const offeredText=formatResources(offered),requestedText=formatResources(requested);
      notify(userId,offer.seller_id,"Marketplace offer #"+offerId+" accepted by "+buyerName+". Sold: "+offeredText+". Received: "+requestedText+". / Оферта #"+offerId+" е приета от "+buyerName+". Продадени: "+offeredText+". Получени: "+requestedText+".");
      notify(offer.seller_id,userId,"Marketplace purchase #"+offerId+" completed from "+sellerName+". Received: "+offeredText+". Paid: "+requestedText+". / Покупка #"+offerId+" от "+sellerName+" е завършена. Получени: "+offeredText+". Платени: "+requestedText+".");
      // Notify both parties only after the offer is successfully accepted.
      // The notifications persist until individually acknowledged.
      const tradeAlert=db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?, 'trade_message', '', ?)");
      tradeAlert.run(offer.seller_id,now);
      tradeAlert.run(userId,now);
      db.prepare("INSERT INTO interbase_trades(sender_id,recipient_id,resources,traded_at) VALUES (?,?,?,?)").run(offer.seller_id,userId,JSON.stringify(offered),now);
      return {offerId:Number(offerId),buyerResources:buyer.resources,sellerResources:seller.resources};
    }).immediate();
  }

  cancelMarketOffer(userId,offerId) {
    return db.transaction(()=>{
      const offer=db.prepare("SELECT * FROM market_offers WHERE id=? AND seller_id=? AND status='open'").get(offerId,userId);
      if(!offer)return {error:"Open offer not found."};
      const seller=this.syncGame(userId);if(!seller)return {error:"Player base not found."};
      if(offer.crystal_trade)return crystalTrade.cancel(db,offer,userId,Date.now());
      const offered=JSON.parse(offer.offered_resources);
      for(const k of ["Gold","Iron","Water","Solar"])seller.resources[k]=(Number(seller.resources[k])||0)+Number(offered[k]||0);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(seller.resources),userId);
      db.prepare("UPDATE market_offers SET status='cancelled',resolved_at=? WHERE id=? AND status='open'").run(Date.now(),offerId);
      return {offerId:Number(offerId),remaining:seller.resources};
    }).immediate();
  }

  tradeBetweenBases() { return {error:"Instant transfers are disabled. Use the marketplace offer and acceptance flow."}; }

  settleEndedEvents(now=Date.now()) {
    this.advanceCampaignTimeline(now);
    const events=db.prepare(`SELECT id,ends_at FROM mothership_events
      WHERE (ends_at<=? AND rewards_distributed=0)
        OR id IN (SELECT event_id FROM mothership_attacks WHERE resolved_at IS NULL AND arrives_at<=?)`).all(now,now);
    for(const event of events){
      this.resolveMothershipAttacks(event.id);
      if(event.ends_at<=now)this.settleMothershipRewards(event.id);
    }
    this.resolveSaturdayAllianceInvasions(now);
    return events.length;
  }

  motherWeekStart(now=Date.now()) {
    const date=new Date(now),days=(date.getUTCDay()+6)%7;
    return Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()-days);
  }

  mothershipHealingCost(army={}) {
    const cost={Gold:0,Iron:0,Water:0,Solar:0};
    for(const [unit,countRaw] of Object.entries(army)){
      const count=Math.max(0,Number(countRaw)||0),price=unitPrice(unit);
      if(!price||!count)continue;
      for(const key of Object.keys(cost))cost[key]+=Math.ceil(Number(price[key]||0)*0.25*count);
    }
    return cost;
  }

  recordHospitalWounds(userId,source,sourceId,wounded,status="waiting",recoveryAt=null,createdAt=Date.now()) {
    const cleaned=Object.fromEntries(Object.entries(wounded||{}).map(([unit,count])=>[unit,Math.max(0,Math.floor(Number(count)||0))]).filter(([,count])=>count>0));
    if(!Object.keys(cleaned).length)return null;
    const cost={Gold:0,Iron:0,Water:0,Solar:0};
    const result=db.prepare("INSERT INTO hospital_entries(user_id,source,source_id,wounded,status,healing_cost,created_at,heals_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(userId,source,sourceId,JSON.stringify(cleaned),status,JSON.stringify(cost),createdAt,recoveryAt);
    return Number(result.lastInsertRowid);
  }

  recoverEventHospital(source,sourceId,now=Date.now()) {
    return db.transaction(()=>{
      const invasion=source==="saturday-invasion";
      const rows=db.prepare(`SELECT * FROM hospital_entries WHERE source=? AND source_id=?
        AND (status='event' OR (? AND status IN ('waiting','healing')))`).all(source,sourceId,Number(invasion));
      const recovery=new Map();
      const collect=(id,army)=>{
        const troops=recovery.get(id)||{};
        for(const [unit,count] of Object.entries(army))troops[unit]=(troops[unit]||0)+count;
        recovery.set(id,troops);
      };
      for(const row of rows)collect(row.user_id,JSON.parse(row.wounded||"{}"));
      if(invasion){
        for(const row of db.prepare("SELECT * FROM invasion_hospital_ready WHERE run_id=? AND quantity>0").all(sourceId))
          collect(row.user_id,{[row.unit]:row.quantity});
        db.prepare("DELETE FROM invasion_hospital_ready WHERE run_id=?").run(sourceId);
      }
      for(const [id,troops] of recovery){
        const current=this.syncGame(id,now);
        if(!current)throw new Error("Event hospital recovery has no troop owner");
        for(const [unit,count] of Object.entries(troops))current.army[unit]=(current.army[unit]||0)+count;
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),id);
      }
      if(invasion){
        const released=new Set(rows.map(row=>row.id));
        const queue=db.prepare("SELECT id,wounded,heals_at FROM hospital_entries WHERE user_id=? AND status='healing' ORDER BY heals_at,id");
        const reschedule=db.prepare("UPDATE hospital_entries SET heals_at=? WHERE id=?");
        for(const id of recovery.keys()){
          let removedMs=0;
          for(const entry of queue.all(id)){
            if(released.has(entry.id)){
              const duration=Object.entries(JSON.parse(entry.wounded)).reduce((sum,[unit,count])=>
                sum+count*Math.max(1000,unitTrainingDuration(unit)*1000),0);
              removedMs+=Math.max(0,Math.min(duration,entry.heals_at-now));
            }else if(removedMs&&entry.heals_at>now){
              reschedule.run(entry.heals_at-removedMs,entry.id);
            }
          }
        }
      }
      const close=db.prepare("UPDATE hospital_entries SET status='healed',recovered_at=? WHERE id=?");
      for(const row of rows)close.run(now,row.id);
      return rows.length;
    }).immediate();
  }

  getHospital(userId) {
    // Resolve arriving player attacks so newly wounded defenders appear immediately.
    this.resolvePlayerMissions(userId);
    // Calling the event readers also settles completed events and releases their wounded units.
    this.getMothershipEvent(userId);
    this.getSaturdayAllianceInvasion(userId);
    const now=Date.now();
    return db.transaction(()=>{
      const healing=db.prepare("SELECT * FROM hospital_entries WHERE user_id=? AND status='healing' ORDER BY heals_at,id").all(userId);
      for(const row of healing){
        const wounded=JSON.parse(row.wounded||"{}"),remaining={},ready={};
        // Work backwards from the scheduled end, preserving the original queue order.
        let end=Number(row.heals_at);
        for(const [unit,raw] of Object.entries(wounded).reverse()){
          const count=Math.max(0,Math.floor(Number(raw)||0)),duration=Math.max(1000,unitTrainingDuration(unit)*1000);
          const pending=Math.min(count,Math.max(0,Math.ceil((end-now)/duration)));
          if(pending)remaining[unit]=pending;
          if(count>pending)ready[unit]=count-pending;
          end-=count*duration;
        }
        if(!Object.keys(ready).length)continue;
        if(row.source==="saturday-invasion"){
          const reserve=db.prepare(`INSERT INTO invasion_hospital_ready(run_id,user_id,unit,quantity) VALUES (?,?,?,?)
            ON CONFLICT(run_id,user_id,unit) DO UPDATE SET quantity=quantity+excluded.quantity`);
          for(const [unit,count] of Object.entries(ready))reserve.run(row.source_id,userId,unit,count);
        }else if(mobilizationSources.includes(row.source)){
          const reserve=db.prepare(`INSERT INTO hospital_mobilization(user_id,unit,quantity) VALUES (?,?,?)
            ON CONFLICT(user_id,unit) DO UPDATE SET quantity=quantity+excluded.quantity`);
          for(const [unit,count] of Object.entries(ready))reserve.run(userId,unit,count);
        }else{
          const current=this.syncGame(userId,now);
          if(!current)continue;
          for(const [unit,count] of Object.entries(ready))current.army[unit]=(Number(current.army[unit])||0)+count;
          db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
        }
        if(Object.keys(remaining).length)db.prepare("UPDATE hospital_entries SET wounded=? WHERE id=? AND status='healing'").run(JSON.stringify(Object.fromEntries(Object.entries(remaining).reverse())),row.id);
        else db.prepare("UPDATE hospital_entries SET status='healed',recovered_at=? WHERE id=? AND status='healing'").run(now,row.id);
      }
      const rows=db.prepare("SELECT * FROM hospital_entries WHERE user_id=? AND status IN ('waiting','healing','event') ORDER BY created_at,id").all(userId)
        .map(row=>({...row,wounded:JSON.parse(row.wounded||"{}"),healingCost:JSON.parse(row.healing_cost||"{}")}));
      const legacy=db.prepare("SELECT h.*,e.ends_at FROM mothership_hospital h JOIN mothership_events e ON e.id=h.event_id WHERE h.user_id=? AND h.status IN ('waiting','healing') ORDER BY h.created_at,h.id").all(userId)
        .map(row=>({id:"legacy-mother-"+row.id,user_id:userId,source:"mothership",source_id:row.event_id,wounded:JSON.parse(row.wounded||"{}"),status:"event",healingCost:{},created_at:row.created_at,recovery_at:row.ends_at}));
      const saturdayEnds=db.prepare("SELECT r.id,s.ends_at FROM saturday_invasion_runs r JOIN saturday_invasion_seasons s ON s.week_start=r.week_start WHERE r.status='active'").all();
      const entries=[...rows.map(row=>{
        let recoveryAt=row.heals_at||null;
        if(row.status==="event"){
          if(row.source==="mothership")recoveryAt=db.prepare("SELECT ends_at FROM mothership_events WHERE id=?").get(row.source_id)?.ends_at||null;
          if(row.source==="saturday-invasion")recoveryAt=saturdayEnds.find(run=>run.id===row.source_id)?.ends_at||null;
        }
        return {...row,recoveryAt};
      }),...legacy];
      const wounded={};for(const entry of entries)for(const [unit,count] of Object.entries(entry.wounded||{}))wounded[unit]=(Number(wounded[unit])||0)+Number(count||0);
      const items=this.getInventory(userId).items;
      return {entries,wounded,speedups:{hospital_1h:items.hospital_1h||0,hospital_10h:items.hospital_10h||0},ready:this.healedTroops(userId),totalWounded:Object.values(wounded).reduce((sum,count)=>sum+Number(count||0),0),capacity:null};
    })();
  }

  healedTroops(userId){
    return Object.fromEntries(db.prepare(`SELECT unit,SUM(quantity) AS quantity FROM (
      SELECT unit,quantity FROM hospital_mobilization WHERE user_id=?
      UNION ALL SELECT unit,quantity FROM invasion_hospital_ready WHERE user_id=?
    ) WHERE quantity>0 GROUP BY unit ORDER BY unit`).all(userId,userId).map(row=>[row.unit,row.quantity]));
  }

  mobilizeHealedTroops(userId,unit,amount,requestId){
    if(requestId!==undefined&&!this.validMobilizationRequest(requestId))return {error:"Invalid mobilization request."};
    if(!unitPrice(unit)||!Number.isSafeInteger(amount)||amount<1)return {error:"Invalid healed troop quantity."};
    this.getHospital(userId);
    return db.transaction(()=>{
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      if(this.hasMobilized(userId,"hospital",requestId))return {army:current.army,ready:this.healedTroops(userId)};
      if((this.healedTroops(userId)[unit]||0)<amount)return {error:"Not enough healed troops ready to mobilize."};
      let remaining=amount;
      const ready=db.prepare("SELECT run_id,quantity FROM invasion_hospital_ready WHERE user_id=? AND unit=? AND quantity>0 ORDER BY run_id").all(userId,unit);
      for(const row of ready){
        if(!remaining)break;
        const take=Math.min(remaining,row.quantity);
        db.prepare("UPDATE invasion_hospital_ready SET quantity=quantity-? WHERE run_id=? AND user_id=? AND unit=?")
          .run(take,row.run_id,userId,unit);
        remaining-=take;
      }
      if(remaining)db.prepare("UPDATE hospital_mobilization SET quantity=quantity-? WHERE user_id=? AND unit=?").run(remaining,userId,unit);
      current.army[unit]=(Number(current.army[unit])||0)+amount;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      this.sideQuests.record(userId,"heal",null,amount);
      this.eliteQuests.recordHeal(userId,amount);
      this.recordMobilization(userId,"hospital",requestId);
      return {army:current.army,ready:this.healedTroops(userId)};
    }).immediate();
  }


  startHospitalTreatment(userId) {
    return db.transaction(()=>{
      const now=Date.now(),current=this.syncGame(userId);if(!current)return {error:"Player not found."};
      const active=db.prepare("SELECT MAX(heals_at) AS heals_at FROM hospital_entries WHERE user_id=? AND status='healing'").get(userId);
      const sourcePlaceholders=manualTreatmentSources.map(()=>"?").join(",");
      const rows=db.prepare(`SELECT * FROM hospital_entries WHERE user_id=? AND source IN (${sourcePlaceholders}) AND status='waiting' ORDER BY created_at,id`)
        .all(userId,...manualTreatmentSources);
      if(!rows.length)return {error:"There are no wounded troops waiting for treatment."};
      const durationMs=rows.reduce((total,row)=>{
        const wounded=JSON.parse(row.wounded||"{}");
        return total+Object.entries(wounded).reduce((unitTotal,[unit,count])=>unitTotal+Math.max(0,Number(count)||0)*unitTrainingDuration(unit)*1000,0);
      },0);
      const startsAt=Math.max(now,Number(active?.heals_at)||now);
      const healsAt=startsAt+Math.max(1000,durationMs);
      const update=db.prepare("UPDATE hospital_entries SET status='healing',healing_cost=?,heals_at=? WHERE id=? AND status='waiting'");
      let cursor=startsAt;
      for(const row of rows){
        cursor+=Object.entries(JSON.parse(row.wounded||"{}")).reduce((sum,[unit,count])=>sum+Math.max(0,Number(count)||0)*Math.max(1000,unitTrainingDuration(unit)*1000),0);
        update.run(JSON.stringify({Gold:0,Iron:0,Water:0,Solar:0}),cursor,row.id);
      }
      return {healsAt,startsAt,queued:startsAt>now,cost:{Gold:0,Iron:0,Water:0,Solar:0}};
    })();
  }

  resolveMothershipAttacks(eventId, now=Date.now()) {
    if (!this.advancingCampaignTimeline) this.advanceCampaignTimeline(now);
    return db.transaction(()=>{
    const due=db.prepare("SELECT * FROM mothership_attacks WHERE event_id=? AND resolved_at IS NULL AND arrives_at<=? ORDER BY id").all(eventId,now);
    for(const attack of due){
      const current=this.syncGame(attack.user_id,attack.arrives_at),army=JSON.parse(attack.army),formation=JSON.parse(attack.formation);
      if(!current)throw new Error("Mothership march has no player progress");
      const {playerTypes}=require("../shared/combatEngine");
      const equipped=this.getUserEquipment(attack.user_id)?.equippedItems||{};
      const items=Object.values(equipped),gearEffects=equipmentCombatBonuses(equipped);
      let gearAttack=0,gearXp=0;
      for(const item of items)for(const stat of item?.stats||[]){
        if(typeof stat!=="string")continue;
        const match=stat.match(/(\d+(?:\.\d+)?)\s*%/);if(!match)continue;
        if(/mother ship damage|army attack|attack damage/i.test(stat))gearAttack+=Number(match[1]);
        if(/experience gain|xp gain/i.test(stat))gearXp+=Number(match[1]);
      }
      const alliance=current.allianceBonuses||{},buffs=db.prepare("SELECT kind FROM alliance_market_buffs WHERE user_id=? AND expires_at>?").all(attack.user_id,attack.arrives_at);
      const buffAttack=buffs.some(b=>b.kind==="attack")?10:0,protocols={
        infantry:this.protocolBonusWithEquipment(attack.user_id,"Infantry Command",gearEffects),
        ranged:this.protocolBonusWithEquipment(attack.user_id,"Precision Fire",gearEffects),
        mobile:this.protocolBonusWithEquipment(attack.user_id,"Mobile Warfare",gearEffects),
        artillery:this.protocolBonusWithEquipment(attack.user_id,"Heavy Artillery",gearEffects)
      };
      const specialAttackBonus = specialUnitCombatBonuses(army).attack+this.vipBonus(attack.user_id,attack.launched_at);
      let damage=0;
      for(const group of formation){
        const type=playerTypes[group.unit];if(!type)continue;
        const upgrades=current.unitUpgrades?.[group.unit]||{};
        const usesProfileUpgrades=type.upgradeBonusesAreCumulative===true;
        const upgradeBonus=usesProfileUpgrades?0:Math.max(0,Number(upgrades.attack||1)-1)*10+Math.max(0,Number(upgrades.defense||1)-1)*3;
        const attackVs=usesProfileUpgrades?unitCombatStats(group.unit,upgrades,attack.combat_profile_version??legacyCombatProfileVersion).attack:type.attackVs;
        const categoryBonus=protocols[type.category]||0;
        const attackBonus=upgradeBonus+categoryBonus+(Number(alliance.attack)||0)+buffAttack+gearAttack+specialAttackBonus+Number(attack.knight_level||1)*2;
        // The Mother Ship has no target category. Average the unit's matchup values.
        const baseAttack=attackVs
          ? ["infantry","mobile","ranged","artillery"].reduce((sum,category)=>sum+(Number(attackVs[category])||0),0)/4
          : Number(type.attack)||0;
        damage+=Math.max(0,Number(group.count)||0)*Math.max(0,baseAttack+(Number(gearEffects.unitEffects[group.unit]?.attack)||0))*(1+attackBonus/100);
      }
      damage=Math.max(1,Math.floor(damage));
      const xp=Math.max(1,Math.floor(damage/1000*(1+gearXp/100)));
      this.awardPlayerXp(attack.user_id,xp);
      db.prepare("INSERT OR IGNORE INTO alien_rewards(user_id) VALUES (?)").run(attack.user_id);
      db.prepare("UPDATE alien_rewards SET prestige=prestige+1,knight_level=MIN(50,1+CAST((prestige+1)/20 AS INTEGER)) WHERE user_id=?").run(attack.user_id);
      // Mother Ship attacks are score runs: return the entire committed army after every battle.
      for(const [unit,count] of Object.entries(army))current.army[unit]=(Number(current.army[unit])||0)+Math.max(0,Number(count)||0);
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),attack.user_id);
      db.prepare("UPDATE mothership_attacks SET resolved_at=?,damage=?,xp=?,knight_snapshot=? WHERE id=?")
        .run(attack.arrives_at,damage,xp,JSON.stringify({kind:"cyber",level:attack.knight_level,equipped}),attack.id);
      this.sideQuests.record(attack.user_id,"mothership",null,1,attack.arrives_at);
      db.prepare("UPDATE mothership_events SET hp_remaining=MAX(1,hp_remaining-?) WHERE id=?").run(damage,eventId);
    }
    // Release troops from earlier versions that kept Mother Ship armies in event hospital until closing.
    const held=db.prepare("SELECT * FROM hospital_entries WHERE source='mothership' AND source_id=? AND status='event'").all(eventId);
    for(const row of held){
      const current=this.syncGame(row.user_id,now);if(!current)continue;
      for(const [unit,count] of Object.entries(JSON.parse(row.wounded||"{}")))current.army[unit]=(Number(current.army[unit])||0)+Math.max(0,Number(count)||0);
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),row.user_id);
      db.prepare("UPDATE hospital_entries SET status='healed',recovered_at=? WHERE id=? AND status='event'").run(now,row.id);
    }
    const legacy=db.prepare("SELECT * FROM mothership_hospital WHERE event_id=? AND status IN ('waiting','healing')").all(eventId);
    for(const row of legacy){
      const current=this.syncGame(row.user_id,now);if(!current)continue;
      for(const [unit,count] of Object.entries(JSON.parse(row.wounded||"{}")))current.army[unit]=(Number(current.army[unit])||0)+Math.max(0,Number(count)||0);
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),row.user_id);
      db.prepare("UPDATE mothership_hospital SET status='healed' WHERE id=? AND status IN ('waiting','healing')").run(row.id);
    }
    return due.length;
    })();
  }

  settleMothershipRewards(eventId) {
    return db.transaction(()=>{
    const event=db.prepare("SELECT * FROM mothership_events WHERE id=?").get(eventId);
    if(!event||event.rewards_distributed||Date.now()<event.ends_at)return;
    if(db.prepare("SELECT 1 FROM mothership_attacks WHERE event_id=? AND resolved_at IS NULL LIMIT 1").get(eventId))return;
    const rankings=db.prepare("SELECT a.user_id,u.username,SUM(a.damage) AS damage,COUNT(*) AS attacks FROM mothership_attacks a JOIN player_history_names u ON u.id=a.user_id WHERE a.event_id=? GROUP BY a.user_id ORDER BY damage DESC,MIN(a.launched_at),a.user_id").all(eventId);
    const participants=db.prepare("SELECT DISTINCT user_id FROM mothership_attacks WHERE event_id=?").all(eventId);
    for(const {user_id} of participants){
      const current=this.syncGame(user_id);if(!current)continue;
      const eventHospital=db.prepare("SELECT * FROM hospital_entries WHERE user_id=? AND source='mothership' AND source_id=? AND status='event'").all(user_id,eventId);
      const legacyHospital=db.prepare("SELECT * FROM mothership_hospital WHERE user_id=? AND event_id=? AND status IN ('waiting','healing')").all(user_id,eventId);
      const wounded={};
      for(const row of eventHospital)for(const [unit,count] of Object.entries(JSON.parse(row.wounded||"{}")))wounded[unit]=(Number(wounded[unit])||0)+Number(count||0);
      for(const row of legacyHospital)for(const [unit,count] of Object.entries(JSON.parse(row.wounded||"{}")))wounded[unit]=(Number(wounded[unit])||0)+Number(count||0);
      const rank=rankings.findIndex(row=>row.user_id===user_id)+1;
      const amount=rank<=2?30000:rank===3?20000:10000;
      const resources={Gold:amount,Iron:amount,Water:amount,Solar:amount};
      if(rank>0&&rank<=10){
        db.prepare("INSERT OR IGNORE INTO alien_rewards(user_id) VALUES (?)").run(user_id);
        db.prepare("UPDATE alien_rewards SET bonus_missions=bonus_missions+20 WHERE user_id=?").run(user_id);
        const old=this.getUserEquipment(user_id),inventory=[...(old?.gearInventory||[])],slots=["HELMET","SHIELD","BOOTS","WEAPON","ARMOR","GLOVES"],availableSlots=[...slots];
        for(let n=0;n<3;n++){
          const slotIndex=Math.floor(Math.random()*availableSlots.length),slot=availableSlots.splice(slotIndex,1)[0];
          const rarity="Rare",stars=3,rolled=rollEquipmentBonuses(slot,rarity,stars);
          inventory.push({id:"mothership-"+event.id+"-"+user_id+"-"+n,name:"Plasma "+slot[0]+slot.slice(1).toLowerCase(),slot,rarity,stars,level:1,stats:rolled.stats,effects:rolled.effects,bonusSlots:stars,rarityBonus:rarityBonusPercent[rarity],maximumBonus:50,obtainedFrom:"Attack the Alien Command Ship · Rank "+rank});
        }
        this.saveUserEquipment(user_id,old?.equippedItems||{},inventory,old?.craftingPoints||{});
        awardCrystals(db,user_id,1);
      }
      // Event troops are held as wounded and return automatically when the event closes.
      for(const [unit,count] of Object.entries(wounded))current.army[unit]=(Number(current.army[unit])||0)+Number(count||0);
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),user_id);
      db.prepare("UPDATE hospital_entries SET status='healed',recovered_at=? WHERE user_id=? AND source='mothership' AND source_id=? AND status='event'")
        .run(Date.now(),user_id,eventId);
      db.prepare("UPDATE mothership_hospital SET status='healed' WHERE user_id=? AND event_id=? AND status IN ('waiting','healing')").run(user_id,eventId);
      for(const key of Object.keys(resources))current.resources[key]=(Number(current.resources[key])||0)+Math.ceil(resources[key]);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(current.resources),user_id);
    }
    const leaderboard=rankings.length?rankings.map((row,index)=>`${index+1}. ${row.username} — ${Number(row.damage||0).toLocaleString()} damage · ${row.attacks} attacks / ${index+1}. ${row.username} — ${Number(row.damage||0).toLocaleString()} щети · ${row.attacks} атаки`).join("\n"):"No attacks were recorded. / Няма отчетени атаки.";
    const insertMessage=db.prepare("INSERT INTO player_messages(sender_id,recipient_id,alliance_id,body,sent_at,message_type) VALUES (?,?,NULL,?,?, 'system')");
    const notify=db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?, 'game_message', '', ?)");
    for(const {id:userId} of db.prepare("SELECT id FROM users WHERE id NOT IN (SELECT user_id FROM retired_accounts)").all()){
      const rank=rankings.findIndex(row=>row.user_id===userId)+1;
      const personal=rank?`Your rank: ${rank}. / Твоето място: ${rank}.`:"You did not participate. / Не участва.",
        winnerReward=rank>0&&rank<=10?"Green crystal ×1, 3 random Rare Cyber Knight equipment pieces with 3 bonuses each, +20 Cyber Knight missions. / Зелен кристал ×1, 3 случайни редки предмета за Киберрицаря с по 3 бонуса и +20 мисии на Киберрицаря.":"",
        body=`ATTACK THE ALIEN COMMAND SHIP · FINAL RESULTS / АТАКУВАЙ КОМАНДНИЯ КОРАБ НА ИЗВЪНЗЕМНИТЕ · ФИНАЛНИ РЕЗУЛТАТИ\n\nFINAL RANKING / КЛАСИРАНЕ:\n${leaderboard}\n\nREWARDS / НАГРАДИ:\nRanks 1–2: 30,000 each resource; rank 3: 20,000; other participants: 10,000. / Места 1–2: по 30 000 от всеки ресурс; място 3: по 20 000; останалите участници: по 10 000.\nTop 10: ${winnerReward||"Green crystal ×1, 3 random Rare Cyber Knight equipment pieces with 3 bonuses each, +20 Cyber Knight missions. / Зелен кристал ×1, 3 случайни редки предмета за Киберрицаря с по 3 бонуса и +20 мисии на Киберрицаря."}\n\n${personal}`;
      insertMessage.run(userId,userId,body,Date.now());
      notify.run(userId,Date.now());
    }
    db.prepare("UPDATE mothership_events SET rewards_distributed=1 WHERE id=? AND rewards_distributed=0").run(eventId);
    return true;
    })();
  }

  saturdayInvasionWindow(now=Date.now()) {
    const dayMs=86400000,date=new Date(now),today=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
    const daysUntilSaturday=(6-date.getUTCDay()+7)%7;
    let startsAt=today+daysUntilSaturday*dayMs;
    if(now>=startsAt+dayMs)startsAt+=7*dayMs;
    return {startsAt,endsAt:startsAt+dayMs};
  }

  startSaturdayAllianceInvasion(userId,testAttempt) {
    const now=Date.now(),window=this.saturdayInvasionWindow(now);
    const regularOpen=now>=window.startsAt&&now<window.endsAt;
    const started=db.transaction(()=>{
      const member=db.prepare("SELECT m.alliance_id,m.role,a.name FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.user_id=?").get(userId);
      const test=novaInvasionTestState(member&&{id:member.alliance_id,name:member.name},now);
      if(!regularOpen&&!test)return {error:"The Saturday invasion can only be started on Saturday (UTC)."};
      if(!member)return {error:"Join an alliance before starting the event."};
      if(!canManageAlliance(member.role))return {error:"Only an alliance leader or co-leader can start this event."};
      if(test?.blocked)return {error:"An invasion run is already in progress."};
      if(test&&test.remaining===0)return {error:"No invasion test attempts remain."};
      if(test&&testAttempt!==test.remaining)return {error:"Invasion test attempts changed. Refresh and try again."};
      // Each test has its own season key, so members, reports and wounds remain attached to their original run.
      const seasonKey=test?novaInvasionTestStart+test.total-test.remaining:window.startsAt;
      db.prepare("INSERT OR IGNORE INTO saturday_invasion_seasons(week_start,ends_at,test_only) VALUES (?,?,?)")
        .run(seasonKey,test?novaInvasionTestEnd:window.endsAt,test?1:0);
      const prior=db.prepare("SELECT id FROM saturday_invasion_runs WHERE week_start=? AND alliance_id=?").get(seasonKey,member.alliance_id);
      if(prior)return {error:"Your alliance has already started this Saturday's invasion."};
      const runId=db.prepare("INSERT INTO saturday_invasion_runs(week_start,alliance_id,started_by,started_at) VALUES (?,?,?,?)").run(seasonKey,member.alliance_id,userId,now).lastInsertRowid;
      const members=db.prepare("SELECT user_id FROM alliance_members WHERE alliance_id=?").all(member.alliance_id);
      db.prepare("DELETE FROM player_notifications WHERE kind='saturday_invasion_started' AND recipient_id IN (SELECT user_id FROM alliance_members WHERE alliance_id=?)").run(member.alliance_id);
      const notify=db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?, 'saturday_invasion_started', ?, ?)");
      for(const row of members){
        db.prepare("INSERT INTO saturday_invasion_members(run_id,user_id,next_attack_at) VALUES (?,?,?)").run(runId,row.user_id,now);
        notify.run(row.user_id,member.name,now);
      }
      return {success:true,runId,alliance:member.name,participants:members.length,message:test?"Invasion test started for your alliance.":"Saturday invasion started for your alliance."};
    }).immediate();
    if(started.success)this.resolveSaturdayAllianceInvasions(now);
    return started;
  }

  resolveSaturdayAllianceInvasions(now=Date.now(), arrivalsOnly=false) {
    if (!this.advancingCampaignTimeline) this.advanceCampaignTimeline(now);
    return db.transaction(()=>{
      const events=db.prepare("SELECT r.*,s.ends_at FROM saturday_invasion_runs r JOIN saturday_invasion_seasons s ON s.week_start=r.week_start WHERE r.status='active' AND s.settled=0 ORDER BY r.id").all();
      const cancelPendingAttacks=(runId,userId,at)=>db.prepare("UPDATE saturday_invasion_attacks SET resolved_at=?,result=? WHERE run_id=? AND user_id=? AND resolved_at IS NULL")
        .run(at,JSON.stringify({cancelled:true,eliminated:true}),runId,userId);
      for(const event of events){
        const dueAttacks=db.prepare("SELECT * FROM saturday_invasion_attacks WHERE run_id=? AND resolved_at IS NULL AND arrives_at<=? ORDER BY arrives_at,id").all(event.id,now);
        for(const attack of dueAttacks){
          const at=attack.arrives_at;
          const participant=db.prepare("SELECT * FROM saturday_invasion_members WHERE run_id=? AND user_id=?").get(event.id,attack.user_id);
          if(!participant||participant.eliminated){
            if(participant?.eliminated)cancelPendingAttacks(event.id,attack.user_id,at);
            else db.prepare("UPDATE saturday_invasion_attacks SET resolved_at=?,result=? WHERE id=?").run(at,JSON.stringify({cancelled:true}),attack.id);
            continue;
          }
          const random=missionRandom({id:attack.id,defender_id:attack.user_id,launched_at:attack.launched_at});
          if(invasionBattle.resolve(db,this,event,attack,participant,random))cancelPendingAttacks(event.id,attack.user_id,at);
        }
        const dueMembers=arrivalsOnly||now>=event.ends_at?[]:db.prepare("SELECT * FROM saturday_invasion_members WHERE run_id=? AND eliminated=0 AND support_only=0 AND waves<20 AND next_attack_at<=? ORDER BY user_id").all(event.id,now);
        for(const participant of dueMembers){
          if(db.prepare("SELECT 1 FROM saturday_invasion_attacks WHERE run_id=? AND user_id=? AND resolved_at IS NULL LIMIT 1").get(event.id,participant.user_id))continue;
          const level=participant.waves+1,bases=alienBases.filter(base=>base.level===level);
          const source=bases.length?bases[(Number(participant.user_id)+participant.waves-1)%bases.length]:{x:50,y:50};
          const launchedAt=now,arrivesAt=now+120000;
          db.prepare("INSERT INTO saturday_invasion_attacks(run_id,user_id,level,origin_x,origin_y,launched_at,arrives_at,combat_profile_version) VALUES (?,?,?,?,?,?,?,?)").run(event.id,participant.user_id,level,source.x,source.y,launchedAt,arrivesAt,combatProfileVersion);
          db.prepare("UPDATE saturday_invasion_members SET next_attack_at=? WHERE run_id=? AND user_id=?").run(launchedAt+60000,event.id,participant.user_id);
        }
        const remaining=db.prepare("SELECT COUNT(*) AS n FROM saturday_invasion_members WHERE run_id=? AND eliminated=0 AND support_only=0 AND waves<20").get(event.id).n;
        const inFlight=db.prepare("SELECT COUNT(*) AS n FROM saturday_invasion_attacks WHERE run_id=? AND resolved_at IS NULL").get(event.id).n;
        if(!remaining&&!inFlight){
          db.prepare("UPDATE saturday_invasion_runs SET status='completed',completed_at=? WHERE id=?").run(now,event.id);
          this.recoverEventHospital("saturday-invasion",event.id,now);
        }
      }
      if (arrivalsOnly) return events.length;
      const seasons=db.prepare("SELECT week_start FROM saturday_invasion_seasons WHERE settled=0 AND ends_at<=?").all(now);
      for(const season of seasons)this.settleSaturdayAllianceInvasion(season.week_start);
      return events.length;
    })();
  }

  restartSaturdayAllianceInvasion(userId) {
    const now=Date.now(),window=this.saturdayInvasionWindow(now);
    if(now<window.startsAt||now>=window.endsAt)return {error:"The Saturday invasion can only be restarted on Saturday (UTC)."};
    const reset=db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance before restarting the event."};
      if(!canManageAlliance(member.role))return {error:"Only an alliance leader or co-leader can restart this event."};
      const run=db.prepare("SELECT id FROM saturday_invasion_runs WHERE week_start=? AND alliance_id=?").get(window.startsAt,member.alliance_id);
      if(!run)return {error:"There is no active run to restart."};
      this.recoverEventHospital("saturday-invasion",run.id,now);
      db.prepare("DELETE FROM hospital_entries WHERE source='saturday-invasion' AND source_id=?").run(run.id);
      archiveInvasionRun(run.id);
      db.prepare("DELETE FROM saturday_invasion_attacks WHERE run_id=?").run(run.id);
      db.prepare("DELETE FROM saturday_invasion_members WHERE run_id=?").run(run.id);
      db.prepare("DELETE FROM saturday_invasion_runs WHERE id=?").run(run.id);
      return {success:true,allianceId:member.alliance_id};
    })();
    if(reset.error)return reset;
    const started=this.startSaturdayAllianceInvasion(userId);
    return started.error?started:{...started,restarted:true,message:"Alliance invasion restarted from wave 1."};
  }

  settleSaturdayAllianceInvasion(weekStart) {
    return db.transaction(()=>{
      const season=db.prepare("SELECT * FROM saturday_invasion_seasons WHERE week_start=?").get(weekStart);
      if(!season||season.settled||Date.now()<season.ends_at)return false;
      // Award market points at the existing season reset, including extra test seasons.
      // The season's settled flag and wallet credits commit in the same transaction.
      const marketAwards=db.prepare(`SELECT m.user_id,m.score FROM saturday_invasion_members m
        JOIN saturday_invasion_runs r ON r.id=m.run_id WHERE r.week_start=? AND m.score>=10`).all(weekStart);
      for(const player of marketAwards){
        const points=Math.floor(player.score/10);
        db.prepare("INSERT OR IGNORE INTO alliance_wallets(user_id) VALUES (?)").run(player.user_id);
        db.prepare("UPDATE alliance_wallets SET points=points+? WHERE user_id=?").run(points,player.user_id);
      }
      if(season.test_only){
        const completedAt=Date.now();
        db.prepare("UPDATE saturday_invasion_runs SET status='completed',completed_at=COALESCE(completed_at,?) WHERE week_start=? AND status='active'").run(completedAt,weekStart);
        for(const run of db.prepare("SELECT id FROM saturday_invasion_runs WHERE week_start=?").all(weekStart)){
          db.prepare("UPDATE saturday_invasion_attacks SET resolved_at=?,result=? WHERE run_id=? AND resolved_at IS NULL")
            .run(completedAt,JSON.stringify({cancelled:true}),run.id);
          this.recoverEventHospital("saturday-invasion",run.id,completedAt);
        }
        db.prepare("UPDATE saturday_invasion_seasons SET settled=1 WHERE week_start=?").run(weekStart);
        return true;
      }
      const ranking=db.prepare("SELECT r.alliance_id,a.name,SUM(m.score) AS score FROM saturday_invasion_runs r JOIN alliances a ON a.id=r.alliance_id LEFT JOIN saturday_invasion_members m ON m.run_id=r.id WHERE r.week_start=? GROUP BY r.alliance_id ORDER BY score DESC,a.name COLLATE NOCASE").all(weekStart);
      const prizes=[50000,30000,15000];
      ranking.slice(0,3).forEach((rank,index)=>{
        const prize=prizes[index];
        if(!prize||!rank.score)return;
        const participants=db.prepare("SELECT user_id FROM saturday_invasion_members m JOIN saturday_invasion_runs r ON r.id=m.run_id WHERE r.week_start=? AND r.alliance_id=? AND m.score>0").all(weekStart,rank.alliance_id);
        for(const {user_id} of participants){
          // Persistent idempotency ledger: one prize per player per weekly event.
          // At the Sunday 00:00 UTC reset the prize is deposited into Inventory,
          // so the player can withdraw it whenever they next log in.
          const credited=db.prepare("INSERT OR IGNORE INTO saturday_invasion_reward_ledger (week_start,alliance_id,user_id,rank,amount_each,credited_at) VALUES (?,?,?,?,?,?)").run(weekStart,rank.alliance_id,user_id,index+1,prize,Date.now());
          if(!credited.changes)continue;
          for(const resource of ["Gold","Iron","Water","Solar"])this.addInventoryReward(user_id,"resources",resource,prize);
        }
      });
      // Send each participant a persistent system inbox message with final alliance
      // and individual standings, plus the prize credited to their Inventory.
      // This runs in the same transaction as the reward ledger and season settlement.
      const playerRanking=db.prepare(`SELECT m.user_id,u.username,a.name AS alliance,m.score,m.waves,m.eliminated
        FROM saturday_invasion_members m
        JOIN saturday_invasion_runs r ON r.id=m.run_id
        JOIN alliances a ON a.id=r.alliance_id
        JOIN users u ON u.id=m.user_id
        WHERE r.week_start=?
        ORDER BY m.score DESC,u.username COLLATE NOCASE`).all(weekStart);
      const allianceBoard=ranking.map((row,index)=>`${index+1}. ${row.name} — ${Number(row.score||0).toLocaleString("en-US")} points / точки`).join("\n");
      const playerBoard=playerRanking.map((row,index)=>`${index+1}. ${row.username} (${row.alliance}) — ${Number(row.score||0).toLocaleString("en-US")} points / точки`).join("\n");
      const insertSystem=db.prepare("INSERT INTO player_messages(sender_id,recipient_id,alliance_id,body,sent_at,message_type) VALUES (?,?,NULL,?,?, 'system')");
      const insertNotification=db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?, 'game_message', '', ?)");
      const eventDate=new Date(weekStart).toISOString().slice(0,10);
      for(const player of playerRanking){
        const allianceRank=ranking.findIndex(row=>row.name===player.alliance)+1;
        const playerRank=playerRanking.findIndex(row=>row.user_id===player.user_id)+1;
        const award=db.prepare("SELECT amount_each,rank FROM saturday_invasion_reward_ledger WHERE week_start=? AND user_id=?").get(weekStart,player.user_id);
        const prizeText=award
          ? `${Number(award.amount_each).toLocaleString("en-US")} Gold + ${Number(award.amount_each).toLocaleString("en-US")} Iron + ${Number(award.amount_each).toLocaleString("en-US")} Water + ${Number(award.amount_each).toLocaleString("en-US")} Solar / По ${Number(award.amount_each).toLocaleString("bg-BG")} злато, желязо, вода и слънчева енергия. Added to Inventory / Добавени в Инвентара.`
          : player.score===0?"No resource prize (zero points). / Няма ресурсна награда (нула точки).":
            "No resource prize (alliance outside top 3). / Няма ресурсна награда (алиансът е извън топ 3).";
        const body=`ALIEN INVASION · FINAL RESULTS / ОКОНЧАТЕЛНО КЛАСИРАНЕ
Event / Събитие: ${eventDate} (UTC)

ALLIANCE RANKING / КЛАСИРАНЕ НА АЛИАНСИТЕ:
${allianceBoard}

INDIVIDUAL RANKING / ИНДИВИДУАЛНО КЛАСИРАНЕ:
${playerBoard}

YOUR RESULTS / ТВОИТЕ РЕЗУЛТАТИ:
Player / Играч: ${player.username}
Individual rank / Лично място: #${playerRank}
Personal points / Лични точки: ${Number(player.score||0).toLocaleString("en-US")}
Waves / Вълни: ${player.waves}/20
Alliance / Алианс: ${player.alliance}
Alliance rank / Място на алианса: #${allianceRank}
Alliance points / Алианс точки: ${Number(ranking[allianceRank-1]?.score||0).toLocaleString("en-US")}

YOUR ALLIANCE REWARD / ТВОЯТА НАГРАДА ОТ АЛИАНСА:
${prizeText}
Rewards are distributed per participating player, not once per alliance. / Наградите се дават на всеки участвал играч, а не еднократно на алианса.`;
        insertSystem.run(player.user_id,player.user_id,body,Date.now());
        insertNotification.run(player.user_id,Date.now());
      }
      const completedAt=Date.now();
      db.prepare("UPDATE saturday_invasion_runs SET status='completed',completed_at=COALESCE(completed_at,?) WHERE week_start=? AND status='active'").run(completedAt,weekStart);
      for(const run of db.prepare("SELECT id FROM saturday_invasion_runs WHERE week_start=?").all(weekStart))this.recoverEventHospital("saturday-invasion",run.id,completedAt);
      db.prepare("UPDATE saturday_invasion_seasons SET settled=1 WHERE week_start=? AND settled=0").run(weekStart);
      return true;
    })();
  }

  getSaturdayAllianceInvasion(userId) {
    const now=Date.now(),upcoming=this.saturdayInvasionWindow(now),previous=db.prepare("SELECT MAX(week_start) AS week_start FROM saturday_invasion_seasons WHERE test_only=0 AND week_start<=?").get(now)?.week_start;
    const window=previous&&now<previous+7*86400000?{startsAt:previous,endsAt:previous+86400000}:upcoming;
    const isOpen=now>=window.startsAt&&now<window.endsAt;
    db.prepare("INSERT OR IGNORE INTO saturday_invasion_seasons(week_start,ends_at) VALUES (?,?)").run(window.startsAt,window.endsAt);
    this.resolveSaturdayAllianceInvasions(now);
    const alliance=db.prepare("SELECT a.id,a.name,m.role FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.user_id=?").get(userId)||null;
    const test=novaInvasionTestState(alliance,now);
    const displaySeason=test?(test.run?.week_start??novaInvasionTestStart):window.startsAt;
    const myRun=test?test.run:alliance?db.prepare("SELECT id,status FROM saturday_invasion_runs WHERE week_start=? AND alliance_id=?").get(window.startsAt,alliance.id):null;
    const alliances=db.prepare("SELECT a.id,a.name,r.status,COALESCE(SUM(m.score),0) AS score,COUNT(DISTINCT m.user_id) AS participants,SUM(CASE WHEN m.eliminated=1 THEN 1 ELSE 0 END) AS eliminated FROM saturday_invasion_runs r JOIN alliances a ON a.id=r.alliance_id LEFT JOIN saturday_invasion_members m ON m.run_id=r.id WHERE r.week_start=? GROUP BY a.id,r.status ORDER BY score DESC,a.name COLLATE NOCASE").all(displaySeason).map((row,index)=>({...row,rank:index+1}));
    const players=db.prepare("SELECT u.id AS userId,u.username,m.score,m.waves,m.eliminated,m.defeats,m.support_only AS supportOnly,m.next_attack_at AS nextAttackAt,json_remove(m.last_battle,'$.report','$.owners','$.knights') AS lastBattleJson,r.status AS runStatus,r.alliance_id,a.name AS alliance FROM saturday_invasion_members m JOIN player_history_names u ON u.id=m.user_id JOIN saturday_invasion_runs r ON r.id=m.run_id JOIN alliances a ON a.id=r.alliance_id WHERE r.week_start=? ORDER BY m.score DESC,u.username COLLATE NOCASE").all(displaySeason).map((row,index)=>({...row,lastBattle:row.lastBattleJson?JSON.parse(row.lastBattleJson):null,rank:index+1}));
    if(myRun){
      const points=db.prepare(`SELECT CAST(json_extract(owner.value,'$.userId') AS INTEGER) AS userId,
        report.wave,SUM(CAST(json_extract(owner.value,'$.points') AS INTEGER)) AS points
        FROM saturday_invasion_attacks attack JOIN saturday_invasion_reports report ON report.id=attack.id
        JOIN json_each(report.result,'$.owners') owner WHERE attack.run_id=?
        GROUP BY userId,report.wave ORDER BY report.wave`).all(myRun.id);
      const incoming=db.prepare(`SELECT user_id AS userId,level,arrives_at AS arrivesAt FROM saturday_invasion_attacks
        WHERE run_id=? AND resolved_at IS NULL`).all(myRun.id);
      const attackByUser=new Map(incoming.map(attack=>[attack.userId,attack]));
      const pointsByUser=new Map();
      for(const row of points){
        if(!pointsByUser.has(row.userId))pointsByUser.set(row.userId,[]);
        pointsByUser.get(row.userId).push({wave:row.wave,points:row.points});
      }
      for(const player of players.filter(row=>row.alliance_id===alliance.id)){
        player.incomingAttack=attackByUser.get(player.userId)||null;
        player.wavePoints=pointsByUser.get(player.userId)||[];
      }
    }
    const mine=alliance?players.find(row=>row.userId===userId&&row.alliance_id===alliance.id)||null:null;
    const season=db.prepare("SELECT settled FROM saturday_invasion_seasons WHERE week_start=?").get(window.startsAt);
    const reward=db.prepare("SELECT rank,amount_each AS amountEach,credited_at AS creditedAt FROM saturday_invasion_reward_ledger WHERE week_start=? AND user_id=?").get(window.startsAt,userId)||null;
    const myAttacks=myRun?db.prepare("SELECT id,level,launched_at AS launchedAt,arrives_at AS arrivesAt,resolved_at AS resolvedAt,result FROM saturday_invasion_attacks WHERE run_id=? AND user_id=? AND resolved_at IS NULL ORDER BY id DESC LIMIT 20").all(myRun.id,userId).map(attack=>({...attack,result:attack.result?JSON.parse(attack.result):null})):[];
    const weeklyOpen=now>=upcoming.startsAt&&now<upcoming.endsAt;
    const regularSchedule={
      ...upcoming,
      nextStartsAt:upcoming.startsAt+7*86400000,
      attemptsRemaining:alliance?Number(!weeklyOpen||!myRun):null,
    };
    return {name:"Alien Invasion",regularSchedule,startsAt:test?novaInvasionTestStart:window.startsAt,endsAt:test?novaInvasionTestEnd:window.endsAt,active:!!test||isOpen,settled:!test&&!!season?.settled,reward:test?null:reward,alliance:alliance?{...alliance,run:myRun?{id:myRun.id,status:myRun.status}:null,testAttempts:test?{remaining:test.remaining,total:test.total,blocked:test.blocked}:null,canStart:canManageAlliance(alliance.role)&&(test?test.remaining>0&&!test.blocked:isOpen&&!myRun)}:null,myResult:mine,myAttacks,alliances,players,rewards:[50000,30000,15000].map((amount,index)=>({rank:index+1,resources:amount})),nextStartsAt:now>=window.endsAt?window.startsAt+7*86400000:window.startsAt};
  }

  getInvasionReports(userId,before,unreadOnly=false,inboxOnly=false) {
    const keys=unreadOnly?JSON.stringify(this.getUnreadReports(userId).unreadKeys):inboxOnly?JSON.stringify(this.getReportInboxKeys(userId)):null;
    const rows=db.prepare(`SELECT id,wave AS level,resolved_at AS resolvedAt,result FROM (
      SELECT r.id,r.wave,r.resolved_at,r.result
      FROM saturday_invasion_report_viewers v JOIN saturday_invasion_reports r ON r.id=v.report_id
      WHERE v.user_id=? AND r.id<?
      UNION ALL
      SELECT a.id,a.level,a.resolved_at,a.result FROM saturday_invasion_attacks a
      WHERE a.user_id=? AND a.id<? AND a.resolved_at IS NOT NULL AND a.result IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM saturday_invasion_reports r WHERE r.id=a.id)
    ) WHERE (? IS NULL OR ('invasion:'||id) IN (SELECT value FROM json_each(?)))
      ORDER BY id DESC LIMIT 21`).all(userId,before,userId,before,keys,keys);
    return {reports:rows.slice(0,20).map(row=>({...row,result:JSON.parse(row.result)})),
      nextBefore:rows.length>20?rows[19].id:null};
  }

  getMothershipReports(userId,limit=50) {
    return db.prepare(`SELECT a.id,a.resolved_at,a.damage,a.xp,a.knight_level,a.army,a.formation,a.knight_snapshot,
      a.origin_x,a.origin_y,a.target_x,a.target_y,p.username AS attacker_name
      FROM mothership_attacks a LEFT JOIN player_history_names p ON p.id=a.user_id
      WHERE a.user_id=? AND a.resolved_at IS NOT NULL
      ORDER BY a.resolved_at DESC,a.id DESC LIMIT ?`).all(userId,limit).map(({knight_snapshot,origin_x,origin_y,target_x,target_y,...report})=>({
        ...report,origin:{x:origin_x,y:origin_y},target:target_x==null||target_y==null?legacyShipSite:{x:target_x,y:target_y},
        army:JSON.parse(report.army),formation:JSON.parse(report.formation),
        knights:knight_snapshot?{attacker:JSON.parse(knight_snapshot)}:null
      }));
  }

  getMothershipEvent(userId) {
    const now=Date.now(),weekStart=this.motherWeekStart(now),startsAt=weekStart,endsAt=weekStart+86400000;
    db.prepare("INSERT OR IGNORE INTO mothership_events(week_start,starts_at,ends_at,hp_remaining) VALUES (?,?,?,?)").run(weekStart,startsAt,endsAt,9000000000000000);
    const event=db.prepare("SELECT * FROM mothership_events WHERE week_start=?").get(weekStart);
    this.resolveMothershipAttacks(event.id);
    this.settleMothershipRewards(event.id);
    const attacks=db.prepare("SELECT a.id,a.user_id,u.username,a.origin_x,a.origin_y,a.target_x,a.target_y,a.launched_at,a.arrives_at,a.resolved_at,a.damage,a.xp FROM mothership_attacks a JOIN player_history_names u ON u.id=a.user_id WHERE a.event_id=? ORDER BY a.id").all(event.id);
    for(const attack of attacks){
      attack.target=attack.target_x==null||attack.target_y==null?legacyShipSite:{x:attack.target_x,y:attack.target_y};
    }
    const rankings=db.prepare("SELECT a.user_id,u.username,SUM(a.damage) AS damage,COUNT(*) AS attacks FROM mothership_attacks a JOIN player_history_names u ON u.id=a.user_id WHERE a.event_id=? GROUP BY a.user_id ORDER BY damage DESC,MIN(a.launched_at),a.user_id LIMIT 10").all(event.id);
    const myLaunches=db.prepare("SELECT id,army,formation,combat_profile_version FROM mothership_attacks WHERE user_id=? AND event_id=? AND resolved_at IS NULL").all(userId,event.id);
    for(const launch of myLaunches){
      const attack=attacks.find(row=>row.id===launch.id);
      if(attack)Object.assign(attack,{army:JSON.parse(launch.army),formation:JSON.parse(launch.formation),combatProfileVersion:launch.combat_profile_version});
    }
    const mine=db.prepare("SELECT COUNT(*) AS count FROM mothership_attacks WHERE event_id=? AND user_id=?").get(event.id,userId).count;
    const prestige=db.prepare("SELECT prestige FROM alien_rewards WHERE user_id=?").get(userId)?.prestige||0;
    const scheduleStart=now>=event.ends_at?weekStart+7*86400000:event.starts_at;
    const schedule={startsAt:scheduleStart,endsAt:scheduleStart+event.ends_at-event.starts_at,nextStartsAt:scheduleStart+7*86400000};
    return {id:event.id,serverTime:now,schedule,name:"Attack the Alien Command Ship",startsAt:event.starts_at,endsAt:event.ends_at,active:now>=event.starts_at&&now<event.ends_at,settled:!!event.rewards_distributed,coordinates:getMothershipSite(db),hp:event.hp_remaining,attacksRemaining:Math.max(0,10-mine),myAttacks:mine,prestige,attacks,rankings,nextStartsAt:event.ends_at<=now?weekStart+7*86400000:weekStart+7*86400000};
  }

  launchMothershipAttack(userId,selectedArmy,formation,includeCyberKnight) {
    if(includeCyberKnight!==true)return {error:"Cyber Knight must lead the Alien Command Ship attack."};
    return db.transaction(()=>{
      const now=Date.now(),weekStart=this.motherWeekStart(now),event=db.prepare("SELECT * FROM mothership_events WHERE week_start=?").get(weekStart);
      if(!event||now<event.starts_at||now>=event.ends_at)return {error:"The Alien Command Ship event is not active."};
      this.resolveMothershipAttacks(event.id);
      this.resolveAlienMissions(userId);
      if(this.knightMissionBusy(userId))return {error:"Cyber Knight is already on a mission."};
      const used=db.prepare("SELECT COUNT(*) AS n FROM mothership_attacks WHERE event_id=? AND user_id=?").get(event.id,userId).n;
      if(used>=10)return {error:"All 10 attacks for this weekly event have been used."};
      if(db.prepare("SELECT 1 FROM mothership_attacks WHERE event_id=? AND user_id=? AND resolved_at IS NULL").get(event.id,userId))return {error:"Your Cyber Knight is still travelling to the Alien Command Ship."};
      if(db.prepare("SELECT 1 FROM alien_missions WHERE user_id=? AND returned_at IS NULL").get(userId))return {error:"Your Cyber Knight is already on an Alien Base mission."};
      const current=this.syncGame(userId);if(!current)return {error:"Player not found."};
      const {playerTypes}=require("../shared/combatEngine");
      if(!selectedArmy||typeof selectedArmy!=="object"||Array.isArray(selectedArmy))return {error:"Choose troops."};
      const selected={};let total=0;
      for(const [unit,count] of Object.entries(selectedArmy)){
        if(!Object.hasOwn(playerTypes,unit)||!Number.isSafeInteger(count)||count<0||count>Number(current.army[unit]||0))return {error:"Invalid troop selection."};
        if(count){selected[unit]=count;total+=count;}
      }
      if(!total||armyPopulation(selected)>marchLimit)return {error:"Select troops with a total population between 1 and 50,000."};
      const rows=defaultFormation(),battleFormation=formation||Object.entries(selected).map(([unit,count])=>({unit,count,row:rows[unit]})),tally={};
      if(!Array.isArray(battleFormation)||battleFormation.length>100)return {error:"Invalid formation."};
      for(const group of battleFormation){
        if(!group||!playerTypes[group.unit]||!Number.isSafeInteger(group.count)||group.count<1||!Number.isInteger(group.row)||group.row<1||group.row>4)return {error:"Invalid formation."};
        tally[group.unit]=(tally[group.unit]||0)+group.count;
      }
      if(Object.keys({...selected,...tally}).some(unit=>(selected[unit]||0)!==(tally[unit]||0)))return {error:"Formation does not match selected troops."};
      for(const [unit,count] of Object.entries(selected))current.army[unit]-=count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      const travelMs=armyTravelDuration(30000,selected),origin={x:current.castle.x,y:current.castle.y},arrivesAt=now+travelMs;
      const target=getMothershipSite(db);
      const attack=db.prepare("INSERT INTO mothership_attacks(event_id,user_id,army,formation,origin_x,origin_y,knight_level,launched_at,arrives_at,combat_profile_version,target_x,target_y) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(event.id,userId,JSON.stringify(selected),JSON.stringify(battleFormation),origin.x,origin.y,Number(db.prepare("SELECT knight_level FROM alien_rewards WHERE user_id=?").get(userId)?.knight_level||1),now,arrivesAt,combatProfileVersion,target.x,target.y);
      return {combatProfileVersion,attackId:Number(attack.lastInsertRowid),launchedAt:now,arrivesAt,origin,target,attacksRemaining:9-used,army:selected,formation:battleFormation};
    })();
  }

  getMothershipHospital(userId) {
    const now=Date.now();
    return db.transaction(()=>{
      const complete=db.prepare("SELECT * FROM mothership_hospital WHERE user_id=? AND status='healing' AND heals_at<=?").all(userId,now);
      for(const item of complete){
        const current=this.syncGame(userId);if(!current)continue;
        for(const [unit,count] of Object.entries(JSON.parse(item.wounded)))current.army[unit]=(Number(current.army[unit])||0)+Number(count||0);
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
        db.prepare("UPDATE mothership_hospital SET status='healed' WHERE id=?").run(item.id);
      }
      const entries=db.prepare("SELECT * FROM mothership_hospital WHERE user_id=? AND status IN ('waiting','healing') ORDER BY id").all(userId)
        .map(row=>({...row,wounded:JSON.parse(row.wounded),healingCost:JSON.parse(row.healing_cost)}));
      return {entries};
    })();
  }

  startMothershipHealing() {
    return {error:"Alien Command Ship event wounds are recovered automatically when the event ends."};
  }

  createLabyrinthMap(){
    // A shared underground maze with real cardinal directions and walls.
    const rooms={},size=11,center=5,id=(x,y)=>"room-"+x+"-"+y;
    const directions=[["North",0,-1],["East",1,0],["South",0,1],["West",-1,0]];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)rooms[id(x,y)]={id:id(x,y),x,y,depth:Math.abs(x-center)+Math.abs(y-center),parent:null,children:[],goal:x===10&&y===10};
    const visited=new Set([id(center,center)]),stack=[rooms[id(center,center)]],crypto=require("crypto");
    while(stack.length){
      const room=stack[stack.length-1];
      const choices=directions.map(([direction,dx,dy])=>({direction,x:room.x+dx,y:room.y+dy})).filter(n=>n.x>=0&&n.x<size&&n.y>=0&&n.y<size&&!visited.has(id(n.x,n.y)));
      if(!choices.length){stack.pop();continue;}
      const next=choices[crypto.randomInt(choices.length)],other=rooms[id(next.x,next.y)];
      room.children.push({id:other.id,direction:next.direction});
      const reverse={North:"South",South:"North",East:"West",West:"East"};
      other.children.push({id:room.id,direction:reverse[next.direction]});
      visited.add(other.id);stack.push(other);
    }
    return {rooms,start:id(center,center),goal:id(10,10),version:3};
  }

  getSharedLabyrinth(){
    let world=db.prepare("SELECT maze FROM labyrinth_world WHERE id=1").get();
    if(!world){
      db.prepare("INSERT OR IGNORE INTO labyrinth_world(id,maze) VALUES (1,?)").run(JSON.stringify(this.createLabyrinthMap()));
      world=db.prepare("SELECT maze FROM labyrinth_world WHERE id=1").get();
    }
    const maze=JSON.parse(world.maze);
    if(maze.version===3)return maze;
    // Upgrade the existing common grid without resetting players or their rewards.
    // Keep corridors between rooms already visited by any player.
    const rooms=maze.rooms,allRooms=Object.keys(rooms),neighbors=[["North",0,-1],["East",1,0],["South",0,1],["West",-1,0]],reverse={North:"South",South:"North",East:"West",West:"East"};
    const open=(a,b,direction)=>{
      if(!a.children.some(exit=>exit.id===b.id))a.children.push({id:b.id,direction});
      if(!b.children.some(exit=>exit.id===a.id))b.children.push({id:a.id,direction:reverse[direction]});
    };
    for(const room of Object.values(rooms))room.children=[];
    const existing=db.prepare("SELECT visited FROM labyrinth_players").all();
    for(const player of existing){
      let seen;try{seen=new Set(JSON.parse(player.visited||"[]"));}catch(error){continue;}
      for(const roomId of seen){
        const room=rooms[roomId];if(!room)continue;
        for(const [direction,dx,dy] of neighbors){
          const other=rooms["room-"+(room.x+dx)+"-"+(room.y+dy)];
          if(other&&seen.has(other.id))open(room,other,direction);
        }
      }
    }
    // Connect the remaining areas into the maze without opening every wall.
    const reachable=new Set(),queue=[maze.start];
    while(queue.length){const id=queue.shift();if(reachable.has(id))continue;reachable.add(id);for(const exit of rooms[id]?.children||[])queue.push(exit.id);}
    const crypto=require("crypto");
    while(reachable.size<allRooms.length){
      const candidates=[];
      for(const id of reachable){
        const room=rooms[id];for(const [direction,dx,dy] of neighbors){
          const other=rooms["room-"+(room.x+dx)+"-"+(room.y+dy)];
          if(other&&!reachable.has(other.id))candidates.push({room,other,direction});
        }
      }
      if(!candidates.length)break;
      const choice=candidates[crypto.randomInt(candidates.length)];
      open(choice.room,choice.other,choice.direction);
      const pending=[choice.other.id];
      while(pending.length){const id=pending.pop();if(reachable.has(id))continue;reachable.add(id);for(const exit of rooms[id].children)pending.push(exit.id);}
    }
    maze.version=3;
    db.prepare("UPDATE labyrinth_world SET maze=? WHERE id=1").run(JSON.stringify(maze));
    return maze;
  }

  labyrinthMonster(room){
    return labyrinthMonster(room);
  }

  labyrinthKnight(userId){
    const level=Number(db.prepare("SELECT knight_level FROM alien_rewards WHERE user_id=?").get(userId)?.knight_level||1);
    const row=db.prepare("SELECT combat_hp_bonus FROM labyrinth_players WHERE user_id=?").get(userId);
    const equipped=this.getUserEquipment(userId)?.equippedItems||{};
    const power=name=>forgeSlotPercent(equipped,name);
    const armor=power("ARMOR"),helmet=power("HELMET"),boots=power("BOOTS"),weapon=power("WEAPON"),shield=power("SHIELD"),gloves=power("GLOVES");
    const bonus=Math.max(0,Number(row?.combat_hp_bonus)||0);
    return {level,bonusHp:bonus,maxHp:Math.round((10000+bonus)*(1+armor/100)),attack:Math.round(1000*(1+helmet/100)),healing:boots,enemyAttackReduction:weapon,enemyHpReduction:shield,enemyHealingReduction:gloves,gear:{armor,helmet,boots,weapon,shield,gloves}};
  }

  getPersonalLabyrinthCrystals(userId) {
    const row = db.prepare("SELECT crystals FROM labyrinth_players WHERE user_id=?").get(userId);
    const crystals = JSON.parse(row?.crystals || "{}");
    return Object.fromEntries(["yellow", "blue", "orange", "purple"].map(color => [color, Number(crystals[color]) || 0]));
  }

  getLabyrinthStatus(userId){
    const knightLevel=Number(db.prepare("SELECT knight_level FROM alien_rewards WHERE user_id=?").get(userId)?.knight_level||1);
    const today=new Date().toISOString().slice(0,10);
    let row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);
    if(knightLevel>=7&&!row){
      const maze=this.getSharedLabyrinth();
      db.prepare("INSERT OR IGNORE INTO labyrinth_players(user_id,mission_day,crystal_mission,crystals,maze,current_room,visited) VALUES (?,?,?,?,?,?,?)")
        .run(userId,today,1,JSON.stringify({yellow:0,blue:0,orange:0,purple:0,green:0}),JSON.stringify(maze),maze.start,JSON.stringify([maze.start]));
      row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);
    }
    const rankings=db.prepare("SELECT l.user_id,u.username,l.combat_room,l.combat_hp_bonus,l.medicine_found FROM labyrinth_players l JOIN users u ON u.id=l.user_id ORDER BY l.combat_room DESC,l.combat_hp_bonus DESC LIMIT 50").all().map((entry,index)=>({...entry,rank:index+1}));
    if(knightLevel<7)return {unlocked:false,knightLevel,requiredLevel:7,rankings};
    if(row.mission_day!==today){
      db.prepare("UPDATE labyrinth_players SET mission_day=?,missions_today=0,last_mission_at=0 WHERE user_id=?").run(today,userId);
      row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);
    }
    // Credit Labyrinth green crystals to the same wallet used by alliance donations.
    // Reconcile previously earned Labyrinth crystals once per player, without touching donations.
    db.exec("CREATE TABLE IF NOT EXISTS labyrinth_green_wallet_sync (user_id INTEGER PRIMARY KEY, synced_at INTEGER NOT NULL)");
    const alreadySynced=!!db.prepare("SELECT 1 FROM labyrinth_green_wallet_sync WHERE user_id=?").get(userId);
    const rewardToday=row.combat_reward_day!==today;
    if(rewardToday){
      const daily=JSON.parse(row.crystals||"{}");
      daily.green=(Number(daily.green)||0)+1;
      db.prepare("UPDATE labyrinth_players SET combat_reward_day=?,crystals=? WHERE user_id=?").run(today,JSON.stringify(daily),userId);
      row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);
    }
    const previouslyUncredited=alreadySynced?0:Math.max(0,Number(JSON.parse(row.crystals||"{}").green||0)-(rewardToday?1:0));
    const walletCredit=previouslyUncredited+(rewardToday?1:0);
    if(walletCredit>0)db.prepare("INSERT INTO player_green_crystals(user_id,balance,total_earned) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance,total_earned=total_earned+excluded.total_earned").run(userId,walletCredit,walletCredit);
    if(!alreadySynced)db.prepare("INSERT OR IGNORE INTO labyrinth_green_wallet_sync(user_id,synced_at) VALUES (?,?)").run(userId,Date.now());
    const crystals=JSON.parse(row.crystals||"{}");
    const room=Math.max(1,Math.min(301,Number(row.combat_room)||1));
    return {unlocked:true,version:4,knightLevel,room,stage:Math.min(30,Math.ceil(room/10)),chamber:((room-1)%10)+1,monster:room<=300?this.labyrinthMonster(room):null,finalDoors:room===300?Object.entries(FINAL_DOORS).map(([id,name])=>({id,name})):null,knight:this.labyrinthKnight(userId),missionsToday:Number(row.missions_today||0),missionsPerDay:10,bonusBattles:Number(row.bonus_battles),nextMissionAt:Number(row.last_mission_at||0)+1000,crystals,dailyRewardClaimed:row.combat_reward_day===today,levelCompletedToday:row.combat_level_day===today,medicineFound:room>300,combatLog:JSON.parse(row.combat_log||"[]"),rankings};
  }

  labyrinthBattle(userId,action="status",options={}){
    return db.transaction(()=>{
      const status=this.getLabyrinthStatus(userId);
      if(!status.unlocked)return {error:"Labyrinth is locked."};
      const today=new Date().toISOString().slice(0,10);
      const row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);
      let active;try{active=JSON.parse(row.combat_active||"null");}catch(e){active=null;}
      if(repairFinalFloorBattle(active))db.prepare("UPDATE labyrinth_players SET combat_active=? WHERE user_id=?").run(JSON.stringify(active),userId);
      if(action==="status")return {battle:active,status};
      const expected=options.expectedBattle;
      const {strikes}=options;
      if(strikes!==undefined&&(action!=="strike"||expected===undefined||!Number.isInteger(strikes)||strikes<1||strikes>10)){
        return {error:"Invalid strike batch."};
      }
      if(action==="strike"&&expected!==undefined&&(!active||!expected||
        expected.battleId!==active.battleId||expected.startedAt!==active.startedAt||
        expected.room!==active.room||expected.round!==active.round)){
        return {error:"The battle changed. Review its current state.",battle:active,status};
      }
      if(action==="retreat"){
        if(!active)return {error:"No active battle to leave."};
        db.prepare("UPDATE labyrinth_players SET combat_active='' WHERE user_id=?").run(userId);
        return {battle:null,retreated:true,status:this.getLabyrinthStatus(userId)};
      }
      if(action==="start"){
        if(active)return {error:"Finish the current battle before starting another."};
        const extra=Number(row.missions_today)>=10;
        if(extra&&!row.bonus_battles)return {error:"All 10 daily battles have been used."};
        const progress=Math.max(1,Math.min(301,Number(row.combat_room)||1));
        if(progress>300)return {error:"The final medicine has already been found."};
        const requested=Number(options.room);
        const room=Number.isInteger(requested)&&requested>=1&&requested<progress?requested:progress;

        if(room===300&&!Object.hasOwn(FINAL_DOORS,options.door))return {error:"Choose one of the three doors."};
        const baseMonster=this.labyrinthMonster(room),knight=this.labyrinthKnight(userId);
        const monster=room===300?finalDoorMonster(baseMonster,options.door):baseMonster;
        const now=Date.now(),multiplier=1+this.vipBonus(userId,now)/100;
        active=createBattle(monster,{...knight,attack:Math.round(knight.attack*multiplier),maxHp:Math.round(knight.maxHp*multiplier)},now);
        active.battleId=require("crypto").randomUUID();
        if(options.automatic)active.automaticId=active.battleId;
        db.prepare("UPDATE labyrinth_players SET combat_active=?,missions_today=missions_today+?,bonus_battles=bonus_battles-? WHERE user_id=?").run(JSON.stringify(active),extra?0:1,extra?1:0,userId);
        this.sideQuests.record(userId,"labyrinthStart");
        return {battle:active,status:this.getLabyrinthStatus(userId)};
      }
      if(!["strike","attack","critical","regen","auto"].includes(action)||!active)return {error:"Start a battle first."};
      if(action==="auto"&&(!active.automaticId||options.automaticId!==active.automaticId))return {error:"This automatic battle is no longer active."};
      const {monster}=active;
      let outcome;
      if(action==="auto"){
        // Persist unfinished fights between requests. This is a work budget,
        // independent of the round number and the outcome of the fight.
        for(let step=0;step<64;step++){
          outcome=strikeAutomatically(active);
          if(outcome.error||outcome.victory||outcome.defeat)break;
        }
      }else{
        for(let step=0;step<(strikes??1);step++){
          outcome=strike(active,action==="strike"?"attack":action);
          if(outcome.error||outcome.victory||outcome.defeat)break;
        }
      }
      if(outcome.error)return {error:outcome.error};
      const {victory,defeat}=outcome;
      if(!victory&&!defeat){
        db.prepare("UPDATE labyrinth_players SET combat_active=? WHERE user_id=?").run(JSON.stringify(active),userId);
        return {battle:active,status:this.getLabyrinthStatus(userId)};
      }
      const progress=Math.max(1,Math.min(301,Number(row.combat_room)||1));
      const advances=victory&&active.room===progress&&(active.room!==300||!monster.door||monster.door==="center");
      const nextRoom=advances?Math.min(301,progress+1):progress;
      const gainedHp=victory?Math.max(1,monster.rewardHp??Math.floor(monster.hp/100)):0;
      const completedLevel=advances&&monster.chamber===10;
      const finished=nextRoom>300;
      // One random colored crystal for every victory, including replayed rooms.
      // Defeats and retreats do not grant crystals. Green daily rewards stay separate.
      const crystalColors=["yellow","blue","orange","purple"];
      const crystalReward=victory?crystalColors[require("crypto").randomInt(crystalColors.length)]:null;
      const crystals=JSON.parse(row.crystals||"{}");
      if(crystalReward)crystals[crystalReward]=(Number(crystals[crystalReward])||0)+1;
      db.prepare("UPDATE labyrinth_players SET combat_active='',combat_room=?,combat_hp_bonus=combat_hp_bonus+?,combat_level_day=?,combat_log=?,crystals=?,medicine_found=?,completed_at=? WHERE user_id=?")
        .run(nextRoom,gainedHp,completedLevel?today:row.combat_level_day,JSON.stringify(active.log),JSON.stringify(crystals),finished?1:row.medicine_found,finished?Date.now():row.completed_at,userId);
      return {battle:null,victory,defeat,gainedHp,crystalReward,monster,log:active.log,medicineFound:finished,status:this.getLabyrinthStatus(userId)};
    }).immediate();
  }

  runLabyrinthMission(userId,options={}){
    let automaticId=options.automaticId;
    if(!automaticId){
      const start=this.labyrinthBattle(userId,"start",{room:options.room,door:options.door,automatic:true});
      if(start.error)return start;
      automaticId=start.battle.automaticId;
    }
    const result=this.labyrinthBattle(userId,"auto",{automaticId});
    return {...result,success:!result.error,room:result.battle?.room??result.monster?.room};
  }

  moveLabyrinth(userId,roomId){
    const status=this.getLabyrinthStatus(userId);if(!status.unlocked)return {error:"Reach Cyber Knight level 7 to enter the Labyrinth."};
    return db.transaction(()=>{
      const row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);if(!row)return {error:"Labyrinth state is unavailable."};
      if(Number(row.medicine_found))return {error:"The medicine has already been found."};
      const today=new Date().toISOString().slice(0,10);
      const movesToday=row.moves_day===today?Number(row.moves_today||0):0;
      if(movesToday>=10)return {error:"All 10 Labyrinth moves have been used today. Try again after 00:00 UTC."};
      const maze=this.getSharedLabyrinth(),visited=JSON.parse(row.visited||"[]"),current=maze.rooms[row.current_room];
      const exit=(current?.children||[]).find(option=>option.id===roomId);if(!exit||visited.includes(roomId))return {error:"Choose an unopened neighboring square."};
      const next=maze.rooms[roomId],crystals=JSON.parse(row.crystals||"{}");
      if(next.goal&&!["yellow","blue","orange","purple"].every(color=>Number(crystals[color]||0)>=1))return {error:"Collect at least one crystal of each of the four colors before entering the medicine chamber."};
      visited.push(roomId);const found=!!next.goal,now=Date.now();
      db.prepare("UPDATE labyrinth_players SET current_room=?,visited=?,rooms_opened=rooms_opened+1,deepest_depth=MAX(deepest_depth,?),total_moves=total_moves+1,medicine_found=?,completed_at=?,moves_day=?,moves_today=? WHERE user_id=?")
        .run(roomId,JSON.stringify(visited),Number(next.depth||0),found?1:0,found?now:null,today,movesToday+1,userId);
      return {success:true,medicineFound:found,status:this.getLabyrinthStatus(userId)};
    })();
  }

  backtrackLabyrinth(userId,roomId){
    const status=this.getLabyrinthStatus(userId);if(!status.unlocked)return {error:"Reach Cyber Knight level 7 to enter the Labyrinth."};
    return db.transaction(()=>{
      const row=db.prepare("SELECT * FROM labyrinth_players WHERE user_id=?").get(userId);if(!row)return {error:"Labyrinth state is unavailable."};
      const visited=JSON.parse(row.visited||"[]");if(!visited.includes(roomId))return {error:"You can return only to a square you have already visited."};
      db.prepare("UPDATE labyrinth_players SET current_room=? WHERE user_id=?").run(roomId,userId);
      return {success:true,status:this.getLabyrinthStatus(userId)};
    })();
  }

  getAlienCampaign(userId,reportHistory=false) {
    const mothershipEvent=this.getMothershipEvent(userId);
    const gatheringReports=this.getResourceGatheringReports(userId,reportHistory?-1:50);
    this.resolvePlayerMissions(userId);
    this.resolveAlienMissions(userId);
    const current = this.syncGame(userId);
    const playerMissions=this.getPlayerMissions(userId,reportHistory?-1:20);
    this.resolveSaturdayAllianceInvasions();
    const invasionRoutes=db.prepare(`SELECT attack.id,attack.level,attack.user_id AS targetUserId,target.username AS targetName,attack.origin_x AS originX,attack.origin_y AS originY,attack.launched_at AS launchedAt,attack.arrives_at AS arrivesAt,base.x AS targetX,base.y AS targetY
      FROM saturday_invasion_attacks attack
      JOIN saturday_invasion_members member ON member.run_id=attack.run_id AND member.user_id=attack.user_id
      JOIN saturday_invasion_runs run ON run.id=attack.run_id
      JOIN alliance_members viewer ON viewer.alliance_id=run.alliance_id AND viewer.user_id=?
      JOIN users target ON target.id=attack.user_id
      JOIN base_positions base ON base.user_id=attack.user_id
      WHERE run.status='active' AND member.eliminated=0 AND attack.resolved_at IS NULL AND attack.arrives_at>?
      ORDER BY attack.id DESC`).all(userId,Date.now());
    const scoutMissions = db.prepare("SELECT * FROM scout_missions WHERE user_id=? AND (returned_at IS NULL OR id IN (SELECT id FROM scout_missions WHERE user_id=? ORDER BY id DESC LIMIT 20)) ORDER BY id DESC")
      .all(userId,userId).map(({origin,target,report,...mission})=>{
        const snapshot=report ? JSON.parse(report) : null;
        return {...mission,origin:JSON.parse(origin),target:JSON.parse(target),report:snapshot?.army??snapshot,unitNames:snapshot?.unitNames};
      });

    const row=db.prepare("SELECT highest_defeated FROM alien_campaign WHERE user_id=?").get(userId);
    const highestDefeated=row?.highest_defeated||0;
    const nextLevel=Math.min(20,highestDefeated+1);
    const today=new Date().toISOString().slice(0,10);
    const used=db.prepare("SELECT COUNT(*) AS n FROM alien_missions WHERE user_id=? AND launched_at>=? AND launched_at<? AND json_extract(result,'$.reversal') IS NULL").get(userId,Date.parse(today+"T00:00:00Z"),Date.parse(today+"T00:00:00Z")+86400000).n;
    const missions=db.prepare("SELECT id,level,launched_at,arrives_at,resolved_at,returns_at,returned_at,result,army FROM alien_missions WHERE user_id=@userId AND (@history OR returned_at IS NULL OR id IN (SELECT id FROM alien_missions WHERE user_id=@userId ORDER BY id DESC LIMIT 15)) ORDER BY id DESC").all({userId,history:Number(reportHistory)}).map(({army,result,...m})=>{
      const march=JSON.parse(army);
      const missionResult=result?JSON.parse(result):null;
      if(missionResult&&!missionResult.victory)delete missionResult.equipmentReward;
      return {...m, combatProfileVersion:march.combatProfileVersion, units:march.units, formation:march.formation, cyberKnightLevel:march.cyberKnightLevel, origin:march.origin, target:march.target, result:missionResult};
    });
    const knight=db.prepare("SELECT victories,knight_level,prestige,bonus_missions FROM alien_rewards WHERE user_id=?").get(userId)||{victories:0,knight_level:1,prestige:0,bonus_missions:0};
    const knightBusy=this.knightMissionBusy(userId);
    const reinforcements=this.campaignReinforcements(userId);
    const supportRoutes=reinforcements.filter(row=>(row.recall_at??row.arrives_at)>Date.now());
    const reinforcementSlots=allianceDefense.reserved(db,userId)+allianceDefense.reservedForAttack(db,userId);
    const now=Date.now();
    const invasionRecipients=db.prepare(`SELECT m.user_id FROM saturday_invasion_members m JOIN saturday_invasion_runs r ON r.id=m.run_id
      JOIN alliance_members sender ON sender.user_id=? AND sender.alliance_id=r.alliance_id
      JOIN saturday_invasion_seasons s ON s.week_start=r.week_start
      WHERE m.eliminated=0 AND m.support_only=0 AND r.status='active' AND s.week_start<=? AND s.ends_at>?`)
      .pluck().all(userId,now,now);
    const defenses=Object.keys(alienBaseCombat.levels).map(Number).map(level=>{
      const {army,knight}=this.getAlienDefense(level);
      return {level,army,details:this.alienDefenseDetails(level,knight).snapshot};
    });
    const inventoryItems=JSON.parse(db.prepare("SELECT items FROM inventory_reserves WHERE user_id=?").pluck().get(userId)||"{}");
    const battleItems=Object.fromEntries(alienBattleItems.keys.map(key=>[key,Number(inventoryItems[key])||0]));
    const doubleRewardItems=inventoryItems.alien_double_reward;
    return {cargoLimits:this.tradeLimits(userId,current.structures["Cargo Depot"],Date.now()),vipExpiresAt:current.vipExpiresAt,battleItems,doubleRewardItems:Number(doubleRewardItems||0),alienDefenses:Object.fromEntries(defenses.map(({level,details})=>[level,details])),scoutMissions,playerScoutMissions:this.getPlayerScoutMissions(userId,reportHistory?-1:30),playerMissions,invasionRoutes,supportRoutes,reinforcements,reinforcementSlots,invasionRecipients,rapidDeployment:this.protocolBonus(userId,"Rapid Deployment"),stations:this.getAlienStationStatus(userId),formations:this.getFormations(userId),allianceMineMarch:this.getAllianceMineMarch(userId),tradeModuleLevel:Math.min(3,Number(current.structures["Cargo Depot"]||0)),knightBusy,highestDefeated,nextLevel,defenders:this.getAlienArmy(nextLevel),garrisons:Object.fromEntries(defenses.map(({level,army})=>[level,army])),remaining:Math.max(0,alienMissionRules.dailyLimit-used)+Number(knight.bonus_missions||0),bonusMissions:Number(knight.bonus_missions||0),prestige:Number(knight.prestige||0),used,missions,knightLevel:knight.knight_level,victories:knight.victories,gatheringReports,mothershipEvent};
  }

  getAlienStationStatus(userId){
    const now=Date.now();
    this.resolveStationProjects(now);
    this.resolveStationDefenders(now);
    const eligible=stationRules.eligibleAlliances(db,process.env.ORANGE_EMPIRE_ENABLED==="true");
    const member=db.prepare("SELECT m.alliance_id,m.role,a.name FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.user_id=?").get(userId)||null;
    const personalGreen=Number(db.prepare("SELECT balance FROM player_green_crystals WHERE user_id=?").get(userId)?.balance||0);
    const personalRed=Number(db.prepare("SELECT balance FROM player_red_crystals WHERE user_id=?").get(userId)?.balance||0);
    const bank=member?db.prepare("SELECT green_balance,red_balance FROM alliance_crystal_bank WHERE alliance_id=?").get(member.alliance_id)||{green_balance:0,red_balance:0}:{green_balance:0,red_balance:0};
    const owned=db.prepare("SELECT s.*,a.name AS alliance_name FROM alliance_space_stations s JOIN alliances a ON a.id=s.alliance_id").all();
    const npc=process.env.ORANGE_EMPIRE_ENABLED==="true"?orangeRace.progress(db):null;
    const npcStation=db.prepare("SELECT *,'The Orange Empire' AS alliance_name FROM orange_empire_station").get();
    const ownerByStation=Object.fromEntries([...owned,...(npcStation?[npcStation]:[])].map(row=>[row.station_id,row]));
    const ownStation=owned.find(row=>row.alliance_id===member?.alliance_id)||null;
    const eligibleAlliance=!!member&&eligible.some(row=>row.id===member.alliance_id);
    const defenders=db.prepare("SELECT d.id,d.station_id,d.user_id,u.username,d.army,d.status,d.sent_at,d.arrives_at FROM alliance_station_defenders d JOIN users u ON u.id=d.user_id ORDER BY d.station_id,d.status,d.user_id").all().map(row=>({...row,army:JSON.parse(row.army||"{}")}));
    const myDefenses=ownStation?defenders.filter(row=>row.station_id===ownStation.station_id&&row.user_id===userId):[];
    return {
      earthWinner:earthChapter.winner(db),orangeEmpireRace:npc,required:stationRules.stationGreen,personalGreen,personalRed,allianceGreen:Number(bank.green_balance||0),allianceRed:Number(bank.red_balance||0),
      allianceId:member?.alliance_id||null,allianceName:member?.name||null,allianceRole:member?.role||null,
      eligibleAlliance,rank:eligible.find(row=>row.id===member?.alliance_id)?.rank||null,ownStation:ownStation?.station_id||null,
      canUnlock:canManageAlliance(member?.role)&&eligibleAlliance&&!ownStation&&Number(bank.green_balance||0)>=stationRules.stationGreen,
      canDonate:!!member,canDefend:!!member&&!!ownStation,
      eligibleAlliances:eligible.map(({id,name,points,memberCount,rank})=>({id,name,points:Number(points||0),memberCount:Number(memberCount||0),rank})),
      myDefense:myDefenses[0]||null,myDefenses,maxStationReinforcements:stationReinforcements.maxStationReinforcements,
      stationPopulationCap:stationReinforcements.stationPopulationCap,
      imperialRallies:ownStation?imperialRally.reports(db,ownStation.alliance_id):[],
      stations:spaceStations.map(station=>{
        const owner=ownerByStation[station.id];
        return {...station,locked:!owner,allianceId:owner?.alliance_id||null,allianceName:owner?.alliance_name||null,
          unlockedAt:owner?.unlocked_at||null,protectionUntil:Number(owner?.protection_until||0),protected:Number(owner?.protection_until||0)>now,
          plasmaWallLevel:Number(owner?.plasma_wall_level||0),plasmaWallMaxLevel:20,
          plasmaWallStatus:owner?.plasma_wall_status||"not_started",plasmaWallStartedAt:owner?.plasma_wall_started_at||null,
          plasmaWallCompletesAt:owner?.plasma_wall_status==="building"?Number(owner.plasma_wall_started_at||0)+86400000:null,
          spaceportUnlocked:Number(owner?.plasma_wall_level||0)>=20,
          spaceportStatus:owner?.spaceport_status||"not_started",spaceportStartedAt:owner?.spaceport_started_at||null,
          spaceportCompletesAt:owner?.spaceport_status==="building"?Number(owner.spaceport_started_at||0)+earthChapter.spaceshipDuration:null,
          defenders:defenders.filter(defender=>defender.station_id===station.id)};
      })
    };
  }

  allianceCrystalDonations(userId,before){
    const member=db.prepare("SELECT alliance_id AS id FROM alliance_members WHERE user_id=?").get(userId);
    if(!member)return null;
    const limit=50;
    const rows=before
      ?db.prepare("SELECT id,user_id AS userId,username,kind,amount,donated_at AS at FROM alliance_crystal_donations WHERE alliance_id=? AND id<? ORDER BY id DESC LIMIT ?").all(member.id,before,limit+1)
      :db.prepare("SELECT id,user_id AS userId,username,kind,amount,donated_at AS at FROM alliance_crystal_donations WHERE alliance_id=? ORDER BY id DESC LIMIT ?").all(member.id,limit+1);
    const history=rows.slice(0,limit);
    const result={allianceId:member.id,history,next:rows.length>limit?history.at(-1).id:null};
    if(!before){
      result.totals=db.prepare("SELECT d.user_id AS userId,COALESCE(u.username,d.username) AS username,SUM(CASE WHEN d.kind='green' THEN d.amount ELSE 0 END) AS green,SUM(CASE WHEN d.kind='red' THEN d.amount ELSE 0 END) AS red FROM alliance_crystal_donations d LEFT JOIN users u ON u.id=d.user_id WHERE d.alliance_id=? GROUP BY d.user_id ORDER BY username COLLATE NOCASE,d.user_id").all(member.id);
    }
    return result;
  }

  donateAlienCrystals(userId,kind,amount){
    if(!["green","red"].includes(kind)||!Number.isSafeInteger(amount)||amount<1)return {error:"Choose a positive amount of green or red crystals."};
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance before donating crystals."};
      const table=kind==="green"?"player_green_crystals":"player_red_crystals";
      const column=kind==="green"?"green_balance":"red_balance";
      const personal=db.prepare("SELECT balance FROM "+table+" WHERE user_id=?").get(userId);
      const balance=Number(personal?.balance||0);
      if(amount>balance)return {error:"You do not have that many crystals."};
      db.prepare("UPDATE "+table+" SET balance=balance-? WHERE user_id=?").run(amount,userId);
      db.prepare("INSERT INTO alliance_crystal_bank(alliance_id,"+column+") VALUES (?,?) ON CONFLICT(alliance_id) DO UPDATE SET "+column+"="+column+"+excluded."+column).run(member.alliance_id,amount);
      const bank=db.prepare("SELECT green_balance,red_balance FROM alliance_crystal_bank WHERE alliance_id=?").get(member.alliance_id);
      db.prepare("INSERT INTO alliance_crystal_donations(alliance_id,user_id,username,kind,amount,donated_at) SELECT ?,id,username,?,?,? FROM users WHERE id=?")
        .run(member.alliance_id,kind,amount,Date.now(),userId);
      return {success:true,kind,amount,personalBalance:balance-amount,allianceGreen:Number(bank.green_balance||0),allianceRed:Number(bank.red_balance||0)};
    })();
  }

  resolveStationProjects(now=Date.now()){
    return db.transaction(() => {
      stationRules.finishWall(db,"alliance_space_stations",now);
      stationRules.finishWall(db,"orange_empire_station",now);
      earthChapter.completeSpaceships(db,now);
      return db.prepare("SELECT COUNT(*) AS count FROM alliance_space_stations").get().count;
    }).immediate();
  }

  buildAlienStation(userId,kind){
    if(!["plasma-wall","spaceport"].includes(kind))return {error:"Choose the plasma wall or spaceport."};
    this.resolveStationProjects();
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      if(!member)return {error:"Join an alliance first."};
      if(!canManageAlliance(member.role))return {error:"Only the leader or co-leader can start alliance station construction."};
      const station=db.prepare("SELECT * FROM alliance_space_stations WHERE alliance_id=?").get(member.alliance_id);
      if(!station)return {error:"Unlock a station before starting construction."};
      const bank=db.prepare("SELECT green_balance,red_balance FROM alliance_crystal_bank WHERE alliance_id=?").get(member.alliance_id);
      const project=stationRules.quote(station,kind,bank);
      if(project.error)return project;
      const {statusColumn,startColumn,cost,durationMs,plasmaWallLevel}=project;
      const now=Date.now();
      db.prepare("UPDATE alliance_crystal_bank SET green_balance=green_balance-?,red_balance=red_balance-? WHERE alliance_id=?").run(cost.green,cost.red,member.alliance_id);
      db.prepare("UPDATE alliance_space_stations SET "+statusColumn+"='building',"+startColumn+"=? WHERE station_id=?").run(now,station.station_id);
      return {success:true,kind,startedAt:now,completesAt:now+durationMs,cost,durationMs,plasmaWallLevel};
    }).immediate();
  }

  resolveStationDefenders(now=Date.now()){
    const result=db.prepare("UPDATE alliance_station_defenders SET status='garrison' WHERE status='travelling' AND arrives_at<=?").run(now);
    return result.changes;
  }

  sendStationDefense(userId,stationId,selectedArmy,includeCyberKnight=false){
    if(!Number.isInteger(stationId)||stationId<1||stationId>4)return {error:"Choose a valid station."};
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId);
      const station=db.prepare("SELECT alliance_id,protection_until FROM alliance_space_stations WHERE station_id=?").get(stationId);
      if(!member||!station||member.alliance_id!==station.alliance_id)return {error:"Only members of the owning alliance can reinforce this station."};
      const active = db.prepare("SELECT COUNT(*) FROM alliance_station_defenders WHERE station_id=? AND user_id=?").pluck().get(stationId,userId);
      if(active>=stationReinforcements.maxStationReinforcements)return {error:"You already have three reinforcements at this station."};
      const current=this.syncGame(userId);if(!current)return {error:"Player not found."};
      if(!selectedArmy||typeof selectedArmy!=="object"||Array.isArray(selectedArmy))return {error:"Choose troops."};
      const {playerTypes}=require("../shared/combatEngine");
      const selected={};let total=0;
      for(const [unit,count] of Object.entries(selectedArmy)){
        if(!Object.hasOwn(playerTypes,unit)||!Number.isSafeInteger(count)||count<0||count>Number(current.army[unit]||0))return {error:"Invalid troop selection."};
        if(count){selected[unit]=count;total+=count;}
      }
      const population = armyPopulation(selected);
      if (!total || population > marchLimit) return {error:"Choose available troops within the march population limit."};
      const reserved = stationReinforcements.reservedPopulation(db,stationId);
      if (reserved + population > stationReinforcements.stationPopulationCap) {
        return {error:"The alliance station has insufficient space for this army."};
      }
      if(includeCyberKnight&&this.knightMissionBusy(userId))return {error:"Cyber Knight is already on a mission."};
      for(const [unit,count] of Object.entries(selected))current.army[unit]-=count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      const now=Date.now(),travelMs=this.vipTravel(userId,armyTravelDuration(60000,selected,this.protocolBonus(userId,"Rapid Deployment")),now);
      const march = db.prepare("INSERT INTO alliance_station_defenders(station_id,alliance_id,user_id,army,status,sent_at,arrives_at,knight_level) VALUES (?,?,?,?,'travelling',?,?,?)")
        .run(stationId,member.alliance_id,userId,JSON.stringify(selected),now,now+travelMs,includeCyberKnight?this.knightLevelForReport(userId):0);
      return {success:true,marchId:Number(march.lastInsertRowid),stationId,army:selected,sentAt:now,arrivesAt:now+travelMs,protectedUntil:Number(station.protection_until||0)};
    }).immediate();
  }

  recallStationDefense(userId,stationId,marchId){
    return db.transaction(()=>{
      const marches=db.prepare("SELECT * FROM alliance_station_defenders WHERE station_id=? AND user_id=? ORDER BY id").all(stationId,userId);
      const row=marchId===undefined && marches.length===1 ? marches[0] : marches.find(march=>march.id===marchId);
      if(!row)return {error:"No troops from your base are stationed here."};
      const current=this.syncGame(userId);if(!current)return {error:"Player not found."};
      const army=JSON.parse(row.army||"{}");
      for(const [unit,count] of Object.entries(army))current.army[unit]=(Number(current.army[unit])||0)+Number(count||0);
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      db.prepare("DELETE FROM alliance_station_defenders WHERE id=?").run(row.id);
      return {success:true,army};
    }).immediate();
  }


  unlockAlienStation(userId,stationId){
    if(!Number.isInteger(stationId)||stationId<1||stationId>4)return {error:"Choose one of the four stations."};
    return db.transaction(()=>{
      const member=db.prepare("SELECT m.alliance_id,m.role,a.name FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.user_id=?").get(userId);
      if(!member)return {error:"Join an alliance before unlocking a station."};
      if(!canManageAlliance(member.role))return {error:"Only the leader or co-leader can unlock an alliance station."};
      const eligible=stationRules.eligibleAlliances(db,process.env.ORANGE_EMPIRE_ENABLED==="true");
      if(!eligible.some(row=>row.id===member.alliance_id))return {error:"Only one of the four highest-ranked alliances can unlock a station."};
      if(db.prepare("SELECT 1 FROM alliance_space_stations WHERE alliance_id=?").get(member.alliance_id))return {error:"Your alliance has already unlocked a station."};
      if(stationRules.stationClaimed(db,stationId))return {error:"That station has already been claimed."};
      const bank=db.prepare("SELECT green_balance FROM alliance_crystal_bank WHERE alliance_id=?").get(member.alliance_id);
      if(Number(bank?.green_balance||0)<stationRules.stationGreen)return {error:"Your alliance needs 10,000 donated green crystals."};
      const now=Date.now(),protectionUntil=now+stationRules.wallDuration;
      db.prepare("UPDATE alliance_crystal_bank SET green_balance=green_balance-? WHERE alliance_id=?").run(stationRules.stationGreen,member.alliance_id);
      db.prepare("INSERT INTO alliance_space_stations(station_id,alliance_id,unlocked_at,protection_until) VALUES (?,?,?,?)").run(stationId,member.alliance_id,now,protectionUntil);
      return {success:true,stationId,allianceId:member.alliance_id,allianceName:member.name,unlockedAt:now,protectionUntil};
    }).immediate();
  }

  simulateAlienBattle(userId,level,selectedArmy,formation,mode="current",battleItems={}) {
    if(!alienBattleItems.valid(battleItems))return {error:"Invalid Alien Base item selection."};
    if(!["current","custom"].includes(mode))return {error:"Invalid simulation mode."};
    if(!Number.isInteger(level)||level<1||level>20)return {error:"Choose an alien base level between 1 and 20."};
    if(!selectedArmy||typeof selectedArmy!=="object"||Array.isArray(selectedArmy))return {error:"Choose troops for the simulation."};
    return db.transaction(()=>{
      // Read a synchronized snapshot while discarding all gameplay writes made to obtain it.
      db.exec("SAVEPOINT simulation_snapshot");
      let computed;
      try {
        computed=(()=>{
          const current=this.syncGame(userId,Date.now(),{settlePlayerScouts:false});
          if(!current)return {error:"Player not found."};
          if(Number(current.structures["Combat Simulator"]||0)<1)return {error:"Build the Combat Simulator to level 1 first."};
          const {playerTypes}=require("../shared/combatEngine");
          const selected={};
          let total=0;
          for(const [unit,count] of Object.entries(selectedArmy)){
            if(!Object.hasOwn(playerTypes,unit)||!Number.isSafeInteger(count)||count<0||count>marchLimit||(mode==="current"&&count>Number(current.army[unit]||0)))return {error:"Invalid troop selection."};
            if(count>0){selected[unit]=count;total+=count;}
          }
          if(!total)return {error:"Select at least one unit."};
          if(armyPopulation(selected)>marchLimit)return {error:"A simulation can include at most 50,000 population."};
          if(!Array.isArray(formation)||!formation.length||formation.length>100)return {error:"Choose a formation."};
          const tally={};
          for(const group of formation){
            if(!group||!Object.hasOwn(playerTypes,group.unit)||!Number.isSafeInteger(group.count)||group.count<1||group.count>(selected[group.unit]||0)||!Number.isInteger(group.row)||group.row<1||group.row>4)return {error:"Invalid formation."};
            tally[group.unit]=(tally[group.unit]||0)+group.count;
          }
          if(Object.keys({...selected,...tally}).some(unit=>(selected[unit]||0)!==(tally[unit]||0)))return {error:"Formation does not match the selected troops."};
          const activeBuffs=db.prepare("SELECT kind FROM alliance_market_buffs WHERE user_id=? AND expires_at>?").all(userId,Date.now());
          const alliance=current.allianceBonuses||{};
          const equipped=this.getUserEquipment(userId)?.equippedItems||{};
          const result=this.fightAlienBase(userId,level,selected,formation,equipped,{
            allHealth:(battleItems.alien_stimulator?20:0)+(alliance.health||0)+(current.vipExpiresAt?10:0)+(activeBuffs.some(buff=>buff.kind==="health")?10:0),
            allAttack:(battleItems.alien_stimulator?20:0)+(alliance.attack||0)+(current.vipExpiresAt?10:0)+(activeBuffs.some(buff=>buff.kind==="attack")?10:0),
            unitUpgrades:current.unitUpgrades,
            unitResearch:Object.fromEntries(Object.keys(selected).map(unit=>[unit,alliance.units?.[unit]||{}])),
          });
          Object.assign(result,alienMissionRules.battleWounds(selected,result.survivors,battleItems));
          result.killXp=xpForKills(result.creditedKills?.attacker);
          result.victoryXp=result.victory?Math.floor(level*1000*(1+this.protocolBonus(userId,"Advanced Research")/100)):0;
          result.xpEarned=result.killXp+result.victoryXp;
          return {selected,result};
        })();
      } finally {
        db.exec("ROLLBACK TO simulation_snapshot; RELEASE simulation_snapshot");
      }
      if(computed.error)return computed;
      const {selected,result}=computed;
      const simulatedAt=Date.now();
      const insert=db.prepare("INSERT INTO battle_simulations(user_id,level,army,formation,simulated_at,result) VALUES (?,?,?,?,?,?)")
        .run(userId,level,JSON.stringify(selected),JSON.stringify(formation),simulatedAt,JSON.stringify(result));
      return {simulationId:Number(insert.lastInsertRowid),level,simulatedAt,result,troopsReturned:true};
    })();
  }

  attackAlienBase(userId,level,selectedArmy,formation,includeCyberKnight,targetCoords,useDoubleReward=false,battleItems={}) {
    if(!alienBattleItems.valid(battleItems))return {error:"Invalid Alien Base item selection."};
    if(typeof useDoubleReward!=="boolean")return {error:"Invalid Alien Base reward selection."};
    if(includeCyberKnight!==true)return {error:"Add Cyber Knight before launching the attack."};
    if(!Number.isInteger(level)||level<1||level>20)return {error:"Invalid alien base level."};
    const target=targetCoords===undefined ? undefined : alienBases.find(base=>base.level===level&&base.x===targetCoords?.x&&base.y===targetCoords?.y);
    if(targetCoords!==undefined&&!target)return {error:"Invalid Alien Base coordinates."};
    const launched=db.transaction(()=>{
      const campaign=this.getAlienCampaign(userId);
      if(level>campaign.nextLevel)return {error:"Defeat the previous alien base level first."};
      if(campaign.remaining<=0)return {error:"All 20 daily attacks have been used. Reset is at 00:00 UTC."};
      if(campaign.knightBusy)return {error:"Cyber Knight is already on a mission."};
      if(!selectedArmy||typeof selectedArmy!=="object"||Array.isArray(selectedArmy))return {error:"Choose an army."};
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      const {playerTypes}=require("../shared/combatEngine");
      let total=0;
      for(const [unit,n] of Object.entries(selectedArmy)){
        if(!playerTypes[unit]||!Number.isSafeInteger(n)||n<0||n>Number(current.army[unit]||0))return {error:"Invalid troop selection."};
        total+=n;
      }
      if(!total)return {error:"Select at least one unit."};
      if(armyPopulation(selectedArmy)>marchLimit)return {error:"Cyber Knight can command at most 50,000 population."};
      // Validate formation before reserving any troops.
      // Battle is computed at arrival against the persistent garrison.
      const selected=Object.fromEntries(Object.entries(selectedArmy).filter(([,n])=>n>0));
      const rows=defaultFormation();
      const battleFormation=formation || Object.entries(selected).map(([unit,count])=>({unit,count,row:rows[unit]}));
      if(formation){
        if(!Array.isArray(formation)||formation.length>100)return {error:"Invalid formation."};
        const tally={};
        for(const g of formation){
          if(!g||!playerTypes[g.unit]||!Number.isSafeInteger(g.count)||g.count<=0||!Number.isInteger(g.row)||g.row<1||g.row>4)return {error:"Invalid formation."};
          tally[g.unit]=(tally[g.unit]||0)+g.count;
        }
        if(Object.keys({...selected,...tally}).some(u=>(selected[u]||0)!==(tally[u]||0)))return {error:"Formation does not match selected troops."};
      }
      const selectedItems=alienBattleItems.keys.filter(key=>battleItems[key]);
      if(useDoubleReward)selectedItems.push("alien_double_reward");
      if(selectedItems.length){
        const inventory=this.getInventory(userId);
        if(useDoubleReward&&!(inventory.items.alien_double_reward>0))return {error:"You do not have a Double Alien Base Reward item."};
        if(selectedItems.some(key=>!(inventory.items[key]>0)))return {error:"You do not have the selected battle item."};
        for(const key of selectedItems)inventory.items[key]--;
        db.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run(JSON.stringify(inventory.items),userId);
      }
      for(const [unit,n] of Object.entries(selected))current.army[unit]-=n;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      const now=Date.now();
      // Alien Base battles are instant; player-versus-player march timing is unchanged.
      const travelMs=0;
      const arrivesAt=now+travelMs;
      const activeBuffs = db.prepare("SELECT kind FROM alliance_market_buffs WHERE user_id=? AND expires_at>?").all(userId,now);
      const allianceCombat = {
        units: Object.fromEntries(Object.keys(selected).map(unit => [unit, current.allianceBonuses.units[unit]])),
        attack: current.allianceBonuses.attack + this.vipBonus(userId,now) + (activeBuffs.some(buff => buff.kind==="attack") ? 10 : 0),
        health: current.allianceBonuses.health + this.vipBonus(userId,now) + (activeBuffs.some(buff => buff.kind==="health") ? 10 : 0)
      };
      const origin={x:current.castle.x,y:current.castle.y};
      const allianceId=db.prepare("SELECT alliance_id FROM alliance_members WHERE user_id=?").get(userId)?.alliance_id||null;
      const mission=db.prepare("INSERT INTO alien_missions(user_id,level,army,launched_at,arrives_at) VALUES (?,?,?,?,?)").run(userId,level,JSON.stringify({combatProfileVersion,units:selected,formation:battleFormation,cyberKnightLevel:campaign.knightLevel,allianceCombat,battleItems,unitUpgrades:current.unitUpgrades,allianceId,origin,target,...(useDoubleReward?{rewardMultiplier:2}:{})}),now,arrivesAt);
      if(campaign.used>=alienMissionRules.dailyLimit&&Number(campaign.bonusMissions||0)>0)db.prepare("UPDATE alien_rewards SET bonus_missions=MAX(0,bonus_missions-1) WHERE user_id=?").run(userId);
      return {missionId:Number(mission.lastInsertRowid),level,launchedAt:now,arrivesAt,origin,target,remaining:campaign.remaining-1};
    }).immediate();
    if(!launched.error){
      this.resolveAlienMissions(userId);
    }
    return launched;
  }

  resolveAlienMissions(userId,now=Date.now()) {
    if (!this.advancingCampaignTimeline) this.advanceCampaignTimeline(now);
    return db.transaction(()=>{
      // Resolve Alien Base battles immediately; return survivors in the same transaction.
      const due=db.prepare("SELECT * FROM alien_missions WHERE user_id=? AND resolved_at IS NULL AND arrives_at<=? ORDER BY id").all(userId,now);
      for(const mission of due){
        const armyData=JSON.parse(mission.army);
        const multiplier=armyData.rewardMultiplier===2?2:1;
        const equipped=this.getUserEquipment(userId)?.equippedItems||{};
        const result=this.fightAlienBase(userId,mission.level,armyData.units,armyData.formation,equipped,{
          allHealth:(armyData.allianceCombat?.health||0)+(armyData.battleItems?.alien_stimulator?20:0),
          allAttack:(armyData.allianceCombat?.attack||0)+(armyData.battleItems?.alien_stimulator?20:0),
          unitResearch:armyData.allianceCombat?.units,
          unitUpgrades:armyData.unitUpgrades,
          profileVersion:armyData.combatProfileVersion??legacyCombatProfileVersion,
        });
        if(armyData.cyberKnightLevel){
          result.cyberKnightLevel=armyData.cyberKnightLevel;
          result.knights.attacker.level=armyData.cyberKnightLevel;
        }
        result.participants={
          attacker:this.battleParticipant(userId,armyData.origin),
          defender:{kind:"alien",level:mission.level,coordinates:armyData.target},
        };
        const recovery=alienMissionRules.battleWounds(armyData.units,result.survivors,armyData.battleItems);
        Object.assign(result,recovery);
        const {wounded}=recovery;
        if(multiplier===2)result.rewardMultiplier=2;
        result.killXp=awardHuman(db,userId,xpForKills(result.creditedKills?.attacker));
        result.victoryXp=0;
        result.xpEarned=result.killXp;
        if(Object.keys(wounded).length)this.recordHospitalWounds(userId,"alien-base",mission.id,wounded,"waiting",null,mission.arrives_at);
        if(result.victory){
          // Alien Base equipment is awarded only for a victory.
          const item=alienMissionRules.equipmentReward(mission.level,"alien-"+mission.id);
          const old=this.getUserEquipment(userId);
          const items=[item];
          if(mission.level===20||multiplier===2){
            result.bonusEquipmentReward=alienMissionRules.equipmentReward(mission.level,item.id+"-bonus",{excludeSlot:item.slot});
            items.push(result.bonusEquipmentReward);
          }
          this.saveUserEquipment(userId,old?.equippedItems||{},[...(old?.gearInventory||[]),...items],old?.craftingPoints||{});
          result.equipmentReward=item;
          const crystalQuantity=alienMissionRules.crystalRewardQuantity(mission.level)*multiplier;
          if(crystalQuantity){
            const {green,red}=awardCrystals(db,userId,crystalQuantity,alienMissionRules.crystalRewardColor(mission.level));
            result.greenCrystals=green;
            result.redCrystals=red;
          }
          result.victoryXp=this.awardPlayerXp(userId,mission.level*1000);
          result.xpEarned+=result.victoryXp;
          db.prepare("INSERT INTO alien_campaign(user_id,highest_defeated) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET highest_defeated=MAX(highest_defeated,excluded.highest_defeated)").run(userId,mission.level);
          db.prepare("INSERT OR IGNORE INTO alien_rewards(user_id) VALUES (?)").run(userId);
          db.prepare("UPDATE alien_rewards SET victories=victories+1 WHERE user_id=?").run(userId);
          const rewards=alienMissionRules.secondaryRewards(mission.level,mission.id)
            .map(reward=>({...reward,amount:reward.amount*multiplier}));
          for(const reward of rewards){
            if(reward.type==="crafting"){
              const old=this.getUserEquipment(userId);
              const points={...(old?.craftingPoints||{})};
              points.Universal=(Number(points.Universal)||0)+reward.amount;
              this.saveUserEquipment(userId,old?.equippedItems||{},old?.gearInventory||[],points);
            }else if(reward.type==="resources"){
              for(const key of ["Gold","Iron","Water","Solar"])this.addInventoryReward(userId,"resources",key,reward.amount);
            }else this.addInventoryReward(userId,"army",reward.unit,reward.amount);
          }
          if(mission.level>=11)result.secondaryRewards=rewards;
          else [result.reward]=rewards;
          const landingTokens=alienMissionRules.landingTokenReward(mission.level)*multiplier;
          this.creditTokens(userId,landingTokens);
          result.landingTokens=landingTokens;
        }
        db.prepare("INSERT OR IGNORE INTO alien_rewards(user_id) VALUES (?)").run(userId);
        if(result.victory)db.prepare(`UPDATE alien_rewards SET
          reserve_missions=reserve_missions+CASE WHEN knight_level>=50 THEN 1 ELSE 0 END,
          prestige=prestige+CASE WHEN knight_level<50 THEN 1 ELSE 0 END,
          knight_level=MAX(knight_level,MIN(50,1+CAST((prestige+1)/20 AS INTEGER))) WHERE user_id=?`).run(userId);
        db.prepare("UPDATE alien_missions SET resolved_at=?,returns_at=?,result=? WHERE id=?").run(mission.arrives_at,mission.arrives_at,JSON.stringify(result),mission.id);
        this.sideQuests.record(userId,"alienAttack",mission.level,1,mission.arrives_at);
        if(result.victory)this.sideQuests.record(userId,"alienVictory",mission.level,1,mission.arrives_at);
      }
      const returning=db.prepare("SELECT * FROM alien_missions WHERE user_id=? AND resolved_at IS NOT NULL AND returned_at IS NULL AND returns_at<=?").all(userId,now);
      for(const mission of returning){
        const result=JSON.parse(mission.result);
        const current=this.syncGame(userId,mission.returns_at);
        for(const [unit,n] of Object.entries(result.survivors||{}))current.army[unit]=(current.army[unit]||0)+n;
        for(const [unit,n] of Object.entries(result.medicHealed||{}))current.army[unit]=(current.army[unit]||0)+n;
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
        db.prepare("UPDATE alien_missions SET returned_at=? WHERE id=?").run(mission.returns_at,mission.id);
      }
      return due.length;
    })();
  }



  getTutorial(userId) {
    const current = this.syncGame(userId);
    if (!current) return null;
    const claimed = new Set(db.prepare("SELECT mission_id FROM tutorial_claims WHERE user_id=?").all(userId).map(r => r.mission_id));
    if (current.questClaimed) claimed.add(1);
    if (current.quest2Claimed) claimed.add(2);
    const mineNames = ["Gold Synthesizer", "Iron Driller", "Water Extractor", "Solar Array"];
    const level = name => Number(current.structures[name] || 0);
    const tradeModuleLevel=Math.min(3,level("Cargo Depot"));
    const sentTrade=!!db.prepare("SELECT 1 FROM interbase_trades WHERE sender_id=? LIMIT 1").get(userId) || !!db.prepare("SELECT 1 FROM market_offers WHERE seller_id=? AND status=? AND crystal_trade IS NULL LIMIT 1").get(userId,"accepted");
    const upgradeLabLevel=Math.min(4,level("Upgrade Lab"));
    const troopUpgradeDone=Object.values(current.unitUpgrades||{}).some(stats=>["attack","defense"].some(stat=>Number(stats?.[stat]||1)>1));
    const allocatedProtocols=Object.values(this.playerTalents(userId).talents||{}).some(tier=>Number(tier)>0);
    const inAlliance=!!db.prepare("SELECT 1 FROM alliance_members WHERE user_id=? LIMIT 1").get(userId);
    const formationState = this.getFormations(userId);
    const missions = tutorialMissions.map((m, index) => {
      const previous = tutorialMissions.slice(0, index);
      let progress = 0, target = 1, objectives;
      if (m.kind === "mines") {
        objectives=mineNames.map(name=>({name,progress:level(name),target:m.target}));
        progress=objectives.filter(item=>item.progress>=item.target).length;
        target=objectives.length;
      }
      else if (m.kind === "building") { progress = Math.min(level(m.target),m.level); target = m.level; }
      else if (m.kind === "army") { progress = level("Training Center") >= 1 ? Math.min(m.target,Object.values(current.army).reduce((a,b)=>a+Number(b||0),0)) : 0; target=m.target; }
      else if (m.kind === "units") {
        objectives=["Explorer Trooper","Plasma Bladesman","Railgunner"].map(name=>({name,progress:Number(current.army[name]||0),target:m.target}));
        progress=objectives.reduce((sum,item)=>sum+Math.min(item.target,item.progress),0);
        target=objectives.length*m.target;
      }
      else if (m.kind === "formation") {
        const savedFormation = Object.entries(formationState.presets || {}).some(([slot, rows]) =>
          String(formationState.names?.[slot] || "").trim().length >= 3 &&
          formationUnits.every(unit => Number.isInteger(rows?.[unit]) && rows[unit] >= 1 && rows[unit] <= 4)
        );
        progress = savedFormation ? 1 : 0;
      }
      else if (m.kind === "simulation") {
        const simulatorBuilt = level("Combat Simulator") >= 1;
        const hasSimulation = !!db.prepare("SELECT 1 FROM battle_simulations WHERE user_id=? LIMIT 1").get(userId);
        objectives=[
          {name:"Combat Simulator",progress:Number(simulatorBuilt),target:1},
          {name:"Run a battle simulation",progress:Number(hasSimulation),target:1},
        ];
        progress=objectives.reduce((sum,item)=>sum+item.progress,0);
        target=objectives.length;
      }
      else if (m.kind === "trade") { progress=(tradeModuleLevel>=m.level?1:0)+(sentTrade?1:0); target=2; }
      else if (m.kind === "weaponry") { progress=(upgradeLabLevel>=m.level?1:0)+(troopUpgradeDone?1:0); target=2; }
      else if (m.kind === "protocols") { progress=allocatedProtocols?1:0; target=1; }
      else if (m.kind === "alliance") { progress=inAlliance?1:0; target=1; }
      else if (m.kind === "final") { progress = previous.filter(mission => claimed.has(mission.id)).length; target = previous.length; }
      const completed = progress >= target && m.kind !== "future";
      const unlocked = index === 0 || claimed.has(previous[index - 1].id);
      return {...m,number:index+1,objectives,requiredLevel:m.level,building:m.kind==="building"?m.target:m.kind==="army"?"Training Center":m.kind==="trade"&&tradeModuleLevel<m.level?"Cargo Depot":m.kind==="weaponry"&&upgradeLabLevel<m.level?"Upgrade Lab":null,tradeModuleLevel,tradeSent:sentTrade,upgradeLabLevel,troopUpgradeDone,allocatedProtocols,inAlliance,progress,target,completed,claimed:claimed.has(m.id),unlocked,available:m.kind!=="future"};
    });
    return { missions, resources:current.resources };
  }

  claimableTutorialRewards(userId) {
    const tutorial=this.getTutorial(userId);
    return tutorial?.missions.filter(mission=>mission.unlocked&&mission.available&&mission.completed&&!mission.claimed)
      .map(mission=>mission.id) || [];
  }

  claimTutorialMission(userId, missionId) {
    return db.transaction(() => {
      const tutorial = this.getTutorial(userId);
      if (!tutorial) return {error:"Player progress not found."};
      const mission = tutorial.missions.find(m=>m.id===missionId);
      if (!mission) return {error:"Unknown mission."};
      if (mission.claimed) return {error:"Reward already claimed."};
      if (!mission.unlocked || !mission.completed) return {error:"Mission requirements not completed."};
      const result = db.prepare("INSERT OR IGNORE INTO tutorial_claims(user_id,mission_id) VALUES (?,?)").run(userId,missionId);
      if (!result.changes) return {error:"Reward already claimed."};
      this.creditTokens(userId,100);
      // Tutorial resource rewards are stored in Inventory until the player withdraws them.
      // The claim, token credit and reserve update share this database transaction.
      const inventory = this.getInventory(userId);
      for (const key of ["Gold","Iron","Water","Solar"]) {
        inventory.resources[key] = (Number(inventory.resources[key]) || 0) + mission.reward;
      }
      db.prepare("UPDATE inventory_reserves SET resources=? WHERE user_id=?")
        .run(JSON.stringify(inventory.resources),userId);
      if (missionId===1) db.prepare("UPDATE game_runtime SET quest_claimed=1 WHERE user_id=?").run(userId);
      if (missionId===2) db.prepare("UPDATE game_runtime SET quest2_claimed=1 WHERE user_id=?").run(userId);
      return {inventory,missionId};
    })();
  }

  dailyLoginReward(day) {
    return dailyLoginReward(day);
  }

  getDailyLogin(userId) {
    if (!this.findUserById(userId)) return null;
    return dailyLoginState(db,userId);
  }

  claimDailyLogin(userId) {
    return db.transaction(()=>{
      const state=this.getDailyLogin(userId);
      if (!state) return {error:"Player not found."};
      if (!state.availableCount) return {error:"Today's login reward has already been claimed."};
      const progress=this.syncGame(userId);
      if (!progress) return {error:"Player progress not found."};
      const day=state.nextDay;
      let reward=this.dailyLoginReward(day);
      db.prepare("INSERT INTO daily_login_claims(user_id,day,claimed_date) VALUES (?,?,?)").run(userId,day,state.today);
      if (reward.type==="resources") {
        for(const key of ["Gold","Iron","Water","Solar"]) this.addInventoryReward(userId,"resources",key,reward.amount);
      } else if(reward.type==="army") {
        this.addInventoryReward(userId,"army",reward.label,reward.amount);
      } else if(reward.type==="item") {
        const {items}=this.getInventory(userId);
        items[reward.key]=(Number(items[reward.key])||0)+reward.amount;
        db.prepare("UPDATE inventory_reserves SET items=? WHERE user_id=?").run(JSON.stringify(items),userId);
      } else if(reward.type==="crystals") {
        reward={...reward,colors:awardCrystals(db,userId,reward.amount)};
      } else if(reward.type==="crafting") {
        const gear=this.getUserEquipment(userId);
        const points={...(gear?.craftingPoints||{})};
        points.Universal=(Number(points.Universal)||0)+reward.amount;
        this.saveUserEquipment(userId,gear?.equippedItems||{},gear?.gearInventory||[],points);
      } else {
        const existing=this.getUserEquipment(userId);
        const inventory=existing?.gearInventory||[];
        for (let copy = 1; copy <= reward.amount; copy++) {
          inventory.push({...reward.item,id:reward.item.id+"-"+copy,obtainedFrom:"Daily login day "+day});
        }
        this.saveUserEquipment(userId,existing?.equippedItems||{},inventory,existing?.craftingPoints||{});
      }
      return {day,reward,success:true};
    }).immediate();
  }

  getGameProgress(userId) {
    const current = this.syncGame(userId);
    if (!current) return null;
    return { ...current, lastSaved: new Date(current.serverTime).toISOString() };
  }

  updateGameStats(userId, playTime, resourcesMined, structuresBuilt) {
    try {
      this.statsQueries.updateStats.run(playTime, resourcesMined, structuresBuilt, userId);
      return { success: true };
    } catch (error) {
      throw error;
    }
  }

  getGameStats(userId) {
    try {
      return this.statsQueries.getStats.get(userId);
    } catch (error) {
      throw error;
    }
  }

  dismantleEquipment(userId,itemId) {
    return db.transaction(()=>{
      const equipment=this.getUserEquipment(userId);
      const index=equipment?.gearInventory?.findIndex(item=>item.id===itemId)??-1;
      if(index<0)return {error:"Item not found."};
      const item=equipment.gearInventory[index];
      const slot=String(item.slot||item.type||"").toUpperCase();
      // Dismantling always returns five Universal Forge points per item level,
      // regardless of rarity or which crafting wallet funded its upgrades.
      const level=Math.max(0,Math.min(50,Math.floor(Number(item.level??item.levelRequirement??0)||0)));
      const refund=level*5;
      equipment.craftingPoints.Universal=(Number(equipment.craftingPoints.Universal)||0)+refund;
      equipment.gearInventory.splice(index,1);
      for(const [key,equipped] of Object.entries(equipment.equippedItems||{})){
        if(equipped?.id===itemId)delete equipment.equippedItems[key];
      }
      this.saveUserEquipment(userId,equipment.equippedItems,equipment.gearInventory,equipment.craftingPoints);
      return {equipment,refund,slot,refundedTo:"Universal"};
    })();
  }

  craftEquipment(userId, itemId, expectedLevel) {
    return db.transaction(() => {
      const equipment = this.getUserEquipment(userId);
      const item = equipment?.gearInventory.find(gear => gear.id === itemId);
      if (!item) return {error:"Item not found."};
      const level = Number(item.level ?? item.levelRequirement ?? 0);
      if (level !== expectedLevel) return {error:"Item level changed. Reopen the equipment panel."};
      if (level >= 50) return {error:"Maximum equipment level reached."};
      if (level + 1 > Number(equipment.knightLevel || 1) && Object.values(equipment.equippedItems || {}).some(equipped => equipped?.id === itemId)) return {error:"Upgrade requires Cyber Knight level " + (level + 1) + "."};
      const cost = craftingCosts[String(item.rarity).toLowerCase()];
      if (!Number.isInteger(cost)) return {error:"Unknown equipment rarity."};
      const slot = String(item.slot || item.type || "").toUpperCase();
      if (!["HELMET","SHIELD","BOOTS","WEAPON","ARMOR","GLOVES"].includes(slot)) return {error:"Invalid equipment slot."};
      const points = equipment.craftingPoints;
      const slotPoints = Number(points[slot]) || 0;
      const universal = Number(points.Universal) || 0;
      if (slotPoints + universal < cost) return {error:"Not enough Crafting Points."};
      const fromSlot = Math.min(slotPoints, cost);
      points[slot] = slotPoints - fromSlot;
      points.Universal = universal - (cost - fromSlot);
      item.level = level + 1;
      // Recalculate rarity, effect percentages and visual tier immediately at forge milestones.
      Object.assign(item,normalizeEquipmentItem(item));
      for (const [key, equipped] of Object.entries(equipment.equippedItems)) {
        if (equipped?.id === itemId) equipment.equippedItems[key] = item;
      }
      this.saveUserEquipment(userId, equipment.equippedItems, equipment.gearInventory, points);
      return {equipment};
    })();
  }

  saveEquipmentFromClient(userId, equippedItems, gearInventory, craftingPoints) {
    // The server is authoritative for item rarity, level, bonuses, inventory and forge points.
    // A stale browser payload must never overwrite restored gear or earned rewards.
    const current=this.getUserEquipment(userId);
    if(!current)return {error:"Equipment inventory not found."};
    const knightLevel=Number(current.knightLevel||1),inventory=current.gearInventory||[];
    const selected={};
    for(const [slot,item] of Object.entries(equippedItems||{})){
      if(!item)continue;
      const saved=inventory.find(gear=>gear.id===item.id&&String(gear.slot||gear.type||"").toUpperCase()===slot);
      if(!saved)return {error:"Equipment selection is out of date. Reopen Cyber Knight."};
      if(saved.restorationLocked)return {error:"Restored equipment is temporarily locked for equipping."};
      const required=Math.max(1,Number(saved.level??saved.levelRequirement??1)||1);
      if(knightLevel<required)return {error:`Equipment level ${required} requires Cyber Knight level ${required}.`};
      selected[slot]=saved;
    }
    return this.saveUserEquipment(userId,selected,inventory,current.craftingPoints||{});
  }

  saveUserEquipment(userId, equippedItems, gearInventory, craftingPoints) {
    try {
      const equippedItemsJson = JSON.stringify(equippedItems);
      const gearInventoryJson = JSON.stringify(gearInventory);
      const craftingPointsJson = JSON.stringify(craftingPoints);

      const existing = this.equipmentQueries.getEquipment.get(userId);
      if (existing) {
        this.equipmentQueries.updateEquipment.run(equippedItemsJson, gearInventoryJson, craftingPointsJson, userId);
      } else {
        this.equipmentQueries.saveEquipment.run(userId, equippedItemsJson, gearInventoryJson, craftingPointsJson);
      }
      return { success: true };
    } catch (error) {
      throw error;
    }
  }

  getUserEquipment(userId) {
    try {
      const equipment = this.equipmentQueries.getEquipment.get(userId);
      if (!equipment) return null;
      // Retain a permanent pre-migration snapshot for recovery instead of silently losing originals.
      db.exec("CREATE TABLE IF NOT EXISTS equipment_migration_snapshots (user_id INTEGER PRIMARY KEY, equipped_items TEXT NOT NULL, gear_inventory TEXT NOT NULL, crafting_points TEXT NOT NULL, saved_at TEXT DEFAULT CURRENT_TIMESTAMP)");
      db.prepare("INSERT OR IGNORE INTO equipment_migration_snapshots(user_id,equipped_items,gear_inventory,crafting_points) VALUES (?,?,?,?)").run(userId,equipment.equipped_items,equipment.gear_inventory,equipment.crafting_points);
      const originalEquipped=JSON.parse(equipment.equipped_items||"{}");
      const originalInventory=JSON.parse(equipment.gear_inventory||"[]");
      const isLostAlienReward=item=>{
        const match=/^alien-(\d+)$/.exec(String(item?.id||""));
        if(!match)return false;
        const mission=db.prepare("SELECT result FROM alien_missions WHERE id=? AND user_id=?").get(Number(match[1]),userId);
        if(!mission?.result)return false;
        try{return !JSON.parse(mission.result).victory;}catch{return false;}
      };
      // Recover only verifiable historical levels/rarities from the saved pre-migration snapshot.
      // Never invent a tier for an item with no historical evidence.
      const historical=db.prepare("SELECT equipped_items,gear_inventory FROM equipment_migration_snapshots WHERE user_id=?").get(userId);
      const historicItems=[
        ...JSON.parse(historical?.gear_inventory||"[]"),
        ...Object.values(JSON.parse(historical?.equipped_items||"{}")).filter(Boolean),
        ...Object.values(originalEquipped||{}).filter(Boolean)
      ];
      const rarityRank={Common:0,Uncommon:1,Rare:2,Epic:3,Legendary:4};
      const historicById=new Map();
      for(const item of historicItems){
        if(!item?.id)continue;
        const previous=historicById.get(item.id);
        const rank=rarityRank[item.rarity]??0,previousRank=rarityRank[previous?.rarity]??0;
        if(!previous||rank>previousRank||Number(item.level||0)>Number(previous.level||0))historicById.set(item.id,{
          ...previous,...item,
          rarity:rank>=previousRank?item.rarity:previous.rarity,
          level:Math.max(Number(previous?.level)||1,Number(item.level)||1)
        });
      }
      const gearInventory=(Array.isArray(originalInventory)?originalInventory:[]).map(item=>{
        const historic=historicById.get(item?.id);
        const rank=rarityRank[item?.rarity]??0,historicRank=rarityRank[historic?.rarity]??0;
        const restored=historic?{...item,level:Math.max(Number(item.level)||1,Number(historic.level)||1),rarity:historicRank>rank?historic.rarity:item.rarity,restorationLocked:item.restorationLocked||historicRank>rank||Number(historic.level||1)>Number(item.level||1)}:item;
        return normalizeEquipmentItem(restored);
      });
      const inventoryById=new Map(gearInventory.filter(item=>item?.id).map(item=>[item.id,item]));
      const knight=db.prepare("SELECT knight_level,prestige,reserve_missions FROM alien_rewards WHERE user_id=?").get(userId);
      const knightLevel=knight?.knight_level||1;
      const equippedItems=Object.fromEntries(Object.entries(originalEquipped||{}).flatMap(([slot,item])=>{
        if(!item||isLostAlienReward(item))return [];
        const normalized=inventoryById.get(item.id)||normalizeEquipmentItem(item);
        if(normalized.restorationLocked||Number(normalized.level??normalized.levelRequirement??1)>knightLevel)return [];
        return [[slot,normalized]];
      }));
      if(JSON.stringify(equippedItems)!==JSON.stringify(originalEquipped)||JSON.stringify(gearInventory)!==JSON.stringify(originalInventory)){
        this.equipmentQueries.updateEquipment.run(JSON.stringify(equippedItems),JSON.stringify(gearInventory),equipment.crafting_points,userId);
      }
      return {
        equippedItems,
        gearInventory,
        craftingPoints: JSON.parse(equipment.crafting_points),
        knightLevel,
        prestige:knight?.prestige||0,
        reserveLevel:Math.floor((knight?.reserve_missions||0)/200),
        reserveProgress:(knight?.reserve_missions||0)%200,
        lastUpdated: equipment.last_updated,
      };
    } catch (error) {
      throw error;
    }
  }

  updateUserEquipment(userId, equippedItems, gearInventory, craftingPoints) {
    try {
      const equippedItemsJson = JSON.stringify(equippedItems);
      const gearInventoryJson = JSON.stringify(gearInventory);
      const craftingPointsJson = JSON.stringify(craftingPoints);

      this.equipmentQueries.updateEquipment.run(equippedItemsJson, gearInventoryJson, craftingPointsJson, userId);
      return { success: true };
    } catch (error) {
      throw error;
    }
  }


  getAllianceMineMarches(userId) {
    return db.prepare(`SELECT m.id,m.mode,m.origin_x,m.origin_y,m.launched_at,m.arrives_at,
      m.work,m.gathered,m.capacity,m.population,m.units,m.gathering_started_at,a.id AS mineId,a.x,a.y,a.resource
      FROM alliance_mine_marches m JOIN alliance_mines a ON a.id=m.mine_id
      WHERE m.user_id=? AND m.returned_at IS NULL ORDER BY m.id`).all(userId);
  }

  getAllianceMineMarch(userId) { return this.getAllianceMineMarches(userId)[0] || null; }

  getAllianceMine(userId, includeMap=false) {
    this.settleAllianceMines();
    const member = db.prepare(`SELECT a.id,m.role FROM alliance_members m
      JOIN alliances a ON a.id=m.alliance_id WHERE m.user_id=?`).get(userId);
    const mines = member ? db.prepare("SELECT * FROM alliance_mines WHERE alliance_id=? AND status<>'closed' ORDER BY id").all(member.id) : [];
    const contributions = member ? db.prepare(`SELECT u.id,u.username,SUM(m.work)/${hour}.0 AS points
      FROM alliance_mine_marches m JOIN alliance_mines a ON a.id=m.mine_id
      JOIN users u ON u.id=m.user_id WHERE a.alliance_id=? AND m.work>0
      GROUP BY u.id ORDER BY points DESC,u.id`).all(member.id) : [];
    const now = Date.now();
    const marches = this.getAllianceMineMarches(userId);
    for (const march of marches) {
      const gatheringMine = mines.find(mine=>mine.id===march.mineId && mine.status==="gathering");
      if (march.mode!=="gathering" || !gatheringMine) continue;
      const activeGatherers=db.prepare(`SELECT COUNT(*) AS count FROM alliance_mine_marches
        WHERE mine_id=? AND mode='gathering' AND returned_at IS NULL AND arrives_at<=?`).get(gatheringMine.id,now).count;
      const mineFinishesAt=activeGatherers>0
        ? now+Math.ceil(Math.max(0,Number(gatheringMine.amount))*hour/(2000*activeGatherers)) : Infinity;
      march.gatheringFinishesAt=Math.min(cargoFullAt(march),mineFinishesAt);
    }
    const canRecall = canManageAlliance(member?.role);
    const activeMines = mines.map(mine => {
      const arrivedPopulation = mine.status==="construction" ? db.prepare(
        "SELECT COALESCE(SUM(population),0) AS total FROM alliance_mine_marches WHERE mine_id=? AND returned_at IS NULL AND arrives_at<=?"
      ).get(mine.id,now).total : 0;
      const incomingBuilders = mine.status==="construction" ? db.prepare(
        `SELECT arrives_at AS arrivesAt,SUM(population) AS population FROM alliance_mine_marches
         WHERE mine_id=? AND returned_at IS NULL AND arrives_at>? GROUP BY arrives_at ORDER BY arrives_at`
      ).all(mine.id,now) : [];
      return {...mine,constructionPoints:mine.work/hour,arrivedPopulation,incomingBuilders,measuredAt:now,
        canRecallAll:mine.status==="gathering" && canRecall};
    });
    const state = {
      mines: activeMines,
      active: activeMines[0] || null,
      limit: allianceMineLimit,
      isMember: Boolean(member),
      canPlace: canManageAlliance(member?.role) && mines.length<allianceMineLimit,
      canRecallAll: activeMines[0]?.canRecallAll || false,
      march: marches[0] || null,
      marches,
      contributions,
      constructionGoal: constructionTarget/hour,
    };
    if (!includeMap) return state;
    const allianceMines = db.prepare(`SELECT id,x,y,resource,status,alliance_id FROM alliance_mines
      WHERE status<>'closed' AND alliance_id IS NOT NULL ORDER BY id`).all()
      .map(tile => ({...tile, ally:tile.alliance_id===member?.id, resource:tile.resource.toLowerCase()}));
    return {allianceMine:state, allianceMines};
  }

  notifyAllianceMine(allianceId, kind, now) {
    db.prepare(`INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at)
      SELECT m.user_id,?,a.name,? FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id
      WHERE a.id=?`).run(kind,now,allianceId);
  }

  placeAllianceMine(userId, x, y, resource) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x<1 || x>100 || y<1 || y>100 || !resourceNames.includes(resource)) {
      return {error:"Choose valid mine coordinates and a resource."};
    }
    return db.transaction(() => {
      this.settleAllianceMines();
      const alliance = db.prepare("SELECT alliance_id AS id,role FROM alliance_members WHERE user_id=?").get(userId);
      if (!canManageAlliance(alliance?.role)) return {error:"Only the leader or co-leader can place an alliance mine."};
      const activeCount = db.prepare("SELECT COUNT(*) FROM alliance_mines WHERE alliance_id=? AND status<>'closed'").pluck().get(alliance.id);
      if (activeCount >= allianceMineLimit) return {error:"Your alliance already has two active mines."};
      const objects=placedMapObjects(db);
      if (objects.some(tile=>tile.x===x&&tile.y===y) ||
          [...alienBases,...spaceStations].some(tile => tile.x===x&&tile.y===y)) {
        return {error:"Select an empty map tile."};
      }
      if(objects.some(tile=>touchesTile(tile,x,y))){
        return {error:"Leave at least one empty tile between bases and mines."};
      }
      const site = db.prepare("INSERT INTO alliance_mines(alliance_id,resource,x,y,status) VALUES(?,?,?,?,'construction')").run(alliance.id,resource,x,y);
      this.notifyAllianceMine(alliance.id,"alliance_mine_started",Date.now());
      return {success:true,mineId:Number(site.lastInsertRowid),...this.getMapResources(userId)};
    }).immediate();
  }

  launchAllianceMineMarch(userId, mineId, mode, units) {
    return db.transaction(() => {
      this.settleAllianceMines();
      const mine = db.prepare(`SELECT a.* FROM alliance_mines a JOIN alliance_members m ON m.alliance_id=a.alliance_id
        WHERE a.id=? AND m.user_id=? AND a.status<>'closed'`).get(mineId,userId);
      if (!mine || mine.status!==mode) return {error:"This alliance mine is unavailable for that mission."};
      const active = db.prepare("SELECT 1 FROM alliance_mine_marches WHERE user_id=? AND mine_id=? AND returned_at IS NULL").get(userId,mineId);
      if (active) return {error:"You already have an active march to this alliance mine."};
      const origin = db.prepare("SELECT x,y FROM base_positions WHERE user_id=?").get(userId);
      const current = this.syncGame(userId);
      if (!origin || !current) return {error:"Your base could not be found."};
      const {playerTypes} = require("../shared/combatEngine");
      if (!units || typeof units!=="object" || Array.isArray(units) || Object.entries(units).some(([unit,count]) =>
        !Object.hasOwn(playerTypes,unit) || !Number.isSafeInteger(count) || count<0 || count>Number(current.army[unit]||0))) {
        return {error:"Invalid troop selection."};
      }
      const selected = Object.fromEntries(Object.entries(units).filter(([,count]) => count>0));
      const population = armyPopulation(selected);
      if (population<1 || population>marchLimit) return {error:"Select troops with a total population between 1 and 50,000."};
      const capacity = Math.floor(calculateCargoCapacity(selected));
      if (mode==="gathering" && capacity<1) return {error:"Select troops with cargo capacity."};
      const now = Date.now();
      const distance = Math.hypot(origin.x-mine.x,origin.y-mine.y);
      const arrivesAt = now + this.vipTravel(userId,Math.max(10000,armyTravelDuration(distance*1000,selected,this.protocolBonus(userId,"Rapid Deployment"))),now);
      for (const [unit,count] of Object.entries(selected)) current.army[unit] -= count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      db.prepare(`INSERT INTO alliance_mine_marches
        (mine_id,user_id,mode,units,population,capacity,origin_x,origin_y,launched_at,arrives_at,credited_at,gathering_started_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(mine.id,userId,mode,JSON.stringify(selected),population,capacity,origin.x,origin.y,now,arrivesAt,arrivesAt,mode==="gathering"?arrivesAt:null);
      return {success:true,arrivesAt,...this.getMapResources(userId)};
    }).immediate();
  }

  recordGatheringReturn(userId,mine,resource,amount,units,returnedAt,reason,source="resource") {
    db.prepare(`INSERT INTO resource_gathering_reports(user_id,mine_id,resource,amount,units,returned_at,reason,x,y,source)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(userId,mine.id,resource,amount,units,returnedAt,reason,mine.x,mine.y,source);
    const kind=reason==="alliance_recall"?"alliance_mine_recalled":"gathering_return";
    db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?,?,?,?)")
      .run(userId,kind,resource+" · "+amount,returnedAt);
  }

  returnAllianceMineMarch(mine, march, reason, now) {
    const claimed = db.prepare("UPDATE alliance_mine_marches SET returned_at=? WHERE id=? AND returned_at IS NULL").run(now,march.id);
    if (!claimed.changes) return;
    const current = this.syncGame(march.user_id,now);
    if (!current) throw new Error("Alliance mine march has no base progress.");
    for (const [unit,count] of Object.entries(JSON.parse(march.units))) current.army[unit] = (Number(current.army[unit])||0)+count;
    db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),march.user_id);
    if (march.mode==="gathering") {
      current.resources[mine.resource] = (Number(current.resources[mine.resource])||0)+march.gathered;
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
        .run(JSON.stringify(current.resources),march.user_id);
      this.recordGatheringReturn(march.user_id,mine,mine.resource,march.gathered,march.units,now,reason,"alliance");
    }
  }

  settleAllianceMines(now=Date.now()) {
    if (!this.advancingCampaignTimeline) return this.advanceCampaignTimeline(now);
    return db.transaction(() => {
      const mines = db.prepare(`SELECT * FROM alliance_mines WHERE status<>'closed' AND alliance_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM alliance_mine_marches WHERE mine_id=alliance_mines.id AND returned_at IS NULL)`).all();
      const activeMarches = db.prepare("SELECT * FROM alliance_mine_marches WHERE mine_id=? AND returned_at IS NULL ORDER BY id");
      for (const mine of mines) {
        if (mine.status==="construction") {
          const {credits,remaining,finished,at} = settleWork(mine,activeMarches.all(mine.id),now);
          for (const {march,amount} of credits) {
            if (!amount) continue;
            db.prepare("UPDATE alliance_mine_marches SET work=work+?,credited_at=? WHERE id=?").run(amount,at,march.id);
            db.prepare(`INSERT INTO alliance_wallets(user_id,points,construction_ap_remainder)
              VALUES (@userId,CAST(@work AS INTEGER)/${constructionApUnit},CAST(@work AS INTEGER)%${constructionApUnit})
              ON CONFLICT(user_id) DO UPDATE SET
                points=points+(construction_ap_remainder+CAST(@work AS INTEGER))/${constructionApUnit},
                construction_ap_remainder=(construction_ap_remainder+CAST(@work AS INTEGER))%${constructionApUnit}`)
              .run({userId:march.user_id,work:amount});
          }
          db.prepare("UPDATE alliance_mines SET work=?,status=? WHERE id=?")
            .run(constructionTarget-remaining,finished?"gathering":"construction",mine.id);
          if (!finished) continue;
          db.prepare(`UPDATE alliance_mine_marches SET mode='gathering', gathering_started_at=MAX(arrives_at,?)
            WHERE mine_id=? AND returned_at IS NULL`).run(at,mine.id);
          this.notifyAllianceMine(mine.alliance_id,"alliance_mine_completed",at);
          mine.status="gathering";
        }
        const {credits,remaining,finished,at} = settleWork(mine,activeMarches.all(mine.id),now);
        for (const {march,amount} of credits) {
          march.gathered += amount;
          if (amount>0) db.prepare("UPDATE alliance_mine_marches SET gathered=? WHERE id=?").run(march.gathered,march.id);
          const fullAt = cargoFullAt(march);
          if (finished || (march.gathered>=march.capacity && now>=gatheringStart(march))) {
            const depleted = finished && fullAt>=at;
            this.returnAllianceMineMarch(mine,march,depleted?"depleted":"cargo_full",depleted?at:fullAt);
          }
        }
        db.prepare("UPDATE alliance_mines SET amount=?,status=? WHERE id=?").run(remaining,finished?"closed":"gathering",mine.id);
      }
    }).immediate();
  }

  withdrawAllianceMine(userId, mineId) {
    return db.transaction(() => {
      const now = Date.now();
      this.settleAllianceMines(now);
      const march = db.prepare("SELECT * FROM alliance_mine_marches WHERE user_id=? AND mine_id=? AND returned_at IS NULL").get(userId,mineId);
      if (!march) return {error:"You have no active army at this alliance mine."};
      const mine = db.prepare("SELECT * FROM alliance_mines WHERE id=?").get(march.mine_id);
      this.returnAllianceMineMarch(mine,march,"recalled",now);
      return {success:true};
    }).immediate();
  }

  recallAllAllianceMineArmies(userId,mineId,confirmed) {
    if(confirmed!==true)return {error:"Confirm the recall of all gathering armies first.",status:400};
    if(!Number.isSafeInteger(mineId)||mineId<1)return {error:"Choose an alliance mine.",status:400};
    return db.transaction(()=>{
      const member=db.prepare("SELECT alliance_id,role FROM alliance_members WHERE user_id=?").get(userId);
      if(!canManageAlliance(member?.role))
        return {error:"Only the alliance leader or co-leader can recall all gathering armies.",status:403};
      const mine=db.prepare("SELECT * FROM alliance_mines WHERE id=? AND alliance_id=?").get(mineId,member.alliance_id);
      if(!mine)return {error:"This alliance mine is unavailable for that mission.",status:404};
      const now=Date.now();
      this.settleAllianceMines(now);
      const marches=db.prepare(`SELECT * FROM alliance_mine_marches WHERE mine_id=? AND mode='gathering'
        AND returned_at IS NULL AND arrives_at<=? AND COALESCE(gathering_started_at,arrives_at)<=? ORDER BY id`).all(mine.id,now,now);
      for(const march of marches)this.returnAllianceMineMarch(mine,march,"alliance_recall",now);
      return {success:true,recalled:marches.length};
    }).immediate();
  }

  mineCapacity(userId) {
    const tier=Number(this.playerTalents(userId).talents["Mining Operations"]||0);
    return 4 + [0,1,3,5][Math.max(0,Math.min(3,tier))];
  }

  externalGatheringFinishAt(mine,cargo){
    const start=Math.max(Number(mine.arrives_at)||0,Number(mine.gathering_started_at)||0);
    const rate=Number(mine.gathering_rate)||0;
    const limit=Math.min(Number(mine.amount)||0,Number(cargo)||0);
    if(!start||rate<=0||limit<=0)return null;
    // Use the same temporary boost windows as the real settlement, including their expiry.
    const latest=start+Math.ceil(limit*hour/rate);
    const windows=this.marketBoostWindows(mine.claimed_by,"external",start,latest+1);
    return firstTime(start,latest,at=>boostedDuration(start,at,windows)*rate/hour+1e-9>=limit);
  }

  externalGatheringProgress(mine,now,cargo){
    const start=Math.max(mine.arrives_at,mine.gathering_started_at);
    const limit=Math.min(mine.amount,cargo);
    const windows=this.marketBoostWindows(mine.claimed_by,"external",start,Math.max(start,now));
    const amountAt=at=>boostedDuration(start,at,windows)*mine.gathering_rate/hour;
    const amount=Math.min(limit,Math.floor(amountAt(now)+1e-9));
    const finishAt=now>=start&&amount>=limit ? firstTime(start,now,at=>amountAt(at)+1e-9>=limit) : null;
    return {amount,finishAt};
  }

  settleResourceMines(now=Date.now()) {
    if (!this.advancingCampaignTimeline) return this.advanceCampaignTimeline(now);
    return db.transaction(()=>{
      const active=db.prepare("SELECT * FROM resource_mines WHERE claimed_by IS NOT NULL ORDER BY id").all();
      let settled=0;
      for(const mine of active){
        if(!mine.gathering_started_at || !mine.gathering_rate) continue;
        const units=JSON.parse(mine.gathering_units||"{}");
        const cargo=Math.floor(calculateCargoCapacity(units));
        const {amount:collectedLimit,finishAt}=this.externalGatheringProgress(mine,now,cargo);
        if(finishAt===null) continue;
        const depleted=Number(mine.amount)>0&&collectedLimit===Number(mine.amount);
        const current=this.syncGame(mine.claimed_by,finishAt);
        if(!current)continue;
        const key={gold:"Gold",iron:"Iron",water:"Water",solar:"Solar"}[mine.resource];
        current.resources[key]=(Number(current.resources[key])||0)+collectedLimit;
        for(const [unit,count] of Object.entries(units)){
          current.army[unit]=(Number(current.army[unit])||0)+Number(count||0);
        }
        db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?")
          .run(JSON.stringify(current.resources),mine.claimed_by);
        db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),mine.claimed_by);
        this.recordGatheringReturn(mine.claimed_by,mine,key,collectedLimit,mine.gathering_units||"{}",finishAt,depleted?"depleted":"cargo_full");
        if(depleted){
          this.sideQuests.record(mine.claimed_by,"mine",null,1,finishAt);
          releaseMine(db,mine.id);
        }else{
          releaseMine(db,mine.id,Math.max(0,Number(mine.amount)-collectedLimit));
        }
        settled++;
      }
      orangeEmpireMines.settle(db,now);
      refillIdleMines(db);
      replenishMissingMines(db);
      return settled;
    }).immediate();
  }

  getResourceGatheringReports(userId,limit=50) {
    this.advanceCampaignTimeline();
    return db.prepare(`SELECT id,mine_id AS mineId,resource,amount,units,returned_at AS returnedAt,reason,x,y,source
      FROM resource_gathering_reports WHERE user_id=@userId AND (source='alliance' OR id IN (
        SELECT id FROM resource_gathering_reports WHERE user_id=@userId AND source='resource' ORDER BY id DESC LIMIT @limit))
      ORDER BY id DESC`)
      .all({userId:Number(userId),limit}).map(report=>({...report,units:JSON.parse(report.units||"{}")}));
  }

  getMapResources(userId) {
    this.settleResourceMines();
    const now=Date.now();
    const mines=db.prepare(`SELECT m.id,m.resource,m.x,m.y,m.amount,m.claimed_by,m.launched_at,m.arrives_at,
      m.origin_x,m.origin_y,m.gathering_started_at,m.gathering_rate,m.gathering_units,m.combat_profile_version,
      nm.id IS NOT NULL AS npc_claimed,u.username AS owner
      FROM resource_mines m LEFT JOIN users u ON u.id=m.claimed_by
      LEFT JOIN orange_empire_mine_marches nm ON nm.external_id=m.id ORDER BY m.id`).all().map(mine=>{
        const cargo=Math.floor(calculateCargoCapacity(JSON.parse(mine.gathering_units||"{}")));
        const gathered=mine.claimed_by&&mine.gathering_rate?this.externalGatheringProgress(mine,now,cargo).amount:0;
        return {...mine,amount:Math.max(0,mine.amount-Math.floor(gathered)),...(mine.claimed_by===Number(userId)?{
          gathered,gatheringFinishesAt:mine.gathering_rate?this.externalGatheringFinishAt(mine,cargo):null
        }:{})};
      });
    const activeMineCount=mines.filter(mine=>Number(mine.claimed_by)===Number(userId)).length;
    const alliance = this.getAllianceMine(userId,true);
    return {mines,activeMineCount,gatheringCapacity:this.mineCapacity(userId),...alliance,
      allianceMines:[...alliance.allianceMines,...orangeEmpireMines.mapMine(db)]};
  }

  startGathering(userId,mineId,selectedArmy) {
    return db.transaction(()=>{
      this.settleResourceMines();
      const mine=db.prepare("SELECT * FROM resource_mines WHERE id=?").get(Number(mineId));
      if(!mine) return {error:"Resource mine not found."};
      if(mine.claimed_by || db.prepare("SELECT 1 FROM orange_empire_mine_marches WHERE external_id=?").get(mine.id))
        return {error:"This mine is already being gathered."};
      const activeCount=db.prepare("SELECT COUNT(*) AS count FROM resource_mines WHERE claimed_by=?").get(userId).count;
      const capacity=this.mineCapacity(userId);
      if(activeCount>=capacity)return {error:"All your mine gathering slots are occupied ("+capacity+")."};
      const base=db.prepare("SELECT b.x,b.y,u.username FROM base_positions b JOIN users u ON u.id= b.user_id WHERE b.user_id=?").get(userId);
      if(!base)return {error:"Your base could not be found."};
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      if(!selectedArmy||typeof selectedArmy!=="object"||Array.isArray(selectedArmy))return {error:"Choose troops for the gathering march."};
      const {playerTypes}=require("../shared/combatEngine");
      let total=0;
      for(const [unit,count] of Object.entries(selectedArmy)){
        if(!Object.hasOwn(playerTypes,unit)||!Number.isSafeInteger(count)||count<0||count>Number(current.army[unit]||0))return {error:"Invalid troop selection."};
        total+=count;
      }
      if(!total)return {error:"Select at least one unit for the gathering march."};
      const selected=Object.fromEntries(Object.entries(selectedArmy).filter(([,count])=>count>0));
      if(armyPopulation(selected)>marchLimit)return {error:"A march can contain at most 50,000 population."};
      const now=Date.now(),distance=Math.hypot(base.x-mine.x,base.y-mine.y);
      const travelMs=armyTravelDuration(distance*1000,selected,this.protocolBonus(userId,"Rapid Deployment"));
      const arrivesAt=now+this.vipTravel(userId,Math.max(10000,travelMs),now);
      const rate=1000*(1+this.protocolBonus(userId,"Mining Operations")/100);
      for(const [unit,count] of Object.entries(selected))current.army[unit]-=count;
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      const result=db.prepare("UPDATE resource_mines SET claimed_by=?,launched_at=?,arrives_at=?,origin_x=?,origin_y=?,gathering_started_at=?,gathering_rate=?,gathering_units=?,combat_profile_version=? WHERE id=? AND claimed_by IS NULL AND NOT EXISTS (SELECT 1 FROM orange_empire_mine_marches WHERE external_id=resource_mines.id)")
        .run(userId,now,arrivesAt,base.x,base.y,arrivesAt,rate,JSON.stringify(selected),combatProfileVersion,mine.id);
      if(!result.changes)throw new Error("This mine is already being gathered.");
      const launchedMine=db.prepare("SELECT * FROM resource_mines WHERE id=?").get(mine.id);
      return {success:true,mine:launchedMine,launchedAt:now,arrivesAt,rate,units:selected,activeMineCount:activeCount+1,gatheringCapacity:capacity};
    }).immediate();
  }

  recallGathering(userId,mineId) {
    return db.transaction(()=>{
      const now=Date.now();
      this.settleResourceMines(now);
      const mine=db.prepare("SELECT * FROM resource_mines WHERE id=? AND claimed_by=?").get(Number(mineId),Number(userId));
      if(!mine){
        const map=this.getMapResources(userId);
        return {success:true,completed:true,...map};
      }
      const current=this.syncGame(userId);
      if(!current)return {error:"Player not found."};
      const cargo=Math.floor(calculateCargoCapacity(JSON.parse(mine.gathering_units||"{}")));
      const gathered=mine.gathering_rate?this.externalGatheringProgress(mine,now,cargo).amount:0;
      const resourceKey={gold:"Gold",iron:"Iron",water:"Water",solar:"Solar"}[mine.resource];
      if(resourceKey)current.resources[resourceKey]=(Number(current.resources[resourceKey])||0)+gathered;
      const returnedUnits=JSON.parse(mine.gathering_units||"{}");
      for(const [unit,count] of Object.entries(returnedUnits))current.army[unit]=(Number(current.army[unit])||0)+Number(count||0);
      db.prepare("UPDATE game_progress SET resources=?,last_saved=CURRENT_TIMESTAMP WHERE user_id=?").run(JSON.stringify(current.resources),userId);
      db.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run(JSON.stringify(current.army),userId);
      this.recordGatheringReturn(userId,mine,resourceKey||mine.resource,gathered,JSON.stringify(returnedUnits),now,"recalled");
      db.prepare(`UPDATE resource_mines SET amount=?,claimed_by=NULL,launched_at=NULL,arrives_at=NULL,origin_x=NULL,origin_y=NULL,
        gathering_started_at=NULL,gathering_rate=NULL,gathering_units='{}' WHERE id=? AND claimed_by=?`).run(Math.max(0,Number(mine.amount)-gathered),mine.id,userId);
      return {success:true,returnedUnits,resource:resourceKey,amountCollected:gathered,...this.getMapResources(userId)};
    })();
  }

  fortressSummary(userId,now=Date.now()) { return fortress.summary(db,this,userId,now); }
  fortressStatus(userId,now=Date.now()) { return fortress.status(db,this,userId,now); }
  fortressAttempt(userId,input,now=Date.now()) { return fortress.humanAttempt(db,this,userId,input,now); }
  fortressStrike(userId,input,now=Date.now()) { return fortress.humanStrike(db,userId,input,now); }
  fortressReport(userId,id) { return fortress.report(db,userId,id); }
  tickFortress(now=Date.now()) { return fortress.tick(db,this,now); }

  advanceOrangeEmpire(now) {
    orangeEmpire.advance(db, {
      chooseSpawn: objects => this.chooseSpawn(objects),
      catalog: this.talentCatalog(),
      productionCutover: this.mineProductionCutover,
      garrison: id => {
        const existing = this.getLegacyAlienArmy(id + 10);
        return {
          "Explorer Trooper": existing["Alien Infantry"],
          "Exo-Soldier": existing["Xeno Warrior"],
          Railgunner: existing["Spore Archer"],
          "Plasma Bladesman": existing["Plasma Stalker"],
          "Mech Walker": existing["War Drone"],
          "Missile Carrier": existing["Siege Behemoth"],
          "Nano Shieldman": existing["Praetorian Guard"] || 0
        };
      }
    }, now);
  }

  imperialRallyTarget() { return imperialRally.targetStation(db); }

  scheduleImperialRally(firstSlot,now=Date.now()) {
    return imperialRally.schedule(db,firstSlot,now);
  }

  advanceOrangeEmpireRace(now=Date.now()) { orangeRace.tick(db,now); }

  scheduleOrangeEmpireGathering(now=Date.now()) {
    if (process.env.ORANGE_EMPIRE_ENABLED !== "true") return;
    db.transaction(() => {
      this.advanceCampaignTimeline(now);
      orangeEmpireMines.schedule(db,this.talentCatalog(),now);
    }).immediate();
  }

  sendOrangeEmpireSupport(userId, attackId, units, now=Date.now(), formationSlot,includeCyberKnight=false) {
    if (!Number.isSafeInteger(attackId) || attackId < 1) return {error:"Invalid Orange Empire attack."};
    return orangeEmpireCombat.sendSupport(db,this,userId,attackId,units,now,formationSlot,includeCyberKnight);
  }

  getOrangeEmpireReports(userId) {
    return orangeEmpireCombat.reports(db,userId,-1,true);
  }

  getOrangeEmpireCombat(userId) {
    if (!orangeEmpire.combatEnabled()) return {};
    return {orangeEmpireAttacks:orangeEmpireCombat.mapAttacks(db,userId),
      orangeEmpireReports:orangeEmpireCombat.reports(db,userId)};
  }

  getOrangeEmpireBases() {
    return orangeEmpire.mapBases(db);
  }

  getPublicBases(viewerId=null) {
    const showActivity=Boolean(this.vipExpiry(viewerId));
    return db.prepare(`
      SELECT u.id AS user_id, u.username, b.x, b.y, m.alliance_id,
        COALESCE(t.xp,0) AS player_xp,
        act.last_seen_at AS lastSeenAt,
        CASE WHEN ?-COALESCE(act.last_seen_at,CAST(strftime('%s',u.created_at) AS INTEGER)*1000)>=604800000 THEN 1 ELSE 0 END AS abandoned,
        CASE WHEN f.user_id IS NULL THEN MAX(0,CAST(strftime('%s',u.created_at) AS INTEGER)*1000+604800000-?) ELSE 0 END AS beginner_protection_remaining_ms,
        (SELECT MAX(expires_at) FROM alliance_market_buffs shield
         WHERE shield.user_id=u.id AND shield.kind='protection' AND shield.expires_at>?) AS protected_until
      FROM base_positions b JOIN users u ON u.id = b.user_id
      LEFT JOIN alliance_members m ON m.user_id=u.id
      LEFT JOIN player_talents t ON t.user_id=u.id
      LEFT JOIN player_activity act ON act.user_id=u.id
      LEFT JOIN beginner_protection_forfeits f ON f.user_id=u.id
      ORDER BY u.id
    `).all(Date.now(),Date.now(),Date.now()).map(({lastSeenAt,...row})=>({...row,...staffFields(row.user_id),...(showActivity?{lastSeenAt}:{})}));
  }

  getAllUsers() {
    try {
      return db.prepare("SELECT * FROM users WHERE id NOT IN (SELECT user_id FROM retired_accounts) ORDER BY id").all();
    } catch (error) {
      throw error;
    }
  }

  getAllGameProgress() {
    try {
      return db.prepare("SELECT * FROM game_progress ORDER BY user_id").all();
    } catch (error) {
      throw error;
    }
  }

  getAllGameStats() {
    try {
      return db.prepare("SELECT * FROM game_stats ORDER BY user_id").all();
    } catch (error) {
      throw error;
    }
  }

  getAllUserEquipment() {
    try {
      return db.prepare("SELECT * FROM user_equipment ORDER BY user_id").all();
    } catch (error) {
      throw error;
    }
  }

  getUserCount() {
    try {
      const result = db.prepare("SELECT COUNT(*) as count FROM users WHERE id NOT IN (SELECT user_id FROM retired_accounts)").get();
      return result.count;
    } catch (error) {
      throw error;
    }
  }

  getProgressCount() {
    try {
      const result = db.prepare("SELECT COUNT(*) as count FROM game_progress").get();
      return result.count;
    } catch (error) {
      throw error;
    }
  }

  getStatsCount() {
    try {
      const result = db.prepare("SELECT COUNT(*) as count FROM game_stats").get();
      return result.count;
    } catch (error) {
      throw error;
    }
  }

  getPlayerProfile(userId,viewerId) {
    db.prepare("INSERT OR IGNORE INTO player_profiles (user_id, avatar_id) VALUES (?, 'pilot-m')").run(Number(userId));
    const profile = db.prepare(`SELECT p.avatar_id AS avatarId,a.version AS avatarVersion FROM player_profiles p
      LEFT JOIN player_avatar_images a ON a.user_id=p.user_id WHERE p.user_id=?`).get(Number(userId));
    const publicProfile={...profile,...staffFields(userId),...this.vipActivity(viewerId??null,userId)};
    return earthChapter.winner(db)?.userId===Number(userId) ? {...publicProfile,earthDefender:true} : publicProfile;
  }

  setPlayerAvatar(userId, avatarId) {
    const allowed = new Set(["defender-m","defender-f","attacker-m","attacker-f","farmer-m","farmer-f","scientist-m","scientist-f","pilot-m","pilot-f","doctor-m","doctor-f","engineer-m","engineer-f","tactician-m","tactician-f","leader-m","leader-f"]);
    if (!allowed.has(avatarId)) return {error:"Choose a valid avatar."};
    return db.transaction(()=>{
      const old=this.getPlayerProfile(userId).avatarId;
      db.prepare("UPDATE player_profiles SET avatar_id=? WHERE user_id=?").run(avatarId,Number(userId));
      if(old!==avatarId)this.sideQuests.record(userId,"avatar");
      return this.getPlayerProfile(userId);
    }).immediate();
  }

  canStoreAvatarImages() {
    return playerAvatars.isPersistentRenderDatabase(dbPath);
  }

  setPlayerAvatarImage(userId, image) {
    return db.transaction(()=>{
      const {avatarVersion} = this.getPlayerProfile(userId);
      const version = playerAvatars.store(db,userId,image);
      if (version!==avatarVersion) this.sideQuests.record(userId,"avatar");
      return this.getPlayerProfile(userId);
    }).immediate();
  }

  removePlayerAvatarImage(userId) {
    return db.transaction(()=>{
      db.prepare("DELETE FROM player_avatar_images WHERE user_id=?").run(userId);
      return this.getPlayerProfile(userId);
    }).immediate();
  }

  getPlayerAvatarImage(userId, version) {
    return db.prepare("SELECT image FROM player_avatar_images WHERE user_id=? AND version=?").get(userId,version)?.image;
  }

  getEquipmentCount() {
    try {
      const result = db.prepare("SELECT COUNT(*) as count FROM user_equipment").get();
      return result.count;
    } catch (error) {
      throw error;
    }
  }

  close() {
    db.close();
  }
}

module.exports = DatabaseManager;
