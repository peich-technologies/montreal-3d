// The backs and upper floors of the homes: a lane stays free to drive through, and every door up there leads somewhere.
import "./here.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { inLanes, upperDoors } from "./clashes/backs.mjs";
import { overLanes } from "./clashes/neighbours.mjs";
import { Solids } from "./clashes/solids.mjs";
import { front } from "./clashes/things.mjs";
import { code, world } from "./clashes/world.mjs";
import { leftovers } from "./leftovers.mjs";

const map = world();
const some = (list, tell) => `${list.length}: ${list.slice(0, 6).map(tell).join(", ")}`;
const place = ([x, z]) => `${x.toFixed()},${z.toFixed()}`;

test("no gallery and no stair stands in the way through a back lane", () => {
  assert.ok(map.data.lanes?.length > 0, "the homes know no lanes: run homes.mjs again");
  const met = inLanes(map);
  assert.equal(met.length, 0, some(met, ({ kind, at }) => `${kind} at ${place(at)}`));
});

test("hardly any stair before a home reaches into the lane at its side", () => {
  const fronts = [...map.shown, ...map.lent],
    solids = new Solids();
  fronts.forEach((d, i) => front(solids, d, i, map));
  const over = new Set([...overLanes(solids, { lanes: map.data.lanes, ground: map.ground })].map(({ i }) => fronts[solids.owners[i]].name));
  if (process.env.SHOW) console.log(over.size, "homes");
  assert.ok(over.size <= leftovers.frontsInLanes, `${over.size}, at most ${leftovers.frontsInLanes}: ${[...over].slice(0, 6).join("; ")}`);
});

test("a door on an upper floor opens onto a gallery, a balcony or a stair", () => {
  const { all, loose } = upperDoors(map);
  if (process.env.SHOW) console.log(all, "doors upstairs");
  assert.ok(all > map.data.buildings.length, `${all} doors`);
  assert.equal(loose.length, 0, some(loose, ({ on, at }) => `${on} at ${place(at)}`));
});

const { looseDoors, withoutLooseDoors } = code.upperDoors;
test("a door of a drawing that nobody could step out of becomes a window, and the others stay", () => {
  const box = (x, y, w, h, deep = 0.05) => [x, y, deep / 2, w, h, deep, "#123456", 0, 0];
  const door = (from, x, y) => ["door", from, from + 1, 0, 0, x, y, 0, 0.9, 2, 0, "small", "#ffffff"];
  const deck = ["deck", 0, 0, 0, 0, 2, 3, 0, 2, 0.16, 0, 1.2];
  const rail = ["rail", 0, 0, 0, 0, -2.5, 6, 0.1, -1.5, 6, 0.1, 1];
  const d = {
    a: [0, 0], b: [8, 0], brick: "#884433", rods: [], flight: [], wall: [], path: 5,
    boxes: [box(0, 1, 0.9, 2), box(0, 4, 0.9, 2), box(2, 4, 0.9, 2), box(-2, 7, 0.9, 2), box(3, 7, 0.9, 2), box(0, 0, 1, 0.1, 2)],
    parts: [door(0, 0, 1.1), door(1, 0, 4), door(2, 2, 4), door(3, -2, 7), deck, rail, door(4, 3, 7)],
  };
  assert.deepEqual(looseDoors(d).map((p) => p.slice(5, 7)), [[0, 4], [3, 7]]);
  const made = withoutLooseDoors(d);
  assert.deepEqual(made.parts.map((p) => p[0]), ["door", "window", "door", "door", "deck", "rail", "window"]);
  assert.equal(looseDoors(made).length, 0);
  // The path and the other doors still name their own boxes, and a wall fills the foot of each opening.
  assert.deepEqual(made.boxes[made.path], d.boxes[5]);
  assert.deepEqual(made.boxes[made.parts[2][1]], d.boxes[2]);
  assert.equal(made.boxes.filter((b) => b[6] === d.brick).length, 2);
  assert.equal(withoutLooseDoors(made), made);
});
