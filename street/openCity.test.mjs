import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera } from "three";
import { Sight } from "./app/villeray/sight.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { inView, openGround } from "./app/villeray/openCity.ts";
import { ground, plans } from "./app/villeray/island/shapes.ts";
import { tileOf } from "./app/villeray/island/tiles.ts";

const bytes = gunzipSync(readFileSync(new URL("island-example.bin", import.meta.url)));
const tile = tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const shape = ground(tile, plans.near);
/** The cells that the first triangles draw, by their first point. */
const drawn = (into, many) => {
  const cells = new Map();
  for (let t = 0; t < many; t += 6) {
    const a = Math.min(...into.subarray(t, t + 6));
    if (a < 65 * 65 && into[t + 5] < 65 * 65 && Math.max(...into.subarray(t, t + 6)) < 65 * 65) cells.set(a, (cells.get(a) ?? 0) + 1);
  }
  return cells;
};

test("a tile draws all of its ground where nothing else does", () => {
  const into = shape.index.slice().fill(0);
  assert.deepEqual(openGround(shape, 64, 64, into, new Set(), () => undefined), [[0, 0, shape.index.length]]);
  assert.deepEqual(into, shape.index);
});
test("the ground of a tile leaves out the cells that a detailed map has, and those alone", () => {
  const into = shape.index.slice();
  const [[, , many]] = openGround(shape, 64, 64, into, new Set(), () => (i, j) => i < 10 && j >= 60);
  const cells = drawn(into, many);
  assert.equal(cells.size, 64 * 64 - 40);
  assert.ok([...cells.values()].every((times) => times === 1));
  assert.ok(![...cells.keys()].some((a) => a % 65 < 10 && Math.floor(a / 65) >= 60));
});
test("a square that a finer tile draws is left out", () => {
  assert.deepEqual(openGround(shape, 64, 64, shape.index.slice(), new Set([0]), () => undefined), []);
});
test("the ground of a coarse tile comes in a stretch for each square of it", () => {
  const parts = [0, 1, 2].map((square) => ({ square, home: 0, touch: 0, start: square * 6, count: 6 }));
  const index = Uint16Array.from({ length: 18 }, (_, i) => i % 4);
  assert.deepEqual(openGround({ index, parts }, 1, 1, index.slice(), new Set([1]), () => undefined), [[0, 0, 6], [2, 6, 6]]);
});

const looking = (camera, hides = () => false) => ({ eye: camera, reaches: (box) => box.max.x > 0, skyline: { on: true, hidesBox: hides } });
// Four squares of 512 m side by side, and the viewer at the corner of the second.
const tile_ = { corner: [-512, 0], side: 512, across: 4, over: 60, low: 0, high: 20 };
const four = [0, 1, 2, 3].map((square) => [square, square * 30, 30]);
test("only the squares that a look reaches are drawn, joined where they follow each other", () => {
  assert.deepEqual(inView(tile_, four, looking({ x: 10, z: 100 }), 4000), [[0, 120]]);
  assert.deepEqual(inView({ ...tile_, corner: [-2000, 0] }, four, looking({ x: 10, z: 100 }), 4000), [[90, 30]]);
});
test("nothing is drawn beyond the end of the view", () => {
  assert.deepEqual(inView({ ...tile_, corner: [0, 0] }, four, looking({ x: 10, z: 100 }), 700), [[0, 60]]);
});
test("what houses hide is left out, but not so near that water may show it", () => {
  const all = looking({ x: 10, z: 100 }, () => true);
  assert.deepEqual(inView({ ...tile_, corner: [1100, 0] }, four, all, 4000), [[0, 30]]);
});
test("a long bridge is drawn as long as its end is in view, though its middle is not", () => {
  const behind = { ...tile_, corner: [-2048 - 100, 0] };
  assert.deepEqual(inView(behind, four, looking({ x: 10, z: 100 }), 4000), []);
  assert.deepEqual(inView({ ...behind, over: 230 }, four, looking({ x: 10, z: 100 }), 4000), [[90, 30]]);
});

test("a camera that looks east draws the squares to the east", () => {
  const camera = new PerspectiveCamera(60, 0.5, 0.1, 4000);
  camera.position.set(1000, 2, 250);
  camera.lookAt(2000, 2, 250);
  camera.updateMatrixWorld();
  const sight = new Sight();
  sight.update(camera);
  assert.deepEqual(inView({ ...tile_, corner: [0, 0] }, four, sight, 4000), [[30, 90]]);
});
