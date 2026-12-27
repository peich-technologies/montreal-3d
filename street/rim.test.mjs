import test from "node:test";
import assert from "node:assert/strict";
import { cellsInside, owns } from "./app/villeray/grid.ts";
import { fade, fine, keyOf, outline, rimOf } from "./app/villeray/rim.ts";

/** A level map of 64 by 32 cells, and the part of it within an outline. */
const map = (rings, middle = [0, 0]) => {
  const heights = Object.assign(Array(65 * 33).fill(100), { middle, cells: [64, 32], rings });
  heights.own = cellsInside(heights, rings);
  return heights;
};
/** How many metres inside the outline a place lies, as the graphics chip works it out between the corners. */
const inland = (heights, rim, x, z) => {
  const u = (x - heights.middle[0]) / 8 + 32,
    v = (z - heights.middle[1]) / 8 + 16,
    [i, j] = [Math.floor(u), Math.floor(v)],
    [s, t] = [u - i, v - j];
  const at = (a, b) => (rim[(j + b) * 65 + i + a] - outline) / fine;
  return s + t <= 1 ? at(0, 0) * (1 - s - t) + at(1, 0) * s + at(0, 1) * t : at(1, 1) * (s + t - 1) + at(1, 0) * (1 - t) + at(0, 1) * (1 - s);
};
// Its west side runs at an angle to the cells, which end in teeth there.
const slanted = [[[-150, 100], [150, 100], [150, -100], [-60, -100]]];
const wayIn = (x, z) => ((x + 60) * 200 + (z + 100) * 90) / Math.hypot(200, 90);

test("the ground ends along the line of the outline, not with the cells", () => {
  const heights = map(slanted),
    { rim, touched } = rimOf(heights);
  let checked = 0;
  for (let z = -60; z <= 60; z += 3.7)
    for (let x = -140; x < 60; x += 2.3) {
      const true_ = wayIn(x, z),
        said = inland(heights, rim, x, z);
      if (true_ > -4 && true_ < 11) {
        assert.ok(Math.abs(said - true_) < 0.2, `${x}, ${z}: ${said} for ${true_}`);
        checked++;
      }
      // Wherever this ground still lies, the map has the cell. Wherever it is gone, the plain city draws below it.
      if (true_ > fade[0]) assert.ok(owns(heights, x, z), `${x}, ${z}`);
      if (said < fade[1] && owns(heights, x, z)) assert.ok(touched.has(keyOf(8, x, z)) && touched.has(keyOf(32, x, z)) && touched.has(keyOf(128, x, z)));
      if (true_ > 40) assert.ok(!touched.has(keyOf(8, x, z)));
    }
  assert.ok(checked > 200);
});

test("nothing gives way where another detailed part goes on, and only until it is taken down", () => {
  const west = [[[-200, 100], [-150, 100], [-60, -100], [-200, -100]]];
  const [one, other] = [map(slanted), map(west)];
  const alone = rimOf(one),
    beside = rimOf(one, [other]);
  const on = [wayIn(-100, 0) - 6, 0].map((v, k) => (k ? 0 : -100 - v / 0.912));
  assert.ok(inland(one, alone.rim, ...on) < fade[1]);
  assert.ok(inland(one, beside.rim, ...on) > fade[1]);
  assert.ok(!beside.touched.has(keyOf(8, ...on)));
  // The far side stays open.
  assert.ok(inland(one, beside.rim, 146, 0) < fade[1]);
});
