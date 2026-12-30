import test from "node:test";
import assert from "node:assert/strict";
import { around, kept } from "./clashes/room.mjs";
import { code } from "./clashes/world.mjs";

test("the nearest free place comes first, and the place itself is not offered again", () => {
  const spots = [...around(1, 0.5, 0.5)];
  assert.ok(!spots.some(([a, b]) => !a && !b));
  const far = spots.map((p) => Math.hypot(...p));
  assert.deepEqual(far, far.toSorted((p, q) => p - q));
  assert.ok(spots.every(([a, b]) => Math.abs(a) <= 1 && Math.abs(b) <= 0.5));
});

test("a fence keeps the stretches between what stands in it, but no stubs", () => {
  assert.deepEqual(kept(10, [[2, 3], [2.5, 4], [9.7, 10]], 0.5), [[0, 2], [4, 9.7]]);
  assert.deepEqual(kept(3, [], 0.5), [[0, 3]]);
  assert.deepEqual(kept(1, [[0, 1]], 0.5), []);
});

test("the ground behind a home ends at the street front that another one shows there", () => {
  const home = (a, b) => ({ faces: [{ a, b }], front: [], rings: [] });
  const before = code.frontsBefore([home([2, 1.2], [6, 1.2]), home([0, 0], [0, -8]), home([40, 0], [40, 5])]);
  // The wall runs along x and looks toward z.
  assert.equal(before([0, 0], [8, 0], [0, 1]), 1.2);
  assert.equal(before([-8, 0], [0, 0], [0, 1]), 10, "a front around the corner looks away");
  assert.equal(code.frontsBefore([home([8, 0], [8, 5])])([0, 0], [8, 0], [0, 1]), 0, "a front in an inner corner");
});

test("a fence stops before a tree and where the steps of a stair come through it, a hedge only for the steps", () => {
  const d = { name: "1 rue", a: [5, 0], b: [-5, 0], boxes: [], rods: [], wall: [], parts: [],
    flight: [[[-1, 1, 1], [1, 1, 1]], [[-1, 0, 3], [1, 0, 3]]] };
  const frame = code.frontageFrame(d, 0);
  const at = (u, v) => [frame.elements[0] * u + frame.elements[8] * v, frame.elements[2] * u + frame.elements[10] * v];
  const walk = [[[at(-9, 2), at(9, 2), at(9, 4), at(-9, 4)]]];
  const runs = (kind, tree = [3, 1.9]) => code.yardRuns([kind, -4.5, 4.5, 1, "#333333"], d, frame, { walk, road: [], trees: [[...at(...tree), 0, 0]] }, () => 0)
    .map((run) => run.map(([u]) => +u.toFixed(2)));
  assert.deepEqual(runs("hedge"), [[-4.5, -1.1], [1.1, 4.5]]);
  assert.deepEqual(runs("iron_fence"), [[-4.5, -1.1], [1.1, 2.6], [3.4, 4.5]]);
  assert.deepEqual(runs("iron_fence", [4.7, 1.9]), [[-4.5, -1.1], [1.1, 4.3]], "a trunk just past the end reaches in");
  assert.deepEqual(runs("low_wall", [3, 1.35]), [[-4.5, -1.1], [1.1, 2.6], [3.4, 4.5]], "a thick trunk half a metre behind the line touches it");
  assert.deepEqual(runs("low_wall", [3, 1.1]), [[-4.5, -1.1], [1.1, 4.5]]);
});

test("a rear flight can reach a projecting window beyond the end of the surveyed wall", async () => {
  const { gallery } = await import("./clashes/things.mjs");
  const { Space } = await import("./clashes/solids.mjs");
  const front = new Space();
  front.put((s) => s.upright("window", "house", [8.19, 1, 2], [0.1, 1.6, 1.2]));
  const flight = (x) => front.met((s) => gallery(s, [
    { kind: "flight", x, y: 0, z: 2, turn: 0, size: [0.9, 3, 3] },
  ]), () => 0.02);
  assert.ok(flight(7.9).length > 0);
  assert.equal(flight(7).length, 0);
});

test("the build visits every borrowed block once, even far from Villeray", async () => {
  const { all } = await import("./clashes/world.mjs");
  const faces = [
    { a: [3500, 3000], b: [3510, 3000] },
    { a: [3500, 3010], b: [3510, 3010] },
    { a: [-16, 20], b: [8, 20] },
  ];
  const plans = new Map(faces.map((f) => [f, {}]));
  const homes = all((i, j) => i === 43 && j === 37 ? ["far"] : i === -1 && j === 0 ? ["near"] : [], plans);
  assert.deepEqual(homes.sort(), ["far", "near"]);
});
