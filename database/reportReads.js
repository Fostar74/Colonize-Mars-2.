function initializeReportReads(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS report_reads (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_key TEXT NOT NULL, PRIMARY KEY(user_id,report_key)
  );
  CREATE TABLE IF NOT EXISTS report_read_version (id INTEGER PRIMARY KEY, started_at INTEGER NOT NULL);`);
  db.prepare("INSERT OR IGNORE INTO report_read_version VALUES (1,?),(2,?)").run(Date.now(),Date.now());
}

// Preserve the previous read markers and report windows while moving new reads to the inbox.
const inbox=`WITH reports(kind,id,at,legacy_read) AS (
  SELECT 'player',id,resolved_at,attacker_seen_at IS NOT NULL
    FROM player_missions WHERE attacker_id=@user AND result IS NOT NULL AND resolved_at IS NOT NULL
  UNION ALL SELECT 'player',id,resolved_at,defender_seen_at IS NOT NULL
    FROM player_missions WHERE defender_id=@user AND result IS NOT NULL AND resolved_at IS NOT NULL
  UNION ALL SELECT 'alien',m.id,m.resolved_at,
    m.resolved_at<(SELECT started_at FROM report_read_version WHERE id=1) AND m.returned_at IS NOT NULL
      AND m.id NOT IN (SELECT id FROM alien_missions WHERE user_id=@user
        AND launched_at<(SELECT started_at FROM report_read_version WHERE id=1) ORDER BY id DESC LIMIT 15)
    FROM alien_missions m WHERE m.user_id=@user AND m.result IS NOT NULL
  UNION ALL SELECT 'mothership',m.id,m.resolved_at,
    m.resolved_at<(SELECT started_at FROM report_read_version WHERE id=1)
      AND m.id NOT IN (SELECT id FROM mothership_attacks WHERE user_id=@user
        AND resolved_at<(SELECT started_at FROM report_read_version WHERE id=1) ORDER BY resolved_at DESC,id DESC LIMIT 50)
    FROM mothership_attacks m WHERE m.user_id=@user AND m.resolved_at IS NOT NULL
  UNION ALL SELECT 'scout',s.id,s.arrives_at,s.arrives_at<(SELECT started_at FROM report_read_version WHERE id=1) AND EXISTS(SELECT 1 FROM player_notifications n WHERE n.recipient_id=@user AND n.kind='espionage_report' AND n.created_at=s.arrives_at AND n.read_at IS NOT NULL)
    FROM player_scout_missions s WHERE s.user_id=@user AND s.report IS NOT NULL
  UNION ALL SELECT 'gathering',g.id,g.returned_at,g.returned_at<(SELECT started_at FROM report_read_version WHERE id=1) AND NOT EXISTS(SELECT 1 FROM player_notifications n WHERE n.recipient_id=@user AND n.kind IN ('gathering_return','alliance_mine_recalled') AND n.created_at=g.returned_at AND n.read_at IS NULL)
    FROM resource_gathering_reports g WHERE g.user_id=@user
  UNION ALL SELECT 'trade',m.id,m.sent_at,m.sent_at<(SELECT started_at FROM report_read_version WHERE id=2) AND NOT EXISTS (
    SELECT 1 FROM player_notifications n WHERE n.recipient_id=@user AND n.kind='trade_message' AND n.created_at=m.sent_at AND n.read_at IS NULL)
    FROM player_messages m WHERE m.recipient_id=@user AND m.message_type='trade'
  UNION ALL SELECT 'orange',a.id,a.arrives_at,a.arrives_at<(SELECT started_at FROM report_read_version WHERE id=1)
    FROM orange_empire_attacks a WHERE a.result IS NOT NULL AND (a.player_id=@user OR EXISTS (SELECT 1 FROM orange_empire_support s WHERE s.attack_id=a.id AND s.sender_id=@user) OR EXISTS (SELECT 1 FROM json_each(a.result,'$.defenseRewards') WHERE json_extract(value,'$.userId')=@user) OR (a.station_id IS NOT NULL AND EXISTS (SELECT 1 FROM json_each(a.result,'$.contingentSurvivors') WHERE CAST(key AS INTEGER)=@user)))
  UNION ALL SELECT 'invasion',r.id,r.resolved_at,r.resolved_at<(SELECT started_at FROM report_read_version WHERE id=1)
    FROM saturday_invasion_report_viewers v JOIN saturday_invasion_reports r ON r.id=v.report_id WHERE v.user_id=@user
  UNION ALL SELECT 'invasion',a.id,a.resolved_at,a.resolved_at<(SELECT started_at FROM report_read_version WHERE id=1)
    FROM saturday_invasion_attacks a WHERE a.user_id=@user AND a.result IS NOT NULL AND a.resolved_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM saturday_invasion_reports r WHERE r.id=a.id)
), inbox AS (SELECT DISTINCT kind,id,at,legacy_read,kind||':'||id AS report_key FROM reports
  ORDER BY at DESC,id DESC,kind LIMIT 100)`;
const unread="legacy_read=0 AND NOT EXISTS (SELECT 1 FROM report_reads r WHERE r.user_id=@user AND r.report_key=inbox.report_key)";
const categories=new Set(["player","alien","mothership","scout","gathering","trade","orange","invasion"]);
const validCategory=value=>categories.has(value);
const validKey=key=>typeof key==="string"&&/^(player|alien|mothership|scout|gathering|trade|orange|invasion):[1-9]\d{0,15}$/.test(key);
function inboxKeys(db,user) {
  return db.prepare(inbox+" SELECT report_key FROM inbox").pluck().all({user});
}

function unreadReports(db,user) {
  const unreadKeys=db.prepare(inbox+" SELECT report_key FROM inbox WHERE "+unread).pluck().all({user});
  const economy=unreadKeys.filter(key=>key.startsWith("gathering:")||key.startsWith("trade:")).length;
  return {unreadKeys,combat:unreadKeys.length-economy,economy};
}

function readReports(db,user,{all=false,keys=[],category}={}) {
  return db.transaction(()=>{
    const params={user,keys:JSON.stringify(keys.filter(validKey)),category:validCategory(category)?category:null,now:Date.now()};
    const selection=all?"1":validCategory(category)?"inbox.kind=@category":"report_key IN (SELECT value FROM json_each(@keys))";
    db.prepare(inbox+" INSERT OR IGNORE INTO report_reads(user_id,report_key) SELECT @user,report_key FROM inbox WHERE "+selection).run(params);
    if(all){
      db.prepare(`UPDATE player_notifications SET read_at=@now WHERE recipient_id=@user AND read_at IS NULL
        AND kind IN ('espionage_report','gathering_return','alliance_mine_recalled','trade_message')`).run(params);
    }else{
      db.prepare(inbox+` UPDATE player_notifications SET read_at=@now WHERE recipient_id=@user AND read_at IS NULL
        AND EXISTS (SELECT 1 FROM inbox WHERE ${selection} AND at=player_notifications.created_at AND
          ((inbox.kind='scout' AND player_notifications.kind='espionage_report') OR
           (inbox.kind='trade' AND player_notifications.kind='trade_message') OR
           (inbox.kind='gathering' AND player_notifications.kind IN ('gathering_return','alliance_mine_recalled'))))`).run(params);
    }
    return unreadReports(db,user);
  }).immediate();
}

module.exports={initializeReportReads,unreadReports,readReports,validCategory,inboxKeys};
