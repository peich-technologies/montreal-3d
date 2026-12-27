import assert from "node:assert/strict";
import test from "node:test";
import { body } from "./app/villeray/driving/car.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { pileup } from "./app/villeray/driving/pile.ts";
import { breaksAt, slowedBy, strengths } from "./app/villeray/driving/strength.ts";
import { bySquare, drivenTown } from "./app/villeray/driving/town.ts";

const frail = (stuff, more) => ({ stuff, tall: 1.2, bay: 2.5, fell() {}, ...more });
const car = (vx, x = -4, z = 0) => Object.assign(body(x, z, 0, 2.3, 0.9), { vx });
/** Drives straight on without an engine until something stops it, for at most two seconds. */
function roll(town, b) {
  for (let i = 0; i < 240; i++) {
    b.x += b.vx / 120;
    b.z += b.vz / 120;
    b.heading += b.spin / 120;
    town.meet(b);
  }
  return b;
}
const fence = (stuff, more) => {
  const town = obstacles();
  town.wall([0, -10, 0, 10, frail(stuff, more)]);
  return town;
};

test("a fence stops a car that creeps and gives way to one that drives", () => {
  const town = fence("wire");
  assert.ok(roll(town, car(1)).x < 0, "a creeping car stays before it");
  assert.equal(town.broken().length, 0);
  const b = roll(town, car(12));
  assert.ok(b.x > 5, "a driving one goes through");
  assert.ok(b.vx < 12 && b.vx > 10, `keeps most of its speed: ${b.vx}`);
  const [one] = town.broken();
  assert.equal(one.frail.stuff, "wire");
  assert.deepEqual([one.from, one.to], [[0, -2.5], [0, 2.5]], "both panels that the car covers");
  assert.deepEqual(town.broken(), []);
});
test("the gap stays open, and the rest of the fence stands", () => {
  const town = fence("wire");
  roll(town, car(12));
  town.broken();
  const slow = roll(town, car(3));
  assert.equal(slow.vx, 3, "nothing in the gap");
  assert.ok(roll(town, car(1, -4, 6)).x < 0, "beside it the fence still stops a slow car");
  roll(town, car(12, -4, 6.2));
  assert.deepEqual(town.broken().map(({ from, to }) => [from[1], to[1]]), [[5, 7.5]]);
  assert.equal(town.sight([-3, 0], [3, 0]), 1);
  town.stand();
  assert.ok(roll(town, car(1)).x < 0, "after the game it is whole");
  roll(town, car(12, -4, 6.2));
  assert.equal(town.broken().length, 1, "and one fence, not the pieces of before");
});
test("stronger things need more speed and take more of it", () => {
  const mass = 1.5;
  const order = ["picket", "wire", "boards", "iron", "hydrant"].map((k) => strengths[k]);
  for (let i = 1; i < order.length; i++) {
    assert.ok(breaksAt(order[i], mass) > breaksAt(order[i - 1], mass));
    assert.ok(slowedBy(order[i], mass, 12) > slowedBy(order[i - 1], mass, 12));
  }
  for (const [kind, s] of Object.entries(strengths)) {
    // What a car only dents takes a truck.
    assert.ok(breaksAt(s, s.dents ? 9 : mass) < (s.dents ? 13 : 7), `${kind} gives way at town speed`);
    const lost = slowedBy(s, mass, 13);
    assert.ok(lost > 0 && (lost < 4 || s.dents), `${kind} takes ${lost}`);
  }
  assert.ok(breaksAt(strengths.iron, 3) < breaksAt(strengths.iron, 1), "a van breaks more than a small car");
});
test("things that stand by themselves are knocked over once", () => {
  const town = obstacles();
  town.post([0, 0, 0.16, undefined, undefined, frail("hydrant", { bay: undefined, tall: 0.8 })]);
  assert.ok(roll(town, car(3)).x < 0, "a hydrant stops a slow car");
  const b = roll(town, car(12));
  assert.ok(b.x > 4 && b.vx < 11.5, String(b.vx));
  assert.deepEqual(town.broken()[0].at, [0, 0]);
  assert.equal(roll(town, car(3)).vx, 3);
  assert.ok(!town.posted(0, 0, 1));
});
test("a camera flies over a low fence, not through a tall one", () => {
  assert.equal(fence("wire", { tall: 1.2 }).sight([-3, 0], [3, 0]), 1);
  assert.equal(fence("wire", { tall: 2.4 }).sight([-3, 0], [3, 0]), 0.5);
  assert.deepEqual(fence("wire", { tall: 1.2 }).clear(0.1, 0, 0.4), [0.1, 0]);
});
test("someone on foot is held by a low fence until it is gone, and steps over a kerb", () => {
  const town = fence("wire", { tall: 1.2 });
  assert.deepEqual(town.hold(0.1, 0, 0.4), [0.4, 0]);
  roll(town, car(12));
  assert.deepEqual(town.hold(0.1, 0, 0.4), [0.1, 0]);
  assert.deepEqual(fence("wire", { tall: 0.3 }).hold(0.1, 0, 0.4), [0.1, 0]);
});
test("breaking something dents the car a little, through the same dents as a crash", () => {
  const plan = { walk: [], road: [], junction: [], heights: new Array(4096).fill(0) };
  const town = drivenTown(plan, () => [], []);
  town.solid.wall([4, -10, 4, 10, frail("iron")]);
  const blows = [];
  const row = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0]);
  const fleet = {
    halves: [[2.3, 0.9]],
    row: () => row,
    nearby: () => [],
    marks: { hit: (car, size, blow) => blows.push({ ...blow }), harm: () => undefined, each: () => [] },
  };
  const pile = pileup(fleet, town);
  const me = Object.assign(car(10, 1), { dazed: 0 });
  pile.begin(me, 0);
  for (let i = 0; i < 60; i++) {
    me.x += me.vx / 120;
    pile.step(1 / 120);
  }
  assert.ok(me.x > 4);
  assert.ok(blows.length >= 1 && blows[0].speed > 0.3 && blows[0].speed < 3 && blows[0].x > 1.5, JSON.stringify(blows[0]));
});
test("the sides of one thing go together, and what is put away in summer stops nobody", () => {
  const solid = obstacles(),
    felled = [];
  let winter = true;
  const goal = { stuff: "goal", tall: 2, whole: true, standing: () => winter, fell: (one) => felled.push(one) };
  solid.wall([5, -2, 5, 2, goal]);
  solid.wall([7, -2, 7, 2, goal]);
  winter = false;
  assert.deepEqual(solid.hold(4.9, 0, 0.5), [4.9, 0]);
  winter = true;
  assert.notDeepEqual(solid.hold(4.9, 0, 0.5), [4.9, 0]);
  const b = Object.assign(body(3.5, 0, 0, 2.3, 0.9), { vx: 15 });
  solid.meet(b);
  assert.equal(solid.broken().length, 1);
  assert.deepEqual(solid.hold(7.1, 0, 0.5), [7.1, 0]);
});
test("someone on foot walks up what is climbed, a car does not", () => {
  const solid = obstacles();
  solid.wall([5, -2, 5, 2, undefined, true]);
  assert.deepEqual(solid.hold(4.9, 0, 0.5), [4.9, 0]);
  assert.notDeepEqual(solid.clear(4.9, 0, 0.5), [4.9, 0]);
});
test("a wooden pole is dented by a car that a truck breaks", () => {
  const told = [];
  const pole = () => {
    const town = obstacles();
    town.post([0, 0, 0.17, undefined, undefined, { stuff: "pole", tall: 10, fell: () => {} }]);
    return town;
  };
  const hit = (mass, speed) => {
    const town = pole(),
      b = Object.assign(body(-2.4, 0, 0, 2.3, 0.9, 1.5, mass), { vx: speed });
    town.meet(b);
    told.push(town.broken().map(({ dented }) => Boolean(dented)));
    return b.vx;
  };
  assert.ok(hit(1.45, 15) < 2, "a car stops");
  assert.ok(hit(6.5, 16) > 6, "a truck goes on");
  hit(1.45, 3);
  assert.deepEqual(told, [[true], [false], []]);
});

test("Fences told a square at a time are each told once, in the square of their middle", () => {
  const lines = [[70, 5, 100, 5], [-10, -10, -30, -10], [81, 1, 90, 1]],
    near = bySquare(lines, ([ax, az, bx, bz]) => [(ax + bx) / 2, (az + bz) / 2]);
  assert.deepEqual(near(1, 0), [lines[0], lines[2]]);
  assert.deepEqual(near(-1, -1), [lines[1]]);
  assert.deepEqual(near(0, 0), []);
});
test("what still stands of a broken fence goes with the part of the city it belongs to", () => {
  const town = obstacles();
  town.wall([0, -10, 0, 10, frail("wire")], "there");
  roll(town, car(12));
  assert.ok(roll(town, car(1, -4, 6)).x < 0, "the rest of it stands");
  town.leave("there");
  assert.equal(roll(town, car(1, -4, 6)).vx, 1, "nothing stops a car where it was");
});
