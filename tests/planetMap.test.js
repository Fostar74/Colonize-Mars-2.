const test = require("node:test");
const assert = require("node:assert/strict");
const { planets, clampZoom, project, unproject, markerPoint, cameraOffset, nearestMarker, routeGeometry } = require("../src/shared/planetMap");
const offset = { x: 597, y: -415 };
const near = (actual, expected) => {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-9);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-9);
};

test("Earth preserves one-based tile centers and exact hits through projection", () => {
  assert.equal(planets.earth.size, 100);
  assert.equal(planets.mars.size, 200);
  assert.notEqual(planets.earth.ground, planets.mars.ground);
  const items = [{x: 1, y: 100}, {x: 100, y: 1}, {x: 50, y: 50}];
  for (const scale of [9, 23.4, 60]) {
    for (const item of items) {
      const pixel = markerPoint(item, scale, offset);
      const world = unproject(pixel, scale, offset);
      assert.equal(Math.floor(world.x) + 1, item.x);
      assert.equal(Math.floor(world.y) + 1, item.y);
      assert.equal(nearestMarker(items, pixel, scale, offset, 10), item);
    }
    const outside = unproject(project(100.2, 54, scale, offset), scale, offset);
    assert.equal(Math.floor(outside.x) + 1, 101);
  }
});

test("wheel and pinch keep the same world point under the gesture anchor", () => {
  assert.equal(clampZoom(0), .15);
  assert.equal(clampZoom(5), 1);
  const anchor = { x: 540, y: 350 };
  const world = unproject(anchor, 23.4, offset);
  for (const target of [anchor, { x: 580, y: 310 }]) {
    const next = cameraOffset(world, target, 51);
    near(project(world.x, world.y, 51, next), target);
  }
  near(project(world.x, world.y, 23.4, { x: offset.x + 40, y: offset.y - 40 }), { x: 580, y: 310 });
});

test("the decorative march curve keeps its original endpoints", () => {
  const from = { x: 25, y: 30 }, to = { x: 300, y: 95 };
  near(routeGeometry(from, to, 0).point, from);
  near(routeGeometry(from, to, 1).point, to);
  assert.notEqual(routeGeometry(from, to, .5).point.y, (from.y + to.y) / 2);
});
