import { axisPoint, lanesOf, lengthOf } from "../axes.ts";
import { atOnce, type Chore } from "../chores.ts";
import { covers } from "../driving/town.ts";
import type { Point } from "../geo.ts";
import type { Surface } from "../roadworks.ts";
import { groupFor, turnsAt, type Signal, type Turn } from "./lights.ts";
import { bend, headingAt, path, pointAt, turnBetween, type Path } from "./path.ts";

/** Who gives way at the end of a lane. */
export type Rule =
  | { kind: "light"; turn: Turn; group: number }
  | { kind: "stop" }
  /** Those with nothing but a crossing street ahead look out for the ones who may go on. */
  | { kind: "yield" }
  | { kind: "free" };

export type Lane = {
  id: number;
  axis: number;
  offset: number;
  from: number;
  to: number;
  main: boolean;
  /** Where cars and where bicycles go. */
  drive: Path;
  ride: Path;
  rule: Rule;
  turns: Turning[];
  /** Whether it is the one beside the kerb. */
  outer: boolean;
  /** The ways from here that only a bus takes, to keep to its line: into the lane beside the kerb, or across the lane beside its own. */
  forBuses: Turning[];
};
/** The way across a crossing from one lane into another. */
export type Turning = {
  id: number;
  node: number;
  from: Lane;
  into: Lane;
  /** Radians to the left. */
  turn: number;
  drive: Path;
  ride: Path;
  /** The ways that cross or join this one. */
  crossed: Set<Turning>;
  /** Further ones, where a car on this way meets a bicycle on the other, and where a bicycle on this one meets a car. */
  mixed: { car: Set<Turning>; bicycle: Set<Turning> };
};
export type StreetPlan = {
  axes: Surface["axes"];
  signals: readonly Signal[];
  stops: readonly (readonly number[])[];
  /** Painted crosswalks from pavement to pavement, with halts on the islands between. */
  crosswalks: Point[][];
  /** Kerbed islands in the roadway, each with its outline first. */
  islands?: Point[][][];
  /** Medians that no street leads over, each by a place in its middle. */
  closed?: readonly Point[];
  /** For each axis, in a few words, what may stand beside it. As long as those stay, so do its lines. */
  beside?: readonly string[];
};
export type Arm = {
  axis: number;
  /** 0 at the first point of the axis and 1 at the last. */
  end: 0 | 1;
  /** The way out of the crossing. */
  heading: number;
};

/** What street works do to those on their way. */
export type Works = {
  /** Whether they take a place, or come within so many metres of it. */
  takes(x: number, z: number, room: number): boolean;
  /** Whether a block has any, so that lanes may have to move far aside. */
  at(axis: number): boolean;
  /** Whether nobody can drive along a block that way. */
  shut(axis: number, way: 1 | -1): boolean;
  /** Whether nobody can walk along one side of a block. */
  barred(axis: number, side: 1 | -1): boolean;
};

/** Where the paths of a street end before its crossings, from the first and the last point. */
export function clearPart(
  [points, right, left, a, b]: Surface["axes"][number],
  room: [number, number],
): [number, number] {
  const long = lengthOf(points);
  let from = a ?? room[0],
    to = b ?? long - room[1];
  if (to - from < 1) {
    const middle = Math.max(0.5, Math.min(long - 0.5, (from + to) / 2));
    from = Math.max(0, middle - 0.5);
    to = Math.min(long, middle + 0.5);
  }
  return [from, to];
}

/** The part of a line between two stations, a distance to its right. */
export function slice(
  points: Point[],
  from: number,
  to: number,
  off: (s: number) => number,
) {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / 4));
  return path(
    Array.from({ length: n + 1 }, (_, k) => {
      const s = from + ((to - from) * k) / n;
      return axisPoint(points, s, off(s));
    }),
  );
}

/**
 * How far to move aside at each of a row of places to stay clear of what stands there, without a
 * sudden turn.
 */
export function around(
  places: number,
  /** Whether a place is taken when moved aside by so many metres. */
  taken: (place: number, aside: number) => boolean,
  aside: number[],
) {
  let costs = aside.map((v) => v * v);
  const came: number[][] = [];
  for (let i = 0; i < places; i++) {
    const own = aside.map((v) => 0.3 * v * v + (taken(i, v) ? 40 : 0));
    const back = aside.map((v) => {
      let best = 0,
        least = Infinity;
      aside.forEach((u, k) => {
        const cost = costs[k] + 14 * (u - v) ** 2;
        if (cost < least) {
          least = cost;
          best = k;
        }
      });
      return [best, least];
    });
    came.push(back.map(([best]) => best));
    costs = aside.map((v, k) => (i ? back[k][1] : v * v) + own[k]);
  }
  let k = costs.indexOf(Math.min(...costs));
  const found = new Array<number>(places);
  for (let i = places - 1; i >= 0; i--) {
    found[i] = aside[k];
    k = came[i][k];
  }
  return found;
}

/** Metres to the right of the axis at which bicycles go that way. */
function cycling(
  [, right, left, , , main, oneway, , tracks]: Surface["axes"][number],
  way: 1 | -1,
  /** The outermost lane, where they share the road. */
  lane: number,
) {
  const [a, b] = tracks ?? [0, 0];
  const own = way > 0 ? a : b,
    kerb = way > 0 ? right : left;
  if (own >= 3) return way * (kerb - own * 0.28);
  if (own > 1.2) return way * (kerb - own / 2);
  const other = way > 0 ? b : a;
  // A track for both ways lies along one side.
  if (other >= 3) return -way * ((way > 0 ? left : right) - other * 0.72);
  // Wide streets leave a car room to pass them.
  return lane + way * (main ? 1.5 : oneway ? 0.75 : 0.9);
}

/** Whether two paths come closer than cars can pass each other, or as near as a car and a bicycle can. */
function cross(a: Path, b: Path, room = 2.3) {
  const each = (p: Path) =>
    Array.from({ length: Math.ceil(p.long / 1.2) + 1 }, (_, k) =>
      pointAt(p, Math.min(p.long, k * 1.2)),
    );
  const others = each(b);
  return each(a).some(([x, z]) =>
    others.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < room ** 2),
  );
}

/** Metres between the middles of a car and a bicycle that only just pass each other. */
const besideCar = 1.6;
/** Whether one path leads from one side of the other to its other side. */
const cuts = (a: Path, b: Path) =>
  a.points.slice(1).some((q, i) =>
    b.points.slice(1).some((v, k) => {
      const [p, u] = [a.points[i], b.points[k]];
      const left = (o: Point, to: Point, at: Point) => (to[0] - o[0]) * (at[1] - o[1]) - (to[1] - o[1]) * (at[0] - o[0]) > 0;
      return left(p, q, u) !== left(p, q, v) && left(u, v, p) !== left(u, v, q);
    }),
  );

const dodges = [0, -0.25, 0.25, -0.5, 0.5, -0.8, 0.8, -1.1, 1.1, -1.5, 1.5, -2, 2],
  farther = [...dodges, -2.5, 2.5, -3, 3, -3.6, 3.6, -4.3, 4.3, -5, 5, -5.7, 5.7, -6.4, 6.4, -7.1, 7.1, -7.8, 7.8];
/** Lines that keep clear of what stands beside a street, for the next time its lanes are laid. */
export function keptLines() {
  const kept = new WeakMap<object, { beside: string; lines: Map<string, Path> }>();
  return (points: Point[], beside: string, line: string, make: () => Path) => {
    let had = kept.get(points);
    if (had?.beside !== beside) kept.set(points, (had = { beside, lines: new Map() }));
    let found = had.lines.get(line);
    if (!found) had.lines.set(line, (found = make()));
    return found;
  };
}
/** Metres between the two halves of a boulevard, from middle to middle, over which a street goes on behind the median. */
const median = 24;
/** How far two headings may differ along one street. */
const inLine = 0.45;
/** Every traffic lane of the district and how they hang together, worked out a street at a time. */
export function* laidStreets(
  { axes, signals, stops, beside, islands = [], closed = [] }: Omit<StreetPlan, "crosswalks">,
  /** Whether something parked stands within so many metres of a place. */
  parked: (x: number, z: number, room: number) => boolean = () => false,
  works?: Works,
  kept?: ReturnType<typeof keptLines>,
): Chore<Streets> {
  /** A line beside an axis that keeps clear of what is parked there. */
  const clear = (
    points: Point[],
    from: number,
    to: number,
    off: number,
    room: number,
    asides: number[],
  ) => {
    const straight = slice(points, from, to, () => off);
    const n = Math.max(1, Math.ceil(straight.long / 2.5));
    const spot = (i: number, aside: number) =>
      axisPoint(points, from + ((to - from) * i) / n, off + aside);
    const taken = (i: number, aside: number) =>
      parked(...spot(i, aside), room);
    let free = true;
    for (let i = 0; i <= n && free; i++) free = !taken(i, 0);
    if (free) return straight;
    const aside = around(n + 1, taken, asides);
    return path(aside.map((v, i) => spot(i, v)));
  };
  const nodes: Point[] = [],
    arms: Arm[][] = [];
  const known = new Map<string, number>();
  const nodeAt = ([x, z]: Point) => {
    // Streets of two maps meet to a few centimetres, which may lie on both sides of a rounded number.
    for (const u of [x, x - 0.04, x + 0.04])
      for (const v of [z, z - 0.04, z + 0.04]) {
        const found = known.get(u.toFixed(1) + "," + v.toFixed(1));
        if (found !== undefined) return found;
      }
    known.set(x.toFixed(1) + "," + z.toFixed(1), nodes.length);
    arms.push([]);
    return nodes.push([x, z]) - 1;
  };
  const ends = axes.map(([points], axis): [number, number] => {
    const long = lengthOf(points);
    const out = (s: number, t: number) => {
      const [x, z] = axisPoint(points, s, 0),
        [u, v] = axisPoint(points, t, 0);
      return Math.atan2(z - v, u - x);
    };
    const reach = Math.min(12, long);
    const a = nodeAt(points[0]),
      b = nodeAt(points[points.length - 1]);
    arms[a].push({ axis, end: 0, heading: out(0, reach) });
    arms[b].push({ axis, end: 1, heading: out(long, long - reach) });
    return [a, b];
  });
  const turns = turnsAt(nodes, signals);
  /** How far the crossing streets reach along an arm. */
  const roomAt = (node: number, axis: number, end: 0 | 1) => {
    const me = arms[node].find((a) => a.axis === axis && a.end === end)!;
    if (arms[node].length < 3) return 0;
    let most = 0;
    for (const other of arms[node]) {
      const slant = Math.abs(Math.sin(other.heading - me.heading));
      if (other === me || slant < 0.35) continue;
      const [, right, left] = axes[other.axis];
      most = Math.max(most, Math.max(right, left) / slant);
    }
    return most ? most + 4.5 : 0;
  };
  /** How far the kerbs of the crossing streets lie along an arm, on its own side of each. */
  const kerbAt = (node: number, axis: number, end: 0 | 1) => {
    const me = arms[node].find((a) => a.axis === axis && a.end === end)!;
    if (arms[node].length < 3) return 0;
    return Math.max(
      0,
      ...arms[node].map((other) => {
        const slant = Math.sin(me.heading - other.heading);
        if (other === me || Math.abs(slant) < 0.35) return 0;
        const [, right, left] = axes[other.axis];
        // The arm goes off to the left of a way out when its heading is larger.
        return (slant > 0 === (other.end === 0) ? left : right) / Math.abs(slant);
      }),
    );
  };
  const parts = axes.map((row, i) => {
    const [points, right, left, a, b, ...more] = row,
      long = lengthOf(points),
      // Where no kerb told it, the record of a street begins in the middle of the crossing.
      clear = (known: number, end: 0 | 1) => {
        const kerb = Math.min(kerbAt(ends[i][end], i, end), long * 0.45);
        return known < kerb - 1 ? kerb : known;
      };
    return clearPart(
      [points, right, left, a == null ? a : clear(a, 0), b == null ? b : long - clear(long - b, 1), ...more],
      [roomAt(ends[i][0], i, 0), roomAt(ends[i][1], i, 1)],
    );
  });

  let lanes: Lane[] = [];
  /** The street and the way of each lane, and how far to the right it lies there. */
  const place = new Map<Lane, { street: string; right: number }>();
  const shut = new Set<Lane>();
  for (const [i, row] of axes.entries()) {
    yield;
    const [points, right, left, , , main, oneway, middles] = row;
    const [from, to] = parts[i];
    const rows = [...lanesOf(right, left, main, oneway, middles)].sort(
      (a, b) => a - b,
    );
    const lay = (off: number, way: 1 | -1, outer: boolean) => {
      const [s, t] = way > 0 ? [from, to] : [to, from];
      const [u, v] = way > 0 ? ends[i] : [ends[i][1], ends[i][0]];
      const beyond = outer ? cycling(row, way, off) : off + way * 0.9;
      const asides = works?.at(i) ? farther : dodges;
      const line = (at: number, room: number) => {
        const make = () => clear(points, s, t, at, room, asides);
        return kept && beside ? kept(points, beside[i], [s, t, at, room, asides.length].join(), make) : make();
      };
      const drive = line(off, 1.05);
      const lane: Lane = {
        id: lanes.length,
        axis: i,
        offset: off,
        from: u,
        to: v,
        main: main > 0,
        drive,
        ride: line(beyond, 0.45),
        rule: { kind: "free" },
        turns: [],
        outer,
        forBuses: [],
      };
      const [x, z] = pointAt(drive, drive.long),
        heading = headingAt(drive, drive.long - 1);
      const turn = turns.get(v);
      const halts = stops.some(
        ([p, q, facing]) =>
          Math.hypot(p - x, q - z) < 13 &&
          Math.cos(heading - facing) < -0.8 &&
          Math.hypot(p - nodes[v][0], q - nodes[v][1]) < 28,
      );
      if (turn)
        lane.rule = { kind: "light", turn, group: groupFor(turn, heading) };
      else if (halts) lane.rule = { kind: "stop" };
      lanes.push(lane);
      place.set(lane, { street: i + "," + way, right: way * off });
      if (row[9]?.includes(off) || works?.shut(i, way)) shut.add(lane);
    };
    const back = Math.floor(rows.length / 2);
    for (const [k, off] of rows.entries()) {
      yield;
      if (oneway) lay(oneway * off, 1, oneway > 0 ? k === rows.length - 1 : !k);
      else lay(off, k < back ? -1 : 1, k === 0 || k === rows.length - 1);
    }
  }

  const starting = nodes.map(() => [] as Lane[]),
    arriving = nodes.map(() => [] as Lane[]);
  for (const lane of lanes) {
    starting[lane.from].push(lane);
    arriving[lane.to].push(lane);
  }
  // Where a street without a sign meets a wider one, it gives way.
  arriving.forEach((here, n) => {
    if (arms[n].length < 3 || !here.some((l) => l.main && l.rule.kind === "free"))
      return;
    for (const l of here)
      if (!l.main && l.rule.kind === "free") l.rule = { kind: "yield" };
  });
  const raised = covers(islands.map(([kerb]) => [kerb]));
  const overIsland = (way: Path) => {
    for (let s = 0; s < way.long; s += 0.5) if (raised(...pointAt(way, s))) return true;
    return false;
  };
  /** From each crossing the ones behind a median to which a street leads on, and which way that is. */
  const behind = nodes.map((): { node: number; heading: number }[] => []);
  for (const [n, [x, z]] of nodes.entries()) {
    if (arms[n].length < 2) continue;
    yield;
    for (const arm of arms[n]) {
      if (!arriving[n].some((l) => l.axis === arm.axis && ends[l.axis][arm.end] === n)) continue;
      let least = median,
        found: { node: number; heading: number } | undefined;
      for (const [m, [u, v]] of nodes.entries()) {
        const far = Math.hypot(u - x, v - z);
        if (m === n || far >= least) continue;
        const heading = Math.atan2(z - v, u - x),
          along = (out: number) => Math.abs(turnBetween(out, heading)) < inLine,
          crossed = (node: number) => arms[node].some((o) => Math.abs(Math.sin(o.heading - heading)) > 0.7);
        if (!along(arm.heading + Math.PI) || !crossed(n) || !crossed(m)) continue;
        if (arms[n].some(({ axis }) => ends[axis].includes(m))) continue;
        if (closed.some(([a, b]) => Math.hypot((x + u) / 2 - a, (z + v) / 2 - b) < 4)) continue;
        if (!starting[m].some((l) => along(headingAt(l.drive, 1)))) continue;
        [least, found] = [far, { node: m, heading }];
      }
      if (found) behind[n].push(found);
    }
  }
  let turnings: Turning[] = [];
  /** The ways over each crossing. */
  const over = nodes.map((): Turning[] => []);
  for (const n of nodes.keys()) {
    yield;
    const across = over[n];
    for (const from of arriving[n]) {
      const out = headingAt(from.drive, from.drive.long - 1);
      const found: Turning[] = [];
      const straight = (turn: number) => Math.abs(turn) < inLine;
      // Over the median someone goes along the street across: into it, out of it or straight on.
      const beyond = behind[n].flatMap(({ node, heading }) =>
        starting[node].filter((into) => {
          const [before, after] = [turnBetween(out, heading), turnBetween(heading, headingAt(into.drive, 1))];
          return (straight(before) && Math.abs(after) < 2.6) || (straight(after) && Math.abs(before) < 2.6);
        }),
      );
      for (const into of [...starting[n], ...beyond]) {
        const back = into.to === from.from && arms[n].length > 1;
        const turn = turnBetween(out, headingAt(into.drive, 1));
        if (back || (Math.abs(turn) > 2.6 && arms[n].length > 1)) continue;
        const join = (kind: "drive" | "ride") =>
          bend(
            pointAt(from[kind], from[kind].long),
            headingAt(from[kind], from[kind].long - 0.5),
            pointAt(into[kind], 0),
            headingAt(into[kind], 0.5),
          );
        const drive = join("drive");
        if (into.from !== n && overIsland(drive)) continue;
        found.push({
          id: 0,
          node: n,
          from,
          into,
          turn,
          drive,
          ride: join("ride"),
          crossed: new Set(),
          mixed: { car: new Set(), bicycle: new Set() },
        });
      }
      // From several lanes side by side, each takes the nearest one of the street it goes to.
      const best = new Map<string, Turning>();
      for (const t of found) {
        const key = t.into.to + "," + Math.round(t.turn * 3);
        const mine = best.get(key);
        if (!mine || t.drive.long < mine.drive.long) best.set(key, t);
      }
      from.turns = [...best.values()];
      from.forBuses = found.filter((t) => t.into.outer && from.turns.some(({ into }) => into !== t.into && !into.outer && into.to === t.into.to));
      across.push(...from.turns, ...from.forBuses);
    }
    // Beside another lane that goes the same way, nobody but a bus turns across it: that turn is for the lane on its side.
    for (const from of arriving[n]) {
      const { street, right } = place.get(from)!;
      const beside = arriving[n].filter((other) => other !== from && place.get(other)!.street === street);
      const own = from.turns.filter(
        ({ turn, into }) =>
          Math.abs(turn) < 0.4 ||
          !beside.some((other) => (right - place.get(other)!.right) * turn > 0 && across.some((o) => o.from === other && place.get(o.into)!.street === place.get(into)!.street)),
      );
      if (!own.length) continue;
      from.forBuses.push(...from.turns.filter((t) => !own.includes(t)));
      from.turns = own;
    }
    for (const t of across) {
      t.id = turnings.length;
      turnings.push(t);
    }
  }
  /** The other halves of each crossing, every pair named once. */
  const halves = nodes.map(() => new Set<number>());
  for (const [n, links] of behind.entries()) for (const { node } of links) halves[Math.min(n, node)].add(Math.max(n, node));
  for (const [n, across] of over.entries()) {
    const others = [...halves[n]].flatMap((m) => over[m]);
    if (arms[n].length < 3 && !others.length) continue;
    for (const [i, a] of across.entries()) {
      yield;
      for (const b of [...across.slice(i + 1), ...others]) {
        const together = a.from === b.from;
        if (!together && cross(a.drive, b.drive)) {
          a.crossed.add(b);
          b.crossed.add(a);
          continue;
        }
        // Out of one lane they set out side by side, and meet only where one goes across before the other.
        for (const [car, bicycle] of [[a, b], [b, a]])
          if (together ? cuts(car.drive, bicycle.ride) : cross(car.drive, bicycle.ride, besideCar)) {
            car.mixed.car.add(bicycle);
            bicycle.mixed.bicycle.add(car);
          }
      }
    }
  }
  if (shut.size) {
    // Nobody goes into a street that they could only leave through a closed one.
    const open = (l: Lane) => l.turns.some((t) => !shut.has(t.into));
    for (let before = 0; before < shut.size; ) {
      before = shut.size;
      for (const l of lanes) if (l.turns.length && !open(l)) shut.add(l);
    }
    const kept = (t: Turning) => !shut.has(t.from) && !shut.has(t.into);
    turnings = turnings.filter(kept);
    const among = (ways: Set<Turning>) => new Set([...ways].filter(kept));
    for (const t of turnings) [t.crossed, t.mixed] = [among(t.crossed), { car: among(t.mixed.car), bicycle: among(t.mixed.bicycle) }];
    lanes = lanes.filter((l) => !shut.has(l));
    for (const l of lanes) [l.turns, l.forBuses] = [l.turns.filter(kept), l.forBuses.filter(kept)];
    arriving.forEach((here, n) => (arriving[n] = here.filter((l) => !shut.has(l))));
  }
  return { nodes, arms, ends, parts, turns, lanes, turnings, arriving };
}
export type Streets = {
  nodes: Point[];
  arms: Arm[][];
  ends: [number, number][];
  parts: [number, number][];
  turns: ReturnType<typeof turnsAt>;
  lanes: Lane[];
  turnings: Turning[];
  arriving: Lane[][];
};
/** The same without stopping. */
export const streets = (...from: Parameters<typeof laidStreets>) => atOnce(laidStreets(...from));
