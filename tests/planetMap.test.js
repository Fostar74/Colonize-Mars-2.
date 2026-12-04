const test = require("node:test");
const assert = require("node:assert/strict");
const { planets, EARTH_TILE_SIZE, project, unproject, markerPoint, cameraOffset, arrangeMarkers, spriteBounds, markerAt, placeLabel, routeGeometry } = require("../src/shared/planetMap");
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

test("full-height sprites fill the ground slot and select the visible painted roof", () => {
  const artwork = { width: 900, height: 677, opaqueAt: (u, v) => u > .25 && u < .75 && v > .1 };
  const markers = arrangeMarkers([
    ["castle", [{ x: 50, y: 50 }, { x: 51, y: 51 }]],
    ["station", [{ x: 51, y: 50 }]],
    ["mine", [{ x: 50, y: 51 }]],
  ], EARTH_TILE_SIZE, offset).map(marker => ({ ...marker, artwork }));
  const [back, , , front] = markers;
  const bounds = spriteBounds(front, artwork);
  assert.ok(bounds.width > EARTH_TILE_SIZE * .85);
  assert.ok(bounds.height > EARTH_TILE_SIZE / 2);
  assert.equal(bounds.y + bounds.height, front.y);
  assert.ok(Math.abs(bounds.width / bounds.height - 900 / 677) < 1e-9);
  const sharedPixel = { x: front.x, y: back.y - 8 };
  assert.equal(markerAt(markers, sharedPixel, 50, 50), front);
  assert.equal(markerAt(markers, sharedPixel, 50, 50, true), back);
  assert.equal(markerAt(markers, { x: back.x, y: bounds.y + 1 }, 50, 50), back);

  const occupied = markers.map(marker => {
    const box = spriteBounds(marker, artwork);
    return { ...box, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  const position = placeLabel(front, 90, occupied, 1280, 800);
  assert.ok(position && occupied.every(other => !overlaps(position, other)));

  const coincident = arrangeMarkers([["castle", [front.item]], ["mothership", [front.item]]], EARTH_TILE_SIZE, offset);
  assert.ok(coincident.every(marker => markerAt(coincident, marker, 51, 51) === marker));
});

test("the decorative march curve keeps its original endpoints", () => {
  const from = { x: 25, y: 30 }, to = { x: 300, y: 95 };
  near(routeGeometry(from, to, 0).point, from);
  near(routeGeometry(from, to, 1).point, to);
  assert.notEqual(routeGeometry(from, to, .5).point.y, (from.y + to.y) / 2);
});
