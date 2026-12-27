import { files, pilot } from "./here.mjs";
import test from "node:test";
import { PerspectiveCamera } from "three";
import { atOnce } from "./app/villeray/chores.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ride } from "./app/villeray/driving/ride.ts";
import { drivenTown } from "./app/villeray/driving/town.ts";
import { inside } from "./app/villeray/geo.ts";
import { unpacked } from "./app/villeray/unpacked.ts";
import { border, zone, zoneOf } from "./app/villeray/zone.ts";
import { wallShape, zoneWall } from "./app/villeray/zoneWall.ts";

const box = [
  [0, 0],
  [400, 0],
  [400, 400],
  [0, 400],
];
const square = zoneOf({ name: "Square", outline: box });
const read = (path) => unpacked(new Response(readFileSync(new URL(path, files))));

test("tells how far a place is from the outline, inside and outside", () => {
  assert.equal(square.away(200, 390), -10);
  assert.equal(square.away(200, 420), 20);
  assert.equal(square.away(403, 404), 5);
});

test("a way out is announced once, not again by someone who goes back and forth", () => {
  const { follow } = border(square);
  const drive = (...zs) => {
    const seen = [];
    let z = zs[0];
    for (const to of zs)
      for (; Math.abs(to - z) > 0.4; z += Math.sign(to - z) * 0.5) {
        const crossed = follow(200, z);
        if (crossed) seen.push([crossed.out, crossed.tell]);
      }
    return seen;
  };
  assert.deepEqual(drive(200, 410), [[true, true]]);
  assert.deepEqual(drive(410, 390, 415, 380, 420), [
    [false, false],
    [true, false],
    [false, false],
    [true, false],
  ]);
  assert.deepEqual(drive(420, 520, 300), [[false, true]]);
  assert.deepEqual(drive(300, 410), [[true, true]]);
});

test("a jump to another place crosses nothing", () => {
  const { follow } = border(square);
  follow(200, 200);
  assert.equal(follow(200, 900), undefined);
  assert.equal(follow(200, 901), undefined);
  // Neither does a visit to the map in between.
  follow(200, 405);
  assert.equal(follow(200, 402), undefined);
  follow();
  assert.equal(follow(200, 398), undefined);
});

test("the outline of the area holds every home drawn in detail and none of the city beyond", async () => {
  const [{ buildings }, city] = await Promise.all([read("district/district.bin"), read("around/around.bin")]);
  const within = ([x, z]) => inside([x, z], [zone.outline]);
  for (const { rings } of buildings) assert.ok(rings[0].every(within));
  for (const [, , ...steps] of city.buildings) {
    let x = 0,
      z = 0;
    for (let i = 0; i < steps.length; i += 2) {
      const at = [(x += steps[i]) / 10, (z += steps[i + 1]) / 10];
      // A building newer than the city's outlines of roofs stands there as a plain one, in nobody's home.
      assert.ok(!within(at) || (!pilot && !buildings.some(({ rings }) => inside(at, rings))), String(at));
    }
  }
});

test("the wall stands on the ground all along the outline and closes", () => {
  const ground = (x, z) => x / 100 + z / 50;
  const { attributes, instanceCount } = wallShape(square, ground, 12);
  const { ends, run, lowA, lowB } = attributes;
  assert.equal(instanceCount, 4 * Math.ceil(400 / 12));
  let long = 0;
  for (let i = 0; i < instanceCount; i++) {
    const next = (i + 1) % instanceCount;
    const [ax, az, bx, bz] = [0, 1, 2, 3].map((k) => ends.array[i * 4 + k]);
    assert.ok(Math.hypot(ends.getX(next) - bx, ends.getY(next) - bz) < 1e-3, "no gap");
    assert.ok(Math.abs(lowA.getY(i) - ground(ax, az)) < 1e-3);
    assert.ok(Math.abs(lowB.getY(i) - lowA.getY(next)) < 1e-6);
    long += Math.hypot(bx - ax, bz - az);
    assert.ok(Math.abs(run.getY(i) - long) < 0.01);
  }
  assert.ok(Math.abs(long - 1600) < 0.01);
});

test("the light of the wall lies on the ground where it folds between two corners", () => {
  // A ridge along x = 205, thirty centimetres high.
  const ground = (x) => Math.max(0, 0.3 - Math.abs(x - 205) * 0.1);
  const { attributes, instanceCount } = wallShape(square, ground);
  const { ends, outs, lowA, lowB } = attributes;
  for (let i = 0; i < instanceCount; i++)
    for (const t of [0.25, 0.5, 0.75])
      for (const [k, side] of [-3.2, 0, 3.2].entries()) {
        const mix = (list, a, b) => list.array[i * list.itemSize + a] * (1 - t) + list.array[i * list.itemSize + b] * t;
        const x = mix(ends, 0, 2) + mix(outs, 0, 2) * side;
        const high = lowA.array[3 * i + k] * (1 - t) + lowB.array[3 * i + k] * t;
        assert.ok(high > ground(x) - 0.02, `${x} ${high}`);
        assert.equal(lowB.array[3 * i + k], lowA.array[(3 * i + 3 + k) % lowA.array.length]);
      }
});

test("the wall leaves out the side where another area goes on", () => {
  const all = wallShape(square, () => 0, 12),
    open = wallShape(square, () => 0, 12, (x) => x < 395);
  assert.equal(open.instanceCount, all.instanceCount - Math.ceil(400 / 12));
  const { ends } = open.attributes;
  for (let i = 0; i < open.instanceCount; i++)
    assert.ok((ends.array[i * 4] + ends.array[i * 4 + 2]) / 2 < 395);
  assert.equal(wallShape(square, () => 0, 12, () => false).instanceCount, 0);
});

test("the wall tells someone in the street where the detail ends, and draws no line across the city from above", (t) => {
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => delete globalThis.matchMedia);
  const wall = atOnce(zoneWall(square, () => 0, false));
  const from = (x, y, z, street) => {
    const camera = new PerspectiveCamera();
    camera.position.set(x, y, z);
    wall.view(camera, street);
    return wall.visible;
  };
  assert.ok(from(200, 1.7, 390, true));
  for (const high of [15, 80, 400, 3000]) assert.ok(!from(200, high, 390, false), `${high} m above`);
  assert.ok(from(200, 1.7, 390, true), "back in the street");
});

const fleet = (row) => ({ nearby: () => [], row: () => row, halves: [[2.3, 0.9]] });
const flat = { walk: [], road: [], junction: [], heights: Array(513 * 449).fill(300) };
const go = { pedal: 1, wheel: 0, handbrake: false };

test("a car leaves the map without a step or a wall, and stops where the city ends", () => {
  // The ground outside goes on at 3 metres and rises gently.
  const land = {
    holds: (x) => x > 1900,
    ground: (x) => 3 + Math.max(0, x - 2048) / 50,
    closed: (x, z) => x > 2300 || Math.abs(z) > 2000,
  };
  const town = drivenTown(flat, () => [], [], undefined, undefined, () => land);
  const row = new Float32Array([1850, 3, 0, 0, 0, 0, 0, 0]);
  const car = ride(fleet(row), 0, town, () => 1);
  let last = row[1],
    hardest = 0;
  for (let i = 0; i < 60 * 40 && car.me.x < 2290; i++) {
    hardest = Math.max(hardest, car.advance(1 / 60, go).knock);
    assert.ok(Math.abs(row[1] - last) < 0.1, "no jump at " + car.me.x);
    last = row[1];
  }
  assert.ok(car.me.x >= 2290, "gets there");
  assert.equal(hardest, 0);
  assert.equal(town.under(2200, 0), "road");
  assert.equal(town.under(0, 0), "grass");
  for (let i = 0; i < 300; i++) car.advance(1 / 60, go);
  assert.ok(car.me.x < 2300);
});

test("without the city around it the map ends at its own edge", () => {
  const town = drivenTown(flat, () => [], []);
  assert.ok(town.closed(2041, 0) && town.closed(0, -1785) && !town.closed(2039, 1783));
});

