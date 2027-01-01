// Lanes, lights, cyclists and what the streets of an area are made of.
import { benches, bicycle, block, car, carRound, cast, corner, crossings, dice, far, feet, floors, footways, gap, life, moves, ours, outdoors, paved, persona, post, roadway, shapes, share, stoops, town, walkers, watch } from "./bustling.mjs";
import { area, pilot } from "./here.mjs";
import { drivers } from "./app/villeray/bustle/drivers.ts";
import test from "node:test";
import { atOnce } from "./app/villeray/chores.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { agreed } from "./walking-signals.mjs";
import { blind, colourOf, cycle, groupFor, turnsAt, walkingOnly, walkLeft } from "./app/villeray/bustle/lights.ts";
import { bend, headingAt, nearestOn, pointAt, path } from "./app/villeray/bustle/path.ts";
import { busLanes, liking, suits } from "./app/villeray/bustle/routes.ts";
import { steer, upright } from "./app/villeray/bustle/cyclist.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { tipsy } from "./app/villeray/bustle/persona.ts";
import { traffic } from "./app/villeray/bustle/traffic.ts";
import { busLines, linesAlong } from "./app/villeray/bustle/lines.ts";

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
  // Along an edge the other half of the crossroads is in the neighbour's file: `border.test.mjs` asks the same there.
  for (const [n, turn] of town.turns)
    for (const a of ours(town.nodes[n]) ? town.arms[n] : [])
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

test("a vehicle holds only the crossings its tail has not yet cleared", () => {
  const plan = () => streets({
    axes: [[[[0, 0], [100, 0]], 6, 6, undefined, undefined, 0, 0]],
    signals: [],
    stops: [],
  });
  const first = plan();
  for (const [kind, size] of [["car", car], ["bicycle", bicycle]]) {
    const all = traffic(first, dice(1));
    const m = all.add(kind, 0, size, first.lanes[0], 92);
    const until = (reached) => {
      for (let i = 0; i < 1800 && !reached(); i++) all.advance(1 / 30, []);
      assert.ok(reached());
    };
    until(() => m.leg.turning);
    const turn = m.leg.turning;
    assert.deepEqual([...m.held], [turn]);
    assert.deepEqual(all.relay(plan()), []);
    assert.notEqual(m.leg.turning, turn);
    assert.deepEqual([...m.held], [m.leg.turning]);
    until(() => m.leg.lane);
    assert.equal(m.held.size, 1, "the rear is still in the crossing");
    until(() => m.s > m.long + 0.5);
    assert.equal(m.held.size, 0);
    until(() => m.leg.turning);
    all.leave(m);
    assert.equal(m.held.size, 0);
  }
});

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

/** Traffic at one crossing for five minutes: how many came, and the longest that someone stood still. */
function atCorner(axes, stops, seed) {
  const plan = streets({ axes, signals: [], stops });
  const middle = plan.arms.findIndex((arms) => arms.length === 3),
    into = plan.lanes.filter((l) => l.to === middle),
    luck = dice(seed * 7919),
    all = traffic(plan, dice(seed));
  let count = 0,
    longest = 0;
  for (let t = 0; t < 300; t += 1 / 30) {
    for (const lane of into) {
      const start = Math.max(3, lane.drive.long - 35);
      if (luck() < 1 / 270 && [...all.movers].every((m) => m.leg.lane !== lane || m.s > start + 13)) {
        const rides = luck() < 0.3;
        all.add(rides ? "bicycle" : "car", count++, rides ? bicycle : car, lane, start);
      }
    }
    all.advance(1 / 30, []);
    // Whoever has left the corner behind is gone, so that nothing jams where the streets end.
    for (const m of [...all.movers]) if (m.leg.lane && !into.includes(m.leg.lane) && m.s > 25) all.leave(m);
    for (const m of all.movers) longest = Math.max(longest, m.stuck);
  }
  assert.ok(count > 12 * into.length, `${count} came`);
  return { into, longest };
}

test("nobody turns back round a sharp corner into the car behind, unless there is no other way", () => {
  // The shape of a skew corner in Saint-Michel, where a bicycle and the car behind it held each other for a hundred seconds.
  const skew = [
    [[[0, 0], [-117.6, -74.3]], 5.8, 6.4, 1, 128.8, 0, 0],
    [[[0, 0], [-76.8, 17.8]], 6.1, 6.2, 6, 77.5, 0, 0],
    [[[70.8, 45.2], [0, 0]], 6.1, 6, 11.5, 82.5, 0, 0],
  ];
  for (const seed of [1, 2, 3, 4]) {
    const { into, longest } = atCorner(skew, [[-3.1, 7.9, -2.92]], seed);
    assert.ok(into.some((l) => l.turns.some((t) => t.turn < -2.2)));
    assert.ok(longest < 30, `someone waited ${longest.toFixed()} s`);
  }
  // Where a street ends, everyone turns around as before.
  const end = streets({ axes: [[[[0, 0], [100, 0]], 6, 6, undefined, undefined, 0, 0]], signals: [], stops: [] });
  const m = traffic(end, dice(1)).add("car", 0, car, end.lanes[0], 50);
  assert.ok(Math.abs(m.next.turn) > 2.6);
});

test("whoever has the right to go but stands behind another one lets that one go first", () => {
  // The shape of a corner where a one-way street has no kerb on one side of the crossing, so that its lane ends in the middle of it.
  const open = [
    [[[129.1, 80.3], [0, 0]], 4.6, 4.7, 6.5, 151, 0, 1],
    [[[0, 0], [-152.7, -94.8]], 4.6, 4.5, 1, 173.5, 0, 1],
    [[[0, 0], [-22.5, 35.4]], 6.5, 6.8, 5, 40.5, 0, 0],
  ];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { longest } = atCorner(open, [], seed);
    assert.ok(longest < 30, `someone waited ${longest.toFixed()} s`);
  }
});

/** Two streets that cross at the origin, the first with a cycle track for both ways along its right side. */
const crossroads = (signals, tracks) => {
  const row = (points, main) => [points, 5, 5, undefined, undefined, main, 0, undefined, main ? tracks : undefined];
  return streets({ signals, stops: [], axes: [row([[-120, 0], [0, 0]], 1), row([[0, 0], [120, 0]], 1), row([[0, -120], [0, 0]], 0), row([[0, 0], [0, 120]], 0)] });
};
const wayFrom = ({ lanes }, axis, least, most) => {
  const from = lanes.find((l) => l.axis === axis && Math.hypot(...pointAt(l.drive, l.drive.long)) < 20);
  return from.turns.find(({ turn }) => turn > least && turn < most);
};

test("a bicycle that turns off a track on the far side of the road does not ride into the cars it crosses", () => {
  const plan = crossroads([], [3.2, 0]);
  const rides = wayFrom(plan, 1, -2, -1);
  let met = 0;
  for (const drives of [wayFrom(plan, 0, -0.3, 0.3), wayFrom(plan, 1, -0.3, 0.3)])
    for (let back = 6; back < 50; back += 2) {
      const all = traffic(plan, dice(3));
      const rider = all.add("bicycle", 0, bicycle, rides.from, rides.from.ride.long - 8),
        driver = all.add("car", 1, car, drives.from, drives.from.drive.long - back);
      [rider.next, driver.next] = [rides, drives];
      for (let t = 0; t < 15; t += 1 / 30) {
        all.advance(1 / 30, []);
        if (rider.rounds.some((p) => driver.rounds.some((q) => p.radius + q.radius - Math.hypot(p.x - q.x, p.z - q.z) > 0.1))) met++;
      }
    }
  assert.equal(met, 0);
});

test("whoever waits to turn at a green light gets a turn among the cars that turn one after the other", () => {
  const plan = crossroads([[6, 6, 0, 1, 1], [-6, 6, Math.PI / 2, 0, 0]]);
  const left = wayFrom(plan, 0, 1, 2),
    right = wayFrom(plan, 1, -2, -1);
  assert.ok(left.into === right.into && left.crossed.has(right));
  // A car that turns left into the street they turn into, and a bicycle that turns beside them.
  for (const [kind, size, mine] of [["car", car, left], ["bicycle", bicycle, right]]) {
    const all = traffic(plan, dice(5));
    let count = 0,
      longest = 0;
    for (let t = 0; t < 600; t += 1 / 30) {
      if ([...all.movers].every((m) => m.kind !== kind || m.leg.lane !== mine.from || (kind === "car" && m.s > 34))) all.add(kind, count++, size, mine.from, 25).next = mine;
      if ([...all.movers].every((m) => m.kind !== "car" || m.leg.lane !== right.from || m.s > 34)) all.add("car", count++, car, right.from, 25).next = right;
      all.advance(1 / 30, []);
      for (const m of [...all.movers]) {
        if (m.kind === kind && m.leg.lane === mine.from && m.halted) longest = Math.max(longest, m.stuck);
        if (m.leg.lane === mine.into && m.s > 25) all.leave(m);
      }
    }
    if (process.env.SHOW) console.log(count, "came, waited", longest);
    assert.ok(count > 60, `${count} came`);
    assert.ok(longest < 50, `a ${kind} waited ${longest} s`);
  }
});

test("whoever turns out of a street with two lanes the same way does so from the lane on that side", () => {
  // A boulevard's one-way half with two lanes comes up to a crossing and goes on behind it.
  const plan = (more) => streets({ axes: [[[[0, 100], [0, 0]], 5.6, 15, undefined, undefined, 1, 1], [[[-100, 0], [0, 0]], 5, 5, undefined, undefined, 0, 0], ...more], signals: [], stops: [] });
  const right = [[[0, 0], [100, 0]], 5, 5, undefined, undefined, 0, 0],
    on = [[[0, 0], [0, -100]], 5.6, 15, undefined, undefined, 1, 1];
  const coming = ({ lanes }) => lanes.filter(({ drive }) => pointAt(drive, 0)[1] > 50).sort((a, b) => pointAt(a.drive, 0)[0] - pointAt(b.drive, 0)[0]);
  const ways = (lane) => [...new Set(lane.turns.map(({ turn }) => Math.round(turn / (Math.PI / 2))))].sort();
  const [l, r] = coming(plan([right, on]));
  assert.deepEqual([ways(l), ways(r)], [[0, 1], [-1, 0]]);
  assert.ok(!l.turns.some((t) => r.turns.some((o) => t.crossed.has(o) && Math.abs(t.turn) > 0.4)), "nobody turns across the lane beside");
  // Where the street ends at the crossing, each lane keeps its side, and where only one way is left both take it.
  assert.deepEqual(coming(plan([right])).map(ways), [[1], [-1]]);
  assert.deepEqual(coming(plan([[[[0, 0], [100, 0]], 5, 5, undefined, undefined, 0, 0]].slice(1))).map(ways), [[1], [1]]);
});

test("a street goes on behind the median of a boulevard, and both halves are one crossing", () => {
  // Two one-way halves 11 m apart. The street across has an axis up to each of them and none in between.
  const row = (points, main, oneway) => [points, 5, 5, undefined, undefined, main, oneway];
  const plan = (beyond, oneway = 0, islands = [], closed = []) =>
    streets({ signals: [], stops: [], islands, closed, axes: [
      row([[0, 100], [0, 0]], 0, oneway), row([[beyond, -11], [beyond, -100]], 0, oneway),
      row([[-100, 0], [0, 0]], 1, 1), row([[0, 0], [100, 0]], 1, 1),
      row([[100, -11], [0, -11]], 1, 1), row([[0, -11], [-100, -11]], 1, 1),
    ] });
  // The streets end at the rim, where everyone turns back.
  const ways = ({ turnings }) => [...new Set(turnings.filter((t) => t.from.axis !== t.into.axis).map((t) => `${t.from.axis}>${t.into.axis}`))].sort();
  const own = ["0>3", "2>0", "2>3", "1>5", "4>1", "4>5"];
  const all = plan(0);
  assert.deepEqual(ways(all), [...own, "0>1", "1>0", "0>5", "1>3", "2>1", "4>0"].sort());
  const over = all.turnings.find((t) => t.from.axis === 0 && t.into.axis === 1),
    far = all.turnings.find((t) => t.from.axis === 4 && t.into.axis === 5);
  assert.ok(Math.abs(over.turn) < 0.1);
  assert.ok(over.crossed.has(far) && far.crossed.has(over), "it gives way to the traffic of the far half");
  // Along a one-way street nobody comes back over the median.
  assert.deepEqual(ways(plan(0, 1)).filter((w) => /1>0|1>3|4>0/.test(w)), []);
  assert.ok(ways(plan(0, 1)).includes("0>1"));
  // Nobody drives over a raised median.
  assert.deepEqual(ways(plan(0, 0, [[[[-50, -5], [50, -5], [50, -6], [-50, -6]]]])), own.sort());
  // Nor where the city has no way over, even if nothing stands there.
  assert.deepEqual(ways(plan(0, 0, [], [[1, -5]])), own.sort());
  assert.deepEqual(ways(plan(0, 0, [], [[30, -5]])), ways(all), "another median stays open");
  // A street further along is another one.
  assert.ok(!ways(plan(14)).includes("0>1"));
});

test("nobody drives on where the city has no way over the median", () => {
  const over = ({ nodes, turnings }, [x, z]) =>
    turnings.filter((t) => {
      const [a, b] = [nodes[t.from.to], nodes[t.into.from]];
      return a !== b && Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) < 4;
    }).length;
  const open = streets({ ...life, closed: [] }),
    here = life.closed.filter((at) => over(open, at));
  assert.equal(here.length, { villeray: 1, "le-plateau-mont-royal-2": 2 }[area.slug] ?? 0, "places on the list that a street would lead over");
  for (const at of here) assert.equal(over(town, at), 0, `over the median at ${at}`);
});

test("few turn into a short street that ends there, so that it does not fill up and hold the crossing", () => {
  // A street of 70 m behind the lights ends at the gate of a factory, and the others go on.
  const { lanes } = streets({ axes: [[[[0, 300], [0, 0]], 5, 5, undefined, undefined, 0, 0], [[[0, 0], [0, -70]], 5, 5, undefined, undefined, 0, 0], [[[0, 0], [500, 0]], 5, 5, undefined, undefined, 0, 0]], signals: [], stops: [] });
  const from = lanes.find(({ drive }) => pointAt(drive, 0)[1] > 250);
  const [blind, on] = [-1, 1].map((k) => from.turns.find(({ into }) => (k < 0 ? pointAt(into.drive, 20)[1] < -10 : pointAt(into.drive, 20)[0] > 10)));
  for (const size of [car, bicycle, [5, 1.2]]) assert.ok(liking(blind, size) < liking(on, size), `${liking(blind, size)} and ${liking(on, size)}`);
  assert.ok(liking(blind, car) > 0, "some live there");
});

test("no lane begins or ends on the roadway of the street that it meets", () => {
  // The two halves of a boulevard leave a wide street from one place. The kerbs of one half say nothing there, so its record begins 1 m out.
  const axes = [
    [[[-200, 0], [0, 0]], 9.5, 9, undefined, 190, 1, 0], [[[0, 0], [200, 0]], 9.5, 9, 10, undefined, 1, 0],
    [[[0, 0], [-7, 12], [-7, 200]], 6, 15, 1, 190, 1, 1], [[[7, 200], [7, 12], [0, 0]], 6, 15, 1, 187, 1, 1],
    [[[7, 200], [100, 200]], 5.5, 5.5, 7, 90, 0, 0],
  ];
  const { lanes, nodes, parts } = streets({ axes, signals: [], stops: [] });
  const middle = nodes.findIndex(([x, z]) => Math.hypot(x, z) < 1);
  for (const { from, to, drive } of lanes) {
    if (from === middle) assert.ok(Math.max(...pointAt(drive, 0).map(Math.abs)) > 8, `begins at ${pointAt(drive, 0)}`);
    if (to === middle) assert.ok(Math.max(...pointAt(drive, drive.long).map(Math.abs)) > 8, `ends at ${pointAt(drive, drive.long)}`);
  }
  // A side street reaches up to the half that it meets, whose other kerb lies beyond the median.
  assert.equal(parts[4][0], 7);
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

test("a car that was stopped shortly before a crossing goes on into it", () => {
  const plan = streets({ axes: [[[[0, 0], [100, 0]], 5, 5, undefined, undefined, 0, 0], [[[100, 0], [200, 0]], 5, 5, undefined, undefined, 0, 0], [[[100, 0], [100, 90]], 5, 5, undefined, undefined, 0, 0]], signals: [], stops: [] });
  const lane = plan.lanes.find(({ drive, to }) => pointAt(drive, 0)[0] < 5 && plan.arms[to].length === 3);
  for (const before of [2.5, 4, 7, 10]) {
    const all = traffic(plan, dice(2)),
      m = all.add("car", 0, car, lane, lane.drive.long - before, 0),
      [x, z] = [m.x, m.z];
    all.leave(m);
    assert.ok(all.rejoin(m, x, z, m.heading), `${before} m before the line`);
    assert.ok(Math.hypot(m.x - x, m.z - z) < 0.6, `jumps ${Math.hypot(m.x - x, m.z - z)} m`);
    for (let t = 0; t < 25; t += 1 / 30) all.advance(1 / 30, []);
    assert.ok(Math.hypot(m.x - x, m.z - z) > 15, "drives on");
  }
});

test("a sidewalk leads around a thin post, wherever along it that stands", () => {
  const axes = [[[[0, 0], [60, 0]], 4, 4, 0, 60, 0, 0]],
    plan = { axes, crosswalks: [] },
    paved = (x, z) => Math.abs(z) > 4 && Math.abs(z) < 8;
  for (let at = 20; at < 24; at += 0.25) {
    const off = (x, z) => Math.hypot(x - at, z - 5.1) - 0.05;
    const ways = footways(plan, streets({ axes, signals: [], stops: [] }), paved, (x, z) => off(x, z) > 0.35).near(30, 0, 100);
    for (const { path: line } of ways) for (let s = 0; s < line.long; s += 0.1) assert.ok(off(...pointAt(line, s)) > 0.2, `through the post at ${at}`);
  }
});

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

test("the ways on from a corner are worked out a sidewalk at a time", () => {
  let asked = 0;
  const own = footways(life, town, (x, z) => (asked++, paved(x, z)), (x, z) => !post(x, z, 0.35), undefined, roadway);
  // Beside lights, where more sidewalks meet than among the homes of a quiet area.
  const ids = feet.near(...corner, 95).flatMap(({ ends }) => ends).filter((id) => id >= 0);
  let most = 0,
    whole = 0;
  for (const id of ids) {
    const work = own.opened(id);
    for (let step = {}; !step.done; ) {
      const before = asked;
      step = work.next();
      most = Math.max(most, asked - before);
      whole += asked - before;
    }
    assert.deepEqual(own.from(id), feet.from(id));
  }
  assert.ok(most * 5 < whole, `${most} of ${whole} places at once`);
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

test("glasses rest on the nose, before the eyes, on every face", () => {
  for (const { name, levels, crown, face } of shapes) {
    // This one works under a mask.
    if (name === "Male_Adult_18") continue;
    const nose = [0, 0];
    for (let i = 0, { rows } = levels[0]; i < rows.length; i += 12) {
      const [x, y, z] = [0, 1, 2].map((k) => rows[i + k] / 8000);
      if (rows[i + 10] === 2 && Math.abs(z - crown[2]) < 0.012 && y < crown[1] - 0.09 && y > crown[1] - 0.2 && x > nose[0]) nose.splice(0, 2, x, y);
    }
    const [ahead, high] = face;
    assert.ok(high - nose[1] > 0.022 && high - nose[1] < 0.042, `${name} has glasses ${high - nose[1]} m above the tip of the nose`);
    assert.ok(nose[0] - ahead > 0.003 && nose[0] - ahead < 0.045, `${name} has a bridge ${nose[0] - ahead} m behind the tip of the nose`);
  }
});

test("no child wears a headscarf", () => {
  const children = outdoors(shapes, ["child"]).map((n) => shapes[n].name);
  assert.deepEqual(children.sort(), ["Female_Child_01", "Male_Child_01", "Male_Child_02"]);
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
    for (const clip of [who.walk, who.idle, ...who.habits]) assert.ok(moves.clips[clip], clip);
    if (age !== "child") {
      const { travel, seconds } = moves.clips[who.walk];
      const steps = who.pace / (travel[0] / seconds);
      assert.ok(steps > 0.78 && steps < 1.25, `${who.walk} goes ${steps} times as fast as it was recorded`);
    }
    for (const clip of [tipsy(who).walk, tipsy(who).idle]) assert.ok(moves.clips[clip], clip);
  }
  assert.ok(new Set(winter.map(({ dress }) => dress.coat?.join())).size > 12);
  assert.ok(new Set(summer.map(({ walk }) => walk)).size > 18, "they all walk alike");
  const jogs = summer.filter(({ jogs }) => jogs).length;
  assert.ok(jogs > 2 && jogs < 40, `${jogs} of 400 jog`);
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
    // Along an edge its lights may be in the neighbour's file, and `border.test.mjs` looks for them.
    if (ours(post)) assert.ok([...town.turns.values()].some(({ signals }) => signals.includes(post)));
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
    let farthest = 0;
    for (let t = 0; t < 3; t += 1 / 30) {
      people.advance(1 / 30, (clock += 1 / 30), [], []);
      assert.ok(w.way !== way || !w.stand, "stands");
      // Where the island leads nowhere else, whoever came to its end walks back along the same way.
      farthest = Math.max(farthest, w.way === way ? w.s : Infinity);
    }
    assert.ok(!w.stand && farthest > 2, "walks on");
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

test("buses begin where they have a stop, and what is large keeps to the main streets", () => {
  const bus = [5.6, 1.2],
    truck = [3.6, 1.15],
    served = atOnce(busLanes(town.lanes, life.buses));
  assert.ok(served.size > 20 && served.size < 200, `${served.size} lanes with a stop`);
  const main = [...served.keys()].filter((l) => l.main).length;
  // Where whole lines run along side streets, as in Parc-Extension, still a fifth more along main ones than chance would have it.
  const usual = Math.min(0.6, (1.2 * town.lanes.filter((l) => l.main).length) / town.lanes.length);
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

test("everyone in the traffic drives their own car, and stays the same", () => {
  const all = drivers(moves, shapes);
  const cars = Array.from({ length: 40 }, (_, car) => ({ car, row: Float32Array.of(car * 5, 1, 7, 0.4, 0, 0, 0.05, 0), hips: [0.1, 0.55, -0.4] }));
  const now = all.advance(cars, 1 / 60).map((p) => ({ ...p }));
  assert.equal(now.length, 40);
  now.forEach((p, k) => {
    assert.deepEqual([p.x, p.y, p.z], [k * 5, 1, 7]);
    const { name } = shapes[p.shape];
    assert.ok(cast[name].age !== "child" && !cast[name].robe, name);
    const at = p.own.places(p.pose);
    assert.ok(at[moves.bone("L Foot") * 3 + 1] > 0.33, `${name}: the feet are over the floor`);
    assert.ok(at[moves.bone("Head") * 3 + 1] < 1.3, `${name}: the head is under the roof`);
  });
  assert.ok(new Set(now.map(({ shape }) => shape)).size > 15, "all kinds of people drive");
  assert.deepEqual(all.advance(cars.slice(3, 9), 1 / 60).map(({ shape }) => shape), now.slice(3, 9).map(({ shape }) => shape));
  assert.deepEqual(all.advance([], 1 / 60), []);
});

const lines = busLines(JSON.parse(gunzipSync(readFileSync("public/map/buses.bin"))), [area.origin[0] - 295300, 5045000 - area.origin[1]]);
const along = atOnce(linesAlong(town.lanes, lines));

test("the lines of the STM run along the lanes where their stops are", () => {
  const halts = atOnce(busLanes(town.lanes, life.buses));
  const served = [...halts.keys()].filter((lane) => along.has(lane)).length;
  assert.ok(served > halts.size * 0.85, `${served} of ${halts.size} lanes with a stop`);
  // A line takes a quiet street only where it has stops there.
  const quiet = town.lanes.filter((lane) => !lane.main);
  const unserved = quiet.filter((lane) => {
    const [x, z] = pointAt(lane.drive, lane.drive.long / 2);
    return along.has(lane) && !life.buses.some(([u, v]) => Math.hypot(u - x, v - z) < 150);
  });
  assert.ok(unserved.length <= quiet.length * 0.01, `${unserved.length} of ${quiet.length} quiet streets have a line and no stop`);
  if (pilot) assert.ok([...along.values()].flat().some(({ line }) => line.number === "193" && line.name === "Jarry"));
});

test("a bus follows its line through the streets, stops where people wait, and never turns off", () => {
  const halts = atOnce(busLanes(town.lanes, life.buses));
  let ways = 0,
    metres = 0,
    off = 0,
    early = 0;
  const calls = [];
  for (const line of new Set([...along.values()].flat().map(({ line }) => line))) {
    const [lane, served] = [...along]
      .flatMap(([lane, all]) => all.filter((o) => o.line === line).map((o) => [lane, o]))
      .sort((a, b) => a[1].s - b[1].s)[0];
    if (lane.drive.long < 20) continue;
    const all = traffic(Object.assign({}, town, { lines: along, halts }), dice(ways + 5));
    const bus = all.add("car", 1, [6.1, 1.3], lane, 7, undefined, served);
    ways++;
    let stood = 0;
    for (let t = 0; t < 240 && bus.line; t += 1 / 20) {
      if (all.advance(1 / 20, []).length) break;
      const { off: aside } = nearestOn(line.way, bus.x, bus.z);
      metres += bus.pace / 20;
      if (aside > 28) off += bus.pace / 20;
      if (bus.boarding) stood += 1 / 20;
    }
    if (nearestOn(line.way, bus.x, bus.z).s - served.s > 700) calls.push(stood);
    // At the edge of the map a line may go on along streets that are not there.
    const node = bus.leg.lane?.to ?? bus.leg.turning?.node;
    const last = Math.max(...[...along.values()].flat().filter((o) => o.line === line).map((o) => o.s));
    if (!bus.line && town.arms[node].length > 2 && nearestOn(line.way, bus.x, bus.z).s < last - 250) early++;
  }
  assert.ok(ways > 10, `${ways} ways`);
  assert.ok(off < metres * 0.02, `${off} of ${metres} m off the line`);
  assert.ok(early < ways * 0.2, `${early} of ${ways} lost their line`);
  assert.ok(calls.length > 4 && calls.filter((s) => s > 5).length > calls.length * 0.8, `${calls.length}: ${calls.map(Math.round)}`);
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
