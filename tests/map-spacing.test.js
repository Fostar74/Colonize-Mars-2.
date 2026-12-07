const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const SQLite = require("better-sqlite3");
const {terrainAt,suitableBase,resourceTerrain}=require("../src/shared/earthGeography");
const {touchesTile} = require("../src/shared/mapSpacing");

test("new bases and mines reserve neighboring tiles without moving existing objects",()=>{
  const directory=mkdtempSync(join(tmpdir(),"map-spacing-"));
  process.env.DATABASE_PATH=join(directory,"game.sqlite");
  const Game=require("../database/database");
  const {placedMapObjects,getMothershipSite,findMothershipSite,reserveMothershipSite}=require("../database/mapObjects");
  const {shipTiles}=require("../src/shared/mothershipSite");
  const game=new Game(), sql=new SQLite(process.env.DATABASE_PATH);
  try{
    const site=getMothershipSite(sql);
    const tiles=shipTiles(site);
    const occupied=placedMapObjects(sql);
    assert.equal(tiles.length,4);
    for(const tile of tiles){
      assert.ok(["p","f","s"].includes(terrainAt(tile.x,tile.y)));
      assert.ok(Math.max(Math.abs(tile.x-50),Math.abs(tile.y-50))>=4);
      assert.ok(occupied.some(({x,y})=>x===tile.x&&y===tile.y));
    }
    assert.notDeepEqual(findMothershipSite(tiles),site);
    reserveMothershipSite(sql);
    assert.deepEqual(getMothershipSite(sql),site);
    const mines=sql.prepare("SELECT id,x,y,resource FROM resource_mines ORDER BY id").all();
    assert.equal(mines.length,80);
    for(const [i,mine] of mines.entries()){
      assert.equal(terrainAt(mine.x,mine.y),resourceTerrain[mine.resource]);
      assert.ok(!mines.slice(i+1).some(other=>touchesTile(other,mine.x,mine.y)));
    }
    for(let i=0;i<80;i++){
      const occupied=placedMapObjects(sql);
      const {position}=game.createUser("map"+i+"@example.test","Map"+i,"fixture");
      assert.ok(suitableBase(position.x,position.y));
      assert.ok(sql.prepare("SELECT x,y FROM base_positions").all().filter(b=>b.x!==position.x||b.y!==position.y)
        .every(b=>Math.max(Math.abs(b.x-position.x),Math.abs(b.y-position.y))>=3));
      assert.ok(!occupied.some(tile=>touchesTile(tile,position.x,position.y)));
    }
    const leader=game.findUserByUsername("Map0");
    const leaderBase=game.getPublicBases().find(base=>base.user_id===leader.id);
    const step=coordinate=>coordinate===100?-1:1;
    assert.equal(game.createAlliance(leader.id,"Spacing test").error,undefined);
    assert.match(game.placeAllianceMine(leader.id,site.x+1,site.y+1,"Gold").error,/empty/);
    const adjacentTo=(x,y)=>game.placeAllianceMine(leader.id,x+step(x),y+step(y),"Gold");
    assert.match(adjacentTo(leaderBase.x,leaderBase.y).error,/empty (?:map )?tile/);
    assert.match(adjacentTo(mines[0].x,mines[0].y).error,/empty (?:map )?tile/);
    assert.ok(game.placeAllianceMine(leader.id,50,45,"Gold").success);
    const second=game.findUserByUsername("Map1");
    assert.equal(game.createAlliance(second.id,"Spacing test two").error,undefined);
    assert.match(game.placeAllianceMine(second.id,51,46,"Water").error,/one empty tile/);
    assert.ok(game.placeAllianceMine(second.id,52,45,"Water").success);
    const maintained=sql.prepare("SELECT x,y FROM base_positions WHERE user_id=?").get(leader.id);
    assert.deepEqual(game.ensureBase(leader.id,leader.username),{username:leader.username,...maintained});

    sql.prepare("UPDATE resource_mines SET amount=0 WHERE id=?").run(mines[0].id);
    game.settleResourceMines();
    const stock=sql.prepare("SELECT amount FROM resource_mines WHERE id=?").get(mines[0].id);
    assert.equal(stock.amount,5000);
    assert.deepEqual(sql.prepare("SELECT id,x,y,resource FROM resource_mines ORDER BY id").all(),mines);

    const clock=Date.now;
    try{
      const now=Date.UTC(2026,11,7,0,1);
      Date.now=()=>now;
      game.runtime(leader.id);
      sql.prepare("UPDATE game_runtime SET army=? WHERE user_id=?").run('{"Explorer Trooper":10}',leader.id);
      const event=game.getMothershipEvent(leader.id);
      assert.equal(event.active,true);
      assert.deepEqual(event.coordinates,site);
      const legacyId=sql.prepare("INSERT INTO mothership_attacks (event_id,user_id,army,formation,origin_x,origin_y,launched_at,arrives_at,resolved_at,damage,xp) VALUES (?,?,'{}','[]',1,1,?,?,?,123,4)")
        .run(event.id,leader.id,now-60000,now-1000,now-1000).lastInsertRowid;
      const attackRow=id=>sql.prepare("SELECT * FROM mothership_attacks WHERE id=?").get(id);
      const legacy=attackRow(legacyId);
      const attack=game.launchMothershipAttack(leader.id,{"Explorer Trooper":10},null,true);
      assert.ok(attack.attackId,attack.error);
      assert.deepEqual(attack.target,site);
      const {attacks}=game.getMothershipEvent(leader.id);
      assert.deepEqual(attacks.find(row=>row.id===legacyId).target,{x:50,y:50});
      assert.deepEqual(attacks.find(row=>row.id===attack.attackId).target,site);
      assert.deepEqual(attackRow(legacyId),legacy);
    }finally{Date.now=clock;}

  }finally{
    sql.close();
    game.close();
    rmSync(directory,{recursive:true,force:true});
  }
});
