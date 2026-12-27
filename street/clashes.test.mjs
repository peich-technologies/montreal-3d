import assert from "node:assert/strict";
import test from "node:test";
import { audit, onItsWall } from "./clashes/audit.mjs";
import { bySize, leftovers } from "./leftovers.mjs";
import { clashes, Solids, Space, sunk } from "./clashes/solids.mjs";

test("two boxes are as deep in each other as one must move to come clear", () => {
  const s = new Solids();
  s.upright("car", "a", [0, 0, 0], [4, 1.5, 2]);
  s.upright("car", "b", [0, 0, 1.7], [4, 1.5, 2]);
  s.upright("car", "c", [0, 0, 2.1], [4, 1.5, 2]);
  // Turned by an eighth, its corner reaches further than its side.
  s.upright("car", "d", [0, 0, -2.3], [2, 1.5, 2], Math.PI / 4);
  assert.ok(Math.abs(sunk(s, 0, 1) - 0.3) < 1e-9);
  assert.equal(sunk(s, 0, 2), 0);
  assert.ok(Math.abs(sunk(s, 0, 3) - (Math.SQRT2 - 1.3)) < 1e-9);
});

test("a bar passes over what is lower than itself", () => {
  const s = new Solids();
  s.upright("bin", "a", [0, 0, 0], [1, 1, 1]);
  s.bar("rail", "b", [-3, 1.1, 0], [3, 1.1, 0], 0.1);
  s.bar("rail", "c", [-3, 0, 0], [3, 1, 0], 0.1);
  assert.equal(sunk(s, 0, 1), 0);
  assert.ok(sunk(s, 0, 2) > 0.1);
});

test("each pair is found once, however many squares it covers", () => {
  const s = new Solids();
  s.bar("fence", "a", [-20, 0.5, 0], [20, 0.5, 0], 0.1, 1);
  s.bar("fence", "b", [-20, 0.5, 1], [20, 0.5, -1], 0.1, 1);
  s.upright("tree", "c", [100, 0, 0], [1, 1, 1]);
  assert.equal([...clashes(s, () => 0.02)].length, 1);
  assert.equal([...clashes(s, (a, b, own) => (own ? 0.02 : undefined))].length, 0);
});

test("a fence that stands on the low wall of its own yard is no clash", () => {
  const home = ["1 rue A low_wall", "1 rue A iron_fence"];
  assert.ok(onItsWall(...home) && onItsWall(...home.toReversed()));
  assert.ok(!onItsWall("1 rue A iron_fence", "1 rue A iron_fence"));
  assert.ok(!onItsWall("1 rue A low_wall", "1 rue A low_wall"));
  assert.ok(!onItsWall("1 rue A low_wall", "1 rue A hedge"));
});

test("a space tells what something would stand in, and keeps only what is put there", () => {
  const space = new Space();
  const box = (x) => (s) => s.upright("car", "a", [x, 0, 0], [4, 1, 2]);
  const first = space.put(box(0));
  assert.equal(space.met(box(3), () => 0).length, 1);
  assert.equal(space.met(box(3), () => 0).length, 1);
  assert.equal(space.met(box(5), () => 0).length, 0);
  assert.equal(space.met(box(3), () => undefined).length, 0);
  space.take(first);
  assert.equal(space.met(box(3), () => 0).length, 0);
});

/** Pairs that may still stand in each other over the whole map, for the classes that rules settle. */
const ceilings = {
  "car x gallery": 0, "gallery x lane fence": 0, "gallery x lane hedge": 0, "gallery x lane thing": 0, "bin x lane fence": 0,
  "bin x gallery": 0, "car x lane fence": 0, "car x yard tree": 0, "gallery x yard tree": 0, "lane fence x pole": 0,
  "bin x lane hedge": 0, "bin x pole": 0, "bed x porch": 0, "lane thing x lane thing": 0, "porch x yard tree": 0, "shelter x signal": 0,
  "wire x building": 2, "deck x gallery": 2,
  "bay x shrub of one home": 0, "porch x shrub of one home": 6, "rail x shrub of one home": 2, "tread x yard fence of one home": 0,
  "hand x rail of one home": 28, "rail x tread of one home": 8, "works x yard fence": 3, "lamp x works": 3, "fuel thing x sign": 0, "cap x cap": 36, "post x tread of one home": 6, "porch x porch": 15, "porch x rail": 14, "rail x rail": 6, "hand x hand": 6,
  ...leftovers.pairs,
};

test("over the whole map, what the rules settle stays settled", () => {
  const found = audit(),
    count = (name) => found.get(name)?.length ?? 0;
  const limit = (name, most) => (name in leftovers.pairs ? most : bySize(most));
  const over = Object.entries(ceilings).filter(([name, most]) => count(name) > limit(name, most)).map(([name, most]) => `${name}: ${count(name)}, at most ${limit(name, most)}`);
  assert.deepEqual(over, []);
  const all = [...found.values()].reduce((sum, list) => sum + list.length, 0);
  assert.ok(all > 0 && all < bySize(575), `${all} pairs in all`);
});
