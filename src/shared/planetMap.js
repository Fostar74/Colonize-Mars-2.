const {terrainAt,resourceTerrain}=require("./earthGeography");
const {shipSize,containsShipTile}=require("./mothershipSite");

const {earthLandmarks,intersectsLandmark}=require("./earthLandmarks");

const planets = {
  earth: { size: 100, ground: "#415738", light: "rgba(131,156,86,.24)", shadow: "rgba(25,48,38,.27)" },
  mars: { size: 100, ground: "#893e30", light: "rgba(243,150,91,.35)", shadow: "rgba(62,16,19,.44)" },
};

const EARTH_SPRITE_SCALE = 108;
const EARTH_TILE_SIZE = EARTH_SPRITE_SCALE * .9;
const alienTier = level => Number(level) >= 20 ? "citadel" : Number(level) >= 11 ? "bastion" : "outpost";
const alienWidth = { outpost: 1.10, bastion: 1.19, citadel: 1.28 };
const TERRAIN_CHUNK_SIZE=10;
const project = (x, y, scale, offset) => ({
  x: offset.x + x * scale,
  y: offset.y + y * scale,
});
const unproject = (point, scale, offset) => ({
  x: (point.x - offset.x) / scale,
  y: (point.y - offset.y) / scale,
});
// Set the ground anchor low in every cell so top-row roofs fit inside the world.
const GROUND_ANCHOR_Y = .88;
const markerPoint = (item, scale, offset) => project(item.x - .5, item.y - 1 + GROUND_ANCHOR_Y, scale, offset);
const clampCameraOffset = (offset, viewport, scale, size) => ({
  x: Math.max(Math.min(0, viewport.width - size * scale), Math.min(0, offset.x)),
  y: Math.max(Math.min(0, viewport.height - size * scale), Math.min(0, offset.y)),
});
const cameraOffset = (world, viewport, scale, size) => clampCameraOffset({
  x: viewport.width / 2 - world.x * scale,
  y: viewport.height / 2 - world.y * scale,
}, viewport, scale, size);
function zoomViewport(size, zoom, worldSize) {
  const screen = {width:Math.min(size.width,worldSize*zoom),height:Math.min(size.height,worldSize*zoom)};
  return {screen,viewport:{width:screen.width/zoom,height:screen.height/zoom}};
}
const visible = (point, width, height, margin = 0) =>
  point.x >= -margin && point.y >= -margin && point.x <= width + margin && point.y <= height + margin;

// Adjacent tiles have separate ground slots. Only truly coincident objects share one.
function arrangeMarkers(groups, scale, offset) {
  const tiles = new Map();
  const markers = [];
  for (const [type, items] of groups) {
    for (const item of items) {
      if(type==="mothership"){
        const origin=project(item.x-1,item.y-1,scale,offset);
        const side=shipSize*scale;
        markers.push({type,item,x:origin.x+side/2,y:origin.y+side/2,width:side,
          footprint:{...origin,width:side,height:side}});
        continue;
      }
      const key = item.x + ":" + item.y;
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push({ type, item });
    }
  }
  for (const entries of tiles.values()) {
    const center = markerPoint(entries[0].item, scale, offset);
    const slot = scale * .94 / entries.length;
    const spriteScale = scale === EARTH_TILE_SIZE ? EARTH_SPRITE_SCALE : scale;
    const spriteWidth = spriteScale * (.94 - 6 / 120) / entries.length;
    entries.forEach((entry, index) => markers.push({
      ...entry,
      x: center.x + (index - (entries.length - 1) / 2) * slot,
      y: center.y,
      worldTop: offset.y,
      width: spriteWidth * (entry.type === "alien" ? alienWidth[alienTier(entry.item.level)] : entry.type === "station" ? 1.25 : 1),
    }));
  }
  return markers.sort((a, b) => a.y - b.y);
}

function spriteBounds(marker, artwork) {
  if(marker.footprint){
    const scale=Math.min(marker.footprint.width/artwork.width,marker.footprint.height/artwork.height);
    const width=artwork.width*scale,height=artwork.height*scale;
    return {x:marker.x-width/2,y:marker.y-height/2,width,height};
  }
  const height = marker.width * artwork.height / artwork.width;
  return { x: marker.x - marker.width / 2, y: Math.max(marker.y - height, marker.worldTop ?? -Infinity), width: marker.width, height };
}

function markerAt(markers, pixel, tileX, tileY, exactTile = false) {
  const ship=markers.find(marker=>marker.footprint&&containsShipTile(marker.item,tileX,tileY));
  if(ship)return ship;
  for (let index = exactTile ? -1 : markers.length - 1; index >= 0; index--) {
    const marker = markers[index];
    if (!marker.artwork||marker.footprint) continue;
    const bounds = spriteBounds(marker, marker.artwork);
    const u = (pixel.x - bounds.x) / bounds.width;
    const v = (pixel.y - bounds.y) / bounds.height;
    if (u >= 0 && u < 1 && v >= 0 && v < 1 && marker.artwork.opaqueAt(u, v)) return marker;
  }
  let best, distance = Infinity;
  for (const marker of markers) {
    if (Number(marker.item.x) !== tileX || Number(marker.item.y) !== tileY) continue;
    const dx = Math.abs(marker.x - pixel.x);
    if (dx < distance) {
      best = marker;
      distance = dx;
    }
  }
  return best;
}

function placeLabel(marker, width, occupied, viewportWidth, viewportHeight) {
  const height = 16;
  const roof = marker.artwork ? spriteBounds(marker, marker.artwork).y : marker.y;
  const side = (marker.width + width) / 2 + 5;
  const candidates = [{ x: marker.x, y: marker.y + 12 }, { x: marker.x, y: roof - 10 }];
  candidates.push({ x: marker.x - side, y: marker.y + 12 }, { x: marker.x + side, y: marker.y + 12 });
  if (marker.showOwnership) candidates.push({ x: marker.x, y: marker.y + 32 });
  for (const { x, y } of candidates) {
    const position = { x, y, width, height };
    if (position.x - width / 2 < 0 || position.x + width / 2 > viewportWidth ||
        y - height / 2 < 0 || y + height / 2 > viewportHeight) continue;
    const overlaps = occupied.some(box => Math.abs(position.x - box.x) < (width + box.width) / 2 &&
      Math.abs(y - box.y) < (height + box.height) / 2);
    if (!overlaps) return position;
  }
  return null;
}

function routeGeometry(from, to, progress) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const arch = Math.min(52, length * .19);
  const control = { x: (from.x + to.x) / 2 + dy / length * arch, y: (from.y + to.y) / 2 - dx / length * arch };
  const rest = 1 - progress;
  return {
    control,
    point: {
      x: rest * rest * from.x + 2 * rest * progress * control.x + progress * progress * to.x,
      y: rest * rest * from.y + 2 * rest * progress * control.y + progress * progress * to.y,
    },
    angle: Math.atan2(rest * (control.y - from.y) + progress * (to.y - control.y),
      rest * (control.x - from.x) + progress * (to.x - control.x)) * 180 / Math.PI,
  };
}

function visibleTerrainChunks(viewport,scale,offset){
  const from=unproject({x:0,y:0},scale,offset);
  const to=unproject({x:viewport.width,y:viewport.height},scale,offset);
  const step=TERRAIN_CHUNK_SIZE;
  const tiles=[];
  for(let y=Math.max(0,Math.floor(from.y/step));y<Math.min(10,Math.ceil(to.y/step));y++){
    for(let x=Math.max(0,Math.floor(from.x/step));x<Math.min(10,Math.ceil(to.x/step));x++){
      tiles.push({key:x+"-"+y,x:x*step,y:y*step});
    }
  }
  return tiles;
}

function paintLegacyGround(ctx,marker,pads){
  const {item,type}=marker;
  const cell=terrainAt(item.x,item.y);
  const resource=type==="mine"?String(item.resource).toLowerCase():null;
  const expected=resourceTerrain[resource];
  const overlapsLandmark=earthLandmarks.some(landmark=>intersectsLandmark(landmark,item.x-1,item.y-1,1,1));
  const isBase=["castle","alien","station","orangeEmpire"].includes(type);
  if(!overlapsLandmark && (expected?cell===expected:!isBase))return;
  const island=isBase && cell==="w";
  const forest=isBase && cell==="f";
  const pad=pads[island?"island":expected==="r"?"rock":expected==="s"?"shore":expected==="h"?"plateau":"plain"];
  if (!pad) return;
  const width=forest?2.28:island?1.85:1.67;
  const height=forest?1.92:island?1.68:1.55;
  ctx.drawImage(pad,item.x-.5-width/2,item.y-.30-height/2,width,height);
}

function paintTerrain(ctx,{planet,width,height,scale,offset,chunks=[],landmarks=[],pads={},occupied=[],grid,quality}){
  ctx.fillStyle="#0c1821";
  ctx.fillRect(0,0,width,height);
  const first=unproject({x:0,y:0},scale,offset);
  const last=unproject({x:width,y:height},scale,offset);
  const left=Math.max(0,Math.floor(first.x)),right=Math.min(planet.size,Math.ceil(last.x));
  const top=Math.max(0,Math.floor(first.y)),bottom=Math.min(planet.size,Math.ceil(last.y));
  ctx.save();
  ctx.transform(scale,0,0,scale,offset.x,offset.y);
  ctx.fillStyle=planet.ground;
  ctx.fillRect(0,0,planet.size,planet.size);
  if(planet===planets.earth){
    ctx.imageSmoothingQuality=quality==="Low"?"low":quality==="Medium"?"medium":"high";
    for(const chunk of chunks)ctx.drawImage(chunk.image,chunk.x,chunk.y,TERRAIN_CHUNK_SIZE,TERRAIN_CHUNK_SIZE);
    for(const landmark of landmarks)ctx.drawImage(landmark.image,landmark.x,landmark.y,landmark.width,landmark.height);
    for(const marker of occupied)paintLegacyGround(ctx,marker,pads);
  }else{
    // Locked Mars is an abstract surface, with no future map objects.
    for(let y=top;y<bottom;y+=3)for(let x=left;x<right;x+=3){
      const seed=((Math.imul(x+71,374761393)^Math.imul(y+31,668265263))>>>0)/4294967296;
      ctx.fillStyle=seed>.52?planet.light:planet.shadow;
      ctx.beginPath();
      ctx.ellipse(x+1.5,y+1.5,.2+seed*1.35,.2+seed*1.1,seed*Math.PI,0,Math.PI*2);
      ctx.fill();
    }
  }
  if (grid) {
    ctx.lineWidth = 1.1 / scale;
    ctx.strokeStyle = "rgba(227,243,233,.15)";
    ctx.beginPath();
    for (let x = left; x <= right; x++) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
    }
    for (let y = top; y <= bottom; y++) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

module.exports = { zoomViewport, planets, alienTier, EARTH_TILE_SIZE, project, unproject, markerPoint, cameraOffset, clampCameraOffset, visibleTerrainChunks, visible, arrangeMarkers, spriteBounds, markerAt, placeLabel, routeGeometry, paintTerrain };
