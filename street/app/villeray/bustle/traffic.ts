import { upright, type Balance } from "./cyclist.ts";
import { callsAt, type Trip } from "./busTimes.ts";
import { nextOnLine, type LinesHere, type Served } from "./lines.ts";
import { liking } from "./routes.ts";
import type { Point } from "../geo.ts";
import { blind, colourOf } from "./lights.ts";
import {
  bend,
  headingAt,
  nearestOn,
  path,
  pointAt,
  turnBetween,
  type Path,
} from "./path.ts";
import type { Lane, Streets, Turning } from "./streets.ts";

/** Something on the street that nobody wants to touch: a round part of it and how it moves. */
export type Round = {
  x: number;
  z: number;
  radius: number;
  vx: number;
  vz: number;
  /** What it belongs to. */
  of: unknown;
  /** It lies so flat that a car can roll over it when there is no way around. */
  low?: boolean;
  /** Nothing is there yet: someone at the kerb wants to cross, and whoever can still stop lets them. */
  asks?: boolean;
};
export type Kind = "car" | "bicycle";
type Leg = {
  path: Path;
  lane?: Lane;
  turning?: Turning;
  /** Where it comes back to its lane. */
  back?: [Lane, number];
};
export type Mover = {
  kind: Kind;
  /** Which car or bicycle it is. */
  slot: number;
  /** Half of its length and of its width. */
  long: number;
  wide: number;
  leg: Leg;
  before?: Path;
  /** Metres along the leg, and metres per second. */
  s: number;
  pace: number;
  next?: Turning;
  /** Whether it goes across the next crossing now. */
  committed: boolean;
  /** A long vehicle can take the next crossing while its tail still occupies the last one. */
  held: Set<Turning>;
  /** Seconds since it stopped at the line, and seconds without getting on. */
  halted: number;
  stuck: number;
  /** What it waits for. */
  blocker?: unknown;
  /** What it rolls over, after it waited long enough. */
  over?: unknown;
  rolled: number;
  braking: boolean;
  /** How much of a hurry this one is in, around 1. */
  temper: number;
  /** Metres to the right of its way, while it gets out of someone else's. */
  aside: number;
  x: number;
  z: number;
  heading: number;
  /** Which bus line it serves, and how far along it is. Without one it goes where the driver likes. */
  line?: Served;
  trip?: Trip;
  /** Which stop of its lane it left last, and how long it has stood at the next one. */
  called?: number;
  boarding?: number;
  /** How a cyclist holds the bicycle. */
  rider?: Balance;
  /** The round parts that stand for it, moved along with it. */
  rounds: Round[];
};

const habits = {
  car: { pace: 9, main: 12.5, gain: 2.1, brake: 3, gap: 1.8, bend: 2.3 },
  bicycle: { pace: 5, main: 5.6, gain: 1, brake: 2.4, gap: 1, bend: 1.9 },
} as const;
const lineOf = (lane: Lane, kind: Kind) =>
  kind === "car" ? lane.drive : lane.ride;
const wayOf = (turning: Turning, kind: Kind) =>
  kind === "car" ? turning.drive : turning.ride;

/** Tells a lane by where it lies, whichever other streets there are. */
const placeOf = ({ drive }: Lane) =>
  [pointAt(drive, 0), pointAt(drive, drive.long)].flat().map((v) => Math.round(v * 4)).join();

/** Seconds at the line after which others let someone in, how slowly they go then, and how many seconds they wait for it. */
const patience = 15,
  creeping = 4,
  courtesy = 5;
const halt = { kind: "stop" } as const;
/** What holds at the end of a lane now: a dark crossing is a stop for all. */
const ruleOf = ({ rule }: Lane) => (rule.kind === "light" && blind(rule.turn) ? halt : rule);

/** What buses have to know of the lanes: the lines along them, and how far along each its stops are. */
export type Calls = { lines?: LinesHere; halts?: ReadonlyMap<Lane, readonly number[]> };
/** Seconds that a bus stands at a stop with its doors open. */
const boarding = 7;

/** The cars and bicycles that go their way through the streets. */
export function traffic(
  town: Streets & Calls,
  luck: () => number = Math.random,
  /** Whether a car can drive there: on the road, and clear of what is parked. */
  open: (x: number, z: number) => boolean = () => true,
) {
  let { lanes, lines, halts } = town;
  const movers = new Set<Mover>();
  /** Who is on each way across a crossing, or about to be. */
  const holders = new Map<Turning, Set<Mover>>();
  const waiting = new Map<number, Set<Mover>>();
  let clock = luck() * 40;
  const near: Round[] = [],
    rounds: Round[] = [];
  /** East, south and radius of each of them, which are quick to look through. */
  let spots = new Float64Array(0);
  const spot = (k: number) => {
    spots[3 * k] = rounds[k].x;
    spots[3 * k + 1] = rounds[k].z;
    spots[3 * k + 2] = rounds[k].radius;
  };

  const hold = (t: Turning, m: Mover) => {
    if (!holders.has(t)) holders.set(t, new Set());
    holders.get(t)!.add(m);
    m.held.add(t);
  };
  function letGo(m: Mover, keep?: Turning) {
    for (const t of m.held) {
      if (t === keep) continue;
      const here = holders.get(t)!;
      here.delete(m);
      if (!here.size) holders.delete(t);
      m.held.delete(t);
    }
  }
  const choose = (lane: Lane, m: Mover): Turning | undefined => {
    if (m.line && lines) {
      const on = nextOnLine(lines, lane, m.line);
      m.line = on?.served;
      if (on) return on.turning;
    }
    const { long, wide } = m;
    const weights = lane.turns.map((t) => liking(t, [long, wide]));
    let pick = luck() * weights.reduce((a, b) => a + b, 0);
    return lane.turns.find((_, i) => (pick -= weights[i]) <= 0) ?? lane.turns[0];
  };

  /** A place on the way of a mover, `ahead` of its middle or behind it. */
  function along(m: Mover, ahead: number): Point {
    let s = m.s + ahead;
    if (s < 0 && m.before) return pointAt(m.before, m.before.long + s);
    if (s <= m.leg.path.long) return pointAt(m.leg.path, s);
    s -= m.leg.path.long;
    if (m.leg.turning) return pointAt(lineOf(m.leg.turning.into, m.kind), s);
    if (m.leg.back)
      return pointAt(lineOf(m.leg.back[0], m.kind), m.leg.back[1] + s);
    if (!m.next) return pointAt(m.leg.path, m.leg.path.long + s);
    const way = wayOf(m.next, m.kind);
    return s <= way.long
      ? pointAt(way, s)
      : pointAt(lineOf(m.next.into, m.kind), s - way.long);
  }
  function pose(m: Mover) {
    const reach = m.long * 0.55;
    const [x, z] = along(m, -reach),
      [u, v] = along(m, reach);
    m.x = (x + u) / 2;
    m.z = (z + v) / 2;
    m.heading = Math.atan2(z - v, u - x);
    m.x += Math.sin(m.heading) * m.aside;
    m.z += Math.cos(m.heading) * m.aside;
    m.heading += m.rider?.yaw ?? 0;
    trace(m);
  }
  /** Metres from the front of a mover to the line at the end of its lane. */
  const toLine = (m: Mover) => m.leg.path.long - m.s - m.long;

  /** Whether someone has stood for a while behind another one, or behind others who stand behind that one. */
  function standsBehind(who: Mover, first: Mover) {
    let at: Mover | undefined = who;
    for (let k = 0; k < 6 && at && at.stuck > 4; k++) {
      if (at.blocker === first) return true;
      at = movers.has(at.blocker as Mover) ? (at.blocker as Mover) : undefined;
    }
    return false;
  }
  const showsGreen = (lane: Lane) => {
    const rule = ruleOf(lane);
    return rule.kind === "light" && colourOf(rule.turn, rule.group, clock) === "green";
  };
  /** Whether nobody would be cut off by going across now. */
  function clearAcross(m: Mover, t: Turning) {
    for (const other of t.crossed)
      for (const who of holders.get(other) ?? [])
        // Who has the right to go and stands behind this one waits for it to go first.
        if (who !== m && !standsBehind(who, m)) return false;
    for (const other of t.mixed[m.kind])
      for (const who of holders.get(other) ?? [])
        if (who !== m && who.kind !== m.kind && !standsBehind(who, m)) return false;
    // A car and a bicycle never turn side by side.
    if (Math.abs(t.turn) > 0.4)
      for (const who of holders.get(t) ?? [])
        if (who !== m && who.kind !== m.kind) return false;
    // A car that turns right lets the bicycles beside it go first.
    if (m.kind === "car" && t.turn < -0.4)
      for (const who of movers)
        if (
          who.kind === "bicycle" &&
          who.leg.lane === t.from &&
          who.pace > 1 &&
          who.s > m.s - 12 &&
          (who.next?.turn ?? 0) > t.turn + 0.4
        )
          return false;
    const rule = ruleOf(t.from);
    // Where the traffic creeps, someone lets in whoever has stood at the side for a while, and does not wait long for it.
    if (rule.kind === "free" && m.pace < creeping && m.halted < courtesy)
      for (const who of waiting.get(t.node) ?? [])
        if (who !== m && who.halted > patience && who.next && t.crossed.has(who.next) && ruleOf(who.leg.lane!).kind !== "free") return false;
    // Who turns at a green light does the same for those who have waited there to turn across, or beside a car on a bicycle.
    if (rule.kind === "light" && Math.abs(t.turn) > 0.4 && m.halted < courtesy)
      for (const who of movers)
        if (who !== m && who.halted > patience && who.leg.lane && !who.committed && who.next && (who.next === t ? who.kind !== m.kind : t.crossed.has(who.next)) && showsGreen(who.leg.lane)) return false;
    for (const other of t.crossed) {
      const theirs = ruleOf(other.from);
      const first =
        rule.kind === "light"
          ? theirs.kind === "light" &&
            Math.abs(other.turn) < Math.abs(t.turn) - 0.3 &&
            colourOf(theirs.turn, theirs.group, clock) === "green"
          : rule.kind !== "free"
            ? theirs.kind === "free"
            : Math.abs(other.turn) < Math.abs(t.turn) - 0.3 &&
              theirs.kind === "free";
      if (!first) continue;
      for (const who of movers) {
        if (who === m || who.next !== other || who.leg.lane !== other.from)
          continue;
        const far = toLine(who);
        if (m.halted > patience && who.pace < creeping) continue;
        // Whoever has waited long takes a smaller gap.
        if (who.stuck < 3 && far < Math.max(3, who.pace * (m.halted > patience ? 3 : 4.5))) return false;
      }
    }
    // Nobody stops in the middle of a crossing.
    if (t.crossed.size)
      for (const who of movers)
        if (
          who !== m &&
          who.leg.lane === t.into &&
          who.pace < 2 &&
          who.s - who.long < 2 * m.long + 1.5
        )
          return false;
    return true;
  }
  /** Whether a mover at the end of its lane goes on. */
  function mayGo(m: Mover, t: Turning, far: number) {
    const { to } = t.from,
      rule = ruleOf(t.from);
    if (rule.kind === "light") {
      const colour = colourOf(rule.turn, rule.group, clock);
      const reach = m.pace ** 2 / (2 * habits[m.kind].brake * 1.25);
      // Who waited to turn left goes when the others stop.
      const last = m.halted > 1 && t.turn > 0.4;
      if (colour === "red" || (colour === "yellow" && reach < far && !last))
        return false;
    }
    if (rule.kind === "stop") {
      if (m.halted < 0.7) return false;
      // Whoever stopped first goes first.
      for (const who of waiting.get(to) ?? [])
        if (
          who !== m &&
          who.halted > m.halted &&
          who.stuck < 9 &&
          who.next &&
          t.crossed.has(who.next)
        )
          return false;
    }
    return clearAcross(m, t);
  }

  function enter(m: Mover, leg: Leg, s: number) {
    m.before = m.leg?.path;
    m.leg = leg;
    m.s = s;
    if (leg.lane) {
      m.called = m.boarding = undefined;
      m.next = choose(leg.lane, m);
      m.committed = false;
      m.halted = 0;
    }
  }
  function leave(m: Mover) {
    movers.delete(m);
    letGo(m);
    for (const set of waiting.values()) set.delete(m);
  }

  /** The first thing in the way of a mover: how far from its front, and how fast it goes the same way. */
  function ahead(m: Mover, rounds: Round[]) {
    const habit = habits[m.kind];
    const far = 4 + m.pace * 1.5 + m.pace ** 2 / (2 * habit.brake);
    const [cx, cz] = along(m, m.long + far / 2);
    const c = Math.cos(m.heading),
      s = -Math.sin(m.heading);
    const beside = Math.abs((m.leg.turning ?? m.next)?.turn ?? 0) > 0.4 ? -0.9 : 0.5;
    near.length = 0;
    for (let k = 0; k < rounds.length; k++) {
      const reach = far / 2 + spots[3 * k + 2] + 4,
        dx = spots[3 * k] - cx,
        dz = spots[3 * k + 1] - cz;
      if (dx * dx + dz * dz > reach * reach) continue;
      const r = rounds[k];
      if (r.of === m || (m.over !== undefined && r.of === m.over)) continue;
      // What stands right beside is no longer in the way, unless this one turns across it.
      if ((r.x - m.x) * c + (r.z - m.z) * s > m.long * beside) near.push(r);
    }
    if (!near.length) return;
    let last = along(m, m.long * 0.4);
    // Its own front end counts too, so that nobody drives into what stands beside it.
    for (let d = m.long - m.wide; d <= m.long + far; d += 0.9) {
      const here = along(m, d + m.wide * 0.2);
      for (const r of near) {
        const dx = r.x - here[0],
          dz = r.z - here[1],
          room = m.wide + r.radius + 0.16;
        if (dx * dx + dz * dz > room * room) continue;
        if (r.asks && (m.stuck > 6 || d - m.long < 1 + m.pace ** 2 / (2 * habit.brake * 1.4))) continue;
        const long = Math.hypot(here[0] - last[0], here[1] - last[1]) || 1;
        const same =
          ((here[0] - last[0]) * r.vx + (here[1] - last[1]) * r.vz) / long;
        return {
          gap: Math.max(0, d - m.long - Math.max(0, r.radius * 0.5)),
          pace: Math.max(0, same),
          of: r.of,
          low: r.low,
        };
      }
      last = here;
    }
  }

  /** Whether someone on foot is a step away from the side of a car and walks towards it. */
  function approached(m: Mover) {
    const c = Math.cos(m.heading),
      s = -Math.sin(m.heading);
    for (let k = 0; k < rounds.length; k++) {
      const dx = spots[3 * k] - m.x,
        dz = spots[3 * k + 1] - m.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const r = rounds[k];
      if (r.of === m || r.asks || movers.has(r.of as Mover)) continue;
      const along = dx * c + dz * s,
        aside = dz * c - dx * s,
        off = Math.abs(aside) - m.wide - r.radius;
      // How fast they come nearer to it.
      const comes = -Math.sign(aside) * (r.vz * c - r.vx * s);
      if (Math.abs(along) < m.long + 0.3 && off > -r.radius && off < 0.9 && comes > 0.4) return r.of;
    }
  }

  /** Finds a way around what stands in the lane. */
  function goAround(m: Mover) {
    const { lane, path: line } = m.leg;
    if (!lane || m.committed) return;
    let past = 0;
    for (const r of rounds)
      if (r.of === m.blocker)
        past = Math.max(past, nearestOn(line, r.x, r.z).s + r.radius);
    const end = past + m.long + 7;
    if (end > line.long - 5 || end - m.s > 34) return;
    const smooth = (t: number) => {
      const u = Math.max(0, Math.min(1, t));
      return u * u * (3 - 2 * u);
    };
    const c = Math.cos(m.heading),
      d = -Math.sin(m.heading);
    const others = rounds.filter(
      (r) => r.of !== m && (r.x - m.x) * c + (r.z - m.z) * d > 0,
    );
    // Before the blocking car it needs to be beside it.
    const start = Math.max(4.5, Math.min(7, past - m.s - m.long * 2));
    for (const aside of [-2.3, 2.3, -2.8, 2.8, -3.3, 3.3]) {
      const n = Math.ceil(end - m.s);
      const spots = Array.from({ length: n + 1 }, (_, k): Point => {
        const s = m.s + ((end - m.s) * k) / n;
        const off = aside * smooth((s - m.s) / start) * smooth((end - s) / 7);
        const [x, z] = pointAt(line, s),
          h = headingAt(line, s);
        return [x + Math.sin(h) * off, z + Math.cos(h) * off];
      });
      const free = spots.every(
        ([x, z], k) =>
          (k < 3 || open(x, z)) &&
          others.every(
            (r) =>
              Math.hypot(r.x - x, r.z - z) > m.wide + r.radius + 0.17,
          ),
      );
      if (!free) continue;
      m.next = undefined;
      m.leg = { path: path(spots), back: [lane, end] };
      m.before = path([pointAt(line, m.s - 4), pointAt(line, m.s)]);
      m.s = 0;
      m.stuck = 0;
      return;
    }
  }

  function step(m: Mover, dt: number, rounds: Round[]) {
    const habit = habits[m.kind];
    const lane = m.leg.lane ?? m.leg.turning?.into ?? m.leg.back![0];
    let most = (lane.main ? habit.main : habit.pace) * m.temper;
    const slowFor = (turn: number, far: number) => {
      const bent = Math.min(1.7, Math.abs(turn));
      if (bent < 0.25) return;
      const pace = habit.bend * (1.2 + 1.3 / bent);
      most = Math.min(most, Math.sqrt(pace ** 2 + 2 * habit.brake * 0.7 * Math.max(0, far)));
    };
    if (m.leg.turning) slowFor(m.leg.turning.turn, 0);
    else if (m.leg.back) most = Math.min(most, 3.5);
    else if (m.next) slowFor(m.next.turn, m.leg.path.long - m.s);
    if (m.over !== undefined) {
      most = Math.min(most, 2);
      // It is over once the last of it lies behind.
      const c = Math.cos(m.heading),
        s = -Math.sin(m.heading);
      const under = rounds.some(
        (r) => r.of === m.over && Math.hypot(r.x - m.x, r.z - m.z) < m.long + 8 && (r.x - m.x) * c + (r.z - m.z) * s > -m.long - 0.4,
      );
      if (!under) m.over = undefined;
    }
    let push = habit.gain * (1 - (m.pace / most) ** 4);
    if (m.pace > most) push = Math.max(-habit.brake, push);
    let gap = Infinity,
      theirs = 0;
    m.blocker = undefined;
    if (m.leg.lane && m.next && !m.committed) {
      const far = toLine(m);
      const reach = m.pace ** 2 / (2 * habit.brake);
      if (far < reach + 9) {
        const at = m.next.node;
        if (m.pace < 0.25 && far < 2.2) {
          m.halted += dt;
          if (!waiting.has(at)) waiting.set(at, new Set());
          waiting.get(at)!.add(m);
        }
        if (mayGo(m, m.next, far)) {
          if (far < reach + 2.5) {
            m.committed = true;
            hold(m.next, m);
            waiting.get(at)?.delete(m);
          }
        } else {
          // Stops with its nose at the line.
          gap = Math.max(0.01, far + habit.gap - 0.4);
          m.blocker = m.next;
        }
      }
    }
    if (m.line && m.leg.lane) {
      const { lane } = m.leg;
      const here = lines?.get(lane)?.find((call) => call.line === m.line!.line);
      const stop = halts?.get(lane)?.find((s) =>
        s > (m.called ?? m.s + m.long * 0.5) && (!m.trip || (here && callsAt(m.trip, here.s + s))),
      );
      const far = stop === undefined ? Infinity : stop - m.s - m.long;
      if (far < m.pace ** 2 / (2 * habit.brake) + 9) {
        if (m.pace < 0.25 && far < 1.5) m.boarding = (m.boarding ?? 0) + dt;
        if ((m.boarding ?? 0) > boarding) {
          m.called = stop;
          m.boarding = undefined;
        } else if (Math.max(0.01, far + habit.gap - 0.4) < gap) {
          gap = Math.max(0.01, far + habit.gap - 0.4);
          m.blocker = m.leg.lane;
        }
      }
    }
    const front = ahead(m, rounds);
    if (front?.low && m.stuck > 11) m.over = front.of;
    // Who stands does not pull off along someone who comes over the road to it.
    const guest = m.kind === "car" && m.pace < 1 && m.stuck < 9 ? approached(m) : undefined;
    if (guest) [gap, m.blocker] = [0.01, guest];
    if (front && front.gap < gap) {
      ({ gap, pace: theirs } = front);
      // Room to steer around what does not belong to the traffic and stands.
      if (m.kind === "car" && theirs < 0.3 && !movers.has(front.of as Mover) && m.leg.lane)
        gap = Math.max(0.01, gap - 2.6);
      m.blocker = front.of;
      // When two wait for each other, one of them goes first.
      const other = front.of as Partial<Mover>;
      if (
        movers.has(front.of as Mover) &&
        m.stuck > 4 &&
        other.stuck! > 0.5 &&
        m.stuck > other.stuck! &&
        other.blocker === m
      )
        gap = Infinity;
    }
    if (gap < Infinity) {
      const wanted =
        habit.gap +
        Math.max(
          0,
          m.pace * 1.15 +
            (m.pace * (m.pace - theirs)) /
              (2 * Math.sqrt(habit.gain * habit.brake)),
        );
      push -= habit.gain * (wanted / Math.max(0.05, gap)) ** 2;
      if (gap < habit.gap * 0.6 && theirs < m.pace) push = -8;
    }
    push = Math.max(-8, push);
    const was = m.pace;
    m.pace = Math.max(0, m.pace + push * dt);
    if (m.pace < 0.06 && push <= 0.05) m.pace = 0;
    m.braking = m.pace < 0.2 ? gap < Infinity : (was - m.pace) / dt > 0.7;
    m.stuck = m.pace < 0.3 ? m.stuck + dt : 0;
    // Those who wait at a light are worth waiting for, a car left in the road is not.
    if (
      m.kind === "car" &&
      m.boarding === undefined &&
      m.stuck > 4 &&
      m.stuck % 1.5 < dt &&
      m.blocker !== undefined &&
      m.blocker !== m.next &&
      !movers.has(m.blocker as Mover)
    )
      goAround(m);
    m.s += m.pace * dt * Math.cos(m.rider?.yaw ?? 0);
    m.rolled += m.pace * dt;
    // Clear of the crossing once its tail is.
    if (m.held.size && m.leg.lane && m.s > m.long + 0.5) letGo(m, m.next);
    while (m.s > m.leg.path.long) {
      const over = m.s - m.leg.path.long;
      const { turning, back } = m.leg;
      if (turning) enter(m, { path: lineOf(turning.into, m.kind), lane: turning.into }, over);
      else if (back) enter(m, { path: lineOf(back[0], m.kind), lane: back[0] }, back[1] + over);
      else if (m.next) {
        hold(m.next, m);
        enter(m, { path: wayOf(m.next, m.kind), turning: m.next }, over);
      } else return false;
    }
    pose(m);
    return true;
  }

  return {
    movers,
    get clock() {
      return clock;
    },
    /** Sets one on its way along a lane. */
    add(
      kind: Kind,
      slot: number,
      [long, wide]: readonly [number, number],
      lane: Lane,
      s: number,
      pace?: number,
      line?: Served,
    ): Mover {
      const m: Mover = {
        kind,
        slot,
        long,
        wide,
        leg: { path: lineOf(lane, kind), lane },
        s,
        pace: 0,
        committed: false,
        held: new Set(),
        halted: 0,
        stuck: 0,
        rolled: luck() * 10,
        braking: false,
        temper: 0.85 + luck() * 0.3,
        aside: 0,
        x: 0,
        z: 0,
        heading: 0,
        rider: kind === "bicycle" ? upright() : undefined,
        rounds: [],
        line,
      };
      enter(m, m.leg, s);
      m.before = undefined;
      const { brake } = habits[kind];
      m.pace =
        pace ??
        Math.min(
          habits[kind].pace * 0.8,
          Math.sqrt(Math.max(0, toLine(m) - 1) * brake),
        );
      pose(m);
      movers.add(m);
      return m;
    },
    leave,
    /**
     * Lets a car that was pushed away find back to its lane from where it stands. Says whether it
     * can.
     */
    rejoin(m: Mover, x: number, z: number, heading: number) {
      let best: { lane: Lane; s: number } | undefined,
        least = 6;
      for (const lane of lanes) {
        const line = lineOf(lane, m.kind);
        const { s, off } = nearestOn(line, x, z);
        // Close before a crossing it goes on to the line, if it stands more or less in the lane.
        const wanted = s + 7 + off * 1.5,
          on = wanted > line.long - 4 && off < 0.8 ? Math.min(wanted, line.long - 0.2) : wanted;
        if (off > least || on > line.long - 0.1 || (off >= 0.8 && on > line.long - 4)) continue;
        if (Math.abs(turnBetween(heading, headingAt(line, on))) > 1.1) continue;
        least = off;
        best = { lane, s: on };
      }
      if (!best) return false;
      const line = lineOf(best.lane, m.kind),
        here = nearestOn(line, x, z);
      m.next = undefined;
      m.committed = false;
      m.s = m.pace = m.stuck = m.halted = 0;
      // Right at the line there is no way back to the lane, but it is in it.
      if (best.s > line.long - 4) enter(m, { path: line, lane: best.lane }, here.s);
      else
        m.leg = {
          path: bend([x, z], heading, pointAt(line, best.s), headingAt(line, best.s)),
          back: [best.lane, best.s],
        };
      m.before = undefined;
      pose(m);
      movers.add(m);
      return true;
    },
    /**
     * The streets are laid out anew, as when more of the city comes up. Everyone goes on in the lane
     * that is where theirs was. Hands back those who have none any more.
     */
    relay(next: Pick<Streets, "lanes"> & Calls) {
      const old = new Map<Lane, Lane>(),
        byPlace = new Map(next.lanes.map((lane) => [placeOf(lane), lane]));
      for (const lane of lanes) {
        const same = byPlace.get(placeOf(lane));
        if (same) old.set(lane, same);
      }
      ({ lanes, lines, halts } = next);
      holders.clear();
      waiting.clear();
      const turned = (t: Turning | undefined) => {
        const from = t && old.get(t.from),
          into = t && old.get(t.into);
        return from && [...from.turns, ...from.forBuses].find((other) => other.into === into);
      };
      const lost: Mover[] = [];
      for (const m of movers) {
        m.held.clear();
        const { lane, turning, back } = m.leg;
        const here = lane && old.get(lane),
          across = turned(turning),
          to = back && old.get(back[0]);
        if (here) m.leg = { path: lineOf(here, m.kind), lane: here };
        else if (across) m.leg = { path: wayOf(across, m.kind), turning: across };
        else if (to) m.leg = { path: m.leg.path, back: [to, back![1]] };
        else {
          lost.push(m);
          continue;
        }
        if (across) hold(across, m);
        m.s = Math.min(m.s, m.leg.path.long);
        m.next = here && (turned(m.next) ?? choose(here, m));
        if (m.next && m.committed) hold(m.next, m);
        m.blocker = undefined;
      }
      return lost.filter((m) => {
        const { pace } = m;
        if (!this.rejoin(m, m.x, m.z, m.heading)) return movers.delete(m);
        m.pace = pace;
        return false;
      });
    },
    /**
     * Everyone goes on for a moment, past what else is on the street. Hands back those who left
     * the district.
     */
    advance(dt: number, others: Round[]) {
      clock += dt;
      rounds.length = 0;
      for (const r of others) rounds.push(r);
      for (const m of movers) for (const r of m.rounds) rounds.push(r);
      if (spots.length < 3 * rounds.length) spots = new Float64Array(6 * rounds.length);
      for (let k = 0; k < rounds.length; k++) spot(k);
      const gone: Mover[] = [];
      let k = others.length;
      for (const m of movers) {
        const own = m.rounds.length;
        if (!step(m, dt, rounds)) gone.push(m);
        // The next one meets it where it is now.
        for (let n = 0; n < own; n++) spot(k + n);
        k += own;
      }
      gone.forEach(leave);
      return gone;
    },
  };
}
export type Traffic = ReturnType<typeof traffic>;

const parts = { car: [-1, -0.33, 0.33, 1], bicycle: [-0.7, 0.7] } as const;
/** Moves the round parts of a mover to where it is. */
function trace(m: Mover) {
  const c = Math.cos(m.heading),
    s = -Math.sin(m.heading);
  const reach = m.long - m.wide;
  parts[m.kind].forEach((t, i) => {
    const r = (m.rounds[i] ??= { x: 0, z: 0, radius: m.wide, vx: 0, vz: 0, of: m });
    r.x = m.x + c * reach * t;
    r.z = m.z + s * reach * t;
    r.vx = c * m.pace;
    r.vz = s * m.pace;
  });
}
