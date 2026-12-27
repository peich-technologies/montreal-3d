import type { Point } from "../geo.ts";
import { blind, crossingTime, figureOf, walkLeft } from "./lights.ts";
import { onWay, type Footway, type Footways, type Onward } from "./footways.ts";
import { pointAt, turnBetween } from "./path.ts";
import type { Round } from "./traffic.ts";

export type Move =
  | ("walk" | "idle" | "run" | "ride" | "sit" | "talk" | "phone")
  // Around a car that comes too close, or a fall.
  | ("back" | "bruised" | "dust" | "angry" | "call" | "film" | "crouch");
/** All ways round a place, as a kerb may run slantwise. */
const allRound = Array.from({ length: 8 }, (_, k): Point => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
/** What someone does about a car that comes at them. */
type Alarm = {
  /** Seconds since they could see it, and since it is no danger any more. */
  t: number;
  calm: number;
  /** The way out, as a heading. */
  out: number;
  /** Steps back with the eyes on the car, instead of running. */
  back: boolean;
  dash: number;
  leapt?: boolean;
};
export type Walker = {
  slot: number;
  /** Which of the people it is. */
  who: number;
  way: Footway;
  back: boolean;
  /** Whether it goes over the crossing that it is on, instead of still being before the road. */
  goes?: boolean;
  /** Where it waits to cross, how far that is to the right of the way and behind the kerb, and the road before it. */
  stand?: {
    x: number;
    z: number;
    aside: number;
    behind: number;
    heading: number;
    there: boolean;
    road: Point[];
    /** How near it has come to that place, and for how many seconds it has not come nearer. */
    nearest?: number;
    tried?: number;
  };
  /** Where on the road it does not get on, and for how many seconds. */
  held?: { x: number; z: number; t: number };
  /** How far to the right it walks where it does not cross. */
  usual?: number;
  /** The rest of a crossing in several legs. */
  then?: Onward;
  /** Metres along the way, and metres per second when nothing hinders. */
  s: number;
  pace: number;
  /** Metres to the right of the middle of the way. */
  side: number;
  /** The same before it went around a car that stands on the crossing. */
  line?: number;
  /** Where its way was, and how far it was driven off it. */
  hx: number;
  hz: number;
  dx: number;
  dz: number;
  x: number;
  z: number;
  heading: number;
  /** What it does, since when, and what it did before. */
  move: Move;
  since: number;
  before: Move;
  /** Metres or seconds into the movement. */
  gone: number;
  waits: number;
  /** How long it takes them to act, in seconds. */
  nerve: number;
  /** Children, and whoever has one with them, see a car in time and are quick. */
  safe?: boolean;
  alarm?: Alarm;
  /** Throws themselves out of the way, this fast. */
  leap?: Point;
  /** Pushed this way by someone, for so many seconds since. */
  reel?: { x: number; z: number; t: number; hard: number };
  /** Lies on the ground or gets up, and is moved by the fall. */
  down?: boolean;
  /** Something to look at, and what to do meanwhile, for so many seconds. They may walk closer to it. */
  watch?: { x: number; z: number; how: Move; left: number; to?: Point };
  /** Left their way, and walks straight back to it. */
  strays?: boolean;
  /** Walks this way since a fall. */
  limps?: boolean;
  /** Stands there for good, like at a bus stop. */
  stays: boolean;
  /** What it does while it stays or waits. */
  rest: Move;
  /** Who it walks along with, and how many metres to the left of them and behind them. */
  mate?: Walker;
  abreast: number;
  behind: number;
  /** The people it stands and talks with, whom others go around as one. */
  circle?: readonly Walker[];
  /** How fast it went a moment ago. */
  went: number;
  /** Someone who walks along with it is far behind. */
  misses?: boolean;
};

/** Whoever is touched by a car that is faster than this falls, in metres a second. */
export const struck = 2.4;
/** How far apart those who walk together get before one waits for the other, in metres. */
const together = 4;
/** How far beside a crossing people walk to get around a car, in metres. */
const widest = 4;
const strides: ReadonlySet<Move> = new Set(["walk", "run", "back", "bruised"]);

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Metres from their place at which someone is there. */
const arrived = 0.12;

/** People on the sidewalks. They mind the lights, and jump aside for a car. */
export function walkers(
  ways: Footways,
  luck: () => number = Math.random,
  /** Whether someone can step straight from one place to another. */
  free: (from: Point, to: Point) => boolean = () => true,
) {
  const all = new Set<Walker>();

  function onwards(w: Walker): Onward {
    if (w.then) return w.then;
    const id = w.way.ends[w.back ? 0 : 1];
    const choices = ways
      .from(id)
      .filter(({ way }) => way !== w.way)
      .map((o) => ({
        ...o,
        weight: o.way.across ? 0.8 : o.way.path.long < 34 ? 1.4 : 1,
      }));
    if (!choices.length) return { way: w.way, back: !w.back };
    let pick = luck() * choices.reduce((sum, c) => sum + c.weight, 0);
    return choices.find((c) => (pick -= c.weight) <= 0) ?? choices[0];
  }
  /** Metres along a crossing at which the road begins and ends for a walker. */
  function roadOf({ way, back }: Walker): [number, number] {
    const [a, b] = way.across!.kerbs;
    return back ? [b, way.path.long - a] : [a, way.path.long - b];
  }
  const paceOver = (w: Walker) => w.pace * 1.15 * (w.limps ? 0.62 : 1);
  /** Whether a walker sets out across a street now. Someone who comes from the other half of it goes on. */
  function crosses(w: Walker, onwards: boolean, clock: number, rounds: Round[]) {
    const { way, back } = w;
    const { turn, group } = way.across!;
    const [from, to] = roadOf(w),
      long = to - from;
    // Some parts of a crosswalk only lead over an island.
    if (long <= 0) return true;
    const lit = turn && !blind(turn);
    if (lit) {
      const left = walkLeft(turn, 1 - group, clock);
      const fits = long / (paceOver(w) * 1.1) < left - 1;
      // The figure still shows when they are on the road.
      const soon = 0.6 + (1.6 + (w.stand?.behind ?? 0)) / w.pace;
      const starts = figureOf(turn, 1 - group, clock + soon) === "walk" && left > 0 && (fits || left > crossingTime - 3);
      if (!starts && !(onwards && fits)) return false;
    }
    const [ax, az] = onWay(way, from, back),
      [bx, bz] = onWay(way, to, back);
    return rounds.every((r) => {
      const pace = Math.hypot(r.vx, r.vz);
      if (pace < (lit ? 3 : 1.2)) return true;
      // How soon it reaches the line that the walker takes.
      const cross = r.vx * (bz - az) - r.vz * (bx - ax);
      if (Math.abs(cross) < 1e-6) return true;
      const t = ((ax - r.x) * (bz - az) - (az - r.z) * (bx - ax)) / cross,
        at = ((ax - r.x) * r.vz - (az - r.z) * r.vx) / cross;
      return t < 0 || t > (lit ? 1.2 : 3.2 + (long / 1.4) * 0.6) || at < -0.25 || at > 1.25;
    });
  }
  /** Whether a place is on the road or a hand from it. Nobody stands on their place to the centimetre. */
  const wet = ([x, z]: Point) =>
    [[0, 0], ...allRound.map(([a, b]) => [a * arrived, b * arrived])].some(([a, b]) => ways.road(x + a, z + b));
  /** A free place behind the kerb for someone who has to wait, and for those with them. */
  function standFor(w: Walker, line: number): NonNullable<Walker["stand"]> {
    const { way, back } = w;
    const [from, to] = roadOf(w);
    const [x, z] = onWay(way, line, back),
      [u, v] = onWay(way, line + 0.5, back);
    const heading = Math.atan2(z - v, u - x),
      c = Math.cos(heading),
      s = -Math.sin(heading);
    const at = (aside: number, behind: number): Point => [x - s * aside - c * behind, z + c * aside - s * behind];
    // An island has less room than a sidewalk.
    const wide = ways.stands(x, z);
    const mates = [...all].filter((o) => o.mate === w);
    const others = [...all].filter((o) => o !== w && o.mate !== w && Math.hypot(o.x - x, o.z - z) < 5);
    const fits = (aside: number, behind: number) => {
      const [p, q] = at(aside, behind);
      if (wet([p, q]) || (wide && !ways.stands(p, q))) return false;
      return others.every((o) => Math.hypot((o.stand ?? o).x - p, (o.stand ?? o).z - q) > 0.68);
    };
    const places = (wide ? [0, 0.75, 1.5] : [0, 0.6]).flatMap((behind) =>
      (wide ? [0, 0.7, -0.7, 1.3, -1.3] : [0, 0.7, -0.7]).map((aside) => ({
        aside,
        behind: behind + luck() * 0.15,
        cost: behind + Math.abs(aside) * 0.5 + luck() * 0.9,
      })),
    );
    places.sort((a, b) => a.cost - b.cost);
    // Where it is full, they stand as far from the others as they can.
    const roomAt = ({ aside, behind }: (typeof places)[number]) => {
      const [p, q] = at(aside, behind);
      return Math.min(...others.map((o) => Math.hypot((o.stand ?? o).x - p, (o.stand ?? o).z - q)));
    };
    // Never on the road, though, but further back if need be.
    const dry = [...places, ...[2.2, 3, 4].map((behind) => ({ aside: 0, behind, cost: 9 }))].filter((p) => !wet(at(p.aside, p.behind)));
    const { aside, behind } =
      places.find((p) => fits(p.aside, p.behind) && mates.every((o) => Math.abs(p.aside - o.abreast) < 1.5 && fits(p.aside - o.abreast, p.behind + o.behind))) ??
      (dry.length ? dry : places).reduce((a, b) => (roomAt(b) > roomAt(a) ? b : a));
    const road: Point[] = [];
    for (let d = from + 0.8; d < to; d += 2) road.push(onWay(way, d, back));
    const [p, q] = at(aside, behind);
    return { x: p, z: q, aside, behind, heading, there: false, road };
  }
  /** East, south and radius of everything round on the street. */
  let spots = new Float64Array(0);
  /**
   * How far to the right someone on the road walks to get around the cars that stand there, and
   * whether they are far enough aside to go on.
   */
  function around(w: Walker, line: number, rounds: Round[]) {
    const [x, z] = onWay(w.way, w.s, w.back),
      [u, v] = onWay(w.way, w.s + 0.6, w.back);
    const long = Math.hypot(u - x, v - z) || 1,
      c = (u - x) / long,
      s = (v - z) / long;
    const taken: [from: number, to: number][] = [];
    let near = false;
    for (const r of rounds) {
      // People step aside for each other.
      if (r.radius < 0.4 || r.asks) continue;
      const ahead = (r.x - x) * c + (r.z - z) * s,
        aside = (r.z - z) * c - (r.x - x) * s,
        room = r.radius + 0.36;
      if (ahead < -room || ahead > room + 1.8 || Math.abs(aside) > widest + room) continue;
      // Nobody walks around what moves.
      if (Math.hypot(r.vx, r.vz) > 0.5) continue;
      taken.push([aside - room, aside + room]);
      if (ahead < room + 0.25 && Math.abs(aside - w.side) < room - 0.05) near = true;
    }
    if (!taken.length) return { side: line, near };
    const free = (side: number) => taken.every(([from, to]) => side <= from + 1e-6 || side >= to - 1e-6);
    const cost = (side: number) => Math.abs(side - w.side) + 0.3 * Math.abs(side - line);
    const places = [line, ...taken.flat()].filter((side) => Math.abs(side) <= widest && free(side));
    // Where there is no way around, they squeeze through.
    if (!places.length) return { side: w.side, near: false };
    return { side: places.reduce((a, b) => (cost(b) < cost(a) ? b : a)), near };
  }
  /** Whether a car that moves is right before someone on the road, who lets it pass. */
  function passing(w: Walker, rounds: Round[]) {
    const c = Math.cos(w.heading),
      s = -Math.sin(w.heading);
    return rounds.some((r) => {
      if (r.radius < 0.4 || r.asks || Math.hypot(r.vx, r.vz) < 0.5) return false;
      const ahead = (r.x - w.x) * c + (r.z - w.z) * s,
        aside = (r.z - w.z) * c - (r.x - w.x) * s;
      return ahead > 0 && ahead < r.radius + 0.9 && Math.abs(aside) < r.radius + 0.36;
    });
  }
  function go(w: Walker, move: Move) {
    if (w.move === move) return;
    w.before = w.move;
    w.move = move;
    w.since = 0;
    w.gone = 0;
  }

  /**
   * What comes at a place within so many seconds: on which side of its way that is, in how many
   * seconds it is there, how far it is to get clear, and the direction that it comes along.
   */
  function comes(x: number, z: number, threats: Round[], within: number) {
    let found: { side: 1 | -1; soon: number; need: number; from: Point } | undefined;
    for (const r of threats) {
      const fast = Math.hypot(r.vx, r.vz),
        ux = r.vx / fast,
        uz = r.vz / fast;
      const ahead = (x - r.x) * ux + (z - r.z) * uz,
        aside = (z - r.z) * ux - (x - r.x) * uz,
        soon = Math.max(0, ahead - r.radius) / fast;
      const need = r.radius + 0.75 - Math.abs(aside);
      if (ahead < -0.5 || ahead > fast * within + 1.5 || need < 0 || (found && found.soon <= soon)) continue;
      found = { side: aside < 0 ? (-1 as const) : (1 as const), soon, need, from: [ux, uz] };
    }
    return found;
  }

  function step(w: Walker, dt: number, clock: number, rounds: Round[], threats: Round[]) {
    w.since += dt;
    const [ox, oz] = [w.x, w.z];
    let pace = w.stays ? 0 : w.pace * (w.limps ? 0.62 : 1);
    if (w.alarm || w.watch || w.reel) pace = 0;
    if (w.misses && !w.goes) w.waits = Math.max(w.waits, 0.4);
    if (w.waits > 0) {
      w.waits -= dt;
      pace = 0;
    }
    // The way does not go on alone: who was held up comes back to it first.
    // On the road the way goes on, so that they get past a car that stands across it.
    if (!w.stand && (w.strays || Math.hypot(w.dx, w.dz) > (w.goes ? 4.5 : 2))) pace = 0;
    const { across } = w.way;
    if (pace && across && w.goes) {
      pace *= 1.15;
      const { turn, group } = across;
      if (turn && !blind(turn)) {
        // Whoever is still on the road when the hand blinks makes haste.
        const left = walkLeft(turn, 1 - group, clock);
        if (figureOf(turn, 1 - group, clock) !== "walk") pace *= 1.12;
        pace = Math.max(pace, Math.min(2.1, (roadOf(w)[1] - w.s) / Math.max(0.5, left - 1)));
      }
    }
    if (pace && across && w.goes && !w.mate && passing(w, rounds)) pace = 0;
    const long = w.way.path.long;
    const { mate } = w;
    /** Metres a second along the way, of all that they walk. */
    let onward = pace;
    const past = pace && across && w.goes && !mate ? around(w, w.line ?? w.side, rounds) : undefined;
    if (past && (past.side !== w.side || w.line !== undefined)) {
      w.line ??= w.side;
      const aside = past.side - w.side;
      w.side += Math.max(-1, Math.min(1, aside / (pace * dt))) * pace * dt * (past.near ? 1 : 0.7);
      if (past.near) onward = 0;
      else if (Math.abs(aside) > 0.02) onward *= 0.7;
      else if (past.side === w.line) w.line = undefined;
    }
    if (mate) {
      // Goes where the other one goes.
      const { way, back, goes, stand } = mate;
      const same = way === w.way && back === w.back;
      const at = Math.max(0, mate.s - w.behind),
        beside = mate.side - w.abreast;
      pace = mate.went;
      const past = same && goes && pace && way.across ? around(w, beside, rounds) : undefined;
      if (past && past.side !== beside) {
        const most = Math.max(1, pace) * 1.3 * dt;
        w.side += Math.max(-most, Math.min(most, past.side - w.side));
        if (!past.near) w.s = Math.min(at, w.s + most);
      } else Object.assign(w, { s: at, side: beside });
      Object.assign(w, { way, back, goes });
      if (!stand) w.stand = undefined;
      else if (w.stand?.road !== stand.road) {
        const c = Math.cos(stand.heading),
          s = -Math.sin(stand.heading);
        const at = (left: number, behind: number) => ({ x: stand.x + s * left - c * behind, z: stand.z - c * left - s * behind });
        const beside = at(w.abreast, w.behind);
        w.stand = { ...stand, ...(ways.road(beside.x, beside.z) ? at(0, 0.7) : beside), there: false };
      }
    } else if (pace && w.s + onward * dt > long) {
      const next = onwards(w);
      const crossed = w.goes && across && roadOf(w)[1] > roadOf(w)[0];
      w.s += onward * dt - long;
      Object.assign(w, { way: next.way, back: next.back, then: next.then });
      // Halfway over a street, they go on when there is time.
      w.goes = Boolean(crossed && w.way.across && crosses(w, true, clock, rounds));
      w.line = undefined;
      if (!w.way.across && w.usual !== undefined) {
        w.side = w.usual;
        w.usual = undefined;
      }
    } else if (pace && across && !w.goes) {
      const line = Math.max(0, roadOf(w)[0] - 0.55);
      if (w.s + pace * dt < line) w.s += pace * dt;
      else if (crosses(w, false, clock, rounds)) {
        w.goes = true;
        w.usual ??= w.side;
        // They go straight on from where they stand.
        if (w.stand?.there) {
          w.s = line - w.stand.behind;
          w.side = w.stand.aside;
        }
        w.stand = undefined;
      } else {
        w.s = line;
        w.stand ??= standFor(w, line);
        w.waits = 0.3 + luck() * 0.6;
        pace = 0;
      }
    } else w.s += onward * dt;

    const here = onWay(w.way, w.s, w.back),
      there = onWay(w.way, w.s + 0.6, w.back);
    let way = Math.atan2(here[1] - there[1], there[0] - here[0]);
    const c = Math.cos(way),
      s = -Math.sin(way);
    // Off the line that everyone would take.
    const home: Point = [here[0] - s * w.side, here[1] + c * w.side];
    // Where the way turns at once, the walker takes a few steps to follow.
    const moved = Math.hypot(home[0] - w.hx, home[1] - w.hz),
      most = pace * dt * 1.3;
    if (moved > most + 1e-4) {
      w.dx -= (home[0] - w.hx) * (1 - most / moved);
      w.dz -= (home[1] - w.hz) * (1 - most / moved);
    }
    [w.hx, w.hz] = home;
    const x = home[0] + w.dx,
      z = home[1] + w.dz;
    // Everything here moves someone along the way their feet point, never sideways.
    const along = (heading: number, metres: number) => {
      w.dx += Math.cos(heading) * metres;
      w.dz -= Math.sin(heading) * metres;
    };
    let turns = 7,
      does: Move | undefined;
    const danger = comes(x, z, threats, w.safe ? 3 : 1.6);
    if (danger && !w.alarm) w.alarm = { t: 0, calm: 0, out: w.heading, back: false, dash: 0 };
    const { alarm, watch } = w;
    if (alarm || watch) w.strays = true;
    if (alarm) {
      alarm.t += dt;
      const acts = alarm.t > (w.safe ? 0.05 : w.nerve);
      if (danger) {
        const { side, soon, need, from } = danger;
        alarm.calm = 0;
        if (acts && !alarm.dash) {
          const out = (sign: number) => Math.atan2(-from[0] * sign, -from[1] * sign);
          let sign: number = side;
          const to = (sign: number): Point => [x - from[1] * sign * 1.4, z + from[0] * sign * 1.4];
          if (!free([x, z], to(sign)) && free([x, z], to(-sign))) sign = -sign;
          alarm.out = out(sign);
          // Whoever already looks at it from its side only steps back.
          alarm.back = need < 1.1 && soon > 0.5 && Math.cos(turnBetween(w.heading, alarm.out)) < -0.2;
        }
        if (acts) {
          alarm.dash = Math.min(alarm.back ? 2 : w.safe ? 5.4 : 4.4, alarm.dash + (w.safe ? 14 : 6.5) * dt);
          if (!w.safe && !alarm.leapt && need > 0.35 && soon < 0.5 && soon > 0.12) {
            alarm.leapt = true;
            if (w.nerve < 1) w.leap = [Math.cos(alarm.out) * 4, -Math.sin(alarm.out) * 4];
          }
        }
      } else {
        alarm.calm += dt;
        alarm.dash = Math.max(0, alarm.dash - 7 * dt);
        if (alarm.calm > 1 + w.nerve * 0.5) w.alarm = undefined;
      }
      if (alarm.dash > 0) {
        way = alarm.back ? alarm.out + Math.PI : alarm.out;
        turns = 15;
        const eases = Math.max(0, Math.cos(turnBetween(w.heading, way)));
        along(w.heading, alarm.dash * eases * dt * (alarm.back ? -1 : 1));
        does = alarm.back ? "back" : "run";
      } else {
        // Startled, they look at what comes, or after it.
        const near = threats.reduce<Round | undefined>(
          (best, r) => (!best || Math.hypot(r.x - x, r.z - z) < Math.hypot(best.x - x, best.z - z) ? r : best),
          undefined,
        );
        way = near ? Math.atan2(z - near.z, near.x - x) : w.heading;
        does = "idle";
      }
    } else if (w.reel) {
      const { reel } = w;
      reel.t += dt;
      // A few quick steps catch the push.
      const share = Math.max(0, 1 - reel.t / 0.55);
      w.dx += reel.x * reel.hard * share * dt;
      w.dz += reel.z * reel.hard * share * dt;
      way = w.heading;
      does = share ? "bruised" : "idle";
      w.strays = true;
      if (reel.t > 0.8) w.reel = undefined;
    } else if (watch) {
      watch.left -= dt;
      if (watch.left <= 0) w.watch = undefined;
      const [tx, tz] = watch.to ?? [x, z],
        far = Math.hypot(tx - x, tz - z);
      if (far > 0.3) {
        way = Math.atan2(z - tz, tx - x);
        along(w.heading, Math.min(far, 1.7 * dt) * Math.max(0, Math.cos(turnBetween(w.heading, way))));
        does = "walk";
      } else {
        way = Math.atan2(z - watch.z, watch.x - x);
        does = watch.how;
      }
    } else if (w.stand) {
      const { stand } = w;
      const dx = stand.x - x,
        dz = stand.z - z,
        far = Math.hypot(dx, dz);
      if (far < arrived) {
        stand.there = true;
        w.strays = false;
      } else if (far > 0.4 || (stand.there && ways.road(x, z))) stand.there = false;
      if (!stand.there) {
        if (far < (stand.nearest ?? Infinity) - 0.05) [stand.nearest, stand.tried] = [far, 0];
        else stand.tried = (stand.tried ?? 0) + dt;
        // Others stand in the way. Nobody pushes through them: this is as good a place to wait.
        if (stand.tried! > 0.8 && !wet([x, z])) {
          const c = Math.cos(stand.heading),
            s = -Math.sin(stand.heading);
          stand.aside += dx * s - dz * c;
          stand.behind += dx * c + dz * s;
          Object.assign(stand, { x, z, there: true, nearest: undefined, tried: 0 });
        }
      }
      if (stand.there) {
        // They face the other side and its signal, and shift now and then.
        way = stand.heading + Math.sin(clock * 0.31 + w.slot * 2.4) * 0.22;
        turns = 3;
        does = w.rest;
      } else {
        way = Math.atan2(-dz, dx);
        along(w.heading, Math.min(far, w.pace * dt) * Math.max(0, Math.cos(turnBetween(w.heading, way))));
        does = "walk";
      }
    } else {
      const off = Math.hypot(w.dx, w.dz);
      if (off < 0.3) w.strays = false;
      if (off > 0.02) {
        let by = off > 0.7 ? 1.1 : 0.4;
        if (w.strays && off > 0.3) {
          // They first turn round, and then walk straight back.
          way = Math.atan2(w.dz, -w.dx);
          by = 1.25 * Math.max(0, Math.cos(turnBetween(w.heading, way)));
        }
        if (off > 0.7 || w.strays) pace = Math.max(pace, 1.1);
        const back = Math.min(1, (by * dt) / off);
        w.dx -= w.dx * back;
        w.dz -= w.dz * back;
      }
    }
    const astray = !w.alarm && Math.hypot(w.dx, w.dz) > 0.7;
    // Whoever others keep from getting off the road squeezes through between them.
    const caught = w.stand && !w.stand.there && wet([x, z]) ? Math.min(0.32, (w.stand.tried ?? 0) * 0.4) : 0;
    // Nobody walks through a car or through someone else.
    for (let k = 0; k < rounds.length; k++) {
      const dx = home[0] + w.dx - spots[3 * k],
        dz = home[1] + w.dz - spots[3 * k + 1],
        most = spots[3 * k + 2] + 0.3;
      // Nearly everything is farther away than anyone ever needs.
      if (dx * dx + dz * dz >= most * most) continue;
      const r = rounds[k];
      const // Between two that stand close, someone on the road turns sideways and squeezes through.
        room = r.radius + 0.3 - (r.radius < 0.3 ? caught : 0) - (Math.hypot(r.vx, r.vz) > 0.5 ? 0 : Math.max(0, Math.min(r.radius + 0.3, ((w.held?.t ?? 0) - 5) * 0.3))),
        square = dx * dx + dz * dz;
      if (square >= room * room || r.of === w || !square) continue;
      // A car that comes too fast is not walked around.
      if (!w.safe && Math.hypot(r.vx, r.vz) > struck) continue;
      if (w.circle && (r.of === w.circle || w.circle.includes(r.of as Walker))) continue;
      // Those who go together walk close to each other.
      const theirs = (r.of as Walker | undefined)?.mate;
      if (mate ? r.of === mate || theirs === mate : theirs === w) continue;
      const d = Math.sqrt(square);
      // Two who meet pass each other on the right.
      const ux = dx / d + s * -0.35 * (pace ? 1 : 0),
        uz = dz / d + c * 0.35 * (pace ? 1 : 0);
      w.dx += ux * (room - d);
      w.dz += uz * (room - d);
      // Who was left behind on the other side of a car walks around it.
      if (astray) {
        w.dx -= (dz / d) * 1.3 * dt;
        w.dz += (dx / d) * 1.3 * dt;
      }
    }
    w.x = home[0] + w.dx;
    w.z = home[1] + w.dz;
    w.went = does ? 0 : pace;
    const [mx, mz] = [w.x - ox, w.z - oz],
      fast = dt > 0 ? Math.hypot(mx, mz) / dt : 0;
    if (!w.goes) w.held = undefined;
    else if (w.held && Math.hypot(w.x - w.held.x, w.z - w.held.z) < 1.5) w.held.t += dt;
    else w.held = { x: w.x, z: w.z, t: 0 };
    // The feet point where the body really goes.
    if (!does && !w.strays && pace > 0.1 && fast > 0.4 && fast < 4)
      way += Math.max(-1.2, Math.min(1.2, turnBetween(way, Math.atan2(-mz, mx))));
    w.heading += turnBetween(w.heading, way) * ease(turns, dt);
    if (does) go(w, does);
    else if (pace > 0.1) go(w, w.limps ? "bruised" : "walk");
    // A short pause in one's stride is no stop.
    else if (w.waits > 0.25 || w.stays) go(w, w.rest);
    w.gone += strides.has(w.move) ? Math.min(6, fast) * dt : dt;
  }

  return {
    all,
    add(
      slot: number,
      who: number,
      way: Footway,
      s: number,
      back: boolean,
    ): Walker {
      const [x, z] = onWay(way, s, back),
        [u, v] = onWay(way, s + 0.6, back);
      const heading = Math.atan2(z - v, u - x),
        side = 0.05 + luck() * 0.35;
      const hx = x + Math.sin(heading) * side,
        hz = z + Math.cos(heading) * side;
      const w: Walker = {
        slot,
        who,
        way,
        back,
        s,
        pace: 1.15 + luck() * 0.4,
        side,
        hx,
        hz,
        dx: 0,
        dz: 0,
        x: hx,
        z: hz,
        heading,
        move: "walk",
        before: "walk",
        since: 9,
        gone: luck() * 9,
        waits: 0,
        // Most are quick, and a few have their mind elsewhere.
        nerve: 0.18 + luck() ** 2 * 1.5,
        stays: false,
        rest: "idle",
        abreast: 0,
        behind: 0,
        went: 0,
      };
      all.add(w);
      return w;
    },
    /** Someone who waits at one place. */
    post(slot: number, who: number, [x, z]: Point, heading: number, rest: Move = "idle") {
      const c = Math.cos(heading),
        s = -Math.sin(heading);
      const spot: Footway = {
        path: {
          points: [
            [x, z],
            [x + c, z + s],
          ],
          at: [0, 1],
          long: 1,
        },
        ends: [-1, -1],
      };
      const w = this.add(slot, who, spot, 0, false);
      w.stays = true;
      w.side = 0;
      [w.hx, w.hz] = [w.x, w.z] = [x, z];
      w.move = w.before = w.rest = rest;
      return w;
    },
    /** Someone who walks along with another one. */
    join(slot: number, who: number, mate: Walker, abreast: number, behind: number) {
      const w = this.add(slot, who, mate.way, mate.s, mate.back);
      const c = Math.cos(mate.heading),
        s = -Math.sin(mate.heading);
      Object.assign(w, { mate, abreast, behind, side: mate.side - abreast });
      w.hx = w.x = mate.x + s * abreast - c * behind;
      w.hz = w.z = mate.z - c * abreast - s * behind;
      return w;
    },
    /** Makes one circle of people who stand and talk. */
    gather(circle: readonly Walker[]) {
      for (const w of circle) w.circle = circle;
    },
    /**
     * The sidewalks are laid out anew, as when more of the city comes up. Everyone goes on along the
     * way that is where theirs was. Hands back those who have none any more.
     */
    relay(next: Footways, reach: number) {
      ways = next;
      const near = new Map<string, Footway>(),
        file = (way: Footway) => void near.set(placeOf(way), way);
      const learn = (x: number, z: number) => {
        for (const way of next.near(x, z, reach)) {
          file(way);
          for (const end of way.ends)
            for (const on of next.from(end)) for (let o: Onward | undefined = on; o; o = o.then) file(o.way);
        }
      };
      const lost: Walker[] = [];
      for (const w of all) {
        if (w.stays) continue;
        w.then = undefined;
        let way = near.get(placeOf(w.way));
        if (!way) {
          learn(w.x, w.z);
          way = near.get(placeOf(w.way));
        }
        if (!way) {
          lost.push(w);
          continue;
        }
        // It may have been laid from its other end.
        const [a, b] = [w.way, way].map(({ path }) => pointAt(path, 0));
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > way.path.long / 2) w.back = !w.back;
        w.way = way;
      }
      return lost;
    },
    leave(w: Walker) {
      all.delete(w);
      for (const o of all) if (o.mate === w) all.delete(o);
    },
    /**
     * Everyone goes on for a moment. `street` is what moves or stands there, and `threats` what
     * comes at people.
     */
    advance(dt: number, clock: number, street: Round[], threats: Round[]) {
      const circles = new Set([...all].flatMap(({ circle }) => (circle ? [circle] : [])));
      const rounds = [...street, ...[...all].map(partOf), ...[...circles].map(roundOf)];
      // Nothing on the street moves while the walkers do. Their places by themselves are quick to look through.
      if (spots.length < 3 * rounds.length) spots = new Float64Array(6 * rounds.length);
      for (let k = 0; k < rounds.length; k++) {
        spots[3 * k] = rounds[k].x;
        spots[3 * k + 1] = rounds[k].z;
        spots[3 * k + 2] = rounds[k].radius;
      }
      for (const w of all) w.misses = false;
      for (const { mate, x, z } of all) if (mate && Math.hypot(x - mate.x, z - mate.z) > together) mate.misses = true;
      for (const w of all) if (!w.down) step(w, dt, clock, rounds, threats);
    },
  };
}
export type Walkers = ReturnType<typeof walkers>;

/** Tells a way by where it lies, whichever end comes first and whichever other ways there are. */
const placeOf = ({ path }: Footway) =>
  [pointAt(path, 0), pointAt(path, path.long)].map((p) => p.map((v) => Math.round(v * 4)).join()).sort().join(" ");
const partOf = (w: Walker): Round => ({
  x: w.x,
  z: w.z,
  radius: 0.26,
  vx: 0,
  vz: 0,
  of: w,
});
/** The ground that people who talk take up together. */
const roundOf = (circle: readonly Walker[]): Round => {
  const x = circle.reduce((sum, w) => sum + w.x, 0) / circle.length,
    z = circle.reduce((sum, w) => sum + w.z, 0) / circle.length;
  const radius = Math.max(...circle.map((w) => Math.hypot(w.x - x, w.z - z))) + 0.2;
  return { x, z, radius, vx: 0, vz: 0, of: circle };
};
/** What drivers see of a walker: where they are, and on the road also where they will be. */
export function seenAs(w: Walker): Round[] {
  const c = Math.cos(w.heading) * w.pace,
    s = -Math.sin(w.heading) * w.pace;
  const moving = w.way.across && w.goes && w.move === "walk";
  const seen = (moving ? [0, 0.8, 1.6, 2.4] : [0]).map((t): Round => ({
    x: w.x + c * t,
    z: w.z + s * t,
    radius: 0.35,
    vx: moving ? c : 0,
    vz: moving ? s : 0,
    of: w,
  }));
  // Without a light, drivers let whoever waits at a painted crossing go first.
  const { across } = w.way;
  if (w.stand && !w.mate && across && (across.turn ? blind(across.turn) : across.marked))
    for (const [x, z] of w.stand.road) seen.push({ x, z, radius: 0.35, vx: 0, vz: 0, of: w, asks: true });
  return seen;
}
