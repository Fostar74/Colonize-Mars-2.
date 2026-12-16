const {armyPopulation} = require("../src/shared/unitProfiles");
const maxStationReinforcements = 3;
const stationPopulationCap = 1000000;

function migrate(db) {
  db.transaction(() => {
    if (db.pragma("table_info(alliance_station_defenders)").some(column => column.name === "id")) return;
    db.exec(`
      ALTER TABLE alliance_station_defenders RENAME TO legacy_station_defenders;
      CREATE TABLE alliance_station_defenders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        station_id INTEGER NOT NULL REFERENCES alliance_space_stations(station_id),
        alliance_id INTEGER NOT NULL REFERENCES alliances(id),
        user_id INTEGER NOT NULL REFERENCES users(id),
        army TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'travelling',
        sent_at INTEGER NOT NULL,
        arrives_at INTEGER NOT NULL,
        knight_level INTEGER
      );
      INSERT INTO alliance_station_defenders(id,station_id,alliance_id,user_id,army,status,sent_at,arrives_at,knight_level)
        SELECT rowid,station_id,alliance_id,user_id,army,status,sent_at,arrives_at,knight_level
        FROM legacy_station_defenders;
      DROP TABLE legacy_station_defenders;
      CREATE INDEX station_defenders_user ON alliance_station_defenders(user_id,status);
    `);
  }).immediate();
}

function reservedPopulation(db, stationId) {
  return db.prepare("SELECT army FROM alliance_station_defenders WHERE station_id=?").all(stationId)
    .reduce((sum,row)=>sum+armyPopulation(JSON.parse(row.army)),0);
}

module.exports = {migrate,maxStationReinforcements,stationPopulationCap,reservedPopulation};
