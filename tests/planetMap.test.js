const test = require("node:test");
const assert = require("node:assert/strict");
const { planets, EARTH_TILE_SIZE, project, unproject, markerPoint, cameraOffset, arrangeMarkers, markerAt, placeLabel, routeGeometry } = require("../src/shared/planetMap");
const offset = { x: 597, y: -2485 };
const near = (actual, expected) => {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-9);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-9);
};
const overlaps = (a, b) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2;

test("fixed Earth projection preserves logical coordinates through pan", () => {
  assert.equal(planets.earth.size, 100);
  assert.equal(planets.mars.size, 200);
  assert.equal(EARTH_TILE_SIZE, 120);
  const scale = EARTH_TILE_SIZE;
  const pixel = { x: 540, y: 350 };
  const world = unproject(pixel, scale, offset);
  const shifted = { x: 580, y: 310 };
  const camera = cameraOffset(world, shifted, scale);
  near(project(world.x, world.y, scale, camera), shifted);
  const tile = { x: 100, y: 1 };
  near(unproject(markerPoint(tile, scale, camera), scale, camera), { x: 99.5, y: .5 });
});

test("adjacent and coincident markers, including rings, fit inside their own tile and use its hitbox", () => {
  const groups = [
    ["castle", [{ x: 50, y: 50 }, { x: 51, y: 50 }]],
    ["mothership", [{ x: 50, y: 50 }]],
    ["mine", [{ x: 50, y: 51 }]],
    ["alien", [{ x: 51, y: 51 }]],
    ["orangeEmpire", [{ x: 49, y: 49 }]],
    ["station", [{ x: 49, y: 50 }]],
    ["allianceMine", [{ x: 50, y: 49 }]],
  ];
  const markers = arrangeMarkers(groups, EARTH_TILE_SIZE, offset);
  for (const marker of markers) {
    for (const dx of [-marker.width / 2, marker.width / 2]) {
      for (const dy of [-marker.height / 2, marker.height / 2]) {
        const world = unproject({ x: marker.x + dx, y: marker.y + dy }, EARTH_TILE_SIZE, offset);
        assert.ok(world.x > marker.item.x - 1 && world.x < marker.item.x);
        assert.ok(world.y > marker.item.y - 1 && world.y < marker.item.y);
      }
    }
    assert.equal(markerAt(markers, marker, marker.item.x, marker.item.y), marker);
    assert.ok(markers.every(other => other === marker || !overlaps(marker, other)));
  }
  const occupied = [...markers];
  for (const marker of markers) {
    const label = placeLabel(marker, 104, occupied, 1280, 800);
    if (!label) continue;
    assert.ok(occupied.every(other => !overlaps(label, other)));
    occupied.push(label);
  }
  assert.ok(occupied.length > markers.length);
  assert.ok(occupied.length < markers.length * 2);
});

test("the decorative march curve keeps its original endpoints", () => {
  const from = { x: 25, y: 30 }, to = { x: 300, y: 95 };
  near(routeGeometry(from, to, 0).point, from);
  near(routeGeometry(from, to, 1).point, to);
  assert.notEqual(routeGeometry(from, to, .5).point.y, (from.y + to.y) / 2);
});
