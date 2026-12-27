import { area, files, pilot } from "./here.mjs";
import { edgesOf } from "./border.mjs";
import { leftovers } from "./leftovers.mjs";
import { body as carBody } from "./app/villeray/driving/car.ts";
import test from "node:test";
import { atOnce } from "./app/villeray/chores.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { signalLamps } from "./app/villeray/bustle/lamps.ts";
import { agreed, crossingsAtLights } from "./walking-signals.mjs";
import { blind, colourOf, cycle, figureOf, groupFor, turnsAt, walkingOnly, walkLeft } from "./app/villeray/bustle/lights.ts";
import { bend, headingAt, nearestOn, pointAt, path } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { busLanes, liking, suits } from "./app/villeray/bustle/routes.ts";
import { steer, upright } from "./app/villeray/bustle/cyclist.ts";
import { traffic } from "./app/villeray/bustle/traffic.ts";
import { ringBounds } from "./app/villeray/geo.ts";

const life = JSON.parse(
  gunzipSync(readFileSync(new URL("district/streetlife.bin", files))),
);
const town = streets(life);
/** The same luck in every run. */
const dice = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
/** A block of homes, and a busy corner. Elsewhere that is where a visit begins, and the lights nearest to it. */
const block = pilot ? [264, -267] : area.start,
  far = (n) => Math.hypot(town.nodes[n][0] - block[0], town.nodes[n][1] - block[1]),
  corner = pilot ? [165, 554] : town.nodes[[...town.turns.keys()].reduce((a, b) => (far(b) < far(a) ? b : a))];
/** How many streets there are, beside the first area. The counts below were taken there. */
const share = life.axes.length / 679;
/** Metres of streets. */
const roads = life.axes.reduce((sum, [points]) => sum + points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), 0);
/** Metres from a place to a straight piece of a line. */
const gap = ([x, z], [a, b], [c, d]) => {
  const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
  return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z);
};
const car = [2.3, 0.9],
  bicycle = [0.9, 0.3];

test("a bend starts and ends the way it is told", () => {
  const b = bend([0, 0], 0, [10, -10], Math.PI / 2);
  assert.ok(Math.abs(headingAt(b, 0.1, 0.1)) < 0.15);
  assert.ok(Math.abs(headingAt(b, b.long - 0.1, 0.1) - Math.PI / 2) < 0.15);
  assert.deepEqual(pointAt(path([[0, 0], [4, 0], [4, 6]]), 7), [4, 3]);
});

test("crossing streets never have green together", () => {
  const [turn] = turnsAt([[0, 0]], [[5, 5, 0, 1, 1]]).values();
  let both = 0,
    seen = new Set();
  for (let t = 0; t < cycle; t += 0.25) {
    const a = colourOf(turn, 0, t),
      b = colourOf(turn, 1, t);
    seen.add(a + b);
    if (a !== "red" && b !== "red") both++;
  }
  assert.equal(both, 0);
  assert.ok(seen.has("greenred") && seen.has("redgreen") && seen.has("redred"));
});

test("streets that cross never go together, also where signals face along only one of them", () => {
  let both = 0;
  for (const [n, turn] of town.turns)
    for (const a of town.arms[n])
      for (const b of town.arms[n])
        if (Math.abs(Math.cos(a.heading - b.heading)) < 0.3 && groupFor(turn, a.heading) === groupFor(turn, b.heading)) both++;
  assert.equal(both, 0);
  // Two halves of one crossing, whose signals name their groups the other way round.
  const [one, other] = turnsAt([[0, 0], [20, 0]], [[1, 1, 0, 1, 1], [19, 1, Math.PI, 1, 0]]).values();
  for (let t = 0; t < cycle; t += 0.5) assert.equal(colourOf(one, 1, t), colourOf(other, 0, t));
});
test("the lights of one crossing agree on whose turn it is, whichever half of a boulevard they came with", () => {
  const groups = (rows) => agreed(rows).map((row) => row[4]);
  // Two along the cross street, and one on each side of the boulevard, of which the last is wrong.
  assert.deepEqual(groups([[0, 0, 0.98, 0, 1], [9, 9, 0.98, 0, 1], [0, 9, -0.59, 0, 0], [9, 0, 2.52, 1, 1]]), [1, 1, 0, 0]);
  // Between two that disagree, the main street decides.
  assert.deepEqual(groups([[0, 0, 2.52, 0, 1], [9, 9, -0.59, 1, 0]]), [0, 0]);
  assert.deepEqual(groups([[0, 0, 0, 1, 1], [9, 9, 1.57, 0, 0]]), [1, 0]);
});

test("lanes hang together and follow the one-way streets", () => {
  assert.ok(town.lanes.length > 900 * share);
  for (const t of town.turnings) {
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert.ok(
      gap(pointAt(t.drive, 0), pointAt(t.from.drive, t.from.drive.long)) < 0.01,
    );
    assert.ok(gap(pointAt(t.drive, t.drive.long), pointAt(t.into.drive, 0)) < 0.01);
  }
  const dead = town.lanes.filter((l) => !l.turns.length);
  assert.ok(dead.length < 45, `${dead.length} lanes end`);
});

/** A few hundred metres of traffic, watched for some minutes. */
function watch(seconds, seed, each = () => {}) {
  const luck = dice(seed);
  const all = traffic(town, luck);
  const near = town.lanes.filter((l) => {
    const [x, z] = pointAt(l.drive, l.drive.long / 2);
    return Math.hypot(x - block[0], z - block[1]) < 260 && l.drive.long > 20;
  });
  const enter = (kind, slot) => {
    for (let k = 0; k < 60; k++) {
      const lane = near[Math.floor(luck() * near.length)],
        line = kind === "car" ? lane.drive : lane.ride,
        s = 3 + luck() * (line.long - 9),
        [x, z] = pointAt(line, s);
      if ([...all.movers].some((m) => Math.hypot(m.x - x, m.z - z) < 11)) continue;
      return all.add(kind, slot, kind === "car" ? car : bicycle, lane, s);
    }
  };
  for (let i = 0; i < 44; i++) enter("car", i);
  for (let i = 0; i < 10; i++) enter("bicycle", i);
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    for (const m of all.advance(dt, [])) enter(m.kind, m.slot);
    for (const m of [...all.movers])
      if (Math.hypot(m.x - block[0], m.z - block[1]) > 330) {
        all.leave(m);
        enter(m.kind, m.slot);
      }
    each(all, t);
  }
  return all;
}

test("cars and bicycles keep moving and never touch", () => {
  let touched = new Map(),
    moving = 0,
    looks = 0,
    longest = 0;
  watch(420, 11, (all, t) => {
    const parts = [...all.movers].map((m) => [m, m.rounds]);
    parts.forEach(([m, a], i) => {
      looks++;
      if (m.pace > 0.5) moving++;
      longest = Math.max(longest, m.stuck);
      for (const [n, b] of parts.slice(i + 1)) {
        if (Math.hypot(m.x - n.x, m.z - n.z) > 6) continue;
        const deep = Math.max(
          ...a.flatMap((p) =>
            b.map((q) => p.radius + q.radius - Math.hypot(p.x - q.x, p.z - q.z)),
          ),
        );
        if (deep > 0.1) {
          const key = [m.kind + m.slot, n.kind + n.slot].join();
          touched.set(key, [Math.max(deep, touched.get(key)?.[0] ?? 0), t | 0]);
        }
      }
    });
  });
  if (process.env.SHOW)
    console.log({ touched, share: moving / looks, longest });
  assert.ok(touched.size <= 1, `${touched.size} pairs touched`);
  assert.ok(moving / looks > 0.55, `only ${moving / looks} on the move`);
  assert.ok(longest < 75, `someone waited ${longest} s`);
});

test("nobody drives through a red light or past a stop sign", () => {
  const was = new Map();
  let red = 0,
    ran = 0,
    crossed = 0;
  watch(240, 5, (all) => {
    for (const m of all.movers) {
      const before = was.get(m);
      if (before?.lane && m.leg.turning) {
        const { rule } = before.lane;
        crossed++;
        if (rule.kind === "light" && colourOf(rule.turn, rule.group, all.clock - 2.6) === "red" && colourOf(rule.turn, rule.group, all.clock) === "red") red++;
        if (rule.kind === "stop" && before.halted < 0.6) ran++;
      }
      was.set(m, { lane: m.leg.lane, halted: m.halted });
    }
  });
  assert.ok(crossed > 100, `${crossed} crossings`);
  assert.equal(red, 0);
  assert.equal(ran, 0);
});

test("traffic stops behind something in its lane and goes on when it is gone", () => {
  const all = traffic(town, dice(3), () => false);
  const lane = town.lanes.find((l) => l.drive.long > 120 && !l.main);
  const m = all.add("car", 0, car, lane, 10, 9);
  const [x, z] = pointAt(lane.drive, 60);
  const block = { x, z, radius: 0.9, vx: 0, vz: 0, of: "player" };
  for (let t = 0; t < 20; t += 1 / 30) all.advance(1 / 30, [block]);
  assert.equal(m.pace, 0);
  assert.equal(m.blocker, "player");
  assert.ok(m.s + m.long < 59.2 && m.s + m.long > 51, `nose at ${m.s + m.long}`);
  for (let t = 0; t < 4; t += 1 / 30) all.advance(1 / 30, []);
  assert.ok(m.s > 65);
});

test("traffic drives around a car that was left in its lane", () => {
  const lane = town.lanes.find((l) => l.drive.long > 120 && !l.main);
  const parts = [-1.4, -0.45, 0.45, 1.4].map((d) => {
    const [x, z] = pointAt(lane.drive, 60 + d);
    return { x, z, radius: 0.9, vx: 0, vz: 0, of: "player" };
  });
  const all = traffic(town, dice(3));
  const m = all.add("car", 0, car, lane, 10, 9);
  let least = 9,
    sharpest = 0,
    past = false,
    last = m.heading;
  for (let t = 0; t < 30; t += 1 / 30) {
    all.advance(1 / 30, parts);
    for (const r of m.rounds)
      for (const p of parts)
        least = Math.min(least, Math.hypot(r.x - p.x, r.z - p.z) - 1.8);
    sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(m.heading - last), Math.cos(m.heading - last))));
    last = m.heading;
    past ||= m.leg.lane === lane && m.s > 66;
  }
  assert.ok(past, `still at ${m.s}`);
  assert.ok(least > 0, `touches by ${-least} m`);
  assert.ok(sharpest < 0.12, `turned ${sharpest} at once`);
  // Without room it stays behind.
  const tight = traffic(town, dice(3), () => false);
  const n = tight.add("car", 0, car, lane, 10, 9);
  for (let t = 0; t < 30; t += 1 / 30) tight.advance(1 / 30, parts);
  assert.ok(n.pace === 0 && n.s < 60);
});

test("a car that was pushed aside finds back to its lane", () => {
  const all = traffic(town, dice(3));
  // Beside a lane the other way, a car that faces about would find that one.
  const meets = (l) => town.lanes.some(({ drive }) => [30, 34, 38].some((s) => {
    const [x, z] = pointAt(l.drive, s);
    return Math.cos(headingAt(l.drive, s) - headingAt(drive, drive.long / 2)) < -0.8 && drive.points.some((p, i, all) => i && gap([x, z], all[i - 1], p) < 9);
  }));
  const lane = town.lanes.find((l) => l.drive.long > 120 && !meets(l));
  const m = all.add("car", 0, car, lane, 30, 9);
  all.leave(m);
  const [x, z] = pointAt(lane.drive, 34);
  assert.ok(all.rejoin(m, x + 1.2, z + 1, headingAt(lane.drive, 34) + 0.6));
  let sharpest = 0,
    last = m.heading;
  for (let t = 0; t < 8; t += 1 / 30) {
    all.advance(1 / 30, []);
    sharpest = Math.max(sharpest, Math.abs(m.heading - last) % 6.2);
    last = m.heading;
  }
  assert.equal(m.leg.lane, lane);
  assert.ok(sharpest < 0.12, `turned ${sharpest} at once`);
  assert.equal(all.rejoin(m, x, z, headingAt(lane.drive, 34) + 3), false);
});

/** Whether the crossroads of these places is in this area's own files. Along the edge half of it is in the neighbour's, and `border.test.mjs` looks there. */
const edge = edgesOf(area.slug);
const ours = (...places) => places.every(([x, z]) => edge.every(([u, v]) => Math.hypot(u - x, v - z) > 40));

const plan = JSON.parse(gunzipSync(readFileSync(new URL("district/district.bin", files))));
const { covers, drivenTown } = await import("./app/villeray/driving/town.ts");
const { footways, onWay } = await import("./app/villeray/bustle/footways.ts");
const { seenAs, walkers } = await import("./app/villeray/bustle/walkers.ts");
const { sidewalkThings, trunks } = await import("./app/villeray/driving/posts.ts");
const onWalk = covers(plan.walk);
const posts = [...trunks(plan.trees), ...sidewalkThings(life).posts];
const cells = new Map();
for (const p of posts) {
  const k = `${Math.floor(p[0] / 8)},${Math.floor(p[1] / 8)}`;
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(p);
}
const post = (x, z, room) =>
  [-1, 0, 1].some((i) =>
    [-1, 0, 1].some((j) =>
      cells
        .get(`${Math.floor(x / 8) + i},${Math.floor(z / 8) + j}`)
        ?.some(([u, v, r]) => Math.hypot(u - x, v - z) < r + room),
    ),
  );
const houses = new Map();
for (const b of plan.buildings) {
  const [x0, z0, x1, z1] = ringBounds(b.rings);
  for (let i = Math.floor(x0 / 32); i * 32 <= x1; i++)
    for (let j = Math.floor(z0 / 32); j * 32 <= z1; j++)
      houses.set(`${i},${j}`, [...(houses.get(`${i},${j}`) ?? []), b]);
}
const city = () =>
  drivenTown(
    { ...plan, unwalked: life.unwalked },
    (x, z) => houses.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`) ?? [],
    posts,
  );
const { paved, under } = city();
const roadway = (x, z) => under(x, z) === "road";
const feet = footways(life, town, paved, (x, z) => !post(x, z, 0.35), undefined, roadway);
/** Medians, traffic islands and what else the roadway closes around. */
const onIsland = covers([
  ...life.islands.map(([kerb]) => [kerb]),
  ...life.unwalked.map((n) => plan.walk[n]),
]);

test("the sidewalks around a place are laid out one at a time", () => {
  const own = footways(life, town, paved, (x, z) => !post(x, z, 0.35), undefined, roadway);
  const work = own.laid(...block, 95);
  let parts = 0,
    step = work.next();
  for (; !step.done; step = work.next()) parts++;
  // A pause for either side of every street that comes near.
  const close = life.axes.filter(([points]) => {
    const line = path(points);
    for (let s = 0; s <= line.long; s += 25) {
      const [x, z] = pointAt(line, s);
      if (Math.hypot(x - block[0], z - block[1]) <= 95) return true;
    }
    return false;
  });
  assert.ok(close.length > 2, close.length + " streets");
  assert.equal(parts, 2 * close.length);
  assert.deepEqual(step.value, feet.near(...block, 95));
});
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
  assert.ok(along > 1.4 * roads, `${along} m of sidewalk along ${roads} m of streets`);
  assert.ok(island < 60, `${island} m on islands`);
  assert.ok(bare / along < 0.01, `${bare} m without pavement`);
});

test("people cross over a painted crosswalk, and halt only on the islands it passes", () => {
  const ends = new Set(life.crosswalks.filter((c) => ours(c[0], c.at(-1))).flatMap((c) => [c[0], c.at(-1)]).map(String));
  const legs = new Set();
  let ways = 0;
  life.axes.forEach((_, axis) => {
    for (let k = 0; k < 4; k++)
      for (let on of feet.from(axis * 4 + k)) {
        if (!on.way.across) continue;
        ways++;
        const first = on.way;
        for (; on.then; on = on.then)
          assert.ok(on.way.ends[on.back ? 0 : 1] === -1 && on.then.way.across);
        const last = on.way.ends[on.back ? 0 : 1];
        assert.ok(last >= 0, "ends on a sidewalk");
        for (const p of [...first.path.points, ...on.way.path.points])
          if (ends.has(String(p))) legs.add(String(p));
      }
  });
  assert.ok(ways > 2 * life.crosswalks.length, `${ways} ways across`);
  assert.ok(legs.size / ends.size > 0.9, `${legs.size} of ${ends.size} ends in use`);
});

function stroll(seconds, seed, each) {
  const luck = dice(seed);
  const cars = traffic(town, luck);
  const people = walkers(feet, luck);
  const near = town.lanes.filter((l) => {
    const [x, z] = pointAt(l.drive, l.drive.long / 2);
    return Math.hypot(x - block[0], z - block[1]) < 220 && l.drive.long > 20;
  });
  for (let i = 0; i < 40; i++) {
    const lane = near[Math.floor(luck() * near.length)],
      s = 3 + luck() * (lane.drive.long - 9),
      [x, z] = pointAt(lane.drive, s);
    if ([...cars.movers].every((m) => Math.hypot(m.x - x, m.z - z) > 11))
      cars.add("car", i, car, lane, s);
  }
  const walks = feet.near(...block, 110);
  for (let i = 0; i < 40; i++) {
    const way = walks[Math.floor(luck() * walks.length)];
    people.add(i, i % 16, way, luck() * way.path.long, luck() < 0.5);
  }
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    const rounds = [...cars.movers].flatMap((m) => m.rounds);
    people.advance(dt, cars.clock, rounds, []);
    cars.advance(dt, [...people.all].flatMap(seenAs));
    each(people, cars, t);
  }
}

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
  });
  if (process.env.SHOW) console.log({ hit, crossed: crossed.size, still: still / looks, jump });
  assert.ok(crossed.size > 15, `${crossed.size} crossings used`);
  assert.equal(hit, 0);
  assert.ok(still / looks < 0.4, `${still / looks} stand around`);
  assert.ok(jump < 0.45, `someone jumped ${jump} m`);
});

test("a walker goes around people who talk, never between them", () => {
  const way = {
    path: { points: [[0, 0], [30, 0]], at: [0, 30], long: 30 },
    ends: [-1, -1],
  };
  for (const side of [-0.3, 0, 0.1, 0.35]) {
    const people = walkers(feet, dice(4));
    const spots = [[15, -0.44], [15, 0.44]];
    const talkers = spots.map((spot, k) => people.post(k, k, spot, k ? Math.PI / 2 : -Math.PI / 2, "talk"));
    people.gather(talkers);
    const w = people.add(2, 2, way, 9, false);
    w.side = side;
    let passed = 9;
    for (let t = 0; t < 14 && w.x < 20; t += 1 / 30) {
      people.advance(1 / 30, t, [], []);
      if (Math.abs(w.x - 15) < 0.1) passed = Math.min(passed, Math.abs(w.z));
    }
    assert.ok(w.x >= 20, `gets past from ${side}, but only to ${w.x}`);
    assert.ok(passed > 0.75, `passes ${passed} m from the middle`);
    talkers.forEach(({ x, z }, k) => assert.ok(Math.hypot(x - spots[k][0], z - spots[k][1]) < 0.15));
  }
});

test("walkers run or step out of the way of a car, only the way their feet go", () => {
  const hit = { child: 0, grown: 0 };
  let backed = 0, leapt = 0;
  for (const pace of [5, 9, 14, 22])
    for (let seed = 1; seed <= 24; seed++)
      for (const safe of [true, false]) {
        const people = walkers(feet, dice(seed));
        const [way] = feet.near(...block, 100);
        const w = people.add(0, 0, way, way.path.long * 0.5, seed % 2 === 0);
        w.safe = safe;
        // Some cars pass just ahead of them.
        const past = seed % 3 === 2 ? 0.9 : 0,
          from = [w.x + Math.cos(w.heading) * past, w.z - Math.sin(w.heading) * past],
          turn = [0, 0.5, 1.5][seed % 3],
          c = Math.cos(w.heading + turn),
          s = -Math.sin(w.heading + turn);
        let closest = 9;
        const dt = 1 / 60;
        for (let t = 0; t < 14; t += dt) {
          const at = t * pace - pace * 2.5;
          const round = { x: from[0] + c * at, z: from[1] + s * at, radius: 0.9, vx: c * pace, vz: s * pace, of: "player" };
          const { x, z, heading } = w;
          people.advance(dt, 0, [], [round]);
          const [dx, dz] = [w.x - x, w.z - z];
          const across = Math.abs(dz * Math.cos(heading) + dx * Math.sin(heading)) / dt;
          if (t > 0.3 && t < 5) assert.ok(across < 1.6, `slides sideways at ${across} m/s`);
          if (w.move === "back") backed++;
          if (w.leap) {
            leapt++;
            w.leap = undefined;
          }
          closest = Math.min(closest, Math.hypot(w.x - round.x, w.z - round.z));
        }
        if (closest < 0.95) hit[safe ? "child" : "grown"]++;
        assert.ok(Math.hypot(w.dx, w.dz) < 1, "comes back");
      }
  assert.equal(hit.child, 0);
  assert.ok(hit.grown > 3 && hit.grown < 40, `${hit.grown} of 96 hit`);
  assert.ok(backed && leapt, `${backed} steps back, ${leapt} leaps`);
});

const { bustle } = await import("./app/villeray/bustle/bustle.ts");
const { ride } = await import("./app/villeray/driving/ride.ts");
const { pileup } = await import("./app/villeray/driving/pile.ts");

const { castFrom } = await import("./app/villeray/bustle/folk.ts");
const { kennel } = await import("./app/villeray/bustle/dogs.ts");
const { benches, stoops } = await import("./app/villeray/bustle/seats.ts");
const { bearing } = await import("./app/villeray/bustle/bearing.ts");
const { movesFrom } = await import("./app/villeray/bustle/moves.ts");
const { cast, outdoors, persona } = await import("./app/villeray/bustle/persona.ts");
const { floors } = await import("./app/villeray/onfoot/floors.ts");
const unzipped = (name) => {
  const packed = gunzipSync(readFileSync("public/people/" + name));
  return packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length);
};
const shapes = castFrom(unzipped("cast.bin"));
const moves = movesFrom(unzipped("moves.bin"));

test("everyone of the cast has a body, and every age and both sexes are there", () => {
  assert.deepEqual(shapes.map(({ name }) => name).sort(), Object.keys(cast).sort());
  for (const { name, levels, crown } of shapes) {
    const [near, , far] = levels;
    assert.ok(near.order.length > 7000 && far.order.length < 700, name);
    assert.ok(near.order.every((n) => n < near.rows.length / 12), name);
    let top = 0;
    for (let i = 1; i < near.rows.length; i += 12) top = Math.max(top, near.rows[i] / 8000);
    const [low, high] = cast[name].age === "child" ? [1.3, 1.5] : [1.65, 1.95];
    assert.ok(top > low && top < high, `${name} is ${top} m tall`);
    assert.ok(crown[1] > top - 0.12 && crown[1] <= top + 0.01, `${name} has a crown at ${crown[1]} m`);
  }
});

test("what someone looks like follows from a number, and coats come out with the snow", () => {
  const all = Array.from({ length: 400 }, (_, k) => [k % shapes.length, k * 7919]);
  const [summer, winter] = [false, true].map((snow) => all.map(([n, seed]) => persona(shapes, n, seed, snow)));
  assert.deepEqual(persona(shapes, 3, 17, true), persona(shapes, 3, 17, true));
  assert.ok(summer.every(({ dress, scarf }) => !dress.coat && !scarf));
  assert.ok(winter.every(({ dress, shape }) => dress.warm && Boolean(dress.coat) !== Boolean(cast[shapes[shape].name].wrapped)));
  // The same person comes back in the other season.
  all.forEach((_, k) => assert.equal(summer[k].tall, winter[k].tall));
  for (const who of [...summer, ...winter]) {
    const { age, hatted } = cast[shapes[who.shape].name];
    if (age === "elder") assert.ok(who.pace < 1.1);
    if (hatted) assert.ok(!who.hat);
    for (const clip of [who.walk, who.idle]) assert.ok(moves.clips[clip], clip);
  }
  assert.ok(new Set(winter.map(({ dress }) => dress.coat?.join())).size > 12);
});

function lively(seed) {
  const rows = new Float32Array(life.cars.length * 8);
  life.cars.forEach(([x, z, h, model, paint], i) =>
    rows.set([x, 0, z, h, model, paint + 0.5, 0, 0], i * 8),
  );
  const fleet = {
    halves: Array.from({ length: 12 }, () => [2.3, 0.92]),
    row: (n) => rows.subarray(n * 8, n * 8 + 8),
    nearby(x, z, limit) {
      const found = [];
      for (let i = 0; i < rows.length; i += 8)
        if (Math.abs(rows[i] - x) < limit && Math.abs(rows[i + 2] - z) < limit)
          found.push(i / 8);
      return found;
    },
  };
  const ground = city();
  const restless = life.cars.flatMap((c, n) => (c[5] ? [n] : []));
  const before = rows.slice();
  const all = bustle(
    life,
    fleet,
    restless,
    ground,
    { cars: 44, bicycles: 10, people: 56 },
    () => false,
    dice(seed),
  );
  all.populateWith(shapes);
  return { all, fleet, ground, restless, rows, before };
}
const unseen = () => false;
const { dents } = await import("./app/villeray/driving/dents.ts");
/** Someone at the wheel who runs into a car of the traffic from behind, this much faster than it goes. */
function ram(seed, faster) {
  const town = lively(seed),
    { all, fleet, ground } = town;
  fleet.marks = dents(16);
  const mine = fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]);
  const at = ride(fleet, mine, ground, () => 1, all.speedOf);
  all.start(at.me.x, at.me.z);
  all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
  const target = [...all.moving()].find((n) => Math.hypot(...(all.speedOf(n) ?? [0])) > 3);
  const [x, , z, h] = fleet.row(target),
    c = Math.cos(h),
    s = -Math.sin(h),
    pace = Math.hypot(...all.speedOf(target)) + faster;
  Object.assign(at.me, { x: x - c * 5.2, z: z - s * 5.2, heading: h, vx: c * pace, vz: s * pace });
  const go = (seconds, each = () => {}) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      at.advance(1 / 60, { pedal: 0, wheel: 0, handbrake: true });
      all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
      each(t);
    }
  };
  return { ...town, at, target, go, away: () => Object.assign(at.me, { x: x - c * 45, z: z - s * 45, vx: 0, vz: 0 }) };
}

test("a car that is badly hit stays where it is with its hazard lights on, and is whole after the game", () => {
  const { all, fleet, target, go, away, rows, before } = ram(3, 17);
  go(3);
  away();
  assert.ok(fleet.marks.harm(target).total > 0.3);
  let blinking = 0;
  go(25, () => (blinking += fleet.row(target)[5] > 64 ? 1 : 0));
  assert.ok(blinking > 1200, String(blinking));
  assert.equal(all.speedOf(target), undefined, "never drives on");
  all.rest();
  fleet.marks.mendAll();
  assert.deepEqual([...fleet.row(target)], [...before.subarray(target * 8, target * 8 + 8)]);
});
test("a parked car that was shoved is put back once nobody sees it", () => {
  const { all, fleet, ground, restless, before } = lively(5);
  fleet.marks = dents(16);
  const far = fleet.nearby(...corner, 400).find((n) => !life.cars[n][5] && Math.hypot(fleet.row(n)[0] - corner[0], fleet.row(n)[2] - corner[1]) > 200);
  const pile = pileup(fleet, ground, () => 1, all.speedOf);
  all.start(...corner);
  const row = fleet.row(far);
  pile.leave(far, { vx: 3, vz: 0, spin: 1 });
  let moved = 0;
  for (let t = 0; t < 8; t += 1 / 60) {
    pile.advance(1 / 60);
    if (pile.awake.size) moved = Math.max(moved, Math.abs(row[0] - before[far * 8]));
    all.advance(1 / 60, ...corner, undefined, unseen, pile);
  }
  assert.ok(moved > 0.3 && !restless.includes(far));
  assert.deepEqual([...row], [...before.subarray(far * 8, far * 8 + 8)]);
});

test("the streets fill up around a driver, and are as before when the game ends", () => {
  const { all, rows, before, fleet } = lively(9);
  all.start(...corner);
  for (let t = 0; t < 20; t += 1 / 30) all.advance(1 / 30, ...corner, undefined, unseen);
  const cars = [...all.moving()];
  assert.ok(cars.length > 38, `${cars.length} cars`);
  const figures = all.figures();
  assert.ok(figures.length > 40, `${figures.length} people`);
  assert.equal(all.bicycles().length, figures.filter((f) => f.move === "ride").length);
  for (const n of cars) {
    const [x, , z] = fleet.row(n);
    assert.ok(Math.hypot(x - corner[0], z - corner[1]) < 320);
  }
  all.rest();
  assert.deepEqual([...rows], [...before]);
});

test("a child holds the hand of who they walk with, and nobody's feet leave the ground", () => {
  const { all } = lively(21);
  const moved = bearing(moves, shapes);
  all.start(...corner);
  const foot = ["L Foot", "R Foot"].map(moves.bone);
  let led = 0,
    held = 0,
    kinds = new Set();
  for (let t = 0; t < 40; t += 1 / 30) {
    all.advance(1 / 30, ...corner, undefined, unseen);
    const drawn = moved.advance(all.figures(), 1 / 30, { x: corner[0], z: corner[1] });
    const of = new Map(drawn.map((d) => [d.of.slot, d]));
    for (const { of: p, person } of drawn) {
      kinds.add(p.move);
      const at = person.own.places(person.pose);
      const low = Math.min(...foot.map((k) => at[k * 3 + 1])) * person.tall;
      if (p.move !== "ride" && p.move !== "run") assert.ok(low > 0 && low < 0.2, `${p.move} with a foot at ${low} m`);
      const mate = of.get(p.led);
      if (!mate || p.move !== "walk" || mate.of.move !== "walk") continue;
      led++;
      const a = moved.hand(person, 1),
        b = moved.hand(mate.person, 0);
      if (Math.hypot(...a.map((v, k) => v - b[k])) < 0.12) held++;
    }
  }
  assert.ok(led > 100 && held / led > 0.8, `${held} of ${led}`);
  for (const move of ["walk", "idle", "talk", "ride"]) assert.ok(kinds.has(move), move);
});

/**
 * What the lamps on the poles say about crossing one street, read from the nearest signal that
 * faces along it, or else from one that faces across it.
 */
function lampsOver(x, z, heading, clock) {
  const near = [...town.turns.values()]
    .flatMap((turn) => turn.signals.filter((s) => !walkingOnly(s)).map((s) => ({ turn, s, off: Math.hypot(s[0] - x, s[1] - z) })))
    .filter(({ off }) => off < 40)
    .sort((a, b) => a.off - b.off);
  const facing = (s) => Math.abs(Math.cos(heading - s[2]));
  const along = near.find(({ s }) => facing(s) > 0.8),
    cross = near.find(({ s }) => facing(s) < 0.6);
  const by = along ?? cross;
  if (!by) return;
  const group = along ? by.s[4] : 1 - by.s[4];
  return { cars: colourOf(by.turn, group, clock), figure: figureOf(by.turn, 1 - group, clock) };
}
/** Watches everyone on the carriageway at crossings with signals, from the moment they step onto it. */
function redWalkers(all, x, z, seconds, tally) {
  const road = covers([...plan.road, ...plan.junction]);
  const arms = [...town.turns.keys()].flatMap((n) => {
    const [u, v] = town.nodes[n];
    if (Math.hypot(u - x, v - z) > 130) return [];
    return town.arms[n].map((arm) => ({ ...arm, node: n, u, v }));
  });
  const began = new Map(),
    stood = new Map(),
    /** When they came onto the road, which may be before it is clear which street they cross. */
    entered = new Map();
  const dt = 1 / 15;
  for (let t = 0; t < seconds; t += dt) {
    all.advance(dt, x, z, undefined, unseen);
    for (const f of all.figures()) {
      if (f.move === "ride" || f.fall) continue;
      // A step off the kerb is no crossing yet.
      const near = [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([u, v]) => paved(f.x + u, f.z + v));
      if (near || !road(f.x, f.z)) {
        if (near && t - (began.get(f.slot)?.last ?? t) > 1.5) began.delete(f.slot);
        if (!began.has(f.slot)) entered.delete(f.slot);
        continue;
      }
      if (!entered.has(f.slot)) entered.set(f.slot, all.clock());
      // Whoever stood for a while, like on a refuge, sets out anew.
      const at = stood.get(f.slot);
      if (!at || Math.hypot(f.x - at.x, f.z - at.z) > 1) stood.set(f.slot, { x: f.x, z: f.z, t });
      else if (t - at.t > 2) {
        began.delete(f.slot);
        entered.set(f.slot, all.clock());
        tally.still += dt;
        continue;
      }
      // The arm of a crossing on which they are.
      let least = 1.2,
        arm;
      for (const a of arms) {
        if (Math.hypot(a.u - f.x, a.v - f.z) > 34) continue;
        // They cross the street that they do not walk along.
        if (f.move !== "idle" && Math.abs(Math.sin(f.heading - a.heading)) < 0.7) continue;
        const [points, right, left] = life.axes[a.axis];
        const { off, s } = nearestOn(path(points), f.x, f.z);
        const room = off / Math.max(right, left);
        if (room < least) [least, arm] = [room, a];
      }
      if (!arm) continue;
      // Another crossing close by may have none.
      const apart = (n) => Math.hypot(town.nodes[n][0] - f.x, town.nodes[n][1] - f.z);
      if (town.nodes.some((_, n) => apart(n) < apart(arm.node) && town.arms[n].length > 2 && !town.turns.has(n))) continue;
      const lamps = lampsOver(f.x, f.z, arm.heading, all.clock());
      if (!lamps) continue;
      if (!began.has(f.slot)) {
        const { figure } = lampsOver(f.x, f.z, arm.heading, entered.get(f.slot));
        began.set(f.slot, { figure });
        tally.starts++;
        if (figure !== "walk") tally.late++;
      }
      tally.on += dt;
      const first = began.get(f.slot);
      first.last = t;
      if (first.figure !== "walk") tally.against += dt;
      // Those who stand wait on a refuge between two halves of the street.
      if (lamps.cars !== "red" && f.move !== "idle") tally.facing += dt;
    }
  }
}
/** Signalled crossings all over the district, far enough apart to have their own people. */
const litPlaces = [...town.turns.keys()]
  .map((n) => town.nodes[n])
  .reduce((kept, p) => (kept.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 380) ? [...kept, p] : kept), [])
  // Whoever watches stands on the sidewalk, out of the way.
  .map(([x, z]) => {
    for (let far = 4; ; far += 1)
      for (let a = 0; a < 6; a += 0.5) {
        const [u, v] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
        if (paved(u, v)) return [u, v];
      }
  });

/** Crossings of one leg, from one corner to another. */
const crossings = () =>
  [...new Set(life.axes.flatMap((_, axis) => [0, 1, 2, 3].flatMap((k) => feet.from(axis * 4 + k).filter(({ way, then }) => way.across && !then).map(({ way }) => way))))].filter(({ path }) => ours(path.points[0], path.points.at(-1)));

/** The walking signals as they are drawn around a place: where, which way they face, and their colour. */
function drawnFigures(x, z, clock) {
  const lamps = signalLamps(town.turns.values(), () => 0, 60);
  lamps.show(x, z, 85, clock);
  const mesh = lamps.children.find(({ name }) => name === "walking signals");
  const matrix = new T.Matrix4(),
    colour = new T.Color();
  return Array.from({ length: mesh.count / 2 }, (_, i) => {
    mesh.getMatrixAt(i * 2, matrix);
    mesh.getColorAt(i * 2, colour);
    const e = matrix.elements;
    return { x: e[12], z: e[14], facing: Math.atan2(-e[2], e[0]), white: colour.b > 1, hand: colour.r > 1 && colour.b < 1 };
  });
}
test("everyone who crosses at a light sees a walking signal on the other side that tells of their own crossing", () => {
  const ways = crossingsAtLights(feet, life.axes).filter(({ from, to }) => ours(from, to));
  const lights = [...town.turns.keys()].filter((n) => ours(town.nodes[n])).length;
  assert.ok(ways.length > 3 * lights, `${ways.length} at ${lights} lights`);
  const blind = [],
    wrong = [];
  for (const { from, to, shore, legs } of ways) {
    const { turn, group } = legs.findLast(({ way }) => way.across?.turn).way.across;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]),
      heading = Math.atan2(from[1] - to[1], to[0] - from[0]);
    const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    let clock = 0;
    while (figureOf(turn, 1 - group, clock) !== "walk" || figureOf(turn, 1 - group, clock + 3) !== "walk") clock += 1;
    const seen = (at) =>
      drawnFigures(...to, at)
        .map((f) => ({ ...f, ahead: (f.x - from[0]) * ux + (f.z - from[1]) * uz - long, aside: Math.abs((f.z - from[1]) * ux - (f.x - from[0]) * uz), square: -Math.cos(f.facing - heading) }))
        .filter((f) => f.ahead > -shore - 3 && f.ahead < 9.5 && f.aside < 5.5 && f.square > 0.7)
        .sort((a, b) => b.square - a.square);
    const go = seen(clock + 1),
      stop = seen(clock + 1 + cycle / 2);
    const place = [...from, ...to].map(Math.round).join();
    if (!go.length) blind.push(place);
    else if (!go[0].white || !stop[0].hand) wrong.push(place);
  }
  assert.ok(blind.length <= leftovers.withoutFigure, blind.join("  "));
  assert.deepEqual(wrong, []);
});
test("a post with only a walking signal goes with the lights of its corner, and stands on the sidewalk", () => {
  const own = life.signals.filter(walkingOnly);
  assert.ok(own.length > 0 && own.length < life.signals.length / 4, `${own.length} posts of ${life.signals.length}`);
  const turns = turnsAt([[0, 0], [12, 0]], [[1, 1, 0, 1, 1], [11, 1, 1.5, -1, 0]]);
  assert.deepEqual([...turns.keys()], [0]);
  // Its loss leaves the lights of the drivers as they are.
  const [turn] = turns.values();
  assert.equal(blind({ ...turn, dark: new Set([turn.signals.find(walkingOnly)]) }), false);
  assert.equal(blind({ ...turn, dark: new Set([turn.signals.find((s) => !walkingOnly(s))]) }), true);
  for (const post of own) {
    assert.ok(paved(post[0], post[1]), "stands on the sidewalk");
    assert.ok([...town.turns.values()].some(({ signals }) => signals.includes(post)));
  }
});
test("the road of a crossing begins at the roadway, not at grass or a driveway", () => {
  let early = 0;
  for (const { path, across } of crossings())
    for (const back of [false, true]) {
      const kerb = across.kerbs[back ? 1 : 0];
      if (kerb < path.long / 2 && !roadway(...pointAt(path, back ? path.long - kerb : kerb))) early++;
    }
  assert.equal(early, 0);
});
test("people wait behind the kerb in a loose group that faces the signal, and set out when the white figure shows", () => {
  const way = crossings().find(({ across, path }) => across.turn && path.long < 16 && across.kerbs[0] > 1);
  const { turn, group } = way.across;
  const people = walkers(feet, dice(9));
  // The figure has just gone out.
  let clock = 0;
  while (walkLeft(turn, 1 - group, clock) > 0 || walkLeft(turn, 1 - group, clock - 0.2) === 0) clock += 0.1;
  const group5 = Array.from({ length: 5 }, (_, i) => people.add(i, i, way, -i * 0.8, false));
  const run = (seconds, each = () => {}) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      people.advance(1 / 30, (clock += 1 / 30), [], []);
      each();
    }
  };
  run(14);
  const across = headingAt(way.path, way.across.kerbs[0] + 2);
  for (const w of group5) {
    assert.ok(!w.goes && paved(w.x, w.z), "waits on the sidewalk");
    assert.ok(Math.cos(w.heading - across) > 0.85, "faces the other side");
    for (const o of group5) assert.ok(o === w || Math.hypot(o.x - w.x, o.z - w.z) > 0.5, "stands apart");
  }
  assert.ok(new Set(group5.map((w) => w.stand.aside)).size > 2, "side by side");
  const set = new Map();
  run(cycle / 2 + 6, () => {
    for (const w of group5) {
      if (w.goes && !set.has(w)) set.set(w, figureOf(turn, 1 - group, clock));
    }
  });
  assert.deepEqual([...set.values()], Array(5).fill("walk"));
});
test("nobody waits on the road, however full the corner is", () => {
  let on = 0,
    stood = 0;
  for (const way of crossings().filter(({ across, path }) => across.turn && Math.min(...across.kerbs) > 0.8 && path.long > 8).filter((_, i) => i % 5 === 0))
    for (const back of [false, true]) {
      const { turn, group } = way.across;
      const people = walkers(feet, dice(9));
      let clock = 0;
      while (walkLeft(turn, 1 - group, clock) > 0 || walkLeft(turn, 1 - group, clock - 0.2) === 0) clock += 0.1;
      for (let i = 0; i < 9; i++) people.add(i, i, way, 0, back);
      for (let t = 0; t < 12; t += 1 / 15) people.advance(1 / 15, (clock += 1 / 15), [], []);
      for (const { stand } of people.all) {
        if (!stand) continue;
        stood++;
        if (roadway(stand.x, stand.z)) on++;
      }
    }
  assert.ok(stood > 2 * town.turns.size, `${stood} wait at ${town.turns.size} lights`);
  assert.equal(on, 0, `${on} of ${stood} wait on the road`);
});
test("someone whose company was left behind waits for them on the sidewalk", () => {
  const way = feet.near(...block, 95).find(({ path }) => path.long > 50);
  const people = walkers(feet, dice(3));
  const w = people.add(0, 0, way, 20, false),
    friend = people.join(1, 1, w, 0.7, 0);
  Object.assign(friend, { x: friend.x - 9, dx: friend.dx - 9, strays: true });
  let most = 0;
  for (let t = 0; t < 14; t += 1 / 30) {
    people.advance(1 / 30, t, [], []);
    if (t > 1) most = Math.max(most, Math.hypot(w.x - friend.x, w.z - friend.z));
  }
  assert.ok(w.s < 36 && w.s > 21, "waits, and goes on: " + w.s);
  assert.ok(Math.hypot(w.x - friend.x, w.z - friend.z) < 2, "together again");
});
test("nobody waits for a signal where a crosswalk leads over an island", () => {
  const legs = new Set();
  life.axes.forEach((_, axis) => {
    for (let k = 0; k < 4; k++)
      for (let on of feet.from(axis * 4 + k))
        for (; on; on = on.then) {
          const { across, path } = on.way;
          if (across?.turn && across.kerbs[0] + across.kerbs[1] >= path.long) legs.add(on.way);
        }
  });
  // Not every area has a light at an island.
  assert.ok(legs.size > 0 || !pilot);
  for (const way of legs) {
    const { turn, group } = way.across;
    let clock = 0;
    while (walkLeft(turn, 1 - group, clock) > 0) clock += 0.5;
    const people = walkers(feet, dice(5));
    const w = people.add(0, 0, way, 0, false);
    for (let t = 0; t < 3; t += 1 / 30) people.advance(1 / 30, (clock += 1 / 30), [], []);
    assert.ok(!w.stand && (w.way !== way || w.s > 2), "walks on");
  }
});
test("whoever is still on the road when the hand blinks makes haste", () => {
  const way = crossings().find(({ across, path }) => across.turn && path.long > 14 && path.long < 18);
  const { turn, group } = way.across;
  const people = walkers(feet, dice(3));
  const w = people.add(0, 0, way, 3, false);
  Object.assign(w, { goes: true, pace: 1 });
  let clock = 0;
  while (walkLeft(turn, 1 - group, clock) > 8 || walkLeft(turn, 1 - group, clock) < 7.8) clock += 0.05;
  for (; w.way === way && w.s < way.path.long - way.across.kerbs[1]; clock += 1 / 30) people.advance(1 / 30, clock, [], []);
  assert.ok(walkLeft(turn, 1 - group, clock) > 0, "is over before the others get their green");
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
  });
  assert.ok(out > 25, `${out} set out`);
  assert.equal(wrong, 0);
});
test("nobody steps onto the road against the walking signal", () => {
  const tally = { starts: 0, late: 0, on: 0, against: 0, facing: 0, still: 0 };
  for (const [x, z] of litPlaces.slice(0, Number(process.env.PLACES ?? 4))) {
    const before = { ...tally };
    const { all } = lively(31);
    all.start(x, z);
    redWalkers(all, x, z, Number(process.env.SECONDS ?? 150), tally);
    if (process.env.SHOW) console.log(x, z, Object.fromEntries(Object.entries(tally).map(([k, v]) => [k, +(v - before[k]).toFixed(1)])));
  }
  if (process.env.SHOW) console.log(litPlaces.length, "places", tally);
  assert.ok(tally.starts > 40, `${tally.starts} crossings`);
  // Some cut a corner over the kerb, and at a skew corner it is unclear which street someone crosses.
  assert.ok(tally.late <= 0.09 * tally.starts, `${tally.late} of ${tally.starts} set out late`);
  assert.ok(tally.against < 0.02 * tally.on, `${tally.against} of ${tally.on} s against the signal`);
  assert.ok(tally.facing < 0.03 * tally.on, `${tally.facing} of ${tally.on} s before cars with a green light`);
});

/** Where a car touches the ground around a place, as those who walk see it. */
const carRound = (x, z, heading) => [-1.38, -0.46, 0.46, 1.38].map((t) => ({ x: x + Math.cos(heading) * t, z: z - Math.sin(heading) * t, radius: 0.92, vx: 0, vz: 0, of: "car" + x + z }));
test("whoever crosses walks around a car that stands in the way, not through it", () => {
  for (const [name, cars] of [
    ["in the middle", [[9, 0.2]]],
    ["further to the left", [[9, -1.4]]],
    ["further to the right", [[9, 1.4]]],
    ["askew", [[9, 0.6, 1.2]]],
    ["in two lanes", [[6.5, 1.2], [10, -1.2]]],
    ["bumper to bumper", [[9, -2.1], [9, 3.6]]],
  ])
    for (const together of [false, true]) {
      const way = {
        path: { points: [[0, 0], [18, 0]], at: [0, 18], long: 18 },
        ends: [-1, -1],
        across: { group: 0, kerbs: [2, 2] },
      };
      const people = walkers(feet, dice(4));
      const w = people.add(0, 0, way, 3, false);
      w.goes = true;
      const all = together ? [w, people.join(1, 1, w, 0.7, 0)] : [w];
      const street = cars.flatMap(([x, z, h = Math.PI / 2]) => carRound(x, z, h));
      let deepest = 0,
        aside = 0,
        t = 0;
      for (; t < 30 && w.way === way && w.x < 16; t += 1 / 30) {
        people.advance(1 / 30, t, street, []);
        for (const o of all) {
          for (const r of street) deepest = Math.max(deepest, r.radius - Math.hypot(o.x - r.x, o.z - r.z));
          aside = Math.max(aside, Math.abs(o.z));
        }
      }
      const what = `${name}${together ? ", two together" : ""}`;
      if (process.env.SHOW) console.log(what, "deepest", deepest.toFixed(2), "aside", aside.toFixed(1), "after", t.toFixed(1));
      assert.ok(deepest < 0.12, `${what}: ${deepest.toFixed(2)} m inside the car`);
      assert.ok(t < 22, `${what}: gets over`);
      assert.ok(aside < 4.6, `${what}: ${aside.toFixed(1)} m aside`);
    }
});
test("hardly anyone on foot is inside a car", () => {
  const tally = { on: 0, inside: 0, who: new Set() };
  for (const [x, z] of litPlaces.slice(0, Number(process.env.PLACES ?? 4))) {
    const { all } = lively(31);
    all.start(x, z);
    for (let t = 0; t < Number(process.env.SECONDS ?? 150); t += 1 / 15) {
      all.advance(1 / 15, x, z, undefined, unseen);
      const cars = [...all.movers].filter((m) => m.kind === "car");
      for (const f of all.figures()) {
        if (f.move === "ride" || f.fall || !roadway(f.x, f.z)) continue;
        tally.on += 1 / 15;
        const within = cars.some((m) => {
          const [dx, dz, c, s] = [f.x - m.x, f.z - m.z, Math.cos(m.heading), -Math.sin(m.heading)];
          return Math.abs(dx * c + dz * s) < m.long - 0.1 && Math.abs(dz * c - dx * s) < m.wide - 0.1;
        });
        if (within) {
          tally.inside += 1 / 15;
          tally.who.add(x + "," + f.slot);
        }
      }
    }
  }
  if (process.env.SHOW) console.log("inside", tally.inside.toFixed(1), "of", tally.on.toFixed(0), "s", tally.who.size, "people");
  assert.ok(tally.inside < 0.002 * tally.on, `${tally.inside.toFixed(1)} of ${tally.on.toFixed(0)} s`);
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

test("nobody appears where someone looks", () => {
  const { all, fleet } = lively(13);
  const sees = (x, y, z) => x > corner[0];
  all.start(...corner);
  let last = new Map(),
    popped = 0;
  for (let t = 0; t < 60; t += 1 / 30) {
    all.advance(1 / 30, ...corner, undefined, sees);
    const now = new Map();
    for (const n of all.moving()) {
      const [x, , z] = fleet.row(n);
      now.set(n, [x, z]);
      const p = last.get(n);
      const far = Math.hypot(x - corner[0], z - corner[1]);
      if (t > 1 && x > corner[0] + 7 && far < 225 && (!p || Math.hypot(p[0] - x, p[1] - z) > 2))
        popped++;
    }
    last = now;
  }
  assert.equal(popped, 0);
});

test("a cyclist only goes where the wheels point, leans, looks back and gets out of the way in time", () => {
  let hits = 0,
    runs = 0;
  for (const pace of [6, 9, 14, 24])
    for (const [way, off] of [[0, 0], [0, 0.6], [Math.PI, -0.3], [1.3, 0.2]]) {
      const m = { x: -12.5, z: 0, heading: 0, pace: 5, rolled: 0, aside: 0, rider: upright() };
      const c = Math.cos(way), s = -Math.sin(way);
      let closest = 9, leant = 0, looked = 0;
      for (let t = -2.5; t < 9; t += 1 / 60) {
        const from = [m.x, m.z];
        m.x += Math.cos(m.rider.yaw) * m.pace / 60;
        m.heading = m.rider.yaw;
        m.z = m.aside;
        const r = { x: c * pace * t - s * off, z: s * pace * t + c * off, radius: 0.9, vx: c * pace, vz: s * pace };
        const heading = m.heading;
        steer(m, m.rider, [r], 1 / 60, 0.8);
        const [dx, dz] = [m.x - from[0], m.z - from[1]];
        const across = dz * Math.cos(heading) + dx * Math.sin(heading);
        if (t > -2.4) assert.ok(Math.abs(across) < 0.03, `slides ${across * 60} m/s sideways`);
        closest = Math.min(closest, Math.hypot(m.x - r.x, m.z - r.z));
        leant = Math.max(leant, Math.abs(m.rider.lean));
        looked = Math.max(looked, Math.abs(m.rider.look));
      }
      runs++;
      if (closest < 1.2) hits++;
      if (pace === 9) {
        assert.ok(closest > 1.2, `${closest} m from a car at ${pace} m/s, way ${way}`);
        if (way === 0) assert.ok(leant > 0.12 && looked > 0.5, `leans ${leant}, looks ${looked}`);
      }
      assert.ok(Math.abs(m.aside) < 0.4, `comes back, but is ${m.aside} m off`);
    }
  assert.ok(hits <= 5, `${hits} of ${runs} hit`);
});

test("a cyclist with a row of trees beside the lane stays on the road", () => {
  const free = (x, z) => z < 1;
  for (const off of [-0.4, 0, 0.5]) {
    const m = { x: 0, z: 0, heading: 0, pace: 5, rolled: 0, aside: 0, rider: upright() };
    for (let t = -2; t < 5; t += 1 / 60) {
      m.x += Math.cos(m.rider.yaw) * m.pace / 60;
      m.heading = m.rider.yaw;
      m.z = m.aside;
      steer(m, m.rider, [{ x: 7 * t, z: off, radius: 0.9, vx: 7, vz: 0 }], 1 / 60, 0.8, free);
      assert.ok(m.z < 1.05, `${m.z} m aside`);
    }
  }
});

test("a cyclist who stops puts a foot down", () => {
  const m = { x: 0, z: 0, heading: 0, pace: 0, rolled: 0, aside: 0, rider: upright() };
  for (let t = 0; t < 1; t += 1 / 60) steer(m, m.rider, [], 1 / 60, 0.8);
  assert.ok(m.rider.foot > 0.9 && m.rider.lean < -0.05);
  m.pace = 3;
  for (let t = 0; t < 1; t += 1 / 60) steer(m, m.rider, [], 1 / 60, 0.8);
  assert.ok(m.rider.foot < 0.05 && Math.abs(m.rider.lean) < 0.05);
});
test("a car that the driver hits is pushed, and drives on later", () => {
  const { all, fleet, ground } = lively(3);
  const mine = fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]);
  const at = ride(fleet, mine, ground, () => 1, all.speedOf);
  all.start(at.me.x, at.me.z);
  all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
  const target = [...all.moving()].find((n) => {
    const v = all.speedOf(n);
    return v && Math.hypot(...v) > 3;
  });
  const go = { pedal: 1, wheel: 0, handbrake: false };
  // Set right behind it, at speed.
  const [x, , z, h] = fleet.row(target);
  const c = Math.cos(h),
    s = -Math.sin(h);
  Object.assign(at.me, { x: x - c * 5.2, z: z - s * 5.2, heading: h, vx: c * 16, vz: s * 16 });
  let hard = 0;
  for (let t = 0; t < 0.8; t += 1 / 60) {
    hard = Math.max(hard, at.advance(1 / 60, go).knock);
    all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
  }
  assert.ok(hard > 3 && hard < 16, `hit at ${hard} m/s`);
  assert.ok(at.pushed.has(target));
  assert.equal(all.speedOf(target), undefined, "no longer drives by itself");
  // The driver backs away for good.
  Object.assign(at.me, { x: x - c * 40, z: z - s * 40, vx: 0, vz: 0 });
  let again = false;
  for (let t = 0; t < 40 && !again; t += 1 / 60) {
    at.advance(1 / 60, { ...go, pedal: 0, handbrake: true });
    all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
    again = Boolean(all.speedOf(target));
  }
  assert.ok(again, "drives on");
});

test("buses begin where they have a stop, and what is large keeps to the main streets", () => {
  const bus = [5.6, 1.2],
    truck = [3.6, 1.15],
    served = atOnce(busLanes(town.lanes, life.buses));
  assert.ok(served.size > 20 && served.size < 200, `${served.size} lanes with a stop`);
  const main = [...served].filter((l) => l.main).length;
  // Elsewhere whole lines run along side streets, as in Parc-Extension, but still more along main ones than chance would have it.
  const usual = pilot ? 0.6 : Math.min(0.6, town.lanes.filter((l) => l.main).length / town.lanes.length);
  assert.ok(main > served.size * usual, `${main} of ${served.size} along main streets`);
  for (const lane of town.lanes) {
    assert.equal(suits(bus, lane, served), served.has(lane));
    assert.equal(suits(truck, lane, served), lane.main);
    assert.ok(suits(car, lane, served));
  }
  // Where it can go on along a main street, a truck nearly always does.
  let on = 0,
    all = 0;
  for (const { main, turns } of town.lanes) {
    if (!main || !turns.some((t) => t.into.main && Math.abs(t.turn) < 0.5)) continue;
    const likes = turns.map((t) => liking(t, truck)),
      sum = likes.reduce((a, b) => a + b, 0);
    turns.forEach((t, i) => t.into.main && (on += likes[i] / sum));
    all++;
  }
  assert.ok(on / all > 0.95, `${on / all}`);
});

test("a car of the traffic waits for someone at its door, and its driver walks away", () => {
  const { all, fleet } = lively(6);
  all.start(...corner);
  const go = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) all.advance(1 / 60, ...corner, undefined, unseen);
  };
  go(1);
  const near = [...all.movers]
    .filter(({ kind }) => kind === "car")
    .sort((a, b) => Math.hypot(a.x - corner[0], a.z - corner[1]) - Math.hypot(b.x - corner[0], b.z - corner[1]))
    .slice(0, 2)
    .map(({ slot }) => slot);
  const [taken, left] = near;
  near.forEach(all.halt);
  const [x, , z] = fleet.row(taken);
  const before = new Set(all.figures().map((f) => `${f.x},${f.z}`));
  assert.ok(all.oust(taken, [x + 1.4, z]));
  const out = all.figures().find((f) => Math.hypot(f.x - x - 1.4, f.z - z) < 0.01);
  assert.ok(out && !before.has(`${out.x},${out.z}`), "the driver stands beside the car");
  go(20);
  assert.ok(Math.hypot(fleet.row(taken)[0] - x, fleet.row(taken)[2] - z) < 0.01, "it waits");
  assert.ok(all.speedOf(left), "the other one drives on");
  assert.equal(all.oust(fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]), [0, 0]), false, "nobody sits in a parked car");
});

test("where a signal lies on the ground, every car stops first and nobody is stuck", () => {
  const all = traffic(town, dice(77));
  const turns = [...town.turns.values()];
  for (const turn of turns) turn.dark = new Set([turn.signals[0]]);
  for (let i = 0; i < 60; i++) {
    const lane = town.lanes[Math.floor((i * 7919) % town.lanes.length)];
    if (lane.drive.long > 24) all.add("car", i, [2.2, 0.9], lane, 8);
  }
  const was = new Map();
  let crossed = 0,
    ran = 0;
  for (let t = 0; t < 180 * 20; t++) {
    all.advance(1 / 20, []);
    for (const m of all.movers) {
      const before = was.get(m);
      if (before?.lane?.rule.kind === "light" && m.leg.turning) {
        crossed++;
        if (before.halted < 0.6) ran++;
      }
      was.set(m, { lane: m.leg.lane, halted: m.halted });
    }
  }
  for (const turn of turns) delete turn.dark;
  assert.ok(crossed > 20, `${crossed} crossings`);
  assert.equal(ran, 0);
  assert.ok([...all.movers].filter((m) => m.stuck > 60).length < 3);
});

test("a lamp that lies across the road stops a car, which goes around it, or slowly over it in the end", () => {
  const lane = town.lanes.find((l) => l.drive.long > 120 && !l.main);
  const [x, z] = pointAt(lane.drive, 60),
    of = {};
  const lying = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => {
    const h = headingAt(lane.drive, 60);
    return { x: x + Math.sin(h) * d, z: z + Math.cos(h) * d, radius: 0.3, vx: 0, vz: 0, of, low: true };
  });
  const all = traffic(town, dice(3), () => false);
  const m = all.add("car", 0, car, lane, 10, 9);
  for (let t = 0; t < 14; t += 1 / 30) all.advance(1 / 30, lying);
  assert.ok(m.pace === 0 && m.s < 60, `it waits: ${m.s}, ${m.pace}`);
  let fastest = 0;
  for (let t = 0; t < 30 && m.s < 63; t += 1 / 30) {
    all.advance(1 / 30, lying);
    fastest = Math.max(fastest, m.pace);
  }
  assert.ok(m.s >= 63, `still at ${m.s}`);
  assert.ok(fastest < 3, `${fastest} m/s`);
  for (let t = 0; t < 4; t += 1 / 30) all.advance(1 / 30, lying);
  assert.ok(m.pace > 4 || m.leg.lane !== lane, "and drives on");
});

test("dogs walk on the ground beside whoever leads them, without sliding", () => {
  const pack = castFrom(unzipped("dogs.bin"));
  const { all } = lively(6),
    trot = kennel(pack);
  all.start(...corner);
  const seen = [];
  for (let t = 0; t < 30; t += 1 / 60) {
    all.advance(1 / 60, ...corner, undefined, unseen);
    const walkers = new Map(all.figures().map((f) => [f.slot, f]));
    for (const { from, person } of trot.advance(all.dogs(), 1 / 60)) {
      const at = person.own.places(person.pose),
        owner = walkers.get(from);
      // The ends of the four legs, in the street.
      const c = Math.cos(person.heading),
        s = Math.sin(person.heading);
      const feet = [9, 12, 17, 20].map((k) => {
        const [u, h, v] = [0, 1, 2].map((j) => at[k * 3 + j] * person.tall);
        return [person.x + u * c + v * s, h, person.z + v * c - u * s];
      });
      if (t > 3) assert.ok(Math.hypot(person.x - owner.x, person.z - owner.z) < 2.2, "keeps to its owner");
      seen.push({ from, t, feet, x: person.x, z: person.z });
    }
  }
  assert.ok(new Set(seen.map(({ from }) => from)).size > 1);
  let slid = 0,
    went = 0;
  const last = new Map();
  for (const s of seen) {
    const p = last.get(s.from);
    if (p) {
      const step = s.feet.map(([x, , z], k) => Math.hypot(x - p.feet[k][0], z - p.feet[k][2]));
      slid += Math.min(...step);
      went += Math.hypot(s.x - p.x, s.z - p.z);
    }
    last.set(s.from, s);
  }
  assert.ok(went > 20 && slid / went < 0.35, `${slid} of ${went} m`);
});

test("people sit on benches and on the steps of stairs, looking out", () => {
  const [left, right] = benches([[10, 20, 0]]);
  assert.ok(Math.abs(left.x - right.x) > 0.7);
  // An angle of 0 looks along z.
  assert.ok(Math.abs(-Math.sin(left.heading) - 1) < 1e-9);
  const step = (top, z) => [top, top - 0.1, 0, z, 1, z, 1, z + 0.26, 0, z + 0.26];
  const seats = stoops([step(0.9, 0), step(0.7, 0.26), step(0.5, 0.52), step(0.3, 0.78), [0.5, 0.3, 0, 0, 4, 0, 4, 1.5, 0, 1.5]], () => 0);
  assert.equal(seats.length, 1);
  assert.ok(Math.abs(seats[0].z - 0.65) < 1e-9 && Math.abs(-Math.sin(seats[0].heading) - 1) < 1e-9);
  // The feet rest on a raised walk before the stairs.
  const treads = floors(() => 0),
    laid = [step(0.86, 0), step(0.68, 0.26), step(0.48, 0.52), [0.24, 0, -1, 0.78, 2, 0.78, 2, 4, -1, 4]];
  treads.lay(laid);
  const [above, ...more] = stoops(laid, treads.under);
  assert.equal(more.length, 0);
  assert.ok(Math.abs(above.y - 0.22) < 1e-9 && Math.abs(above.z - 0.39) < 1e-9);
});

test("nobody in a long robe sits down", () => {
  const seated = outdoors(shapes, ["teen", "adult", "elder"], true).map((n) => shapes[n].name);
  assert.ok(seated.length > 30 && !seated.includes("Male_Adult_17") && !seated.includes("Female_Adult_06"));
  assert.ok(outdoors(shapes, ["adult"]).some((n) => shapes[n].name === "Male_Adult_17"));
});
test("a path keeps only the points where it turns, and leads the same way", () => {
  const long = Array.from({ length: 40 }, (_, k) => [3 + k * 2.3, 7 - k * 1.1]),
    corner = long.at(-1);
  const points = [...long, ...Array.from({ length: 30 }, (_, k) => [corner[0] + (k + 1) * 1.7, corner[1] + 0.002 * k ** 2])];
  const p = path(points);
  assert.deepEqual(p.points.slice(0, 2), [long[0], corner]);
  assert.ok(p.points.length > 4 && p.points.length < 36);
  let s = 0;
  points.forEach(([x, z], i) => {
    if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    const [u, v] = pointAt(p, s);
    assert.ok(Math.hypot(u - x, v - z) < 2e-3);
  });
  assert.ok(Math.abs(s - p.long) < 1e-3);
  assert.deepEqual(path([[0, 0], [1, 0], [0, 0]]).points, [[0, 0], [1, 0], [0, 0]]);
});

/** A car driven at people on purpose, and what becomes of them. */
/** These are staged at one corner whose people are known, and tell how people behave and nothing of the map. */
const staged = { skip: !pilot };
function mown(seed, pace, seconds, pick) {
  const { all, ground, fleet } = lively(seed);
  const drive = () => {
    me.x += me.vx / 60;
    me.z += me.vz / 60;
    fleet.row(0).set([me.x, 0, me.z, me.heading]);
  };
  all.start(...corner);
  const me = carBody(...corner, 0, 2.3, 0.9);
  const wheel = { me, car: 0, pile: undefined };
  const seen = { fell: new Map(), knocks: [], figures: [] };
  let target;
  for (let t = 0; t < seconds; t += 1 / 60) {
    all.advance(1 / 60, me.x, me.z, wheel, unseen);
    seen.knocks.push(...all.knocks());
    const figures = all.figures();
    if (!seen.knocks.length && t > 0.5) {
      target = figures.find((f) => f.slot === target?.slot && !f.fall) ?? figures.filter((f) => pick(f, figures)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      if (target) {
        // It comes out of nowhere, close by.
        const far = Math.hypot(target.x - me.x, target.z - me.z);
        if (far > 12) [me.x, me.z] = [target.x - 7, target.z];
        me.heading = Math.atan2(me.z - target.z, target.x - me.x);
        me.vx = Math.cos(me.heading) * pace;
        me.vz = -Math.sin(me.heading) * pace;
      }
    } else {
      const slower = Math.max(0, 1 - (8 / 60) / (Math.hypot(me.vx, me.vz) || 1));
      me.vx *= slower;
      me.vz *= slower;
    }
    drive();
    for (const f of figures) {
      assert.ok(Number.isFinite(f.x + f.z + f.heading), "somewhere");
      if (f.fall) {
        assert.notEqual(f.who.age, "child");
        assert.notEqual(f.with, "stroller");
        seen.fell.set(f.slot, [...(seen.fell.get(f.slot) ?? []), f.fall.clip ? f.fall.share : -1]);
      }
    }
    seen.figures = figures;
  }
  return { ...seen, all, ground, me, drive };
}

test("whoever is hit by a car falls, gets up and walks on shaken", staged, () => {
  const { fell, knocks, figures } = mown(3, 6, 16, (f) => f.move === "walk" && f.who.age === "adult" && !f.with && !f.led);
  assert.ok(knocks.some(({ what, speed }) => what === "body" && speed > 2.4 && speed < 8.5), JSON.stringify(knocks.map((k) => k.what)));
  const [slot, shares] = [...fell][0];
  assert.ok(shares[0] === -1 && Math.max(...shares) > 0.9, "falls first, and then gets up");
  const after = figures.find((f) => f.slot === slot);
  assert.ok(after && !after.fall && ["bruised", "idle", "angry", "dust"].includes(after.move), after?.move);
});

test("after a hard hit someone stays on the ground, and others come to help", staged, () => {
  const { fell, knocks, figures } = mown(3, 14, 22, (f, all) =>
    f.move === "walk" && f.who.age === "adult" && !f.with && !f.led &&
    all.filter((g) => g !== f && g.move === "walk" && g.who.age !== "child" && Math.hypot(g.x - f.x, g.z - f.z) < 14).length > 1);
  const hard = knocks.find(({ speed }) => speed > 8.5);
  assert.ok(hard, "hit hard");
  const victim = figures.find((f) => f.slot === hard.slot);
  assert.ok(victim?.fall?.clip && victim.fall.share < 0.4, "sits on the ground");
  assert.ok(fell.get(hard.slot).length > 60);
  const near = figures.filter((f) => f !== victim && Math.hypot(f.x - victim.x, f.z - victim.z) < 4);
  assert.ok(near.some(({ move }) => ["crouch", "call", "film", "idle"].includes(move)), near.map((f) => f.move).join());
});

test("whoever sits in the street is pushed along by the next car, not driven through", staged, () => {
  const { all, me, drive, figures, knocks } = mown(3, 14, 12, (f) => f.move === "walk" && f.who.age === "adult" && !f.with && !f.led);
  const { slot } = knocks[0];
  const victim = () => all.figures().find((f) => f.slot === slot);
  const { x, z, fall } = victim();
  assert.equal(fall?.clip, "rise back");
  Object.assign(me, { x: x - 5, z, heading: 0, vx: 7, vz: 0 });
  let least = 9;
  for (let t = 0; t < 1.6; t += 1 / 60) {
    drive();
    all.advance(1 / 60, me.x, me.z, { me, car: 0, pile: undefined }, unseen);
    const v = victim();
    if (v.fall && !v.fall.clip) least = Math.min(least, v.fall.share);
  }
  assert.equal(least, 0, "falls again");
  assert.ok(figures.length);
});

test("a player on foot is run down by a car that slides, once, and the others look up", staged, () => {
  const { all, fleet, ground } = lively(3);
  fleet.marks = dents(16);
  const pile = pileup(fleet, ground, () => 1, all.speedOf);
  const mine = fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]);
  const [x, , z, h] = fleet.row(mine);
  const at = [x + Math.cos(h) * 6, z - Math.sin(h) * 6];
  all.start(...at);
  all.advance(1 / 60, ...at, undefined, unseen, pile);
  pile.leave(mine, { vx: Math.cos(h) * 9, vz: -Math.sin(h) * 9, spin: 0 });
  const knocks = [];
  for (let t = 0; t < 1.8; t += 1 / 60) {
    pile.advance(1 / 60);
    all.advance(1 / 60, ...at, undefined, unseen, pile);
    knocks.push(...all.knocks().filter(({ what }) => what === "player"));
  }
  assert.equal(knocks.length, 1);
  assert.ok(knocks[0].speed > 4 && Math.hypot(knocks[0].vx, knocks[0].vz) > 4);
});

test("whoever has left a bicycle no longer casts the shadow of one", () => {
  const moved = bearing(moves, shapes);
  const { all } = lively(3);
  all.start(...corner);
  all.advance(1 / 60, ...corner, undefined, unseen);
  const rider = all.figures().find(({ move }) => move === "ride");
  const shown = (p) => moved.advance([p], 1 / 60, { x: p.x, z: p.z })[0].person.riding;
  assert.equal(shown(rider), true);
  assert.equal(shown({ ...rider, move: "idle", balance: undefined }), false);
});

test("a cyclist who is hit falls off, and the bicycle lies in the street", () => {
  const { knocks, all, fell, me } = mown(3, 9, 9, (f) => f.move === "ride");
  const hit = knocks.find(({ what }) => what === "bicycle");
  assert.ok(hit && fell.has(hit.slot));
  const lies = all.bicycles().filter(({ roll }) => Math.abs(roll ?? 0) > 1.2);
  assert.ok(lies.length && Math.hypot(lies[0].x - hit.x, lies[0].z - hit.z) < 14);
  const c = Math.cos(me.heading),
    s = -Math.sin(me.heading),
    [dx, dz] = [lies[0].x - me.x, lies[0].z - me.z];
  assert.ok(Math.abs(dx * c + dz * s) > me.long || Math.abs(dz * c - dx * s) > me.wide, "lies beside the car");
});
