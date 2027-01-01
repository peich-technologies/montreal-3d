// The streets of an area as the tests of `bustle` play them: its lanes and sidewalks, dice that always fall alike, and a visit around some place.
import { area, files, frame, pilot } from "./here.mjs";
import { edgesOf } from "./border.mjs";
import { body as carBody } from "./app/villeray/driving/car.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as T from "three";
import { signalLamps } from "./app/villeray/bustle/lamps.ts";
import { colourOf, figureOf, walkingOnly } from "./app/villeray/bustle/lights.ts";
import { nearestOn, pointAt, path } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { traffic } from "./app/villeray/bustle/traffic.ts";
import { closedMedians } from "./app/villeray/closedMedians.ts";
import { ringBounds } from "./app/villeray/geo.ts";

export const life = JSON.parse(
  gunzipSync(readFileSync(new URL("district/streetlife.bin", files))),
);
life.closed = closedMedians(frame);
export const town = streets(life);
/** The same luck in every run. */
export const dice = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
/** A block of homes, and a busy corner. Elsewhere that is where a visit begins, and the lights nearest to it. */
export const block = pilot ? [264, -267] : area.start,
  far = (n) => Math.hypot(town.nodes[n][0] - block[0], town.nodes[n][1] - block[1]),
  corner = pilot ? [165, 554] : town.nodes[[...town.turns.keys()].reduce((a, b) => (far(b) < far(a) ? b : a))];
/** How many streets there are, beside the first area. The counts below were taken there. */
export const share = life.axes.length / 679;
/** Metres of streets. */
export const roads = life.axes.reduce((sum, [points]) => sum + points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), 0);
/** Metres from a place to a straight piece of a line. */
export const gap = ([x, z], [a, b], [c, d]) => {
  const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
  return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z);
};
export const car = [2.3, 0.9],
  bicycle = [0.9, 0.3];

/** A few hundred metres of traffic, watched for some minutes. */
export function watch(seconds, seed, each = () => {}) {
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

/** Whether the crossroads of these places is in this area's own files. Along the edge half of it is in the neighbour's, and `border.test.mjs` looks there. */
const edge = edgesOf(area.slug);
export const ours = (...places) => places.every(([x, z]) => edge.every(([u, v]) => Math.hypot(u - x, v - z) > 40));

export const plan = JSON.parse(gunzipSync(readFileSync(new URL("district/district.bin", files))));
export const { covers, drivenTown } = await import("./app/villeray/driving/town.ts");
export const { footways, onWay } = await import("./app/villeray/bustle/footways.ts");
export const { seenAs, walkers } = await import("./app/villeray/bustle/walkers.ts");
const { sidewalkThings, trunks } = await import("./app/villeray/driving/posts.ts");
export const onWalk = covers(plan.walk);
const posts = [...trunks(plan.trees), ...sidewalkThings(life).posts];
const cells = new Map();
for (const p of posts) {
  const k = `${Math.floor(p[0] / 8)},${Math.floor(p[1] / 8)}`;
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(p);
}
export const post = (x, z, room) =>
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
export const { paved, under } = city();
export const roadway = (x, z) => under(x, z) === "road";
export const feet = footways(life, town, paved, (x, z) => !post(x, z, 0.35), undefined, roadway);
/** Medians, traffic islands and what else the roadway closes around. */
export const onIsland = covers([
  ...life.islands.map(([kerb]) => [kerb]),
  ...life.unwalked.map((n) => plan.walk[n]),
]);

/** Cars and people around a place for some minutes: the block of homes, unless another one is named. */
export function stroll(seconds, seed, each, place = block) {
  const luck = dice(seed);
  const cars = traffic(town, luck);
  const people = walkers(feet, luck);
  const near = town.lanes.filter((l) => {
    const [x, z] = pointAt(l.drive, l.drive.long / 2);
    return Math.hypot(x - place[0], z - place[1]) < 220 && l.drive.long > 20;
  });
  for (let i = 0; i < 40; i++) {
    const lane = near[Math.floor(luck() * near.length)],
      s = 3 + luck() * (lane.drive.long - 9),
      [x, z] = pointAt(lane.drive, s);
    if ([...cars.movers].every((m) => Math.hypot(m.x - x, m.z - z) > 11))
      cars.add("car", i, car, lane, s);
  }
  const walks = feet.near(...place, 110);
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

const { bustle } = await import("./app/villeray/bustle/bustle.ts");
export const { ride } = await import("./app/villeray/driving/ride.ts");
export const { pileup } = await import("./app/villeray/driving/pile.ts");

export const { castFrom } = await import("./app/villeray/bustle/folk.ts");
export const { kennel } = await import("./app/villeray/bustle/dogs.ts");
export const { benches, stoops } = await import("./app/villeray/bustle/seats.ts");
export const { bearing } = await import("./app/villeray/bustle/bearing.ts");
const { movesFrom } = await import("./app/villeray/bustle/moves.ts");
export const { cast, outdoors, persona } = await import("./app/villeray/bustle/persona.ts");
export const { floors } = await import("./app/villeray/onfoot/floors.ts");
export const unzipped = (name) => {
  const packed = gunzipSync(readFileSync("public/people/" + name));
  return packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length);
};
export const shapes = castFrom(unzipped("cast.bin"));
export const moves = movesFrom(unzipped("moves.bin"));

export function lively(seed) {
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
export const unseen = () => false;
export const { dents } = await import("./app/villeray/driving/dents.ts");
/** Someone at the wheel who runs into a car of the traffic from behind, this much faster than it goes. */
export function ram(seed, faster) {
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
/** Looks at everyone on the carriageway at crossings with signals, from the moment they step onto it, `dt` seconds after the last look. */
function redWalkers(all, x, z, tally, dt) {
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
  return (t, figures) => {
    for (const f of figures) {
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
  };
}
/** Looks for people on foot inside a car. */
function insideCars(all, x, z, tally) {
  return (t, figures) => {
    const cars = [...all.movers].filter((m) => m.kind === "car");
    for (const f of figures) {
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
  };
}
let evening;
/** Some minutes at a few crossings with lights, played once for the two tests that watch them. */
export function atLights() {
  if (evening) return evening;
  const red = { starts: 0, late: 0, on: 0, against: 0, facing: 0, still: 0 },
    inside = { on: 0, inside: 0, who: new Set() };
  for (const [i, [x, z]] of litPlaces.entries()) {
    // Eight places, as one group that is held up in the middle of a street counts for much at fewer. More where some of them have hardly anyone.
    if (i >= Number(process.env.PLACES ?? 8) && (red.starts > 40 || i >= 12)) break;
    const before = { ...red },
      dt = 1 / 15;
    const { all } = lively(31);
    all.start(x, z);
    const watchers = [redWalkers(all, x, z, red, dt), insideCars(all, x, z, inside)];
    for (let t = 0; t < Number(process.env.SECONDS ?? 150); t += dt) {
      all.advance(dt, x, z, undefined, unseen);
      const figures = all.figures();
      for (const watch of watchers) watch(t, figures);
    }
    if (process.env.SHOW) console.log(x, z, Object.fromEntries(Object.entries(red).map(([k, v]) => [k, +(v - before[k]).toFixed(1)])));
  }
  return (evening = { red, inside });
}
/** Signalled crossings all over the district, far enough apart to have their own people. */
export const litPlaces = [...town.turns.keys()]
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
export const crossings = () =>
  [...new Set(life.axes.flatMap((_, axis) => [0, 1, 2, 3].flatMap((k) => feet.from(axis * 4 + k).filter(({ way, then }) => way.across && !then).map(({ way }) => way))))].filter(({ path }) => ours(path.points[0], path.points.at(-1)));

/** The walking signals as they are drawn around a place: where, which way they face, and their colour. */
export function drawnFigures(x, z, clock) {
  const lamps = signalLamps(() => 0, 60);
  lamps.lay(town.turns.values());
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

/** Where a car touches the ground around a place, as those who walk see it. */
export const carRound = (x, z, heading) => [-1.38, -0.46, 0.46, 1.38].map((t) => ({ x: x + Math.cos(heading) * t, z: z - Math.sin(heading) * t, radius: 0.92, vx: 0, vz: 0, of: "car" + x + z }));

/** A car driven at people on purpose, and what becomes of them. */
/** These are staged at one corner whose people are known, and tell how people behave and nothing of the map. */
export const staged = { skip: !pilot };
export function mown(seed, pace, seconds, pick) {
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
