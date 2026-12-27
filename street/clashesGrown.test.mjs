// Trees beside walls, and the stairs of the drawings that other areas borrow.
import assert from "node:assert/strict";
import test from "node:test";
import { besideWalls, reach } from "./clashes/crowns.mjs";
import { tangled } from "./clashes/neighbours.mjs";
import { walls } from "./clashes/things.mjs";
import { read, world } from "./clashes/world.mjs";
import { area, areas } from "./here.mjs";
import { leftovers } from "./leftovers.mjs";

test("a tree beside a wall leans away from it and keeps its leaves outside", () => {
  const map = world(),
    { records, besideWalls: list } = read("greenery/forest"),
    inside = walls(map),
    beside = new Map(list.map(([i, ...way]) => [i, way]));
  assert.equal(JSON.stringify(list), JSON.stringify(besideWalls(map, records)));
  let within = 0;
  map.data.trees.forEach(([x, z], i) => {
    const [lost, a, b] = beside.get(i) ?? [0, 0, 0],
      [, , , , tall, wide] = records[i];
    // It keeps more than half of its width and never leans by more than a sixth of a radian.
    assert.ok(lost <= 8 && Math.hypot(a, b) <= 9);
    if (reach(inside, [x, map.ground(x, z), z], tall, wide * (1 - lost / 20), [-b / 50, a / 50]).deep > 1) within++;
  });
  assert.ok(within <= leftovers.crownsInWalls, `${within} crowns more than a metre in a wall`);
});

test("a drawing that is lent to another area has nothing standing in its own stairs", { skip: area === areas[0] }, () => {
  const { homes } = read("district/homes"),
    lent = read("district/patterns").map(([i, more]) => ({ ...homes[i], ...more }));
  assert.ok(lent.length > 50);
  assert.deepEqual(lent.filter((d) => d.roof === -1 && tangled(d)).map((d) => d.name), []);
});
