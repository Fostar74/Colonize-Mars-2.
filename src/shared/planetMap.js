const planets = {
  earth: { size: 100, ground: "#415738", light: "rgba(131,156,86,.24)", shadow: "rgba(25,48,38,.27)" },
  mars: { size: 200, ground: "#893e30", light: "rgba(243,150,91,.35)", shadow: "rgba(62,16,19,.44)" },
};

const EARTH_TILE_SIZE = 120;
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
const visible = (point, width, height, margin = 0) =>
  point.x >= -margin && point.y >= -margin && point.x <= width + margin && point.y <= height + margin;

// Adjacent tiles have separate ground slots. Only truly coincident objects share one.
function arrangeMarkers(groups, scale, offset) {
  const tiles = new Map();
  for (const [type, items] of groups) {
    for (const item of items) {
      const key = item.x + ":" + item.y;
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push({ type, item });
    }
  }
  const markers = [];
  for (const entries of tiles.values()) {
    const center = markerPoint(entries[0].item, scale, offset);
    const slot = scale * .94 / entries.length;
    entries.forEach((entry, index) => markers.push({
      ...entry,
      x: center.x + (index - (entries.length - 1) / 2) * slot,
      y: center.y,
      width: slot - 6 / entries.length,
    }));
  }
  return markers.sort((a, b) => a.y - b.y);
}

function spriteBounds(marker, artwork) {
  const height = marker.width * artwork.height / artwork.width;
  return { x: marker.x - marker.width / 2, y: marker.y - height, width: marker.width, height };
}

function markerAt(markers, pixel, tileX, tileY, exactTile = false) {
  for (let index = exactTile ? -1 : markers.length - 1; index >= 0; index--) {
    const marker = markers[index];
    if (!marker.artwork) continue;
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
  if (marker.showOwnership) {
    candidates.push({ x: marker.x - side, y: marker.y + 12 }, { x: marker.x + side, y: marker.y + 12 },
      { x: marker.x, y: marker.y + 32 });
  }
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

const earthHorizon = image => Math.floor(image.height * .28);

function paintTerrain(ctx, { planet, width, height, scale, offset, image, texture, land, occupied = [], grid, quality }) {
  ctx.fillStyle = "#0d1c25";
  ctx.fillRect(0, 0, width, height);

  const first = unproject({ x: 0, y: 0 }, scale, offset);
  const last = unproject({ x: width, y: height }, scale, offset);
  const left = Math.max(0, Math.floor(first.x)), right = Math.min(planet.size, Math.ceil(last.x));
  const top = Math.max(0, Math.floor(first.y)), bottom = Math.min(planet.size, Math.ceil(last.y));
  const step = quality === "High" ? 2 : 4;
  ctx.save();
  ctx.transform(scale, 0, 0, scale, offset.x, offset.y);
  ctx.fillStyle = planet.ground;
  ctx.fillRect(0, 0, planet.size, planet.size);
  if (image && right > left && bottom > top) {
    ctx.imageSmoothingQuality = quality === "High" ? "high" : "medium";
    const horizon = earthHorizon(image);
    const unitX = image.width / planet.size;
    const unitY = (image.height - horizon) / planet.size;
    ctx.drawImage(image, left * unitX, horizon + top * unitY, (right - left) * unitX, (bottom - top) * unitY,
      left, top, right - left, bottom - top);
  }
  if (land) {
    const cells = new Set();
    for (const item of occupied) {
      const x = Number(item.x) - 1, y = Number(item.y) - 1;
      if (x < left - 1 || x > right || y < top - 1 || y > bottom) continue;
      const key = y * planet.size + x;
      if (!cells.has(key) && land.hasWater(x, y)) {
        cells.add(key);
        ctx.drawImage(land.patch, x - .18, y + .14, 1.36, 1);
      }
    }
  }
  if (texture && right > left && bottom > top) {
    const relief = ctx.createPattern(texture, "repeat");
    if (relief) {
      // At fixed scale, every world unit receives 144 native texels from the seamless photo detail.
      const density = 144;
      ctx.save();
      ctx.scale(1 / density, 1 / density);
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = quality === "Low" ? .58 : quality === "Medium" ? .78 : .92;
      ctx.fillStyle = relief;
      ctx.fillRect(left * density, top * density, (right - left) * density, (bottom - top) * density);
      ctx.restore();
    }
  } else if (!image) {
    for (let y = Math.floor(top / step) * step; y < bottom; y += step) {
      for (let x = Math.floor(left / step) * step; x < right; x += step) {
        const seed = ((Math.imul(x + 71, 374761393) ^ Math.imul(y + 31, 668265263)) >>> 0) / 4294967296;
        ctx.fillStyle = seed > .52 ? planet.light : planet.shadow;
        ctx.beginPath();
        ctx.ellipse(x + step / 2, y + step / 2, step * seed * .48, step * .34, seed * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (planet === planets.mars) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(16, 130);
    ctx.bezierCurveTo(50, 98, 66, 125, 93, 99);
    ctx.bezierCurveTo(121, 74, 150, 113, 186, 65);
    ctx.strokeStyle = planet.light;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = planet.shadow;
    ctx.stroke();
  }
  if (grid) {
    ctx.lineWidth = 1.1 / scale;
    ctx.strokeStyle = "rgba(229,243,211,.25)";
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

module.exports = { planets, EARTH_TILE_SIZE, project, unproject, markerPoint, cameraOffset, clampCameraOffset, earthHorizon, visible, arrangeMarkers, spriteBounds, markerAt, placeLabel, routeGeometry, paintTerrain };
