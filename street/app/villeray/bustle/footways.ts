import { axisPoint, lengthOf } from "../axes.ts";
import { atOnce, type Chore } from "../chores.ts";
import type { Point } from "../geo.ts";
import { groupFor, together, walkingOnly, type Turn } from "./lights.ts";
import { bend, path, pointAt, type Path } from "./path.ts";
import { around, type Arm, type StreetPlan, type Streets } from "./streets.ts";

export type Footway = {
  path: Path;
  /** The corners it joins, or -1 where the pavement ends. */
  ends: [number, number];
  /** What a walker minds before going across a street. */
  across?: {
    turn?: Turn;
    group: number;
    /** Whether it is painted on the road, so that drivers stop for whoever waits there. */
    marked?: boolean;
    /** Metres of pavement before the road at its start and at its end. None on an island. */
    kerbs: [number, number];
  };
};
/** Ways on from a corner: a footway, whether it is walked from its end, and what has to follow. */
export type Onward = { way: Footway; back: boolean; then?: Onward };

/** Metres from the kerb to the middle of a usual sidewalk, and where else one can walk. */
const usual = 1.1;
const places = Array.from({ length: 14 }, (_, k) => 0.4 + k * 0.3);
/** Metres without pavement that a sidewalk goes on after, like the mouth of a lane. */
const mouth = 12;
/** Metres that a sidewalk may end before its corner. */
const short = 14;
/** Metres from the end of a painted crosswalk to the corners that it serves. */
const beside = 16;
/** Metres from the middle of a crossing in two halves to the island on which people halt. */
const halfway = 4;
/** Metres of roadway that a walk round a corner may cut. */
const cut = 3;

/** The sidewalks, the corners and the crossings between them, worked out where someone walks. */
export function footways(
  { axes, crosswalks }: Pick<StreetPlan, "axes" | "crosswalks">,
  town: Pick<Streets, "nodes" | "arms" | "ends" | "parts" | "turns">,
  /** Whether a place is on the pavement of a block, not on an island in the roadway. */
  paved: (x: number, z: number) => boolean,
  /** Whether a walker fits there, clear of posts and bins. */
  clear: (x: number, z: number) => boolean,
  /** Whether a sidewalk is closed, so that people take the other one. */
  barred: (axis: number, side: 1 | -1) => boolean = () => false,
  /** Whether a place is on the roadway. */
  road: (x: number, z: number) => boolean = (x, z) => !paved(x, z),
) {
  const { nodes, arms, ends, parts, turns } = town;
  const corner = (axis: number, end: 0 | 1, side: 1 | -1) =>
    axis * 4 + end * 2 + (side > 0 ? 1 : 0);
  const opposite = (id: number) => id ^ 1;
  const nodeOf = (id: number) => ends[id >> 2][(id >> 1) & 1];

  /** Streets that meet an arm at an angle, and how much of one. Where a boulevard parts there is none. */
  const meeting = (node: number, me: Arm) =>
    arms[node]
      .map((other) => ({
        other,
        slant: Math.abs(Math.sin(other.heading - me.heading)),
      }))
      .filter(({ other, slant }) => other !== me && slant >= 0.35);
  const armAt = (node: number, axis: number, end: number) =>
    arms[node].find((o) => o.axis === axis && o.end === end)!;

  /** Where along an axis people cross it, near one of its ends. */
  function crossing(axis: number, end: 0 | 1) {
    const [points] = axes[axis];
    const long = lengthOf(points);
    const [a, b] = parts[axis];
    const node = ends[axis][end];
    const far = end ? long - b : a;
    if (arms[node].length < 3) return end ? long : 0;
    let kerb = 0;
    for (const { other, slant } of meeting(node, armAt(node, axis, end))) {
      const [, right, left] = axes[other.axis];
      kerb = Math.max(kerb, Math.max(right, left) / slant);
    }
    const at = Math.min(long * 0.45, Math.max(far - 2.9, kerb + 1.3));
    return end ? long - at : at;
  }

  type Beside = {
    /** The parts of the line that have pavement. */
    ways: Footway[];
    /** Where the line meets the crossings at both ends. */
    corners: [Point, Point];
  };
  const walked = new Map<number, Beside>();
  /** The sidewalk along one side of a street, as far as there is one. */
  function sidewalk(axis: number, side: 1 | -1): Beside {
    const key = axis * 2 + (side > 0 ? 1 : 0);
    const known = walked.get(key);
    if (known) return known;
    const [points, right, left] = axes[axis];
    const kerb = side > 0 ? right : left;
    const from = crossing(axis, 0),
      to = crossing(axis, 1);
    const n = Math.max(1, Math.ceil((to - from) / 2));
    const step = (to - from) / n;
    const spot = (i: number, out: number) =>
      axisPoint(points, from + step * i, side * (kerb + out));
    // The middle of the sidewalk, unless something stands there.
    const taken = (i: number, aside: number) => {
      const [x, z] = spot(i, usual + aside);
      return !paved(x, z) || !clear(x, z);
    };
    const straight = Array.from({ length: n + 1 }, () => 0);
    const line = (
      straight.some((_, i) => taken(i, 0))
        ? around(n + 1, taken, places.map((p) => p - usual))
        : straight
    ).map((aside, i) => spot(i, usual + aside));
    const parts: [number, number][] = [];
    line.forEach(([x, z], i) => {
      if (!paved(x, z)) return;
      const last = parts.at(-1);
      if (last && (i - last[1]) * step <= mouth) last[1] = i;
      else parts.push([i, i]);
    });
    const corners: [Point, Point] = [line[0], line[n]];
    const ways = parts.flatMap(([a, b]): Footway[] => {
      const starts = a * step <= short,
        stops = (n - b) * step <= short;
      if (a === b || ((b - a) * step < mouth && !(starts && stops))) return [];
      if (starts) corners[0] = line[a];
      if (stops) corners[1] = line[b];
      return [
        {
          path: path(line.slice(a, b + 1)),
          ends: [
            starts ? corner(axis, 0, side) : -1,
            stops ? corner(axis, 1, side) : -1,
          ],
        },
      ];
    });
    const found = { ways, corners };
    walked.set(key, found);
    return found;
  }
  const besides = (id: number) => sidewalk(id >> 2, id & 1 ? 1 : -1);
  const endOf = (id: number): Point => besides(id).corners[(id >> 1) & 1];
  /** The sidewalk that starts at a corner. None does on an island or in the roadway. */
  const startingAt = (id: number) =>
    besides(id).ways.find(({ ends }) => ends.includes(id));

  const onward = new Map<number, Onward[]>(),
    made = new Map<string, Footway[]>();
  const inLegs = (legs: Footway[], back: boolean): Onward =>
    (back ? legs : [...legs].reverse()).reduce<Onward | undefined>(
      (then, way) => ({ way, back, then }),
      undefined,
    )!;
  /** One way for both directions, in one leg or more. */
  const way = (a: number, b: number, lay: (a: number, b: number) => Footway[]): Onward => {
    const low = Math.min(a, b),
      high = Math.max(a, b),
      key = low + "," + high;
    if (!made.has(key)) made.set(key, lay(low, high));
    return inLegs(made.get(key)!, a !== low);
  };
  const apart = ([x, z]: Point, [u, v]: Point) => Math.hypot(u - x, v - z);
  /** The heading out of a crossing beside an arm. */
  const outward = (id: number) =>
    armAt(nodeOf(id), id >> 2, (id >> 1) & 1).heading;

  /** Whether people cross beside an arm: at a light, or where another street meets it. */
  const crossable = (id: number) => {
    const node = nodeOf(id);
    if (turns.has(node)) return true;
    const me = armAt(node, id >> 2, (id >> 1) & 1);
    return arms[node].length > 2 && meeting(node, me).length > 0;
  };
  const kerbsOf = (line: Path): [number, number] => {
    const before = (from: number, way: 1 | -1) => {
      // Grass and driveways before the road are no road yet.
      let s = 0;
      while (s < line.long / 2 && !road(...pointAt(line, from + way * s))) s += 0.2;
      return s;
    };
    return [before(0, 1), before(line.long, -1)];
  };
  /** The signals that stand beside a way across, for those who come to it from another crossing. */
  const signalsBy = ({ points }: Path, street: number) => {
    const a = points[0],
      b = points[points.length - 1];
    let least = 14,
      found: Turn | undefined;
    for (const turn of turns.values())
      for (const signal of turn.signals) {
        if (walkingOnly(signal)) continue;
        const [x, z] = signal;
        const off = Math.min(apart(a, [x, z]), apart(b, [x, z]));
        if (off < least) [least, found] = [off, turn];
      }
    return found && { turn: found, group: groupFor(found, street) };
  };
  const crossingOver = (line: Path, ends: Footway["ends"], node: number | undefined, street: number, marked = false): Footway => {
    const turn = node === undefined ? undefined : turns.get(node);
    const by = turn ? { turn, group: groupFor(turn, street) } : signalsBy(line, street);
    return { path: line, ends, across: { group: 0, ...by, marked, kerbs: kerbsOf(line) } };
  };
  /** Metres without pavement along a line. */
  const bare = (line: Path) => {
    let sum = 0;
    for (let s = 0; s <= line.long; s += 0.5)
      if (!paved(...pointAt(line, s))) sum += 0.5;
    return sum;
  };

  /** The corners that may lie around a place. Most are too far off, whatever stands on their sidewalk. */
  const cornersAbout = (at: Point) =>
    nodes.flatMap((p, node) =>
      apart(p, at) > 40
        ? []
        : arms[node].flatMap(({ axis, end }) =>
            ([1, -1] as const).flatMap((side) => {
              const [points, right, left] = axes[axis];
              const out = (side > 0 ? right : left) + usual;
              return apart(axisPoint(points, crossing(axis, end), side * out), at) > beside + short ? [] : [corner(axis, end, side)];
            }),
          ),
    );
  /** The corners with a sidewalk around a place, the nearest first. */
  const cornersBy = (at: Point) =>
    cornersAbout(at)
      .map((id) => ({ id, off: apart(endOf(id), at) }))
      .filter(({ id, off }) => off < beside && startingAt(id) && bare(path([endOf(id), at])) <= 1)
      .sort((a, b) => a.off - b.off)
      .map(({ id }) => id);
  /** Where a line goes over the middle of a street near a crossing, that arm of the crossing. */
  function armUnder(a: Point, b: Point) {
    const cuts = (p: Point, q: Point) => {
      const over = (u: Point, v: Point, w: Point) =>
        (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]) > 0;
      return over(a, b, p) !== over(a, b, q) && over(p, q, a) !== over(p, q, b);
    };
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let least = 32,
      found: { node: number; arm: Arm } | undefined;
    nodes.forEach((p, node) => {
      const off = apart(p, middle);
      if (off >= least) return;
      const arm = arms[node].find(({ axis }) => {
        const [points] = axes[axis];
        return points.some((q, i) => i > 0 && cuts(points[i - 1], q));
      });
      if (!arm) return;
      least = off;
      found = { node, arm };
    });
    return found;
  }
  /** Where people halt between two halves of a crossing: the island or the pavement beside that place, or the place itself where there is none. */
  function refuge(at: Point): Point {
    if (!road(...at)) return at;
    const spots = [at];
    for (let far = 0.25; far <= halfway; far += 0.25)
      for (let k = 0; k < 24; k++) spots.push([at[0] + Math.cos((k * Math.PI) / 12) * far, at[1] + Math.sin((k * Math.PI) / 12) * far]);
    const raised = ([x, z]: Point, room: number) => [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([u, v]) => !road(x + u, z + v));
    return spots.find((p) => raised(p, 0.4)) ?? spots.find((p) => raised(p, 0)) ?? at;
  }
  const painted = new Map<number, { ways: Footway[]; armed: string[] } | undefined>();
  /** The way over a painted crosswalk, from one corner to the other. */
  function over(n: number) {
    if (painted.has(n)) return painted.get(n);
    const given = crosswalks[n],
      line = given.map((p, i) => (i && i < given.length - 1 ? refuge(p) : p));
    const [a] = cornersBy(line[0]),
      [b] = cornersBy(line[line.length - 1]);
    let found: { ways: Footway[]; armed: string[] } | undefined;
    if (a !== undefined && b !== undefined && a !== b) {
      const armed: string[] = [];
      // A bend that comes to lie on the sidewalk where the crossing ends is no halt: the way from there to its end leads over no road.
      const dry = (p: Point, q: Point) => kerbsOf(path([p, q])).reduce((sum, v) => sum + v) >= apart(p, q) - 0.1,
        idle = (i: number) => line[i] !== given[i] && (dry(line[i - 1], line[i]) || dry(line[i], line[i + 1]));
      const halts = line.flatMap((_, i) => (i && i < line.length - 1 && !idle(i) ? [i] : [])),
        stops = [0, ...halts, line.length - 1];
      const ways = stops.slice(1).map((to, i): Footway => {
        const from = stops[i],
          first = from === 0,
          last = to === line.length - 1;
        // The longest piece of the painted line says which street this is, wherever they halt.
        const [p, q] = given
          .slice(from, to)
          .map((p, k): [Point, Point] => [p, given[from + k + 1]])
          .reduce((best, piece) => (apart(...piece) > apart(...best) ? piece : best));
        const under = armUnder(p, q);
        if (under) armed.push(under.node + "," + under.arm.axis);
        // Without a street in sight, it lies across the way over it.
        const street = under?.arm.heading ?? Math.atan2(p[1] - q[1], q[0] - p[0]) + Math.PI / 2;
        return crossingOver(
          path([...(first ? [endOf(a)] : []), ...line.slice(from, to + 1), ...(last ? [endOf(b)] : [])]),
          [first ? a : -1, last ? b : -1],
          under?.node,
          street,
          true,
        );
      });
      // Where the lights of two pieces always show the same and no island lies between, nobody halts.
      const joined: Footway[] = [];
      for (const next of ways) {
        const before = joined.at(-1),
          [one, other] = [before?.across, next.across!];
        if (before && one?.turn && other.turn && together(one.turn, one.group, other.turn, other.group) && road(...next.path.points[0])) {
          const whole = path([...before.path.points, ...next.path.points.slice(1)]);
          joined[joined.length - 1] = { path: whole, ends: [before.ends[0], next.ends[1]], across: { ...one, kerbs: kerbsOf(whole) } };
        } else joined.push(next);
      }
      found = { ways: joined, armed };
    }
    painted.set(n, found);
    return found;
  }
  /** The numbers of the painted crosswalks that start beside a place. */
  const paintedAt = (p: Point) =>
    crosswalks.flatMap((line, n) => ([line[0], line[line.length - 1]].some((q) => apart(p, q) < beside) ? [n] : []));
  const paintedBy = (p: Point) => paintedAt(p).flatMap((n) => over(n) ?? []);

  const beyonds = new Map<number, number | undefined>();
  /** The corner straight across a street with two carriageways. */
  function beyond(id: number) {
    if (beyonds.has(id)) return beyonds.get(id);
    const here = endOf(id),
      over = endOf(opposite(id)),
      wide = apart(here, over);
    const ux = (over[0] - here[0]) / wide,
      uz = (over[1] - here[1]) / wide;
    let found: number | undefined,
      least = Infinity;
    ends.forEach((both, axis) =>
      both.forEach((node, end) => {
        if (axis === id >> 2 || apart(nodes[node], here) > 55) return;
        for (const side of [1, -1] as const) {
          const other = corner(axis, end as 0 | 1, side);
          if (!crossable(other)) continue;
          const [x, z] = endOf(other),
            [u, v] = endOf(opposite(other));
          const ahead = (x - here[0]) * ux + (z - here[1]) * uz,
            aside = Math.abs((z - here[1]) * ux - (x - here[0]) * uz);
          const facing = ((u - x) * ux + (v - z) * uz) / Math.hypot(u - x, v - z);
          if (ahead < wide || ahead > 45 || aside > ahead * 0.2 || facing > -0.9) continue;
          // The straightest way wins.
          const cost = ahead + 2 * aside;
          if (cost >= least) continue;
          if (startingAt(opposite(other)) || !startingAt(other)) continue;
          // A block in between is walked round.
          const line = path([here, [x, z]]);
          let block = false;
          for (let s = 4; s < line.long - 4 && !block; s += 1) block = paved(...pointAt(line, s));
          if (block) continue;
          found = other;
          least = cost;
        }
      }),
    );
    beyonds.set(id, found);
    return found;
  }
  /** Straight over both carriageways, with a halt on the island between them. */
  function overBoth(a: number, b: number): Footway[] {
    const line = path([endOf(a), endOf(b)]);
    const near = apart(endOf(a), endOf(opposite(a))),
      far = line.long - apart(endOf(b), endOf(opposite(b)));
    if (far - near < -1) return [crossingOver(line, [a, b], nodeOf(a), outward(a))];
    const halt = refuge(pointAt(line, (near + far) / 2));
    const halves = [
      crossingOver(path([endOf(a), halt]), [a, -1], nodeOf(a), outward(a)),
      crossingOver(path([halt, endOf(b)]), [-1, b], nodeOf(b), outward(b)),
    ];
    // Without an island, whoever set out for the first half alone would stand in the road before the second.
    const [one, other] = halves.map(({ across }) => across!);
    if (road(...halt) && one.turn && other.turn && together(one.turn, one.group, other.turn, other.group)) return [crossingOver(line, [a, b], nodeOf(a), outward(a))];
    return halves;
  }

  /** Where someone can go from a corner. */
  function from(id: number): Onward[] {
    const known = onward.get(id);
    if (known) return known;
    const list: Onward[] = [];
    onward.set(id, list);
    const along = id < 0 ? undefined : startingAt(id);
    if (!along) return list;
    const axis = id >> 2,
      end = ((id >> 1) & 1) as 0 | 1;
    if (!barred(axis, id & 1 ? 1 : -1)) list.push({ way: along, back: along.ends[1] === id });
    const node = nodeOf(id);
    const marked = paintedBy(endOf(id));
    for (const { ways } of marked) {
      const back = ways[ways.length - 1].ends[1] === id;
      if (back || ways[0].ends[0] === id) list.push(inLegs(ways, back));
    }
    // Nobody crosses beside a painted crosswalk.
    const arm = node + "," + axis;
    const unpainted = (there: number) => {
      const p = endOf(id),
        q = endOf(there);
      const alike = (a: Point, b: Point) =>
        apart(a, p) < beside &&
        (b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) >
          0.8 * apart(a, b) * apart(p, q);
      return !marked.some(({ ways, armed }) => {
        const a = endOf(ways[0].ends[0]),
          b = endOf(ways[ways.length - 1].ends[1]);
        return armed.includes(arm) || alike(a, b) || alike(b, a);
      });
    };
    if (crossable(id)) {
      const facing = opposite(id);
      const there = startingAt(facing) ? facing : beyond(id);
      if (there !== undefined && unpainted(there))
        list.push(
          way(id, there, (a, b) =>
            there === facing
              ? [crossingOver(path([endOf(a), endOf(b)]), [a, b], nodeOf(a), outward(a))]
              : overBoth(a, b),
          ),
        );
    }
    // Round the corner to the next street on that side.
    const row = [...arms[node]].sort((a, b) => a.heading - b.heading);
    const me = row.findIndex((o) => o.axis === axis && o.end === end);
    const onRight = (o: Arm, right: boolean) =>
      corner(o.axis, o.end, (o.end ? -1 : 1) * (right ? 1 : -1) > 0 ? 1 : -1);
    const right = onRight(row[me], true) === id;
    const next = row[(me + (right ? row.length - 1 : 1)) % row.length];
    if (row.length > 1) {
      const there = onRight(next, !right);
      const a = endOf(id),
        b = endOf(there);
      const gap = apart(a, b);
      if (gap < 34 && startingAt(there)) {
        const bends = path([a, b]);
        const lines =
          gap < 1.2
            ? [bends]
            : [bend(a, outward(id) + Math.PI, b, outward(there)), bends];
        // The one that keeps to the pavement most.
        const line = lines.reduce((best, l) => (bare(l) < bare(best) - 0.4 ? l : best));
        if (bare(line) <= cut)
          list.push(
            way(id, there, (low) => [
              {
                path: low === id ? line : path([...line.points].reverse()),
                ends: low === id ? [id, there] : [there, id],
              },
            ]),
          );
      }
    }
    return list;
  }
  /** Works out where someone can go from a corner, one sidewalk around it at a time. */
  function* opened(id: number): Chore {
    if (id < 0 || onward.has(id)) return;
    besides(id);
    yield;
    for (const n of paintedAt(endOf(id)))
      if (!painted.has(n))
        for (const at of [crosswalks[n][0], crosswalks[n][crosswalks[n].length - 1]])
          for (const other of cornersAbout(at)) {
            if (walked.has((other >> 2) * 2 + (other & 1))) continue;
            besides(other);
            yield;
          }
    from(id);
  }
  /** Lays out the sidewalks along streets that come within reach of a place, one by one. */
  function* laid(x: number, z: number, reach: number): Chore<Footway[]> {
    const found: Footway[] = [];
    for (const [axis, [points]] of axes.entries()) {
      const long = lengthOf(points);
      for (let s = 0; s <= long; s += 25) {
        const [u, v] = axisPoint(points, s, 0);
        if (Math.hypot(u - x, v - z) > reach) continue;
        for (const side of [1, -1] as const)
          if (!barred(axis, side)) {
            found.push(...sidewalk(axis, side).ways);
            yield;
          }
        break;
      }
    }
    return found;
  }
  return {
    from,
    opened,
    laid,
    /** Whether someone can stand there. */
    stands: (x: number, z: number) => paved(x, z) && clear(x, z),
    road,
    /** The same without a pause. */
    near: (x: number, z: number, reach: number) => atOnce(laid(x, z, reach)),
  };
}
export type Footways = ReturnType<typeof footways>;

/** A point along a footway, walked either way. */
export const onWay = ({ path }: Footway, s: number, back: boolean) =>
  pointAt(path, back ? path.long - s : s);
