const alienBases = require("../src/shared/alienBases");
const stations = require("../src/shared/spaceStations");
const {placedMapObjects} = require("./mapObjects");
const {tileKey, blockedMapTiles, reserveTileAndNeighbors} = require("../src/shared/mapSpacing");
const {size,centralReserved,terrainAt,resourceTerrain} = require("../src/shared/earthGeography");

const types = ["gold", "iron", "water", "solar"];
const stock = 5000;
const minesPerResource = 20;

function blockedMineTiles(db) {
  return blockedMapTiles([...placedMapObjects(db),...alienBases,...stations]);
}

function createMine(db, resource, blocked) {
  const available=[];
  const salt=types.indexOf(resource)+1;
  for (let x=1; x<=size; x++) {
    for (let y=1; y<=size; y++) {
      if (!centralReserved(x,y) && !blocked.has(tileKey(x,y)) && terrainAt(x,y)===resourceTerrain[resource]) {
        available.push({x,y,order:(Math.imul(x+salt*131,73856093)^Math.imul(y+salt*71,19349663))>>>0});
      }
    }
  }
  available.sort((a,b)=>a.order-b.order);
  const spot=available[0];
  if(!spot)throw new Error("No suitable map tile is available for "+resource+".");
  reserveTileAndNeighbors(blocked,spot.x,spot.y);
  db.prepare("INSERT INTO resource_mines(resource,x,y,amount) VALUES (?,?,?,?)").run(resource,spot.x,spot.y,stock);
}

function replenishMissingMines(db) {
  db.transaction(()=>{
    // Existing sites remain reserved, including empty sites and active leases.
    const counts=new Map(db.prepare(`SELECT resource,COUNT(*) AS count FROM resource_mines
      WHERE (x-50)*(x-50)+(y-50)*(y-50)>225 GROUP BY resource`)
      .all().map(({resource,count})=>[resource,count]));
    if(types.every(resource=>(counts.get(resource)||0)>=minesPerResource))return;
    const blocked=blockedMineTiles(db);
    for(const resource of types){
      for(let i=counts.get(resource)||0;i<minesPerResource;i++)createMine(db,resource,blocked);
    }
  }).immediate();
}

function releaseMine(db,id,remaining=stock) {
  db.prepare(`UPDATE resource_mines SET amount=?,claimed_by=NULL,launched_at=NULL,arrives_at=NULL,
    origin_x=NULL,origin_y=NULL,gathering_started_at=NULL,gathering_rate=NULL,gathering_units='{}' WHERE id=?`).run(remaining,id);
}

function refillIdleMines(db) {
  db.prepare(`UPDATE resource_mines SET amount=? WHERE amount<=0 AND claimed_by IS NULL
    AND NOT EXISTS (SELECT 1 FROM orange_empire_mine_marches WHERE external_id=resource_mines.id)`).run(stock);
}

module.exports={replenishMissingMines,blockedMineTiles,releaseMine,refillIdleMines};
