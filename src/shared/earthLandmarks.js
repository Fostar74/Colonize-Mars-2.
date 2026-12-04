// Decorative artwork registered in Earth world coordinates. Settlement and
// campaign code continue to use the authoritative geography grid.
const earthLandmarks = [
  { key: "crater", cell: [10, 9], name: ["Volcano", "Вулкан"], x: 7.6, y: 7.2, width: 910 / 216, height: 585 / 216, pixels: [910, 585] },
  { key: "coast", cell: [82, 79], name: ["Waterfall", "Водопад"], x: 79.7, y: 77.2, width: 849 / 216, height: 535 / 216, pixels: [849, 535] },
];

function intersectsLandmark(landmark, x, y, width, height) {
  return landmark.x < x + width && landmark.x + landmark.width > x &&
    landmark.y < y + height && landmark.y + landmark.height > y;
}

function visibleEarthLandmarks(viewport, scale, offset) {
  return earthLandmarks.filter(landmark => intersectsLandmark(
    landmark, -offset.x / scale, -offset.y / scale, viewport.width / scale, viewport.height / scale
  ));
}

module.exports = { earthLandmarks, intersectsLandmark, visibleEarthLandmarks };
