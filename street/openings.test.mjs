import test from "node:test";
import assert from "node:assert/strict";
import { clearOpenings } from "./app/villeray/openings.ts";

const stone = "#c6c6c6";
/** A front of 8 m with one window of 1 by 2 m at 2 m over the ground, in the wall or in a bay before it. */
const front = (boxes, { parts = [], z = 0, yaw = 0 } = {}) => ({
  a: [8, 0], b: [0, 0], height: 7, brick: "#803020", iron: "#222222", wall: [], rods: [], flight: [],
  boxes: [[0, 3, z - 0.14, 1, 2, 0.06, "#36424a"], ...boxes],
  parts: [["window", 0, 1, 0, 0, 0, 3, z, 1, 2, yaw, "sash", "#eeeeee"], ...parts],
});
const flat = (x, y, w, h, z = 0.02) => [x, y, z, w, h, 0.06, stone, 0, 0, 5];
const edges = ([x, y, , w, h]) => [x - w / 2, x + w / 2, y - h / 2, y + h / 2].map((v) => +v.toFixed(3));
const stones = (d) => d.boxes.filter((b) => b[6] === stone).map(edges);

test("a band stops at both sides of a window it runs into", () => {
  assert.deepEqual(stones(clearOpenings(front([flat(0, 3, 6, 0.3)]))), [[-3, -0.5, 2.85, 3.15], [0.5, 3, 2.85, 3.15]]);
});

test("a corner stone ends at the edge of a window, and one wholly inside it goes", () => {
  assert.deepEqual(stones(clearOpenings(front([flat(0.6, 3, 0.44, 0.29)]))), [[0.5, 0.82, 2.855, 3.145]]);
  assert.deepEqual(stones(clearOpenings(front([flat(0, 3, 0.44, 0.29), flat(3, 3, 0.44, 0.29)]))), [[2.78, 3.22, 2.855, 3.145]]);
});

test("a panel keeps what stands over and under the window", () => {
  assert.deepEqual(stones(clearOpenings(front([flat(0, 3, 2, 4)]))), [[-1, 1, 1, 2], [-1, 1, 4, 5], [-1, -0.5, 2, 4], [0.5, 1, 2, 4]]);
});

test("a bar as wide as its opening belongs to it, and what hardly touches a window stays whole", () => {
  for (const own of [flat(0, 3.5, 1, 0.08), flat(0, 2.1, 1, 0.3), flat(0.2, 3, 0.1, 1.4), flat(0, 1.9, 3, 0.25), flat(0, 4.1, 3, 0.25)]) {
    const d = front([own]);
    assert.equal(clearOpenings(d), d);
  }
});

test("posts within an opening and the boards of signs stay", () => {
  const d = { ...front([flat(0.2, 3, 0.1, 2.6), flat(0.4, 3.8, 3, 0.5)]), signs: [[-1, 1.9, 3.6, 4, 0.06, "CAFÉ"]] };
  assert.equal(clearOpenings(d), d);
});

test("only what lies in the plane of the opening gives way", () => {
  for (const d of [front([flat(0, 3, 6, 0.3)], { z: 1 }), front([flat(0, 3, 6, 0.3)], { yaw: 0.8 }), front([[0, 3, 0.6, 6, 0.3, 1.2, stone]])])
    assert.equal(clearOpenings(d), d);
  assert.equal(stones(clearOpenings(front([flat(0, 3, 6, 0.3, 1.02)], { z: 1 }))).length, 2);
});

test("a cornice before a window becomes the stones between the windows", () => {
  const cornice = (y) => front([flat(0, y - 0.1, 8, 0.1), flat(0, y - 0.5, 8, 0.1)], { parts: [["cornice", 1, 3, 0, 0, 0, y, 0, 8, 0.66, 0, stone]] });
  const cut = clearOpenings(cornice(4.3));
  assert.deepEqual(cut.parts.map(([kind]) => kind), ["window"]);
  assert.deepEqual(stones(cut), [[-4, 4, 4.15, 4.25], [-4, -0.5, 3.75, 3.85], [0.5, 4, 3.75, 3.85]]);
  const above = cornice(4.8);
  assert.equal(clearOpenings(above), above);
});

test("a narrow window does not wear the corner stones of its wall", () => {
  assert.deepEqual(stones(clearOpenings(front([flat(0, 3, 0.95, 0.29), flat(0.2, 3.8, 0.11, 0.18)]))), []);
});

test("the edge of the roof has as many rows of bricks as fit above the windows", () => {
  const rows = (y, count, pattern) => clearOpenings(front([], { parts: [["cap", 0, 0, 0, 0, 0, y, 0, 8, 0.07, 0, stone, count, pattern]] })).parts[1].slice(12);
  assert.deepEqual(rows(4.3, 3, 0), [1, 0]);
  assert.deepEqual(rows(4.1, 3, 1), [0, 0]);
  assert.deepEqual(rows(4.6, 3, 1), [3, 0]);
  assert.deepEqual(rows(5, 3, 1), [3, 1]);
});

test("no flat arch hangs before a window on the turned side of a bay", () => {
  const arch = ["arch", 1, 2, 0, 0, 0.1, 3.9, 0.4, 1, 0.2, 0, "curved", stone, 1, stone, ""];
  const bay = clearOpenings(front([flat(0.1, 3.9, 0.3, 0.1, 0.4), flat(3, 1, 1, 1)], { yaw: 0.8, parts: [arch] }));
  assert.deepEqual(bay.parts.map(([kind]) => kind), ["window"]);
  assert.deepEqual(stones(bay), [[2.5, 3.5, 0.5, 1.5]]);
  assert.equal(clearOpenings(front([flat(0.1, 3.9, 0.3, 0.1)], { parts: [arch] })).parts.length, 2);
});

test("a band at the front of a bay goes on along the wall behind, where the bay ends", () => {
  const wall = [[-4, 4, 0, 7, "#803020"], [-3, -1, 0, 7, "#803020", 0.9, -0.29]];
  const d = { ...front([flat(0, 5, 8, 0.1, 0.92), flat(-2, 6, 2, 0.1, 0.92), flat(0, 1, 8, 0.1, 1.3)]), wall };
  const bands = clearOpenings(d).boxes.filter((b) => b[6] === stone).map((b) => [...edges(b).slice(0, 2), +b[2].toFixed(2)]);
  assert.deepEqual(bands.sort((p, q) => p[2] - q[2] || p[0] - q[0]), [[-4, -3, 0.02], [-1, 4, 0.02], [-3, -1, 0.92], [-3, -1, 0.92], [-4, 4, 1.3]]);
});

test("a downspout comes down beside the windows, on the nearer side with room", () => {
  const down = (x, more = []) => clearOpenings(front([], { parts: [["fixture", 1, 1, 0, 0, x, 3, 0, 0.1, 6, 0, "downspout", stone], ...more] })).parts[1][5];
  assert.equal(+down(0.2).toFixed(2), 0.61);
  assert.equal(+down(-0.3).toFixed(2), -0.61);
  assert.equal(+down(0.2, [["window", 0, 0, 0, 0, 1, 3, 0, 0.8, 2, 0]]).toFixed(2), -0.61);
  assert.equal(down(2), 2);
});

test("the boxes of parts and paths keep their places", () => {
  const d = front([flat(0, 3, 0.4, 0.3), [0, 0.1, 1, 1, 0.1, 1, "#aaaaaa"], flat(0, 3, 6, 0.3), [2, 3, -0.14, 1, 2, 0.06, "#123456"]], { parts: [["window", 4, 5, 0, 0, 2.5, 3, 0, 0.5, 2, 0, "sash", "#eeeeee"]] });
  const cut = clearOpenings({ ...d, path: 2 });
  assert.equal(cut.boxes[cut.path][6], "#aaaaaa");
  assert.equal(cut.boxes[cut.parts[1][1]][6], "#123456");
});
