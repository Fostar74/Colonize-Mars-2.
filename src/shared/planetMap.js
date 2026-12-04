const planets = {
  earth: { size: 100, ground: "#415738", light: "rgba(131,156,86,.24)", shadow: "rgba(25,48,38,.27)" },
  mars: { size: 200, ground: "#893e30", light: "rgba(243,150,91,.35)", shadow: "rgba(62,16,19,.44)" },
};

const clampZoom = zoom => Math.min(1, Math.max(.15, zoom));
const project = (x, y, scale, offset) => ({
  x: offset.x + (x - y) * scale / 2,
  y: offset.y + (x + y) * scale / 4,
});
const unproject = (point, scale, offset) => ({
  x: (point.x - offset.x + 2 * (point.y - offset.y)) / scale,
  y: (offset.x - point.x + 2 * (point.y - offset.y)) / scale,
});
const markerPoint = (item, scale, offset) => project(item.x - .5, item.y - .5, scale, offset);
const cameraOffset = (world, pixel, scale) => {
  const projected = project(world.x, world.y, scale, { x: 0, y: 0 });
  return { x: pixel.x - projected.x, y: pixel.y - projected.y };
};
const visible = (point, width, height, margin = 0) =>
  point.x >= -margin && point.y >= -margin && point.x <= width + margin && point.y <= height + margin;

function nearestMarker(items, point, scale, offset, radius) {
  let nearest;
  let minDistance = radius;
  for (const item of items) {
    const position = markerPoint(item, scale, offset);
    const distance = Math.hypot(position.x - point.x, position.y - point.y);
    if (distance <= minDistance) {
      nearest = item;
      minDistance = distance;
    }
  }
  return nearest;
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

function paintTerrain(ctx, { planet, width, height, scale, offset, image, texture, grid, quality }) {
  ctx.fillStyle = "#0d1c25";
  ctx.fillRect(0, 0, width, height);

  const corners = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: 0, y: height }, { x: width, y: height }]
    .map(point => unproject(point, scale, offset));
  const bounds = axis => [
    Math.max(0, Math.floor(Math.min(...corners.map(point => point[axis])))),
    Math.min(planet.size, Math.ceil(Math.max(...corners.map(point => point[axis])))),
  ];
  const [left, right] = bounds("x");
  const [top, bottom] = bounds("y");
  const step = quality === "High" ? 2 : 4;
  ctx.save();
  ctx.setTransform(scale / 2, scale / 4, -scale / 2, scale / 4, offset.x, offset.y);
  ctx.fillStyle = planet.ground;
  ctx.fillRect(0, 0, planet.size, planet.size);
  if (image) {
    ctx.imageSmoothingQuality = quality === "High" ? "high" : "medium";
    const horizon = Math.floor(image.height * .28);
    ctx.drawImage(image, 0, horizon, image.width, image.height - horizon, 0, 0, planet.size, planet.size);
  }
  if (texture && quality !== "Low") {
    const relief = ctx.createPattern(texture, "repeat");
    if (relief) {
      ctx.save();
      ctx.scale(1 / 48, 1 / 48);
      ctx.fillStyle = relief;
      ctx.fillRect(left * 48, top * 48, (right - left) * 48, (bottom - top) * 48);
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

module.exports = { planets, clampZoom, project, unproject, markerPoint, cameraOffset, visible, nearestMarker, routeGeometry, paintTerrain };
