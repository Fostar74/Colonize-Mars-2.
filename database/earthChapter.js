const {spaceshipDuration,orangeId}=require("./earthStationRules");

function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS earth_chapter_winner (
    chapter INTEGER PRIMARY KEY CHECK(chapter=1),
    station_id INTEGER NOT NULL,
    alliance_id INTEGER NOT NULL,
    alliance_name TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id),
    completed_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS earth_chapter_orange_winner (
    chapter INTEGER PRIMARY KEY CHECK(chapter=1),
    station_id INTEGER NOT NULL,
    alliance_name TEXT NOT NULL,
    completed_at INTEGER NOT NULL
  )`);
}

function completeSpaceships(db, now) {
  db.transaction(()=>{
    const due = db.prepare(`SELECT s.station_id,s.spaceport_started_at,a.id AS alliance_id,a.name,0 AS npc
      FROM alliance_space_stations s JOIN alliances a ON a.id=s.alliance_id
      WHERE s.spaceport_status='building' AND s.spaceport_started_at<=@cutoff
      UNION ALL
      SELECT s.station_id,s.spaceport_started_at,a.id,a.name,1
      FROM orange_empire_station s JOIN orange_empire_alliance a ON a.id=s.alliance_id
      WHERE s.spaceport_status='building' AND s.spaceport_started_at<=@cutoff
      ORDER BY spaceport_started_at,station_id`).all({cutoff:now-spaceshipDuration});
    let decided=due.length&&Boolean(winner(db));
    for (const station of due) {
      const table=station.npc?"orange_empire_station":"alliance_space_stations";
      db.prepare(`UPDATE ${table} SET spaceport_status='built',spaceport_started_at=NULL WHERE station_id=?`).run(station.station_id);
      if(decided)continue;
      const completedAt=station.spaceport_started_at+spaceshipDuration;
      if(station.npc){
        db.prepare("INSERT INTO earth_chapter_orange_winner VALUES (1,?,?,?)").run(station.station_id,station.name,completedAt);
        decided=true;
      }else{
        decided=Boolean(db.prepare(`INSERT INTO earth_chapter_winner(chapter,station_id,alliance_id,alliance_name,user_id,completed_at)
          SELECT 1,?,?,?,user_id,? FROM (
            SELECT m.user_id FROM alliance_members m LEFT JOIN player_talents t ON t.user_id=m.user_id
            WHERE m.alliance_id=? ORDER BY COALESCE(t.xp,0) DESC,m.user_id LIMIT 1
          )`).run(station.station_id,station.alliance_id,station.name,completedAt,station.alliance_id).changes);
      }
    }
  }).immediate();
}

function winner(db) {
  const human=db.prepare("SELECT station_id AS stationId,alliance_id AS allianceId,alliance_name AS allianceName,user_id AS userId,completed_at AS completedAt FROM earth_chapter_winner").get();
  if(human)return human;
  const npc=db.prepare("SELECT station_id AS stationId,alliance_name AS allianceName,completed_at AS completedAt FROM earth_chapter_orange_winner").get();
  return npc?{...npc,allianceId:orangeId,humanityDefeated:true}:null;
}

module.exports = {migrate, completeSpaceships, winner, spaceshipDuration};
