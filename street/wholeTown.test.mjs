import assert from "node:assert/strict";
import test from "node:test";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { drivenTown, wholeTown } from "./app/villeray/driving/town.ts";
import { body } from "./app/villeray/driving/car.ts";
import { sidewalkRise } from "./app/villeray/slabs.ts";

const box = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];
/** A flat map of 24 by 24 cells of 8 m around a place. */
const land = (x, high) => Object.assign(Array(25 * 25).fill(high * 100), { middle: [x, 0], cells: [24, 24] });
function city() {
  const solid = obstacles(),
    whole = wholeTown(solid);
  const sheet = (x) => {
    const heights = land(x, 3);
    const plan = { heights, road: [[box(x - 64, -6, 128, 12)]], walk: [[box(x - 64, 6, 128, 4)]], junction: [] };
    const town = drivenTown(plan, () => [{ rings: [box(x - 5, 20, 10, 10)] }], [[x, 8, 0.2]], undefined, undefined, undefined, solid);
    return { town, heights, closed: (u) => Math.abs(u - x) < 1 };
  };
  return { solid, whole, sheet };
}

test("someone goes from one map onto the next as if they were one", () => {
  const { whole, sheet } = city();
  whole.join(sheet(0));
  assert.equal(whole.under(100, 0), "grass");
  assert.ok(whole.closed(100, 0));
  whole.join(sheet(128));
  for (const x of [30, 60, 63.9, 64.1, 70, 120]) {
    assert.equal(whole.under(x, 0), "road", `${x}`);
    assert.equal(whole.under(x, 8), "walk", `${x}`);
    assert.ok(Math.abs(whole.level(x, 8) - 3 - sidewalkRise) < 1e-9, `${x}`);
    assert.ok(!whole.closed(x, 0), `${x}`);
  }
  assert.ok(whole.closed(0, 0) && whole.closed(128, 0));
  assert.ok(whole.roofed(128, 25) && !whole.roofed(64, 25));
});

test("what stands on a map goes with it, and nothing else", () => {
  const { solid, whole, sheet } = city();
  whole.join(sheet(0));
  const drop = whole.join(sheet(128));
  whole.approach(128, 25);
  whole.approach(0, 25);
  const free = (x, z) => solid.meet(body(x, z, 0, 2, 0.9, 1.4, 1.5)) === 0 && !solid.posted(x, z, 0.5) && solid.house([x, z - 10], [x, z]) === 1;
  assert.ok(!free(128, 25) && !free(0, 25) && solid.posted(128, 8, 0.1));
  drop();
  assert.ok(free(128, 25) && !solid.posted(128, 8, 0.1));
  assert.ok(!free(0, 25) && solid.posted(0, 8, 0.1));
  assert.equal(whole.under(128, 0), "grass");
});
