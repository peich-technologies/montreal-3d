import type { Point } from "../geo.ts";
import type { Round } from "../bustle/traffic.ts";
import type { Post, Wall } from "./obstacles.ts";
import type { Source } from "./town.ts";
import { falls, type Fall } from "./falling.ts";
import type { Lot, Part, Rubble } from "./rubble.ts";
import type { Vec } from "./tumbling.ts";
import { baysIn, strengths, type Broken, type Strength, type Stuff } from "./strength.ts";

/** A straight barrier in the picture. */
export type Barrier = {
  a: Point;
  b: Point;
  stuff: Stuff;
  /** Metres from post to post. */
  bay: number;
  /** What is drawn between two distances from its start. */
  parts: (from: number, to: number) => Part[];
  /** Takes it out of the picture or brings it back, as it was made. */
  show: (on: boolean) => void;
};
/** Something that breaks as a whole. */
export type Thing = {
  /** Its record, by which it is known. */
  key: unknown;
  /** The way its length runs. */
  heading: number;
  /** What flies off, each part by itself. */
  parts: () => Part[];
  show: (on: boolean) => void;
};
/** Something tall that falls over its foot. */
export type Tall = Omit<Thing, "heading"> & {
  foot: Vec;
  tall: number;
  /** The heading of what sticks out on one side. */
  arm?: number;
  /** Hears how it falls, for whatever hangs on it, and nothing once it stands again. */
  moved?: (fall?: Fall) => void;
};

/** What some part of the scene adds to the town: walls and posts, some of which give way, a sample of each material that breaks, and `near` for what it tells a square at a time. */
export type Breakables = { walls?: Iterable<Wall>; posts?: Iterable<Post>; samples: Part[]; near?: Source };

export type Holes = [from: number, to: number][];
type Tear = { holes: Holes; lots: Lot[] };
/** Into how many pieces a panel falls. Wire and iron stay in one. */
const pieces: Partial<Record<Stuff, number>> = { boards: 4, picket: 4, hedge: 3, blocks: 6, lowWall: 5 };

/** The holes of a barrier with one more, in order and without overlap. */
export function opened(holes: Holes, from: number, to: number) {
  const all = [...holes, [from, to] as Holes[number]].sort((p, q) => p[0] - q[0]),
    joined: Holes = [];
  for (const [p, q] of all) {
    const last = joined[joined.length - 1];
    if (last && p <= last[1] + 0.05) last[1] = Math.max(last[1], q);
    else joined.push([p, q]);
  }
  return joined;
}
/** What still stands of so many metres between the holes: from, to, and whether each end is torn. */
export function standing(holes: Holes, length: number) {
  const rest: { from: number; to: number; torn: [boolean, boolean] }[] = [];
  let from = 0;
  for (const [p, q] of [...holes, [length, length]]) {
    if (p - from > 0.05) rest.push({ from, to: p, torn: [from > 0, p < length] });
    from = q;
  }
  return rest;
}

/** Which of these lines a stretch lies on, or -1. */
export function lineAt(lines: readonly (readonly number[])[], from: Point, to: Point) {
  const x = (from[0] + to[0]) / 2,
    z = (from[1] + to[1]) / 2;
  let least = 0.05,
    found = -1;
  for (let i = 0; i < lines.length; i++) {
    const [ax, az, bx, bz] = lines[i];
    if (x < Math.min(ax, bx) - 0.1 || x > Math.max(ax, bx) + 0.1 || z < Math.min(az, bz) - 0.1 || z > Math.max(az, bz) + 0.1) continue;
    const long = Math.hypot(bx - ax, bz - az);
    if (!long) continue;
    const off = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long;
    if (off < least) [least, found] = [off, i];
  }
  return found;
}

/** Takes broken things out of the picture, throws their pieces about and leaves the gap. */
export function breaker(rubble: Rubble, luck: () => number = Math.random) {
  const torn = new Map<Barrier, Tear>(),
    gone = new Map<unknown, Pick<Thing, "show">>(),
    leaning = new Map<unknown, { fall: Fall; lots: Lot[] }>(),
    fallen = new Map<unknown, Fall>(),
    bent = new Map<unknown, () => void>();
  let lies: Round[] | undefined;
  /** The way a car pushes what it met, one metre long. */
  const wayOf = ({ by, at }: Broken): Point => {
    const pace = Math.hypot(by.vx, by.vz);
    const [x, z] = pace > 1 ? [by.vx, by.vz] : [at[0] - by.x, at[1] - by.z];
    const long = Math.hypot(x, z) || 1;
    return [x / long, z / long];
  };
  const breaks = {
    /** Tears panels out of a barrier. What stands beside the hole leans the way of the car. Returns the holes. */
    tear(barrier: Barrier, one: Broken) {
      const { a, b, stuff, bay, parts } = barrier;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
        along: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length],
        off = ([x, z]: Point) => (x - a[0]) * along[0] + (z - a[1]) * along[1],
        at = (u: number): Point => [a[0] + along[0] * u, a[1] + along[1] * u];
      const from = Math.max(0, off(one.from)),
        to = Math.min(length, off(one.to));
      const before = torn.get(barrier);
      if (!before) barrier.show(false);
      before?.lots.forEach((lot) => rubble.drop(lot));
      const holes = opened(before?.holes ?? [], from, to),
        lots: Lot[] = [];
      torn.set(barrier, { holes, lots });
      const keep = (lot?: Lot) => lot && lots.push(lot);
      // The side to which the car went through.
      const side = Math.sign(one.by.vx * -along[1] + one.by.vz * along[0]) || 1,
        way: Point = [-along[1] * side, along[0] * side];
      const { bend = 0 } = strengths[stuff] as Strength,
        step = length / baysIn(length, bay);
      for (const rest of standing(holes, length)) {
        const reach = Math.min(step, (rest.to - rest.from) / (rest.torn[0] && rest.torn[1] ? 2 : 1));
        const [p, q] = [rest.torn[0] ? rest.from + reach : rest.from, rest.torn[1] ? rest.to - reach : rest.to];
        if (q - p > 0.05) for (const part of parts(p, q)) keep(rubble.put(part));
        const lean = (fixed: number, loose: number) => {
          // Only beside the panels that went just now does it still swing.
          const fresh = Math.abs(loose - from) < 0.1 || Math.abs(loose - to) < 0.1;
          const angle = bend * (0.6 + 0.4 * Math.min(1, one.hard / 12)) * (0.8 + 0.4 * ((loose * 7.3) % 1));
          for (const part of parts(Math.min(fixed, loose), Math.max(fixed, loose)))
            keep(rubble.lean(part, { from: at(fixed), to: at(loose), angle, way, at: fresh ? 0 : 1 }));
        };
        if (rest.torn[0]) lean(p, rest.from);
        if (rest.torn[1]) lean(q, rest.to);
      }
      const many = Math.max(1, Math.round((to - from) / step)) * (pieces[stuff] ?? 1),
        heading = Math.atan2(-along[1], along[0]);
      for (let i = 0, u = from; i < many; i++) {
        const v = i + 1 < many ? from + ((to - from) * (i + 1 + (luck() - 0.5) * 0.6)) / many : to;
        for (const part of parts(u, v)) rubble.fling(part, heading, one);
        u = v;
      }
      return holes;
    },
    /** Whether something was knocked off its feet. */
    gone: (key: unknown) => gone.has(key),
    /** Keeps that something was bent, and how it is straightened for a new game. Later it can still break. */
    bend(key: unknown, mend: () => void) {
      bent.set(key, mend);
    },
    /** Knocks something off its feet. */
    fell(thing: Thing, one: Broken) {
      if (gone.has(thing.key)) return;
      gone.set(thing.key, thing);
      const parts = thing.parts();
      thing.show(false);
      const weight = strengths[one.frail.stuff].weight / parts.length;
      for (const part of parts) rubble.fling(part, thing.heading, one, 1, weight);
    },
    /** Has a mast fall over, and throws about what hung on it. */
    uproot(thing: Tall & { heading: number; hung: () => Part[] }, one: Broken) {
      if (gone.has(thing.key)) return;
      const hung = thing.hung();
      breaks.topple(thing, one);
      for (const part of hung) rubble.fling(part, thing.heading, one);
    },
    /** Has something tall fall over, or lean a little further each time that it is only dented. */
    topple(thing: Tall, one: Broken) {
      const { key, foot, tall, arm, moved } = thing,
        before = leaning.get(key);
      if (gone.has(key) && !before) return;
      const from = before?.fall.angle ?? 0;
      if (one.dented && from > 0.4) return;
      const stands = () => {
        thing.show(true);
        moved?.();
      };
      if (!before) {
        gone.set(key, { show: (on) => (on ? stands() : thing.show(false)) });
        thing.show(false);
      }
      before?.lots.forEach((lot) => rubble.drop(lot));
      leaning.delete(key);
      const way = before && one.dented ? before.fall.way : wayOf(one),
        lean = one.dented ? Math.min(0.45, from + 0.05 + one.hard * 0.012 * (0.8 + 0.4 * luck())) : undefined;
      const fall = falls({ foot, tall, way, hard: one.hard, arm, lean, from });
      const lots = rubble.topple(thing.parts(), fall, () => {
        lies = undefined;
        moved?.(fall);
      });
      if (!one.dented) fallen.set(key, fall);
      if (!one.dented) return;
      leaning.set(key, { fall, lots });
      // What leans is not rubble: rather than vanish it stands upright again.
      if (lots[0])
        lots[0].lost = () => {
          lots.forEach((lot) => rubble.drop(lot));
          leaning.delete(key);
          gone.delete(key);
          stands();
        };
    },
    /** Where tall things lie, for whoever has to go around them. */
    lying(): readonly Round[] {
      lies ??= [...fallen.values()].flatMap((of) => {
        const { foot, way, tall, angle } = of;
        if (angle < 1) return [];
        return Array.from({ length: Math.ceil(tall) }, (_, i) => {
          const s = (i + 0.5) * Math.sin(angle);
          return { x: foot[0] + way[0] * s, z: foot[2] + way[1] * s, radius: 0.35, vx: 0, vz: 0, of, low: true };
        });
      });
      return lies;
    },
    /** Takes away what is left standing beside holes, and what leans, as the place that it stood in goes. */
    leave() {
      for (const { lots } of [...torn.values(), ...leaning.values()]) for (const lot of lots) rubble.drop(lot);
    },
    /** All stands again. */
    mend() {
      rubble.clear();
      for (const barrier of torn.keys()) barrier.show(true);
      for (const thing of gone.values()) thing.show(true);
      for (const mend of bent.values()) mend();
      torn.clear();
      gone.clear();
      bent.clear();
      leaning.clear();
      fallen.clear();
      lies = undefined;
    },
  };
  return breaks;
}
export type Breaker = ReturnType<typeof breaker>;
