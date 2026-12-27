// Watches people on the sidewalks and over the streets for some minutes.
import { corner, block, car, covers, crossings, dice, feet, life, litPlaces, lively, onIsland, onWalk, onWay, paved, plan, post, roads, roadway, seenAs, stroll, town, unseen, walkers } from "./bustling.mjs";
import { pilot } from "./here.mjs";
import { leftovers } from "./leftovers.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { axisPoint } from "./app/villeray/axes.ts";
import { figureOf } from "./app/villeray/bustle/lights.ts";
import { headingAt, nearestOn, pointAt, path } from "./app/villeray/bustle/path.ts";
import { traffic } from "./app/villeray/bustle/traffic.ts";

test("sidewalks are walked beside the road and around what stands there", () => {
  let off = 0,
    hit = 0,
    all = 0;
  for (const way of feet.near(...block, 500)) {
    for (let s = 0; s < way.path.long; s += 1) {
      const [x, z] = onWay(way, s, false);
      all++;
      if (!onWalk(x, z)) off++;
      if (post(x, z, 0.2)) hit++;
    }
  }
  if (process.env.SHOW) console.log({ all, off, hit });
  assert.ok(off / all < 0.01, `${off} of ${all} metres off the sidewalk`);
  assert.ok(hit / all < leftovers.throughPosts, `${hit} of ${all} through a post`);
});

test("no sidewalk runs along an island in the roadway", () => {
  let along = 0,
    island = 0,
    bare = 0;
  for (const { path: line } of feet.near(0, 0, 5000))
    for (let s = 0; s < line.long; s += 1) {
      const [x, z] = pointAt(line, s);
      along++;
      if (onIsland(x, z)) island++;
      if (!paved(x, z)) bare++;
    }
  if (process.env.SHOW) console.log({ along, island, bare });
  // Along a motorway or a yard of industry the city laid none on one side, so what counts is the pavement that there is.
  let pavement = 0;
  life.axes.forEach(([points, right, left], axis) => {
    const [from, to] = town.parts[axis];
    for (const side of [1, -1])
      for (let s = from; s <= to; s += 2)
        if ([0.4, 1, 1.6, 2.2, 2.8, 3.4, 4].some((out) => paved(...axisPoint(points, s, side * ((side > 0 ? right : left) + out))))) pavement += 2;
  });
  assert.ok(pavement > 0.5 * roads && along > 0.95 * pavement, `${along} m of sidewalk along ${pavement} m of pavement and ${roads} m of streets`);
  assert.ok(island < 60, `${island} m on islands`);
  assert.ok(bare / along < 0.01, `${bare} m without pavement`);
});

test("people cross with the light, and cars let them", () => {
  let hit = 0,
    crossed = new Set(),
    still = 0,
    looks = 0,
    jump = 0;
  const last = new Map();
  stroll(300, 21, (people, cars) => {
    for (const w of people.all) {
      looks++;
      if (w.move === "idle") still++;
      if (w.way.across) crossed.add(w.way);
      const p = last.get(w);
      if (p) jump = Math.max(jump, Math.hypot(w.x - p[0], w.z - p[1]));
      last.set(w, [w.x, w.z]);
      for (const m of cars.movers)
        for (const r of m.rounds)
          if (m.pace > 0.3 && Math.hypot(r.x - w.x, r.z - w.z) < r.radius + 0.1) hit++;
    }
  }, corner);
  if (process.env.SHOW) console.log({ hit, crossed: crossed.size, still: still / looks, jump });
  assert.ok(crossed.size > 15, `${crossed.size} crossings used`);
  assert.equal(hit, 0);
  assert.ok(still / looks < 0.4, `${still / looks} stand around`);
  assert.ok(jump < 0.45, `someone jumped ${jump} m`);
});

test("drivers let people cross who wait at a painted crossing without a light, and turn only behind those who walk", () => {
  let served = 0,
    touched = 0,
    tried = 0;
  for (const way of crossings().filter(({ across }) => across.marked && !across.turn).slice(0, 25)) {
    const middle = pointAt(way.path, way.path.long / 2);
    const across = headingAt(way.path, way.path.long / 2);
    const lane = town.lanes.find((l) => {
      const { s, off } = nearestOn(l.drive, ...middle);
      return s > 40 && off < 9 && Math.abs(Math.sin(headingAt(l.drive, s - 1) - across)) > 0.8;
    });
    if (!lane) continue;
    tried++;
    const cars = traffic(town, dice(tried)),
      people = walkers(feet, dice(tried + 50));
    const { s } = nearestOn(lane.drive, ...middle);
    for (let k = 0; k * 13 < s - 14; k++) cars.add("car", k, car, lane, s - 14 - k * 13);
    const w = people.add(0, 0, way, 0, false);
    for (let t = 0; t < 14 && w.way === way; t += 1 / 30) {
      people.advance(1 / 30, cars.clock, [...cars.movers].flatMap((m) => m.rounds), []);
      cars.advance(1 / 30, seenAs(w));
      for (const m of cars.movers) for (const r of m.rounds) if (m.pace > 0.3 && Math.hypot(r.x - w.x, r.z - w.z) < r.radius + 0.1) touched++;
    }
    if (w.goes || w.way !== way) served++;
  }
  if (process.env.SHOW) console.log({ tried, served, touched });
  assert.ok(tried > 3, `${tried} crossings`);
  assert.equal(served, tried);
  assert.equal(touched, 0);
});

test("everyone sets out with the white figure of their own crossing", () => {
  const was = new Map();
  let out = 0,
    wrong = 0;
  // Around lights, which a block of homes need not have near.
  stroll(700, 33, (people, cars) => {
    for (const w of people.all) {
      const before = was.get(w);
      const { turn, group } = w.way.across ?? {};
      if (turn && w.goes && !before?.goes) {
        out++;
        if (figureOf(turn, 1 - group, cars.clock) !== "walk") wrong++;
      }
      was.set(w, { goes: w.goes });
    }
  }, corner);
  assert.ok(out > 25, `${out} set out`);
  assert.equal(wrong, 0);
});

test("nobody walks or rides on a median or in the roadway", () => {
  const road = covers([...plan.road, ...plan.junction]);
  // Crossings, and the sidewalks that go on after the mouth of a lane.
  const ways = feet.near(0, 0, 5000).map(({ path }) => ({ path, room: 0.8 }));
  life.axes.forEach((_, axis) => {
    for (let k = 0; k < 4; k++)
      for (let on of feet.from(axis * 4 + k))
        for (; on; on = on.then) ways.push({ path: on.way.path, room: on.way.across ? 1.6 : 0.8 });
  });
  // Saint-Laurent twice, Crémazie, Papineau, Christophe-Colomb.
  const wide = pilot ? [[-600, 720], [120, 1040], [40, -1060], [-1840, 1010], [-240, -360]] : litPlaces.slice(0, 5);
  for (const [x, z] of wide) {
    const { all } = lively(17);
    all.start(x, z);
    const near = ways.filter(({ path }) => path.points.some(([u, v]) => Math.hypot(u - x, v - z) < 130));
    let seen = 0,
      island = 0,
      roadway = 0;
    for (let t = 0; t < 90; t += 1 / 15) {
      all.advance(1 / 15, x, z, undefined, unseen);
      if (Math.round(t * 15) % 15) continue;
      for (const f of all.figures()) {
        seen++;
        const raised = onIsland(f.x, f.z);
        if (!raised && (f.move === "ride" || !road(f.x, f.z) || paved(f.x, f.z))) continue;
        if (f.move !== "ride" && near.some(({ path, room }) => nearestOn(path, f.x, f.z).off < room)) continue;
        if (raised) island++;
        else roadway++;
      }
    }
    if (process.env.SHOW) console.log({ x, z, seen, island, roadway });
    assert.ok(seen > 2500, `${seen} looks at people around ${x}, ${z}`);
    assert.ok(island / seen < leftovers.onIslands, `${island} of ${seen} on islands around ${x}, ${z}`);
    assert.ok(roadway / seen < 0.01, `${roadway} of ${seen} in the roadway around ${x}, ${z}`);
  }
});
