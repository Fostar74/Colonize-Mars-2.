const test = require("node:test");
const assert = require("node:assert/strict");
const { zoomViewport, planets, EARTH_TILE_SIZE, project, unproject, markerPoint, cameraOffset, clampCameraOffset, arrangeMarkers, spriteBounds, markerAt, placeLabel, routeGeometry, visibleTerrainChunks } = require("../src/shared/planetMap");
const offset = { x: -4815 * .9, y: -4950 * .9 };
const near = (actual, expected) => {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-9);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-9);
};
const overlaps = (a, b) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2;

test("square tiles preserve logical coordinates and a shared route anchor", () => {
  assert.equal(planets.earth.size, 100);
  assert.equal(planets.mars.size, 100);
  assert.equal(EARTH_TILE_SIZE, 108 * .9);
  const scale = EARTH_TILE_SIZE;
  near(unproject(project(99.5, .5, scale, offset), scale, offset), { x: 99.5, y: .5 });
  const origin = project(0, 0, scale, offset);
  near(project(1, 0, scale, offset), { x: origin.x + scale, y: origin.y });
  near(project(0, 1, scale, offset), { x: origin.x, y: origin.y + scale });
  const tile = { x: 50, y: 50 };
  const [building] = arrangeMarkers([["castle", [tile]]], scale, offset);
  near(markerPoint(tile, scale, offset), building);
});

test("camera clamps all four corners, touch overscroll, and resize at fixed scale", () => {
  const scale = EARTH_TILE_SIZE;
  const size = planets.earth.size;
  const span = size * scale;
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    for (const x of [.5, 99.5]) {
      for (const y of [.5, 99.5]) {
        const expected = { x: x < 1 ? 0 : viewport.width - span, y: y < 1 ? 0 : viewport.height - span };
        near(cameraOffset({ x, y }, viewport, scale, size), expected);
        const overscroll = { x: expected.x + (x < 1 ? 250 : -250), y: expected.y + (y < 1 ? 250 : -250) };
        near(clampCameraOffset(overscroll, viewport, scale, size), expected);
        const item = { x: x < 1 ? 1 : 100, y: y < 1 ? 1 : 100 };
        const [marker] = arrangeMarkers([["castle", [item]]], scale, expected);
        const art = { width: 100, height: 96 };
        const footprint = spriteBounds(marker, art);
        assert.ok(footprint.x >= 0 && footprint.y >= 0);
        assert.ok(footprint.x + footprint.width <= viewport.width && footprint.y + footprint.height <= viewport.height);
        assert.equal(markerAt([marker], marker, item.x, item.y), marker);
      }
    }
  }
  near(clampCameraOffset({ x: -40, y: 30 }, { width: span, height: span }, scale, size), { x: 0, y: 0 });
});

test("half zoom preserves center, doubles visible range and clamps the edge",()=>{
  const size={width:390,height:844},worldSize=100*EARTH_TILE_SIZE;
  const center={x:35,y:62};
  const full=zoomViewport(size,1,worldSize);
  const half=zoomViewport(size,.5,worldSize);
  assert.deepEqual(half.screen,full.screen);
  assert.equal(half.viewport.width,full.viewport.width*2);
  for(const {viewport} of [full,half]){
    const offset=cameraOffset(center,viewport,EARTH_TILE_SIZE,100);
    near(unproject({x:viewport.width/2,y:viewport.height/2},EARTH_TILE_SIZE,offset),center);
    near(cameraOffset({x:100,y:0},viewport,EARTH_TILE_SIZE,100),{x:viewport.width-worldSize,y:0});
  }
  assert.equal(zoomViewport({width:worldSize,height:800},.5,worldSize).viewport.width,worldSize);
});

test("full-height sprites fill the ground slot and select the visible painted roof", () => {
  const artwork = { width: 900, height: 677, opaqueAt: (u, v) => u > .25 && u < .75 && v > .1 };
  const markers = arrangeMarkers([
    ["castle", [{ x: 50, y: 50 }, { x: 51, y: 51 }]],
    ["station", [{ x: 51, y: 50 }]],
    ["mine", [{ x: 50, y: 51 }]],
  ], EARTH_TILE_SIZE, offset).map(marker => ({ ...marker, artwork }));
  const back = markers[0];
  const front = markers.find(marker => marker.item.x === 51 && marker.item.y === 51);
  const bounds = spriteBounds(front, artwork);
  assert.ok(bounds.width > EARTH_TILE_SIZE * .85);
  assert.ok(bounds.height > EARTH_TILE_SIZE / 2);
  assert.equal(bounds.y + bounds.height, front.y);
  assert.ok(Math.abs(bounds.width / bounds.height - 900 / 677) < 1e-9);
  const frontRoof = { x: front.x, y: bounds.y + 22 };
  assert.equal(markerAt(markers, frontRoof, 50, 50), front);
  assert.equal(markerAt(markers, frontRoof, 50, 50, true), back);
  assert.equal(markerAt(markers, { x: back.x, y: back.y - 38 }, 50, 50), back);

  const occupied = markers.map(marker => {
    const box = spriteBounds(marker, artwork);
    return { ...box, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  const position = placeLabel(front, 90, occupied, 1280, 800);
  assert.ok(position && occupied.every(other => !overlaps(position, other)));

  const coincident = arrangeMarkers([["castle", [front.item]], ["mine", [front.item]]], EARTH_TILE_SIZE, offset);
  assert.ok(coincident.every(marker => markerAt(coincident, marker, 51, 51) === marker));
});

test("the Command Ship exclusively picks all four tiles at both map zoom levels",()=>{
  const scale=EARTH_TILE_SIZE, offset={x:-43*scale,y:-43*scale};
  const site={x:47,y:45},citadel={x:50,y:50,level:20};
  const artwork={width:300,height:180,opaqueAt:()=>true};
  const markers=arrangeMarkers([["mothership",[site]],["alien",[citadel]]],scale,offset)
    .map(marker=>({...marker,artwork}));
  const ship=markers.find(marker=>marker.type==="mothership");
  const alien=markers.find(marker=>marker.type==="alien");
  assert.equal(ship.footprint.width,2*scale);
  assert.equal(ship.footprint.height,2*scale);
  const bounds=spriteBounds(ship,artwork);
  assert.ok(bounds.x>=ship.footprint.x&&bounds.y>=ship.footprint.y);
  for(const zoom of [1,.5]){
    const hit=(x,y)=>{
      const point=project(x-.5,y-.5,scale,offset);
      const displayed={x:point.x*zoom,y:point.y*zoom};
      return markerAt(markers,{x:displayed.x/zoom,y:displayed.y/zoom},x,y);
    };
    for(const [x,y] of [[47,45],[48,45],[47,46],[48,46]])assert.equal(hit(x,y),ship);
    assert.equal(hit(49,46),undefined);
    assert.equal(hit(50,50),alien);
  }
});

test("the decorative march curve keeps its original endpoints", () => {
  const from = { x: 25, y: 30 }, to = { x: 300, y: 95 };
  near(routeGeometry(from, to, 0).point, from);
  near(routeGeometry(from, to, 1).point, to);
  assert.notEqual(routeGeometry(from, to, .5).point.y, (from.y + to.y) / 2);
});

test("the terrain renderer only selects camera-visible chunks within the square map",()=>{
  assert.deepEqual(visibleTerrainChunks({width:390,height:844},108,{x:0,y:0}).map(chunk=>chunk.key),["0-0"]);
  assert.deepEqual(visibleTerrainChunks({width:1280,height:800},108,{x:-9500,y:-10000}).map(chunk=>chunk.key),["8-9","9-9"]);
});

test("smaller Earth cells retain existing sprite sizes and enlarge higher alien tiers",()=>{
  const coords={x:50,y:50};
  const get=(type,scale,level)=>arrangeMarkers([[type,[{...coords,level}]]],scale,{x:0,y:0})[0];
  for (const type of ["castle","mine","station","orangeEmpire"]) {
    const previous=get(type,108);
    const current=get(type,EARTH_TILE_SIZE);
    assert.equal(current.width,previous.width);
    near(current,{x:previous.x*.9,y:previous.y*.9});
  }
  assert.ok(get("station",EARTH_TILE_SIZE).width>get("mine",EARTH_TILE_SIZE).width);
  const widths=[1,11,20].map(level=>get("alien",EARTH_TILE_SIZE,level).width);
  assert.ok(widths[0]>get("mine",EARTH_TILE_SIZE).width && widths[0]<widths[1] && widths[1]<widths[2]);
});

test("Earth landmarks stay within the world and only load in the visible region", () => {
  const { earthLandmarks, visibleEarthLandmarks } = require("../src/shared/earthLandmarks");
  const { centralReserved, terrainAt } = require("../src/shared/earthGeography");
  const viewport = { width: 390, height: 844 };
  const scale = EARTH_TILE_SIZE;
  const on = (x,y) => visibleEarthLandmarks(viewport,scale,cameraOffset({x,y},viewport,scale,100));
  assert.deepEqual(on(50,50),[]);
  for (const landmark of earthLandmarks) {
    assert.deepEqual(on(landmark.x + landmark.width / 2,landmark.y + landmark.height / 2), [landmark]);
    const [x,y]=landmark.cell;
    assert.ok(x>landmark.x && x-1<landmark.x+landmark.width && y>landmark.y && y-1<landmark.y+landmark.height);
    assert.ok(landmark.x >= 0 && landmark.x + landmark.width <= 100);
    assert.ok(landmark.y >= 0 && landmark.y + landmark.height <= 100);
    assert.ok(Math.abs(landmark.pixels[0] / landmark.width - 216) < 1e-9);
    assert.ok(Math.abs(landmark.pixels[1] / landmark.height - 216) < 1e-9);
    const cells = [];
    for (let y=Math.floor(landmark.y)+1;y<=Math.ceil(landmark.y+landmark.height);y++)
      for (let x=Math.floor(landmark.x)+1;x<=Math.ceil(landmark.x+landmark.width);x++) {
        assert.equal(centralReserved(x,y),false);
        cells.push(terrainAt(x,y));
      }
    if (landmark.key==="crater") assert.ok(cells.every(cell=>cell==="m" || cell==="r"));
    else assert.ok(cells.includes("w") && cells.some(cell=>cell!=="w"));
  }
});
