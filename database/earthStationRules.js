const wallDuration = 86400000;
const spaceshipDuration = 7 * wallDuration;
const stationGreen = 10000;
const maxWallLevel = 20;
const orangeId = "orange-empire";

function quote(station, kind, bank) {
  if(!station)return {error:"Unlock a station before starting construction."};
  const isWall=kind==="plasma-wall";
  const level=Number(station.plasma_wall_level||0);
  if(isWall&&level>=maxWallLevel)return {error:"The Plasma Wall is already at level 20."};
  if(!isWall&&level<maxWallLevel)return {error:"Reach Plasma Wall level 20 to unlock the Spaceport."};
  const statusColumn=isWall?"plasma_wall_status":"spaceport_status";
  const startColumn=isWall?"plasma_wall_started_at":"spaceport_started_at";
  const status=station[statusColumn];
  if(status==="building")return {error:"This structure is already under construction."};
  if(!isWall&&status==="built")return {error:"The Spaceport has already been completed."};
  const green=isWall?100:3000,red=isWall?0:100;
  if(Number(bank?.green_balance||0)<green)return {error:"The alliance needs "+green+" donated green crystals."};
  if(Number(bank?.red_balance||0)<red)return {error:"The alliance needs "+red+" donated red crystals."};
  return {statusColumn,startColumn,cost:{green,red},durationMs:isWall?wallDuration:spaceshipDuration,plasmaWallLevel:level};
}

function eligibleAlliances(db, includeOrange) {
  return db.prepare(`SELECT * FROM (
    SELECT a.id,a.name,COUNT(m.user_id) AS memberCount,COALESCE(SUM(p.xp),0) AS points
    FROM alliances a LEFT JOIN alliance_members m ON m.alliance_id=a.id
    LEFT JOIN player_talents p ON p.user_id=m.user_id GROUP BY a.id
    UNION ALL
    SELECT a.id,a.name,COUNT(c.id),COALESCE(SUM(json_extract(c.state,'$.xp')),0)
    FROM orange_empire_alliance a JOIN orange_empire_commanders c ON c.alliance_id=a.id
    WHERE ? GROUP BY a.id
  ) ORDER BY points DESC,memberCount DESC,name COLLATE NOCASE LIMIT 4`).all(Number(includeOrange))
    .map((row,index)=>({...row,rank:index+1}));
}

function stationClaimed(db,id) {
  return Boolean(db.prepare(`SELECT 1 FROM alliance_space_stations WHERE station_id=?
    UNION ALL SELECT 1 FROM orange_empire_station WHERE station_id=?`).get(id,id));
}

function finishWall(db, table, now) {
  db.prepare(`UPDATE ${table} SET plasma_wall_level=MIN(?,plasma_wall_level+1),
    plasma_wall_status=CASE WHEN plasma_wall_level+1>=? THEN 'built' ELSE 'not_started' END,
    plasma_wall_started_at=NULL
    WHERE plasma_wall_status='building' AND plasma_wall_started_at<=?`)
    .run(maxWallLevel,maxWallLevel,now-wallDuration);
}

module.exports={wallDuration,spaceshipDuration,stationGreen,maxWallLevel,orangeId,quote,eligibleAlliances,stationClaimed,finishWall};
