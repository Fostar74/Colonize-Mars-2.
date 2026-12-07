const alienBases = require("../src/shared/alienBases");
const stations = require("../src/shared/spaceStations");
const {size,terrainAt} = require("../src/shared/earthGeography");
const {earthLandmarks,intersectsLandmark} = require("../src/shared/earthLandmarks");
const {blockedMapTiles,tileKey} = require("../src/shared/mapSpacing");
const {shipTiles,shipSize} = require("../src/shared/mothershipSite");

function placedMapObjects(db) {
  const objects = db.prepare(`
    SELECT x,y FROM base_positions
    UNION ALL SELECT x,y FROM resource_mines
    UNION ALL
    SELECT json_extract(castle_data,'$.x') AS x, json_extract(castle_data,'$.y') AS y
    FROM game_progress p
    WHERE NOT EXISTS (SELECT 1 FROM base_positions b WHERE b.user_id=p.user_id)
      AND json_valid(castle_data)
  `).all().filter(({x,y})=>Number.isInteger(x)&&Number.isInteger(y));
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='alliance_mines'").get()) {
    objects.push(...db.prepare("SELECT x,y FROM alliance_mines WHERE status<>'closed' AND alliance_id IS NOT NULL").all());
  }
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='orange_empire_commanders'").get()) {
    objects.push(...db.prepare("SELECT x,y FROM orange_empire_commanders").all());
  }
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='orange_empire_alliance_mine'").get()) {
    objects.push(...db.prepare("SELECT x,y FROM orange_empire_alliance_mine").all());
  }
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mothership_map_site'").get()) {
    const site=getMothershipSite(db);
    if(site)objects.push(...shipTiles(site));
  }
  return objects;
}

function findMothershipSite(objects) {
  const citadel=alienBases.find(base=>base.level===20);
  const blocked=blockedMapTiles([...objects,...alienBases,...stations]);
  let best, distance=Infinity;
  for(let y=1;y<=size-shipSize+1;y++){
    for(let x=1;x<=size-shipSize+1;x++){
      const candidate={x,y};
      const squared=(x+.5-citadel.x)**2+(y+.5-citadel.y)**2;
      if(squared>=distance)continue;
      if(earthLandmarks.some(landmark=>intersectsLandmark(landmark,x-1,y-1,shipSize,shipSize)))continue;
      if(!shipTiles(candidate).every(tile=>
        ["p","f","s"].includes(terrainAt(tile.x,tile.y)) &&
        !blocked.has(tileKey(tile.x,tile.y)) &&
        Math.max(Math.abs(tile.x-citadel.x),Math.abs(tile.y-citadel.y))>=4
      ))continue;
      best=candidate;
      distance=squared;
    }
  }
  return best;
}

function getMothershipSite(db) {
  return db.prepare("SELECT x,y FROM mothership_map_site WHERE id=1").get();
}

function reserveMothershipSite(db) {
  db.exec("CREATE TABLE IF NOT EXISTS mothership_map_site (id INTEGER PRIMARY KEY CHECK(id=1),x INTEGER NOT NULL,y INTEGER NOT NULL)");
  if(getMothershipSite(db))return;
  const site=findMothershipSite(placedMapObjects(db));
  if(!site)throw new Error("No clear 2x2 site for the Alien Command Ship");
  db.prepare("INSERT INTO mothership_map_site (id,x,y) VALUES (1,?,?)").run(site.x,site.y);
}

module.exports = {placedMapObjects,findMothershipSite,getMothershipSite,reserveMothershipSite};
