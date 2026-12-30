import assert from "node:assert/strict";
import test from "node:test";
import { left, right, roofWithinLot, withinLot } from "./app/villeray/withinLot.ts";

const home = {
  a: [0, 0],
  b: [8, 0],
  flight: [
    [[3.2, 3, 1], [4.2, 3, 1]],
    [[3.2, 0, 3], [4.2, 0, 3]],
  ],
  boxes: [
    [3.8, 1, 0, 1, 1, 0.1, "#888888"],
    [3.7, 1, 0.5, 1, 0.2, 1, "#888888"],
  ],
  rods: [],
  parts: [
    ["window", 0, 1, 0, 0, 3.8, 1, 0, 1, 1, 0],
    ["rail", 0, 0, 0, 0, -4, 3, 1, 4.1, 3, 1, 0.9],
  ],
};
test("a stair over the line comes back to it, and the windows stay", () => {
  const d = withinLot(home, right);
  const xs = d.flight.flat().map((p) => p[0]);
  assert.ok(Math.max(...xs) < 4 && Math.max(...xs) > 3.9);
  assert.ok(Math.min(...xs) > 3 && Math.min(...xs) <= 3.2);
  assert.deepEqual(d.boxes[0], home.boxes[0]);
  assert.ok(d.boxes[1][0] + d.boxes[1][3] / 2 < 4);
  assert.deepEqual(d.parts[0], home.parts[0]);
  assert.equal(d.parts[1][5], -4);
  assert.ok(d.parts[1][8] < 4);
});
test("a side that nobody asks for, or that keeps to its own lot, stays as it is", () => {
  assert.equal(withinLot(home, 0), home);
  assert.deepEqual(withinLot(home, left).flight, home.flight);
  const inside = { ...home, flight: [], boxes: [], parts: [] };
  assert.equal(withinLot(inside, left | right), inside);
});
test("the edge of a roof ends with its wall, and a short one stays where it is", () => {
  const roofed = { ...home, boxes: [[0, 7, -0.4, 8.05, 0.07, 0.96, "#888888"], [2, 6, 0, 1, 0.1, 0.4, "#888888"]], parts: [["cap", 0, 1, 0, 0, 0, 7, 0, 8.05, 0.07, 0, "#888888"], ["cornice", 1, 2, 0, 0, 2, 6, 0, 1, 0.1, 0, "#888888"]] };
  const d = roofWithinLot(roofed);
  assert.deepEqual([d.parts[0][5], d.parts[0][8], d.boxes[0][3]], [0, 8, 8]);
  assert.equal(d.parts[1], roofed.parts[1]);
  assert.equal(d.boxes[1], roofed.boxes[1]);
  assert.equal(roofWithinLot(d), d);
});

test("the joint at a party wall leaves room for the projecting roof trim on both sides", () => {
  const d = { ...home, boxes: [[0, 7, 0, 8, 0.07, 0.4, "#888888"]], parts: [["cap", 0, 1, 0, 0, 0, 7, 0, 8, 0.07, 0]] };
  const cut = roofWithinLot(d, 0.04);
  assert.equal(cut.parts[0][8], 7.92);
  assert.equal(cut.boxes[0][3], 7.92);
  assert.equal(roofWithinLot(cut, 0.04), cut);
});

test("roof trim stops at a return wall on the affected end only", () => {
  const d = { ...home, boxes: [[0, 7, 0, 8, 0.07, 0.4, "#888888"]], parts: [["cap", 0, 1, 0, 0, 0, 7, 0, 8, 0.07, 0]] };
  const cut = roofWithinLot(d, 0.35, 0);
  assert.equal(cut.parts[0][8], 7.65);
  assert.equal(cut.boxes[0][0] + cut.boxes[0][3] / 2, 4);
});
