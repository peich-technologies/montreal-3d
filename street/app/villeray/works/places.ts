import { axisPoint, lengthOf } from "../axes.ts";
import type { Point } from "../geo.ts";
import { meetings, turnTo } from "../crossroads.ts";
import type { Surface } from "../roadworks.ts";
import { activeOn, tradeOf, type Impact, type Listed, type Permit, type Trade, type Walk } from "./records.ts";

type Axis = Surface["axes"][number];
/** A street of the map with the lines that carry its name. */
export type Named = { name: string; lines: Point[][] };
export type Site = {
  id: string;
  /** The block of a street that it stands in, and its number. */
  axis: number;
  points: Point[];
  /** Metres from the axis to the kerb on the right and on the left. */
  right: number;
  left: number;
  oneway: boolean;
  /** From where to where along the axis. */
  from: number;
  to: number;
  /** The side of the street: 1 to the right of the axis, -1 to its left. */
  side: 1 | -1;
  /** The part of the roadway that is taken, in metres from the kerb of its side. */
  inner: number;
  outer: number;
  /** An island of the street ends the works, so no car gets past on their side. */
  island: boolean;
  /** The whole street is closed, and in which blocks. */
  closed: boolean;
  blocks: number[];
  /** The sidewalk on its side and the one across the street. */
  walk: Walk;
  far: Walk;
  trade: Trade;
  guessed: boolean;
  /** Every permit that is at work there. */
  permits: { permit: Permit; impact: Impact }[];
};

/** The name of a street without its kind, its east or west and its small words. */
export const plainName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(rue|avenue|av|boulevard|boul|chemin|ch|place|croissant|allee|terrasse|montee|ruelle|cours|cercle|promenade|impasse|carre|circuit|passage|autoroute)\s+/, "")
    .replace(/^(\d+\w*) avenue\b/, "$1 av")
    .replace(/\s+(est|ouest|nord|sud)$/, "")
    .replace(/^((de|la|le|l|du|des|d)\s+)+/, "")
    .replace(/ /g, "");

/** Where a place lies along a line, how far to its right, and how far from it. */
export function along(points: Point[], [x, z]: Point) {
  let best = { s: 0, off: 0, away: Infinity },
    before = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1],
      dx = points[i][0] - ax,
      dz = points[i][1] - az,
      l = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l ** 2));
    const away = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (away < best.away)
      best = { s: before + t * l, off: ((z - az) * dx - (x - ax) * dz) / l, away };
    before += l;
  }
  return best;
}

/** Metres of street that a kind of work usually takes. The city gives no length for the site itself. */
const lengths: Record<Trade, number> = {
  sewer: 30,
  inspection: 15,
  sidewalk: 24,
  paving: 34,
  gas: 16,
  cable: 18,
  drilling: 13,
  excavation: 18,
  building: 16,
  roof: 14,
  moving: 13,
  other: 14,
};
/** What a car needs to get past, and two that meet. */
export const single = 3.3,
  double = 5.8;
/** Metres of cones before the works, and after them. */
export const before = 10,
  after = 4.5;
/** The way that traffic beside the works goes: 1 along the axis, -1 against it. */
export const flow = (s: Pick<Site, "oneway" | "side">): 1 | -1 => (s.oneway ? 1 : s.side);
/** Metres kept free before a crossing street, where the block does not say where its corners end. */
const corner = 13;

/** The part of the roadway a permit takes, in metres from the kerb. The city's steps are upper ends. */
function strip({ lane, width }: Impact, road: number): [number, number] {
  if (!lane || !width) return [0, 0];
  const wide = width * 0.86;
  if (lane === "closed") return [0, Math.min(road, wide)];
  // Beside the parked cars, where there is still room for the traffic then.
  const past = lane === "traffic" && road >= 2.4 + wide + single ? 2.4 : 0;
  return [past, Math.max(past, Math.min(past + wide, road - single))];
}

/** Which streets cross at the ends of every block, and what each block is called. */
export function streetNames(axes: readonly Axis[], names: readonly Named[]) {
  const lined = names.flatMap(({ name, lines }) =>
    lines.map((line) => {
      const [xs, zs] = [0, 1].map((k) => line.map((p) => p[k]));
      return { name, line, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
    }),
  );
  const called = axes.map(([points]) => {
    const middle = axisPoint(points, lengthOf(points) / 2, 0);
    let least = 12,
      best = "";
    const [x, z] = middle;
    for (const { name, line, box } of lined) {
      if (x < box[0] - 12 || x > box[1] + 12 || z < box[2] - 12 || z > box[3] + 12) continue;
      const { away } = along(line, middle);
      if (away < least) [least, best] = [away, name];
    }
    return best;
  });
  const key = meetings();
  const meeting = new Map<number, number[]>();
  axes.forEach(([points], i) => {
    for (const p of [points[0], points[points.length - 1]]) meeting.set(key(p), [...(meeting.get(key(p)) ?? []), i]);
  });
  /** The blocks that meet one at its first or its last point. */
  const beyond = (axis: number, end: 0 | 1) => {
    const { 0: points } = axes[axis];
    return meeting.get(key(end ? points[points.length - 1] : points[0]))!.filter((i) => i !== axis);
  };
  return { called, plain: called.map(plainName), beyond };
}

/**
 * Puts every permit of a list on the stretch and the side of the street that it names. Works stand on
 * the map that has their street, so those on the streets next to it are left to their own map.
 */
export function sitesOf(
  { date, permits }: Listed,
  own: readonly Axis[],
  names: readonly Named[],
  /** Whether the works of the map reach this far. */
  inZone: (x: number, z: number) => boolean,
  /** Whether something else has its place there, such as rented bicycles. */
  held: (x: number, z: number, room: number) => boolean = () => false,
  /** Whether a kerbed island is there. */
  raised: (x: number, z: number) => boolean = () => false,
  /** The streets next to the map that belong to others. */
  others: readonly Axis[] = [],
) {
  const axes = [...own, ...others];
  const { plain, beyond } = streetNames(axes, names);
  const sites: Site[] = [];
  const left: { permit: Permit; why: "alley" | "no block" }[] = [];

  /** The heading in which a block runs out over its first or its last point. */
  const away = (axis: number, end: 0 | 1) => {
    const { 0: points } = axes[axis];
    const [[x, z], [u, v]] = end ? [points[points.length - 2], points[points.length - 1]] : [points[1], points[0]];
    return Math.atan2(z - v, u - x);
  };
  /** Goes on along a street up to the crossing with another one. */
  function reach(axis: number, end: 0 | 1, last: string) {
    const blocks: number[] = [];
    let at = axis,
      way = end;
    for (let k = 0; k < 8; k++) {
      const next = beyond(at, way);
      if (next.some((i) => plain[i] === last)) return blocks;
      const here = axes[at][0][way ? axes[at][0].length - 1 : 0],
        onward = away(at, way);
      // Straight on, and never back along the other roadway of the same street.
      let least = Math.PI / 2,
        on: number | undefined;
      for (const i of next) {
        if (plain[i] !== plain[axis]) continue;
        const end = Math.hypot(axes[i][0][0][0] - here[0], axes[i][0][0][1] - here[1]) < 0.2 ? 0 : 1;
        const turn = Math.abs(turnTo(onward, away(i, end) + Math.PI));
        if (turn < least) [least, on, way] = [turn, i, end ? 0 : 1];
      }
      if (on === undefined) return;
      at = on;
      blocks.push(on);
    }
    return;
  }
  function stretch(axis: number, { from, to }: Impact) {
    const [a, b] = [plainName(from), plainName(to)];
    for (const [first, last] of [
      [a, b],
      [b, a],
    ]) {
      const back = reach(axis, 0, first),
        on = reach(axis, 1, last);
      if (back && on) return [axis, ...back, ...on];
    }
    return;
  }

  /**
   * Metres to the right and to the left of a block that are its own. Where two roadways of one street run side
   * by side with only paint between them, each is measured to the far kerb of both, and they meet half way.
   */
  function ownHalf(axis: number): [number, number] {
    const [points, right, left, , , , oneway] = axes[axis];
    const half: [number, number] = [right, left];
    if (!oneway) return half;
    const long = lengthOf(points);
    for (const share of [0.25, 0.5, 0.75]) {
      const at = axisPoint(points, long * share, 0),
        [u, v] = axisPoint(points, long * share + 0.5, 0);
      for (const [i, [other, , , , , , way]] of axes.entries()) {
        if (i === axis || !way || !plain[i] || plain[i] !== plain[axis]) continue;
        const { s, off, away } = along(other, at);
        // Beside it, and not past one of its ends.
        if (away > Math.max(right, left) || Math.abs(Math.abs(off) - away) > 0.1) continue;
        const [x, z] = axisPoint(other, s, 0),
          side = (z - at[1]) * (u - at[0]) - (x - at[0]) * (v - at[1]) > 0 ? 0 : 1;
        half[side] = Math.min(half[side], away / 2);
      }
    }
    return half;
  }

  function blockOf(permit: Permit, impact: Impact) {
    const name = plainName(impact.street);
    const spots = plain
      .flatMap((n, i) => (n && n === name ? [i] : []))
      .map((axis) => ({ axis, ...along(axes[axis][0], [permit.x, permit.z]) }))
      .sort((p, q) => p.away - q.away);
    if (spots[0]?.away < 13) return spots[0];
    // Another street of the same permit: the middle of the stretch that is named.
    const named = spots.find(({ axis }) => stretch(axis, impact)?.length === 1);
    return named && { axis: named.axis, s: lengthOf(axes[named.axis][0]) / 2, off: 0 };
  }

  const working = permits
    .filter((p) => activeOn(p, date) && inZone(p.x, p.z))
    .sort((p, q) => p.start.localeCompare(q.start) || p.id.localeCompare(q.id));
  for (const permit of working) {
    if (!permit.impacts.length) left.push({ permit, why: "alley" });
    for (const impact of permit.impacts) {
      const spot = blockOf(permit, impact);
      if (!spot) {
        left.push({ permit, why: "no block" });
        continue;
      }
      const { axis, off } = spot;
      const [points, , , a, b, , oneway] = axes[axis];
      const [right, leftward] = ownHalf(axis);
      const long = lengthOf(points);
      // A point in the middle of the street tells no side.
      const side = off < -1.2 ? -1 : 1;
      const { trade, guessed } = tradeOf(permit);
      const [inner, outer] = strip(impact, right + leftward);
      // The cones that lead around the works end before the crossings too.
      const ahead = flow({ oneway: Boolean(oneway), side }) > 0;
      const first = (a ?? corner) + (outer ? (ahead ? before : after) + 1.5 : 3),
        last = (b ?? long - corner) - (outer ? (ahead ? after : before) + 1.5 : 3);
      const metres = Math.min(lengths[trade], last - first);
      if (metres < 8) {
        left.push({ permit, why: "no block" });
        continue;
      }
      const middle = Math.max(first + metres / 2, Math.min(last - metres / 2, spot.s));
      const taken = (m: number) => {
        const kerb = side > 0 ? right : leftward;
        for (let s = m - metres / 2 - 5; s <= m + metres / 2 + 5; s += 1.5)
          for (let d = inner; d <= outer; d += 1.2) if (held(...axisPoint(points, s, side * (kerb - d)), 0.4)) return true;
        return false;
      };
      const roomy = (m: number) =>
        !sites.some((o) => o.axis === axis && m - metres / 2 < o.to + 14 && m + metres / 2 > o.from - 14);
      let at: number | undefined;
      for (let k = 0; k <= 40 && at === undefined; k++) {
        const m = middle + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3;
        if (m - metres / 2 >= first - 0.01 && m + metres / 2 <= last + 0.01 && roomy(m) && !taken(m)) at = m;
      }
      if (at === undefined) {
        // No room of its own: it shares the nearest site of the block.
        const near = sites
          .filter((o) => o.axis === axis)
          .sort((p, q) => Math.abs((p.from + p.to) / 2 - middle) - Math.abs((q.from + q.to) / 2 - middle))[0];
        if (near) near.permits.push({ permit, impact });
        else left.push({ permit, why: "no block" });
        continue;
      }
      const closed = impact.lane === "closed";
      const kerb = side > 0 ? right : leftward;
      let free = inner;
      const start = at - metres / 2;
      const bare = (d: number) => {
        for (let u = 0; u <= metres; u++)
          if (raised(...axisPoint(points, start + u, side * (kerb - d)))) return false;
        return true;
      };
      while (free < outer && bare(free + 0.2)) free += 0.2;
      const island = free < outer;
      // Beyond an island there is another roadway, and no sidewalk to close.
      const beyondKerb = (way: 1 | -1) =>
        raised(...axisPoint(points, at, way * ((way > 0 ? right : leftward) + 0.6)));
      sites.push({
        id: permit.id + (permit.impacts.length > 1 ? "/" + permit.impacts.indexOf(impact) : ""),
        axis,
        points,
        right,
        left: leftward,
        oneway: Boolean(oneway),
        from: at - metres / 2,
        to: at + metres / 2,
        side,
        inner,
        outer: island ? free : outer,
        island,
        closed,
        blocks: closed ? (stretch(axis, impact) ?? [axis]) : [],
        walk: beyondKerb(side) ? "" : impact.walk,
        far: beyondKerb(side > 0 ? -1 : 1) ? "" : impact.far,
        trade,
        guessed,
        permits: [{ permit, impact }],
      });
    }
  }
  return {
    sites: sites.filter(({ axis }) => axis < own.length),
    left,
    /** Streets of this map that works on another one close. */
    closed: sites.filter(({ axis }) => axis >= own.length).flatMap(({ blocks }) => blocks.filter((i) => i < own.length)),
  };
}

/** Metres to the right of the axis for a distance from the kerb on the side of a site. */
export const offOf = (s: Pick<Site, "side" | "right" | "left">, fromKerb: number) =>
  s.side * ((s.side > 0 ? s.right : s.left) - fromKerb);
/** What the works leave of the roadway. */
export const leftOver = (s: Site) => (s.closed ? 0 : s.right + s.left - s.outer);
/** Whether cars going along the axis (1) or against it (-1) cannot get through. */
export function shuts(s: Site, way: 1 | -1) {
  if (s.closed) return true;
  if (s.island && way === flow(s)) return true;
  // Where two cannot pass each other, those on the side of the works take another street.
  const own = s.side > 0 ? s.right : s.left;
  return !s.oneway && s.outer > 0 && way === s.side && (leftOver(s) < double || s.outer > own - 1);
}
