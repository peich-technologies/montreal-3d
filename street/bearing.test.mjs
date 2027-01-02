import test from "node:test";
import assert from "node:assert/strict";
import { bearing, craft } from "./app/villeray/craft.ts";

const brick = "#803020";
const wall = (l, r, b, t, front = 0, turn) => [l, r, b, t, brick, front, front - 0.29, turn];
const home = (walls, parts) => ({ name: "1 rue Test", a: [8, 0], b: [0, 0], height: 7, brick, iron: "#222222", surface: 0, wall: walls, boxes: [], rods: [], flight: [], parts });
/** A window of 1 by 2 m, 2 m over the ground, with the wall around it. */
const around = (l, r, front, turn) => [wall(l, r, 0, 2, front, turn), wall(l, r, 4, 7, front, turn), wall(l, -0.5, 2, 4, front, turn), wall(0.5, r, 2, 4, front, turn)];
const window = (x, z = 0, yaw = 0) => ["window", 0, 0, 0, 0, x, 3, z, 1, 2, yaw, "sash", "#eeeeee", "one", "dark", 1, 1, 0, "stone"];
const head = (x, style, z = 0) => ["head", 0, 0, 0, 0, x, 4, z, 1, 2, 0, style, "#cccccc"];
/** How far the stones before the wall reach to both sides. */
const reach = (d) => {
  const stones = craft(d).boxes.filter(([, y, z, w, h, deep]) => z + deep / 2 > 0.02 && w > 0 && h < 0.35 && (y < 2 || y > 4));
  return [Math.min(...stones.map(([x, , , w]) => x - w / 2)), Math.max(...stones.map(([x, , , w]) => x + w / 2))].map((v) => +v.toFixed(3));
};

test("a sill runs past its window on a wall and ends where the wall does", () => {
  assert.deepEqual(reach(home(around(-4, 4), [window(0)])), [-0.6, 0.6]);
  assert.deepEqual(reach(home(around(-0.54, 4), [window(0)])), [-0.54, 0.6]);
});

test("lintels end at the corner of the wall, whatever their stones", () => {
  for (const style of ["lintel", "raised_centre", "keystone_and_ends", "frame"]) {
    const [left, right] = reach(home(around(-0.52, 4), [head(0, style)]));
    assert.ok(left >= -0.52 && right > 0.6, `${style} from ${left} to ${right}`);
  }
});

test("a sill ends at the next opening and runs over the joints of the wall", () => {
  const joined = [wall(-4, -1.2, 0, 7), wall(-1.2, -0.56, 0, 2), wall(-0.56, 0.58, 0, 2), wall(-0.5, 0.5, 4, 7)];
  assert.deepEqual(reach(home(joined, [window(0)])), [-0.6, 0.58]);
});

test("a stone in a bay rests on the side of the bay it belongs to", () => {
  const bay = [...around(-0.55, 0.55, 1), wall(-4, 4, 0, 7)];
  assert.deepEqual(reach(home(bay, [window(0, 1)])), [-0.55, 0.55]);
  const turned = bearing(home([wall(1, 2.04, 0, 7, 0.5, 0.8)], []), 1.52, 1, 0.5 - 0.145 + 0.145 * Math.cos(0.8), 0.8, 1);
  assert.ok(turned[0] > -0.75 && turned[1] < 0.75, String(turned));
});

test("a stone over another opening rests on the wall beside it", () => {
  const stacked = [wall(-4, -0.5, 0, 7), wall(0.5, 4, 0, 7), wall(-0.5, 0.5, 4, 7)];
  assert.deepEqual(reach(home(stacked, [window(0)])), [-0.6, 0.6]);
  const pair = [wall(-4, -0.5, 0, 7), wall(-0.5, 4, 4, 7)];
  assert.deepEqual(bearing(home(pair, []), 0, 1.95, 0, 0, 1), [-4, 0.5]);
});

test("where no wall is known the stone keeps its size", () => {
  assert.deepEqual(bearing(home([], []), 0, 2, 0, 0, 1), [-Infinity, Infinity]);
});
