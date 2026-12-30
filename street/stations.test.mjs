import { area, files, pilot } from "./here.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import {
  crowds,
  footprint,
  halfOf,
  layout,
  onGround,
  stationPosts,
  stations,
  within,
} from "./app/villeray/stationPlan.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { covers } from "./app/villeray/driving/town.ts";

import { pointAt } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import * as shapes from "./app/villeray/stationShapes.ts";

const read = (name) =>
  JSON.parse(gunzipSync(readFileSync(new URL(`district/${name}.bin`, files))));
const life = read("streetlife"),
  plan = read("district");
const summer = stations.filter((s) => s.summer),
  winter = stations.filter((s) => s.winter);

test("every real station stands once, with its own number of docks", () => {
  assert.equal(new Set(summer.map((s) => s.id)).size, summer.length);
  assert.equal(new Set(winter.map((s) => s.id)).size, winter.length);
  assert.ok(summer.length >= (pilot ? 30 : 1));
  assert.ok(winter.length < (pilot ? summer.length / 3 : summer.length));
  for (const s of stations) {
    const { docks, kiosk, panel } = layout(s);
    assert.equal(docks.length, s.docks, s.name);
    const row = [...docks, kiosk, panel].map(([x, z]) => within(s, x, z)[1]).sort((a, b) => a - b);
    for (let i = 1; i < row.length; i++) assert.ok(row[i] - row[i - 1] > 0.7, s.name);
    // The panel is the first thing at the end that it belongs to.
    assert.equal(Math.sign(within(s, ...panel)[1]), s.panel);
  }
});

test("a known station has its name and size", { skip: !pilot }, () => {
  const gary = summer.find((s) => s.id === "6321");
  assert.equal(gary.name, "Gary-Carter / St-Laurent");
  assert.equal(gary.docks, 42);
});

test("some docks are empty and some are not", () => {
  for (const s of summer) {
    const taken = layout(s).docks.filter(([, , bike]) => bike).length;
    assert.ok(taken > 0 && taken < s.docks, s.name);
  }
});

test("bicycles hang over the road and not over the sidewalk", () => {
  const walk = covers(plan.walk);
  for (const s of stations.filter((s) => !s.raised))
    for (const [x, z] of footprint(s, -0.3)) assert.ok(!walk(x, z), s.name);
});

test("no hydrant, lamp or tree stands in a station", () => {
  for (const kind of ["hydrants", "lamps", "poles", "signals", "stops", "buses", "racks", "post"])
    for (const [x, z] of life[kind]) assert.ok(!onGround(x, z, 0), `${kind} ${x} ${z}`);
  for (const [x, z] of plan.trees) assert.ok(!onGround(x, z, 0), `tree ${x} ${z}`);
});

function fitsCurb(displaced, rows) {
  const roadway = rows.filter((s) => !s.raised);
  // The parking generator reserves 5.2 m for an empty space.
  const curbLength = roadway.reduce((m, s) => m + 2 * halfOf(s), 0);
  return displaced <= Math.ceil(curbLength / 5.2) && (displaced > 0 || roadway.length < 30);
}

test("an area with only raised stations can keep every parking space", () => {
  assert.ok(fitsCurb(0, Array(35).fill({ raised: true, summer: true, docks: 19 })));
});

test("parked cars leave room", () => {
  const free = life.cars.filter(([x, z, h]) => !crowds(x, z, h));
  for (const s of summer) for (const [x, z] of layout(s).docks) assert.ok(crowds(x, z, s.heading), `a car could stand on ${x} ${z}`);
  const displaced = life.cars.length - free.length;
  if (pilot || area.slug === "petite-patrie") assert.ok(displaced < 120);
  assert.ok(fitsCurb(displaced, stations), `${displaced} parked cars displaced`);
  for (const [x, z, h] of free)
    for (const u of [-2.2, 0, 2.2])
      assert.ok(!onGround(x + Math.cos(h) * u, z - Math.sin(h) * u, 0));
});

test("a station stops a car only in its season", () => {
  let snow = false;
  const solid = obstacles();
  for (const p of stationPosts(() => snow)) solid.post(p);
  const only = summer.find((s) => !s.winter && s.docks > 5),
    [u, v] = layout(only).docks[5],
    // A car right on a dock would not know which way to give.
    [x, z] = [u + 0.3, v + 0.2];
  const car = () => ({ x, z, heading: only.heading, vx: 3, vz: 0, spin: 0, long: 2.2, wide: 0.9, mass: 1400 });
  const met = car();
  solid.meet(met);
  assert.ok(Math.hypot(met.x - x, met.z - z) > 0.1);
  assert.ok(solid.posted(u, v, 0.1));
  snow = true;
  const free = car();
  solid.meet(free);
  assert.deepEqual([free.x, free.z], [x, z]);
  assert.ok(!solid.posted(u, v, 0.1));
  assert.deepEqual(solid.clear(x, z, 0.4), [x, z]);
});

test("the shapes are light, and lighter from afar", () => {
  const cost = (g) => g.index.count / 3;
  for (const g of [shapes.dock(), shapes.kiosk(), shapes.billboard()]) assert.ok(cost(g) < 200);
  for (const electric of [false, true]) assert.ok(cost(shapes.bicycle(electric)) < 1700, cost(shapes.bicycle(electric)));
  assert.ok(cost(shapes.farDock()) < 40);
  assert.ok(cost(shapes.farBicycle()) < 220, cost(shapes.farBicycle()));
});
test("a parked bicycle stays within its station", () => {
  const { position } = shapes.bicycle(true).attributes;
  let least = Infinity,
    most = -Infinity;
  for (let i = 0; i < position.count; i++) {
    least = Math.min(least, position.getX(i));
    most = Math.max(most, position.getX(i));
    assert.ok(position.getY(i) > 0.02);
  }
  assert.ok(least > -0.4 && most > 1.2 && most < 1.55, `${least} ${most}`);
});

test("traffic keeps clear of the bicycles, on as many lanes as without them", () => {
  const plain = streets(life),
    town = streets(life, onGround);
  assert.equal(town.lanes.length, plain.lanes.length);
  const met = [];
  for (const lane of town.lanes)
    for (const [kind, line, wide] of [["car", lane.drive, 0.8], ["bicycle", lane.ride, 0.2]])
      for (let s = 1; s < line.long - 1; s += 1) {
        const [x, z] = pointAt(line, s);
        const hit = stations.find((one) => onGround(x, z, wide, (o) => o === one));
        if (hit) met.push(kind + " " + hit.name);
      }
  const where = Object.entries(Object.groupBy(met, (m) => m)).map(([k, v]) => `${k} ${v.length}`);
  assert.deepEqual(where, []);
});
