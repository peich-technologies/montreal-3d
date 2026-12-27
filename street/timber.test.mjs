import test from "node:test";
import assert from "node:assert/strict";
import { body, coast, drive, driven, speeds } from "./app/villeray/driving/car.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { trunks } from "./app/villeray/driving/posts.ts";
import { lowPlants, paceLost, paceToBreak, squash, sway, topple } from "./app/villeray/driving/timber.ts";

const road = { grip: 1, drag: 0, slope: 0 };
const rolling = (pace, z = 0) => Object.assign(driven(body(0, z, 0, 2.3, 0.9)), { vx: pace });
/** Drives into a tree ten metres ahead and says how it went. */
function meetTree(girth, pace, z = 0, pedal = 0) {
  const town = obstacles(),
    car = rolling(pace, z);
  town.post([10, 0, 0.14, { index: 7, girth }]);
  let knock = 0;
  const hits = [];
  for (let i = 0; i < 240; i++) {
    drive(car, { pedal, wheel: 0, handbrake: false }, road, 1 / 120);
    knock = Math.max(knock, town.meet(car));
    hits.push(...town.struck());
  }
  return { town, car, knock, hits };
}

test("a young tree breaks, and costs the car some of its speed", () => {
  const free = rolling(13);
  for (let i = 0; i < 240; i++) drive(free, { pedal: 0, wheel: 0, handbrake: false }, road, 1 / 120);
  const { town, car, knock, hits } = meetTree(8, 13);
  assert.equal(hits.length, 1);
  assert.deepEqual([hits[0].index, hits[0].broken], [7, true]);
  assert.ok(car.x > 15, "drives on");
  const lost = speeds(free)[0] - speeds(car)[0];
  assert.ok(lost > 0.3 && lost < 3, String(lost));
  assert.ok(knock > 0.5 && knock < 4, String(knock));
  assert.ok(!town.posted(10, 0, 0.3), "nothing stands there any more");
});
test("a thicker tree takes more speed to break, and an old one never does", () => {
  assert.ok(meetTree(18, 14).hits[0].broken);
  const slow = meetTree(18, 6);
  assert.ok(!slow.hits.some((h) => h.broken) && slow.car.x < 9);
  const old = meetTree(45, 30);
  assert.ok(!old.hits.some((h) => h.broken) && old.car.x < 9);
  assert.ok(old.hits[0].hard > 10, "it is felt by the tree");
  for (let g = 3; g < 30; g++) assert.ok(paceToBreak(g + 1) >= paceToBreak(g));
  assert.ok(paceLost(20) > paceLost(6));
  // Weight counts: a truck fells what stops a small car.
  assert.ok(paceToBreak(20, 6.5) < paceToBreak(20, 1.6) && paceToBreak(20, 1.6) < paceToBreak(20, 1.1));
  assert.equal(paceToBreak(25, 1.6), Infinity);
  assert.ok(paceToBreak(25, 2.75) < 15 && paceToBreak(25, 14) < 7);
  assert.equal(paceToBreak(40, 14), Infinity);
  assert.ok(paceLost(20, 6.5) < paceLost(20, 1.6));
});
test("a car that only leans on a young tree is held by it", () => {
  const { car, hits } = meetTree(12, 1.2);
  assert.ok(!hits.some((h) => h.broken) && car.x < 9);
});
test("a tree hit by one corner turns the car towards it", () => {
  const { car } = meetTree(12, 14, 0.7);
  assert.ok(car.heading > 0.001, String(car.heading));
  assert.ok(car.heading < 0.5);
});
test("a felled tree stands again once the game is over", () => {
  const { town } = meetTree(8, 13);
  town.stand();
  assert.ok(town.posted(10, 0, 0.3));
  const car = rolling(1);
  car.x = 7.75;
  assert.equal(town.struck().length, 0);
});
test("traffic pushed into a young tree breaks it too", () => {
  const town = obstacles(),
    car = body(0, 0, 0, 2.3, 0.9);
  car.vx = 12;
  town.post([6, 0, 0.14, { index: 1, girth: 7 }]);
  for (let i = 0; i < 200; i++) {
    coast(car, 1 / 120);
    town.meet(car);
  }
  assert.ok(town.struck()[0].broken);
});
test("trees bring their girth along to the solid posts", () => {
  const posts = [...trunks([[1, 2, 4], [3, 4, 0.01], [5, 6, 12]], [5, 5, 40], "here")];
  assert.deepEqual(posts.map((p) => p[3]), [{ index: 0, girth: 5, of: "here" }, { index: 2, girth: 40, of: "here" }]);
});

const tree = { x: 10, z: 0.2, height: 4.2, radius: 1.4 };
function fall(pace, dt = 1 / 60) {
  const way = topple(rolling(pace), tree);
  const tilts = [];
  let i = 0;
  while (way.advance(dt) && i++ < 2000) tilts.push(way.tilt);
  return { way, tilts, seconds: i * dt };
}
test("a tree leans on its root, breaks off and comes to lie ahead of the car, propped on its crown", () => {
  for (const pace of [2, 8, 16]) {
    const first = topple(rolling(pace), tree);
    first.advance(1 / 60);
    assert.ok(first.tilt > 0 && first.tilt < 0.3 && first.x === 10, "leans first");
    const { way, tilts, seconds } = fall(pace);
    assert.ok(seconds > 0.4 && seconds < 3.5, `${pace}: ${seconds} s`);
    assert.ok(way.tilt > 1.1 && way.tilt < 1.55, String(way.tilt));
    assert.ok(Math.max(...tilts) < Math.PI / 2, "never into the ground");
    assert.ok(way.x >= 10 && way.x < 10 + pace * 1.6 + 1, String(way.x));
    // The axis that takes the top of the tree towards the way of the car.
    assert.ok(-way.lean[1] > 0.8 * way.tilt, "falls ahead");
    assert.ok(Math.abs(way.lift) < 1e-6, "lies on the ground");
  }
});
test("a tree beside the middle of the car falls away to that side", () => {
  const right = topple(rolling(12), { ...tree, z: 0.7 }),
    left = topple(rolling(12), { ...tree, z: -0.7 });
  for (let i = 0; i < 200; i++) (right.advance(1 / 60), left.advance(1 / 60));
  assert.ok(right.z > 0.75 && left.z < -0.75);
});
test("the fall is the same at any frame rate", () => {
  const [a, b] = [fall(12, 1 / 120).way, fall(12, 1 / 25).way];
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.6 && Math.abs(a.tilt - b.tilt) < 0.05);
});
test("a big tree shakes and stands still again", () => {
  const way = sway(rolling(12), 12, 40);
  let most = 0,
    i = 0;
  while (way.advance(1 / 60) && i++ < 1000) most = Math.max(most, Math.hypot(...way.lean));
  assert.ok(most > 0.004 && most < 0.05, String(most));
  assert.ok(i < 300);
  assert.deepEqual(way.lean, [0, 0]);
});
test("shrubs under a car give way once, and lie flat", () => {
  const low = lowPlants([
    [3, 0, 0.35, 11],
    [3, 0.5, 0.35, 12],
    [3, 4, 0.35, 13],
  ]);
  assert.deepEqual(low.struck(rolling(0.1)), []);
  const car = rolling(8);
  car.x = 1;
  assert.deepEqual(low.struck(car).sort(), [11, 12]);
  assert.deepEqual(low.struck(car), []);
  low.stand();
  assert.equal(low.struck(car).length, 2);
  const way = squash(car);
  while (way.advance(1 / 60));
  assert.ok(way.tall < 0.5 && way.wide > 1);
  assert.ok(-way.lean[1] > 0.2);
});
