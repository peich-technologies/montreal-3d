import type { Point } from "../geo";
import { rounds, snag, type Body } from "./car.ts";
import { outline, touches, trace, type Outline, type Touch, type Touches } from "./contact.ts";
import { baysIn, breaksAt, slowedBy, strengths, type Broken, type Frail, type Strength } from "./strength.ts";
import { paceLost, paceToBreak } from "./timber.ts";

/** A tree among the posts: its number, the thickness of its trunk in centimetres and the part of the city it grows in. */
export type Rooted = { index: number; girth: number; of?: string };
/** A tree that was hit, how hard, by what, and whether it broke. */
export type Struck = Rooted & { broken: boolean; hard: number; by: Body };
/**
 * A straight piece of wall, or a post with its radius, which may not stand there all year. Someone on
 * foot walks up what is `climbed`.
 */
export type Wall = [
  ax: number,
  az: number,
  bx: number,
  bz: number,
  frail?: Frail,
  climbed?: boolean,
  /** Whether it is there now. */
  standing?: () => boolean,
];
export type Post = [
  x: number,
  z: number,
  radius: number,
  tree?: Rooted,
  standing?: () => boolean,
  frail?: Frail,
];

const cell = 16;
const key = (i: number, j: number) => i * 4096 + j;

const own = outline(),
  other = outline(),
  alone = touches(),
  none: never[] = [];
/** A walker sees over what is lower, and a camera flies over it. */
const eyeLevel = 1.45;
/** Someone on foot steps over what is lower. */
const kneeHigh = 0.45;
const overlooked = (frail?: Frail) => frail !== undefined && frail.tall < eyeLevel;

/** The hardest of the touches from `first` on. */
function hardest(list: Touches, first: number) {
  let t = list.all[first];
  for (let i = first + 1; i < list.count; i++) if (list.all[i].hard > t.hard) t = list.all[i];
  return t;
}

/** What a car cannot drive through, kept by the squares of the ground it touches. */
export function obstacles() {
  const walls = new Map<number, Wall[]>(),
    posts = new Map<number, Post[]>();
  // Trees that lie on the ground, and those hit since the last question.
  const felled = new Set<Post>();
  // Barriers of which some panels are gone, and what still stands of them.
  // Of a thing with several sides all go together, so that is known by what they share.
  const torn = new Set<Wall | Frail>(),
    remnants: Wall[] = [];
  let broken: Broken[] = [];
  /** A felled tree, or something that is not there at this time of year. */
  const gone = (p: Post) =>
    felled.has(p) || (torn.size > 0 && p[5] !== undefined && torn.has(p[5])) || p[4]?.() === false || p[5]?.standing?.() === false;
  /** A wall that is not there, or no more. */
  const down = (w: Wall) =>
    (torn.size > 0 && (torn.has(w) || (w[4] !== undefined && torn.has(w[4])))) ||
    w[4]?.standing?.() === false ||
    w[6]?.() === false;
  let hits: Struck[] = [];
  /** What came with each part of the city. */
  const owned = new Map<unknown, Set<Wall | Post>>();
  const note = (thing: Wall | Post, owner: unknown) => {
    if (owner === undefined) return;
    const all = owned.get(owner);
    if (all) all.add(thing);
    else owned.set(owner, new Set([thing]));
  };
  /** Breaks a tree that a car runs into fast enough. Says how much speed that took. */
  function snap(b: Body, post: Post, x: number, z: number) {
    const [u, v, , tree] = post;
    if (!tree) return;
    const pace = Math.hypot(b.vx, b.vz),
      away = Math.hypot(x - u, z - v) || 1;
    const into = -(b.vx * (x - u) + b.vz * (z - v)) / away;
    if (into <= 0 || Math.max(into, pace * 0.6) < paceToBreak(tree.girth, b.mass)) return;
    felled.add(post);
    const lost = Math.min(pace * 0.6, paceLost(tree.girth, b.mass));
    hits.push({ ...tree, broken: true, hard: into, by: { ...b } });
    snag(b, [u, v], lost);
    return lost;
  }
  const boundsOf = (w: Wall) => [
    Math.min(w[0], w[2]) - margin,
    Math.min(w[1], w[3]) - margin,
    Math.max(w[0], w[2]) + margin,
    Math.max(w[1], w[3]) + margin,
  ];
  /** Tears the panels that a car touches out of a barrier. Says how much speed that took. */
  function tear(b: Body, w: Wall, list: Touches, first: number) {
    const frail = w[4]!,
      strength = strengths[frail.stuff],
      { x, z, hard } = hardest(list, first);
    if (hard < breaksAt(strength, b.mass)) return dent(b, frail, [x, z], hard);
    const [ax, az, bx, bz] = w,
      length = Math.hypot(bx - ax, bz - az),
      many = frail.bay ? baysIn(length, frail.bay) : 1;
    let least = Infinity,
      most = -Infinity;
    for (let i = first; i < list.count; i++) {
      const t = list.all[i],
        along = ((t.x - ax) * (bx - ax) + (t.z - az) * (bz - az)) / length ** 2;
      least = Math.min(least, along);
      most = Math.max(most, along);
    }
    // A touch right at a post leaves the panel behind it alone.
    const inner = 0.12 / length;
    const n = Math.max(0, Math.min(many - 1, Math.floor((least + inner) * many))),
      m = Math.max(n + 1, Math.min(many, Math.ceil((most - inner) * many)));
    const at = (t: number): Point => [ax + (bx - ax) * t, az + (bz - az) * t];
    const [from, to] = [at(n / many), at(m / many)];
    torn.add(frail.whole ? frail : w);
    for (const [p, q, stands] of [[at(0), from, n > 0], [to, at(1), m < many]] as const) {
      if (!stands) continue;
      const rest: Wall = [...p, ...q, frail];
      remnants.push(rest);
      for (const all of owned.values()) if (all.has(w)) all.add(rest);
      file(walls, rest, boundsOf(rest));
    }
    broken.push({ frail, from, to, at: [x, z], hard, by: { ...b } });
    const lost = slowedBy(strength, b.mass, hard);
    snag(b, [x, z], lost);
    return lost;
  }
  /** Keeps a hit that something withstands with a dent. */
  function dent(b: Body, frail: Frail, at: Point, hard: number) {
    const { dents } = strengths[frail.stuff] as Strength;
    if (dents === undefined || hard < breaksAt({ energy: dents }, b.mass)) return;
    broken.push({ frail, from: at, to: at, at, hard, by: { ...b }, dented: true });
  }
  /** Knocks over something that stands by itself. */
  function topple(b: Body, post: Post, touch: Touch) {
    const frail = post[5]!,
      strength = strengths[frail.stuff];
    const pace = Math.max(touch.hard, Math.hypot(b.vx, b.vz) * 0.6);
    if (touch.hard <= 0) return;
    if (pace < breaksAt(strength, b.mass)) return dent(b, frail, [post[0], post[1]], touch.hard);
    felled.add(post);
    if (frail.whole) torn.add(frail);
    const at: Point = [post[0], post[1]];
    broken.push({ frail, from: at, to: at, at, hard: touch.hard, by: { ...b } });
    const lost = slowedBy(strength, b.mass, pace);
    snag(b, at, lost);
    return lost;
  }
  function file<V>(
    map: Map<number, V[]>,
    value: V,
    [x0, z0, x1, z1]: number[],
  ) {
    for (let i = Math.floor(x0 / cell); i * cell <= x1; i++)
      for (let j = Math.floor(z0 / cell); j * cell <= z1; j++) {
        const k = key(i, j),
          at = map.get(k);
        if (at) at.push(value);
        else map.set(k, [value]);
      }
  }
  // Wider than any car and as far as the camera stays behind it, so that one look at the square
  // under its middle is enough.
  const margin = 9;
  /** The nearest place with so much room around it, among all that is at least so tall. */
  function roomAt(x: number, z: number, room: number, tall: number): Point {
    const k = key(Math.floor(x / cell), Math.floor(z / cell));
    const passes = (frail?: Frail) => frail !== undefined && frail.tall < tall;
    const from = (u: number, v: number, least: number) => {
      const d = Math.hypot(x - u, z - v);
      if (d >= least || !d) return;
      x = u + ((x - u) / d) * least;
      z = v + ((z - v) / d) * least;
    };
    for (const p of posts.get(k) ?? none) if (!gone(p) && !passes(p[5])) from(p[0], p[1], p[2] + room);
    for (const w of walls.get(k) ?? none) {
      if (passes(w[4]) || down(w) || (tall === kneeHigh && w[5])) continue;
      const [ax, az, bx, bz] = w;
      const ex = bx - ax,
        ez = bz - az;
      const t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez);
      const on = Math.max(0, Math.min(1, t));
      from(ax + ex * on, az + ez * on, room);
    }
    return [x, z];
  }
  /** How far a straight line goes before a wall ends it, as a share of its length. */
  function look(from: Point, to: Point, skips: (w: Wall) => boolean) {
    let share = 1;
    const dx = to[0] - from[0],
      dz = to[1] - from[1];
    const k = key(Math.floor(from[0] / cell), Math.floor(from[1] / cell));
    for (const w of walls.get(k) ?? []) {
      if (skips(w) || down(w)) continue;
      const [ax, az, bx, bz] = w;
      const ex = bx - ax,
        ez = bz - az;
      const cross = dx * ez - dz * ex;
      if (Math.abs(cross) < 1e-9) continue;
      const t = ((ax - from[0]) * ez - (az - from[1]) * ex) / cross,
        s = ((ax - from[0]) * dz - (az - from[1]) * dx) / cross;
      if (t > 0 && t < share && s >= 0 && s <= 1) share = t;
    }
    return share;
  }
  return {
    /** `owner` is the part of the city that a thing comes and goes with. */
    outline(ring: Point[], owner?: unknown) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        if (a[0] === b[0] && a[1] === b[1]) return;
        this.wall([a[0], a[1], b[0], b[1]], owner);
      });
    },
    wall(w: Wall, owner?: unknown) {
      note(w, owner);
      file(walls, w, boundsOf(w));
    },
    post(p: Post, owner?: unknown) {
      note(p, owner);
      const r = p[2] + margin;
      file(posts, p, [p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
    },
    /** Takes away what came with a part of the city. */
    leave(owner: unknown) {
      const all = owned.get(owner);
      if (!all) return;
      owned.delete(owner);
      const without = <V extends Wall | Post>(map: Map<number, V[]>) => {
        for (const [k, here] of map) {
          const kept = here.filter((thing) => !all.has(thing));
          if (kept.length === here.length) continue;
          if (kept.length) map.set(k, kept);
          else map.delete(k);
        }
      };
      without(walls);
      without(posts);
      for (const thing of all) {
        felled.delete(thing as Post);
        torn.delete(thing as Wall);
        // What they share: a wall has it fifth, a post sixth.
        for (const frail of [thing[4], thing[5]]) torn.delete(frail as Frail);
      }
      remnants.splice(0, Infinity, ...remnants.filter((rest) => !all.has(rest)));
    },
    /** Whether a post stands within so many metres of a place. */
    posted: (x: number, z: number, room: number) =>
      posts
        .get(key(Math.floor(x / cell), Math.floor(z / cell)))
        ?.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + room && !gone(p)) ?? false,
    /** The trees that were hit since this was last asked. */
    struck() {
      const all = hits;
      if (all.length) hits = [];
      return all;
    },
    /** What gave way since this was last asked. */
    broken() {
      const all = broken;
      if (all.length) broken = [];
      return all;
    },
    /** Every felled tree and all that was broken stands again. */
    stand() {
      felled.clear();
      torn.clear();
      const rest = new Set(remnants.splice(0));
      if (rest.size)
        for (const [k, all] of walls) if (all.some((w) => rest.has(w))) walls.set(k, all.filter((w) => !rest.has(w)));
      hits = [];
      broken = [];
    },
    /**
     * Adds what a car touches here to a list. What breaks is not in it: `broke` hears of its touch.
     * Returns the speed that all of it took.
     */
    gather(b: Body, shape: Outline, list: Touches, broke?: (touch: Touch, lost: number) => void) {
      const k = key(Math.floor(b.x / cell), Math.floor(b.z / cell));
      let lost = 0;
      for (const post of posts.get(k) ?? none) {
        const [x, z, r, tree] = post;
        if (Math.abs(x - b.x) + Math.abs(z - b.z) >= 9 || gone(post)) continue;
        const before = list.count;
        if (!list.post(b, shape, x, z, r)) continue;
        const touch = list.all[before];
        if (!tree && !post[5]) continue;
        // The part of the car that meets it, as far from the trunk as the trunk is thick.
        const taken = tree ? snap(b, post, touch.x + touch.nx * r, touch.z + touch.nz * r) : topple(b, post, touch);
        if (taken !== undefined) {
          lost = Math.max(lost, taken);
          list.keep(before);
          broke?.(touch, taken);
        } else if (tree && touch.hard > 2) hits.push({ ...tree, broken: false, hard: touch.hard, by: { ...b } });
      }
      const near = walls.get(k) ?? none;
      // What is left of a torn barrier joins this list behind the others.
      for (let i = 0, n = near.length; i < n; i++) {
        const w = near[i],
          before = list.count;
        if (down(w)) continue;
        if (!list.wall(b, shape, w[0], w[1], w[2], w[3]) || !w[4]) continue;
        const taken = tear(b, w, list, before);
        if (taken === undefined) continue;
        const touch = hardest(list, before);
        lost = Math.max(lost, taken);
        list.keep(before);
        broke?.(touch, taken);
      }
      return lost;
    },
    /** Pushes a car out of all it touches. Returns the hardest knock. */
    meet(b: Body) {
      trace(own, b);
      alone.clear();
      let hardest = this.gather(b, own, alone);
      for (let i = 0; i < alone.count; i++) hardest = Math.max(hardest, alone.all[i].hard);
      if (alone.count) alone.solve();
      return hardest;
    },
    /** The nearest place with so much room around it, for something light like a camera, which flies over low things. */
    clear: (x: number, z: number, room: number) => roomAt(x, z, room, eyeLevel),
    /** The nearest place with so much room around it for someone on foot, whom low barriers stop too. */
    hold: (x: number, z: number, room: number) => roomAt(x, z, room, kneeHigh),
    /** How far a straight look goes before a wall ends it, as a share of its length. */
    sight: (from: Point, to: Point, onFoot = false) => look(from, to, (w) => overlooked(w[4]) || (onFoot && w[5] === true)),
    /** The same up to the first house, over everything that gives way or is climbed. */
    house: (from: Point, to: Point) => look(from, to, (w) => w[4] !== undefined || w[5] === true),
  };
}
export type Obstacles = ReturnType<typeof obstacles>;

/** Two cars that overlap push each other apart. Returns how hard they met. */
export function bump(a: Body, b: Body) {
  trace(own, a);
  trace(other, b);
  alone.clear();
  if (!alone.cars(a, own, b, other)) return 0;
  alone.solve();
  return Math.max(alone.all[0].hard, alone.count > 1 ? alone.all[1].hard : 0);
}
