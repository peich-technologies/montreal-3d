import type { Fleet, Ride } from "../driving/ride.ts";
import type { Pile } from "../driving/pile.ts";
import { body, rounds, type Body } from "../driving/car.ts";
import { covers, type Drivable } from "../driving/town.ts";
import { atOnce, type Chore } from "../chores.ts";
import type { Point } from "../geo.ts";
import type { Passing } from "./bearing.ts";
import type { Shape } from "./folk.ts";
import { driverOf } from "./drivers.ts";
import { gear, type Ridden } from "./bicycles.ts";
import type { Signal } from "./lights.ts";
import type { BusService, Trip } from "./busTimes.ts";
import { linesAlong, type BusLine, type Served } from "./lines.ts";
import { busLanes, isBus, suits } from "./routes.ts";
import { footways, onWay, type Footway } from "./footways.ts";
import { pointAt, turnBetween } from "./path.ts";
import { cast, outdoors, persona, tipsy, type Persona } from "./persona.ts";
import type { Seat } from "./seats.ts";
import { heavy, mishaps } from "./mishaps.ts";
import { keptLines, laidStreets, type Lane, type StreetPlan, type Works } from "./streets.ts";
import { steer } from "./cyclist.ts";
import { traffic, type Mover, type Round } from "./traffic.ts";
import type { Block, Blow, Lying } from "./tumble.ts";
import { seenAs, walkers, type Move, type Walker } from "./walkers.ts";

/** What has to be known of a shape to send someone out with it. */
type Known = Pick<Shape, "name" | "light" | "joints">;

type Sees = (x: number, y: number, z: number, radius: number) => boolean;
/** How many go about at once around the viewer. Read again and again, so they may change with the hour. */
export type Bustling = {
  cars: number;
  bicycles: number;
  people: number;
  /** Late at night, when some have had a few drinks. */
  late?: boolean;
  service?: BusService;
  /** Seconds on the local service calendar. */
  now?: number;
};
export const usual = (phone: boolean): Bustling =>
  phone
    ? { cars: 26, bicycles: 6, people: 26 }
    : { cars: 44, bicycles: 10, people: 56 };

/** A dog on its leash. */
export type Dog = {
  owner: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Metres it walked, and metres per second. */
  gone: number;
  pace: number;
};
/** A car that is hurt this much, from 0 to 1, does not drive on. */
const broken = 0.3;
const nowhere = 1e6,
  /** Further than any car stands, but not as far as those that are nowhere. */
  anywhere = 1e5;
/** The streets of the parts of the city that are up. */
export type StreetsHere = StreetPlan & { buses: readonly (readonly number[])[]; islands: Point[][][]; /** The bus lines of the city. */ lines?: readonly BusLine[] };
/** A number from 0 to 1 that always belongs to the same place. */
const chance = (u: number, v: number) => Math.abs(Math.sin(u * 7.1 + v * 3.3) * 43758.5453) % 1;
const drivers = 260,
  strollers = 95;
/** Work that is done already. */
function* nothing(): Chore {}

/** Lays out what the streets are like, with what is parked in them at that time. */
function surveyor(
  fleet: Fleet,
  roving: ReadonlySet<number>,
  dazed: Dazed,
  town: Drivable,
  many: Bustling,
  docked: (x: number, z: number, room: number) => boolean,
) {
  const cell = 16;
  const key = (i: number, j: number) => i * 4096 + j;
  const lines = keptLines();
  return function* laidOut(plan: StreetsHere, works?: Works) {
    const parked = new Map<number, Float32Array[]>();
    for (const n of fleet.nearby(0, 0, anywhere)) {
      if (roving.has(n) || dazed.has(n)) continue;
      const row = fleet.row(n);
      const k = key(Math.floor(row[0] / cell), Math.floor(row[2] / cell));
      const here = parked.get(k);
      if (here) here.push(row);
      else parked.set(k, [row]);
    }
    /** Whether a parked car, a rented bicycle or the works of a street stand within so many metres. */
    function taken(x: number, z: number, room: number) {
      if (docked(x, z, room) || works?.takes(x, z, room)) return true;
      const reach = 2.8 + room;
      for (let u = Math.floor((x - reach) / cell); u <= Math.floor((x + reach) / cell); u++)
        for (let v = Math.floor((z - reach) / cell); v <= Math.floor((z + reach) / cell); v++)
          for (const [p, , q, heading, model] of parked.get(key(u, v)) ?? []) {
            const dx = x - p,
              dz = z - q;
            if (dx * dx + dz * dz > reach * reach) continue;
            const [long, wide] = fleet.halves[Math.floor(model)];
            const c = Math.cos(heading),
              s = -Math.sin(heading);
            const a = Math.max(0, Math.abs(dx * c + dz * s) - long),
              b = Math.max(0, Math.abs(dz * c - dx * s) - wide);
            if (a * a + b * b < room * room) return true;
          }
      return false;
    }
    const raised = covers(plan.islands.map(([kerb]) => [kerb]));
    /** Whether a kerbed island is within so many metres. */
    const kerbed = (x: number, z: number, room: number) =>
      raised(x, z) ||
      raised(x + room, z) ||
      raised(x - room, z) ||
      raised(x, z + room) ||
      raised(x, z - room);
    const network = yield* laidStreets(
      plan,
      (x, z, room) => taken(x, z, room) || kerbed(x, z, room) || town.solid.posted(x, z, room),
      works,
      lines,
    );
    const ways = footways(
      plan,
      network,
      town.paved,
      (x, z) => !town.solid.posted(x, z, 0.35) && !docked(x, z, 0.3) && !works?.takes(x, z, 0.3),
      works?.barred,
      (x, z) => town.under(x, z) === "road",
    );
    const halts = yield* busLanes(network.lanes, plan.buses),
      along = yield* linesAlong(network.lanes, plan.lines ?? []);
    if (many.service) {
      const routes = new Set<string>();
      for (const calls of along.values()) for (const { line } of calls) routes.add(line.number);
      for (const number of routes) void many.service.load(number);
    }
    return { plan, taken, network: Object.assign(network, { lines: along, halts }), ways, served: along.size ? along : halts };
  };
}
type Survey = ReturnType<typeof surveyor>;
type Laid = ReturnType<Survey> extends Generator<unknown, infer Streets> ? Streets : never;
/** Cars that were pushed off their way, or left standing, and for how long. */
type Dazed = Map<number, { mover?: Mover; rested: number; parked?: boolean; kept?: boolean }>;

/**
 * The life in the streets around someone who drives: traffic, bicycles and people on foot. The
 * streets of a whole district take a while, so this stops along the way.
 */
export function* gathered(
  plan: StreetsHere,
  fleet: Fleet,
  /** The cars that are on their way, not parked. */
  restless: number[],
  town: Drivable,
  many: Bustling,
  winter: () => boolean,
  luck: () => number = Math.random,
  /** Whether rented bicycles stand within so many metres. */
  docked: (x: number, z: number, room: number) => boolean = () => false,
  /** Where people can sit within so many metres. */
  seats: (x: number, z: number, room: number) => readonly Seat[] = () => [],
  works?: Works,
) {
  const roving = new Set(restless);
  const dazed: Dazed = new Map();
  const laidOut = /*#__NOINLINE__*/ surveyor(fleet, roving, dazed, town, many, docked);
  return /*#__NOINLINE__*/ lively(yield* laidOut(plan, works), laidOut, roving, dazed, fleet, restless, town, many, winter, luck, seats);
}

/**
 * Everyone on streets that are laid out. Apart from `gathered`, which makes no function of its own, since a browser keeps all that a
 * generator worked with for as long as a function made in it lasts, and so the areas of its first streets.
 * The marks at the calls have the minifier leave them apart.
 */
function lively(
  streets: Laid,
  laidOut: Survey,
  roving: Set<number>,
  dazed: Dazed,
  fleet: Fleet,
  restless: number[],
  town: Drivable,
  many: Bustling,
  winter: () => boolean,
  luck: () => number,
  seats: (x: number, z: number, room: number) => readonly Seat[],
) {
  const cars = traffic(
    streets.network,
    luck,
    (x, z) => town.under(x, z) === "road" && !streets.taken(x, z, 1.02),
  );
  const people = walkers(streets.ways, luck, (a, b) => town.solid.sight(a, b) === 1);

  // Where the cars stood before anyone drove.
  const home = new Map(restless.map((n) => [n, [...fleet.row(n)]]));
  const going = new Map<number, Mover>();
  // How many of the traffic stand around like that.
  let standing = 0;
  let spare: number[] = [],
    lanes: { lane: Lane; weight: number }[] = [],
    walks: Footway[] = [],
    /** Corners nearby whose ways on are still to be worked out. */
    corners: number[] = [],
    opening: Chore = nothing(),
    whole = 0,
    started = false;
  const centre = { x: Infinity, z: Infinity };
  /** What each of the people looks like, and what they have with them. */
  const looks = new Map<number, { shape: number; seed: number; snow?: boolean; who?: Persona; with?: Passing["with"]; /** Had a few drinks. */ merry?: boolean; high?: number }>();
  const dogs = new Map<number, Dog>();
  const honked = new Map<Mover, number>();
  const cyclists = new Set<number>();
  let shapes: readonly Known[] | undefined;
  let waiting = new Map<string, Walker>();

  /** Sets a car on the road where its mover is. */
  function seat(m: Mover, dt: number) {
    const row = fleet.row(m.slot);
    const c = Math.cos(m.heading),
      s = -Math.sin(m.heading);
    const u = m.long * 0.6,
      v = m.wide * 0.8;
    const level = (a: number, b: number) =>
      town.level(m.x + c * a - s * b, m.z + s * a + c * b);
    const [front, back, right, left] = [level(u, 0), level(-u, 0), level(0, v), level(0, -v)];
    const follow = 1 - Math.exp(-14 * dt);
    row[0] = m.x;
    row[1] += ((front + back) / 2 + 0.004 - row[1]) * follow;
    row[2] = m.z;
    row[3] = m.heading;
    row[6] += ((front - back) / (2 * u) - (m.braking && m.pace > 0.5 ? 0.012 : 0) - row[6]) * follow;
    row[7] += ((right - left) / (2 * v) - row[7]) * follow;
    // The wheels turn and the lamps at the back light up.
    const turned = (m.rolled / (2 * Math.PI * (fleet.axles?.[Math.floor(row[4])][2] ?? 0.33))) % 1;
    row[4] = Math.floor(row[4]) + 0.01 + 0.98 * turned;
    row[5] = (row[5] % 32) + (m.braking ? 32 : 0);
  }
  function hide(n: number) {
    const row = fleet.row(n);
    fleet.marks?.mend(n);
    row[0] = row[2] = nowhere;
    row[4] = Math.floor(row[4]);
    row[5] %= 32;
  }
  /** Looks around for lanes and sidewalks where someone may come from. */
  function look(x: number, z: number) {
    if (Math.hypot(x - centre.x, z - centre.z) < 25) return;
    Object.assign(centre, { x, z });
    lanes = [];
    whole = 0;
    for (const lane of streets.network.lanes) {
      if (lane.drive.long < 16) continue;
      const near = [0, 0.5, 1].some((t) => {
        const [u, v] = pointAt(lane.drive, lane.drive.long * t);
        return Math.hypot(u - x, v - z) < drivers;
      });
      if (!near) continue;
      const weight = lane.drive.long * (lane.main ? 2.6 : 1);
      whole += weight;
      lanes.push({ lane, weight });
    }
    walks = streets.ways.near(x, z, strollers).filter(({ path }) => path.long > 6);
    corners = walks.flatMap(({ ends }) => ends);
  }
  /** Finds a place on the road that nobody looks at, or any place when life begins. */
  function placeFor(kind: "car" | "bicycle", x: number, z: number, sees: Sees | undefined) {
    let pick = luck() * whole;
    const found = lanes.find(({ weight }) => (pick -= weight) <= 0);
    if (!found) return;
    const { lane } = found;
    const line = kind === "car" ? lane.drive : lane.ride;
    const s = 4 + luck() * (line.long - 10);
    return placeOn(lane, line, s, x, z, sees);
  }
  function placeOn(lane: Lane, line: Lane["drive"], s: number, x: number, z: number, sees: Sees | undefined) {
    const [u, v] = pointAt(line, s);
    const away = Math.hypot(u - x, v - z);
    if (away > drivers || away < (sees ? 60 : 13)) return;
    if (sees && away < 235 && sees(u, town.level(u, v) + 1, v, 5)) return;
    for (const m of cars.movers)
      if (Math.abs(m.x - u) < 12 && Math.abs(m.z - v) < 12) return;
    for (const n of dazed.keys()) {
      const row = fleet.row(n);
      if (Math.hypot(row[0] - u, row[2] - v) < 12) return;
    }
    return { lane, s };
  }
  const falls = mishaps(luck, {
    level: town.level,
    hold: town.solid.hold,
    joints: (shape) => shapes![shape].joints,
  });
  /** Where the one on foot was a moment ago. */
  let stroll: Point | undefined,
    /** Until when a fallen player is not hit again. */
    sore = 0;
  /** Someone new at a place, who does not look like those nearby. Gives their number. */
  function meet(x: number, z: number, ages: readonly Persona["age"][] = ["teen", "adult", "adult", "elder"], sits = false) {
    const near = new Map<number, number>();
    for (const w of people.all)
      if (Math.hypot(w.x - x, w.z - z) < 60) near.set(w.who, (near.get(w.who) ?? 0) + 1);
    const [{ shape }] = outdoors(shapes!, ages, sits)
      .map((shape) => ({ shape, seen: (near.get(shape) ?? 0) + luck() * 0.9 }))
      .sort((a, b) => a.seen - b.seen);
    const slot = nextSlot++;
    looks.set(slot, { shape, seed: Math.floor(luck() * 1e9), merry: many.late && luck() < 0.22 });
    return { slot, shape };
  }
  function dressed(look: { shape: number; seed: number; merry?: boolean }, snow: boolean) {
    const who = persona(shapes!, look.shape, look.seed, snow);
    const { wrapped, robe, bearded } = cast[shapes![look.shape].name];
    return look.merry && who.age === "adult" && !wrapped && !robe && !bearded ? tipsy(who) : who;
  }
  /** What someone looks like in this season. */
  function lookOf(slot: number) {
    const look = looks.get(slot)!,
      snow = winter();
    if (look.snow !== snow) Object.assign(look, { snow, who: dressed(look, snow) });
    return look.who!;
  }
  function leave(w: Walker) {
    for (const o of people.all)
      if (o === w || o.mate === w) {
        looks.delete(o.slot);
        dogs.delete(o.slot);
      }
    falls.forget(w.slot);
    people.leave(w);
  }
  /** Gives someone who sets out a child, a friend, a dog or a stroller to go with. */
  function accompany(w: Walker) {
    const { age } = cast[shapes![w.who].name];
    if (lookOf(w.slot).jogs) return;
    const look = looks.get(w.slot)!,
      pick = luck();
    const beside = (ages: Persona["age"][], abreast: number, pace: number, room: number) => {
      const { slot, shape } = meet(w.x, w.z, ages);
      w.side += room;
      w.pace = Math.min(w.pace, pace);
      return people.join(slot, shape, w, abreast, luck() * 0.12);
    };
    if (age === "teen") {
      if (pick < 0.5) beside(["teen"], 0.66, 1.3, 0.25);
    } else if (pick < 0.11) beside(["child"], 0.5, 1.02, 0.15).safe = w.safe = true;
    else if (pick < 0.17 && age === "adult") {
      look.with = "stroller";
      w.safe = true;
      if (luck() < 0.5) beside(["adult"], 0.72, 1.15, 0.3).safe = true;
    } else if (pick < 0.27) {
      look.with = "dog";
      const { x, z, heading } = w;
      dogs.set(w.slot, { owner: w.slot, x: x + Math.cos(heading), y: 0, z: z - Math.sin(heading), heading, gone: 0, pace: 0 });
    } else if (pick < 0.43) beside(["adult", "elder"], 0.66, 1.25, 0.25);
  }
  /** Some who stand on the sidewalk and talk. */
  function gather(way: Footway, s: number) {
    const [x, z] = onWay(way, s, false),
      [u, v] = onWay(way, s + 0.6, false);
    const long = Math.hypot(u - x, v - z) || 1,
      count = luck() < 0.6 ? 2 : 3,
      first = luck() * Math.PI;
    const middle: Point = [x - ((v - z) / long) * 0.45, z + ((u - x) / long) * 0.45];
    const spots = Array.from({ length: count }, (_, k): [Point, number] => {
      const a = first + (k * Math.PI * 2) / count,
        far = count === 2 ? 0.44 : 0.52;
      // Each looks at the middle of the others.
      return [[middle[0] + Math.cos(a) * far, middle[1] + Math.sin(a) * far], Math.atan2(Math.sin(a), -Math.cos(a))];
    });
    if (!spots.every(([[a, b]]) => town.paved(a, b) && !town.solid.posted(a, b, 0.3))) return;
    // Now and then a song comes on that nobody can stand still to.
    const does = luck() < 0.16 ? "dance" : "talk";
    people.gather(
      spots.map(([spot, heading], k) => {
        const { slot, shape } = meet(...spot, k ? undefined : ["adult", "elder"]);
        const w = people.post(slot, shape, spot, heading, does);
        w.gone = k * 5.5;
        return w;
      }),
    );
  }
  let lastDispatch: number | undefined;
  let nextSlot = 0,
    beat = 1;

  function populate(x: number, z: number, sees: Sees | undefined) {
    const tries = sees ? 3 : 700;
    const sizeOf = (n: number) => fleet.halves[Math.floor(fleet.row(n)[4])];
    function drive(next: number, lane: Lane, s: number, served?: Served, trip?: Trip) {
      const [n] = spare.splice(next, 1);
      const row = fleet.row(n);
      const m = cars.add("car", n, sizeOf(n), lane, s, undefined, served);
      m.trip = trip;
      going.set(n, m);
      row[1] = town.level(m.x, m.z);
      row[6] = row[7] = 0;
      seat(m, 1);
    }
    const { service, now } = many;
    if (service && now !== undefined) {
      // A clock jump can put the same trip on the other side of the city.
      const jumped = lastDispatch !== undefined && (now < lastDispatch || now - lastDispatch > 60);
      lastDispatch = now;
      const running = new Set<number>();
      for (const m of going.values()) {
        if (!m.trip || !m.line) continue;
        if (jumped || now < m.trip.start || now > m.trip.end) m.line = undefined;
        else running.add(m.line.line.index);
      }
      // A scheduled bus can enter even when the overnight car quota is already full.
      dispatch: for (const { lane } of lanes) {
        for (const call of streets.network.lines.get(lane) ?? []) {
          if (running.size >= 2) break dispatch;
          if (running.has(call.line.index)) continue;
          for (const { trip, s } of service.at(call.line, now)) {
            const along = s - call.s;
            if (along < -6 || along > lane.drive.long + 6) continue;
            const place = placeOn(lane, lane.drive, Math.max(6, Math.min(lane.drive.long - 6, along)), x, z, sees);
            if (!place) continue;
            const next = spare.findIndex((n) => isBus(sizeOf(n)));
            if (next < 0) break dispatch;
            drive(next, lane, place.s, call, trip);
            running.add(call.line.index);
            break;
          }
        }
      }
    }
    for (let k = 0; k < tries && going.size + Math.min(8, standing) < many.cars && spare.length; k++) {
      const place = placeFor("car", x, z, sees);
      if (!place) continue;
      const next = Math.floor(luck() * spare.length);
      const size = sizeOf(spare[next]);
      if (isBus(size) || !suits(size, place.lane, streets.served)) continue;
      drive(next, place.lane, place.s);
    }
    if (!shapes) return;
    const riders = Math.round(many.bicycles * (winter() ? 0.3 : 1));
    for (let k = 0; k < tries && cyclists.size < riders; k++) {
      const place = placeFor("bicycle", x, z, sees);
      if (!place) continue;
      const { slot } = meet(x, z, ["teen", "adult"]);
      cars.add("bicycle", slot, [0.88, 0.3], place.lane, place.s);
      cyclists.add(slot);
    }
    const strolling = Math.round(many.people * (winter() ? 0.75 : 1));
    for (let k = 0; k < tries && people.all.size < strolling && walks.length; k++) {
      const way = walks[Math.floor(luck() * walks.length)];
      const s = luck() * way.path.long;
      const [u, v] = onWay(way, s, false);
      const away = Math.hypot(u - x, v - z);
      if (away > strollers || away < (sees ? 30 : 6)) continue;
      if (sees && away < 80 && sees(u, town.level(u, v) + 1, v, 3)) continue;
      if ([...people.all].some((w) => Math.hypot(w.x - u, w.z - v) < 2)) continue;
      if (!way.across && luck() < 0.07) {
        gather(way, s);
        continue;
      }
      const { slot, shape } = meet(u, v);
      const w = people.add(slot, shape, way, luck() < 0.5 ? s : way.path.long - s, luck() < 0.5);
      w.pace = lookOf(slot).pace;
      accompany(w);
    }
  }
  /** People who wait for the bus, and those who sit on benches and stairs. */
  function atRest(x: number, z: number, sees?: Sees) {
    const now = new Map<string, Walker>();
    const stay = (name: string, spot: Point, heading: number, rest: Move, high?: number) => {
      let w = waiting.get(name);
      if (!w) {
        const { slot, shape } = meet(...spot, undefined, rest === "sit");
        w = people.post(slot, shape, spot, heading, rest);
        w.gone = luck() * 20;
        looks.get(slot)!.high = high;
      }
      now.set(name, w);
    };
    for (const [u, v, heading, shelter] of streets.plan.buses) {
      if (Math.hypot(u - x, v - z) > strollers + 10) continue;
      const count = Math.floor(chance(u, v) * 4);
      for (let k = 0; k < count; k++) {
        const c = Math.cos(heading),
          s = -Math.sin(heading);
        const a = shelter ? -0.5 : -0.35 - 0.3 * k,
          b = shelter ? shelter - 1.4 + k * 1.3 : 1 + k * 0.85;
        const spot: Point = [u + c * a - s * b, v + s * a + c * b];
        if (town.under(...spot) !== "walk" || !town.paved(...spot) || town.solid.posted(...spot, 0.3)) continue;
        const own = chance(v + k, u);
        stay(`${u},${v},${k}`, spot, heading + (own - 0.5) * 1.2, own < 0.4 ? "phone" : "idle");
      }
    }
    // Few sit outside in the cold.
    const cold = winter() ? 0.15 : 1;
    for (const { x: u, z: v, y, heading, often } of seats(x, z, strollers)) {
      const name = `${u},${v}`;
      if (chance(u, v) >= often * cold) continue;
      // Nobody sits down before someone's eyes.
      if (!waiting.has(name) && Math.hypot(u - x, v - z) < 60 && sees?.(u, town.level(u, v) + 1, v, 1)) continue;
      stay(name, [u, v], heading, "sit", y);
    }
    for (const [name, w] of waiting) if (!now.has(name)) leave(w);
    waiting = now;
  }
  /** Dogs keep a little ahead of whoever holds the leash, and to their right. */
  function lead(dt: number) {
    for (const d of dogs.values()) {
      const w = [...people.all].find(({ slot }) => slot === d.owner);
      if (!w) continue;
      const c = Math.cos(w.heading),
        s = -Math.sin(w.heading);
      const roam = Math.sin(cars.clock * 0.7 + d.owner) * 0.14;
      const dx = w.x + c * (0.72 + roam) - s * 0.42 - d.x,
        dz = w.z + s * (0.72 + roam) + c * 0.42 - d.z,
        far = Math.hypot(dx, dz);
      const wish = far < 0.12 ? 0 : Math.min(4.5, w.went + (far - 0.15) * 2.2);
      d.pace += (wish - d.pace) * (1 - Math.exp(-8 * dt));
      if (d.pace > 0.05) {
        const step = Math.min(far, d.pace * dt);
        d.x += (dx / (far || 1)) * step;
        d.z += (dz / (far || 1)) * step;
        d.gone += step;
        const way = far > 0.3 ? Math.atan2(-dz, dx) : w.heading;
        d.heading += turnBetween(d.heading, way) * (1 - Math.exp(-6 * dt));
      }
      d.y = town.level(d.x, d.z);
    }
  }

  /** The nearest place of a sidewalk, and the way along it. */
  function wayBeside(x: number, z: number) {
    let least = Infinity,
      best: { way: Footway; s: number; back: boolean } | undefined;
    for (const way of streets.ways.near(x, z, 40))
      for (const back of [false, true])
        for (let s = 0; s < way.path.long; s += 1.5) {
          const [u, v] = onWay(way, s, back);
          const away = Math.hypot(u - x, v - z);
          if (way.across || away >= least) continue;
          least = away;
          best = { way, s, back };
        }
    return best;
  }
  /** Someone falls, because of a car or by themselves. */
  function knockOver(w: Walker, from: "stands" | "rides", velocity: readonly [number, number], blow: Blow, speed: number, by?: Body) {
    for (const o of people.all) if (o.mate === w) o.mate = undefined;
    const look = looks.get(w.slot)!;
    look.high = undefined;
    if (w.rest === "sit") w.rest = "idle";
    const hard = speed > heavy;
    falls.fall(w, lookOf(w.slot).tall, from, velocity, blow, hard, by && { x: by.x, z: by.z });
    if (by) falls.show(w, hard);
  }
  /** Someone on a bicycle comes off it, and goes on on foot later. */
  function unseat(m: Mover, blow: Blow, speed: number, by?: Body) {
    const best = wayBeside(m.x, m.z);
    if (!best) return;
    const { slot, x, z, heading } = m;
    const speeds = [Math.cos(heading) * m.pace, -Math.sin(heading) * m.pace] as const;
    falls.topple(m, town.level(x, z), by ? [by.vx * 0.9, by.vz * 0.9] : speeds, speed);
    cars.leave(m);
    cyclists.delete(slot);
    const w = people.add(slot, looks.get(slot)!.shape, best.way, best.s, best.back);
    Object.assign(w, { x, z, heading });
    knockOver(w, "rides", speeds, blow, speed, by);
  }
  const womanly = (slot: number) => lookOf(slot).sex === "f";
  /** Whether a bicycle can go somewhere. */
  const rideable = (x: number, z: number) => town.under(x, z) === "road" && !streets.taken(x, z, 0.4) && !town.solid.posted(x, z, 0.4);
  /** Whoever is touched by a fast car is knocked over, and the car feels it. */
  function collide(strikers: readonly Body[], pile?: Pile) {
    for (const b of strikers) {
      const reach = b.long + 1.2;
      for (const w of [...people.all]) {
        if (w.down || w.safe || Math.abs(w.x - b.x) > reach || Math.abs(w.z - b.z) > reach) continue;
        const c = Math.cos(w.heading) * w.went,
          s = -Math.sin(w.heading) * w.went;
        const hit = falls.hit(b, w.x, w.z, c, s);
        if (!hit) continue;
        const { x, z, slot } = w;
        knockOver(w, "stands", [c, s], hit.blow, hit.speed, b);
        falls.tell({ what: "body", x, z, speed: hit.speed, vx: b.vx, vz: b.vz, slot, woman: womanly(slot), car: b });
        pile?.touched(b, x, z, hit.speed, 0.075);
      }
      for (const m of [...cars.movers]) {
        if (m.kind !== "bicycle" || Math.abs(m.x - b.x) > reach || Math.abs(m.z - b.z) > reach) continue;
        const c = Math.cos(m.heading),
          s = -Math.sin(m.heading);
        for (const end of [0.5, 0, -0.5]) {
          const hit = falls.hit(b, m.x + c * end, m.z + s * end, c * m.pace, s * m.pace);
          if (!hit) continue;
          const { x, z, slot } = m;
          unseat(m, hit.blow, hit.speed, b);
          falls.tell({ what: "bicycle", x, z, speed: hit.speed, vx: b.vx, vz: b.vz, slot, woman: womanly(slot), car: b });
          pile?.touched(b, x, z, hit.speed, 0.09);
          break;
        }
      }
    }
  }
  /** A car that cannot stop in time, or slides, hits the one whom the player moves on foot. */
  function runDown(x: number, z: number, pile?: Pile) {
    if (cars.clock < sore) return;
    const hits = (b: Body) => {
      if (Math.hypot(b.x - x, b.z - z) > b.long + 1.5) return false;
      const hit = falls.hit(b, x, z, 0, 0, 0.45);
      if (!hit) return false;
      sore = cars.clock + 2;
      falls.show({ x, z, slot: -1 }, false);
      falls.tell({ what: "player", x, z, speed: hit.speed, vx: b.vx, vz: b.vz, slot: 0, car: b });
      return true;
    };
    for (const b of pile?.awake.values() ?? [])
      if (hits(b)) return pile!.touched(b, x, z, Math.hypot(b.vx, b.vz), 0.075);
    for (const m of cars.movers) {
      if (m.kind !== "car") continue;
      const c = Math.cos(m.heading) * m.pace,
        s = -Math.sin(m.heading) * m.pace;
      if (hits({ ...body(m.x, m.z, m.heading, m.long, m.wide), vx: c, vz: s })) return;
    }
  }
  /** Someone on foot runs into others with the shoulder. */
  function shove(x: number, z: number, dt: number) {
    const [vx, vz] = stroll && dt ? [(x - stroll[0]) / dt, (z - stroll[1]) / dt] : [0, 0];
    stroll = [x, z];
    const fast = Math.hypot(vx, vz);
    if (fast < 2 || fast > 9 || cars.clock < sore) return;
    for (const w of people.all) {
      const dx = w.x - x,
        dz = w.z - z,
        far = Math.hypot(dx, dz) || 1;
      if (far > 0.66 || w.down || w.reel || w.safe) continue;
      const speed = (vx * dx + vz * dz) / far;
      if (speed < 1.6) continue;
      w.reel = { x: dx / far, z: dz / far, t: 0, hard: Math.min(2.6, speed * 0.5) };
      w.watch = { x, z, how: speed > 4 ? "angry" : "idle", left: 1.6 + speed * 0.3 };
      falls.tell({ what: "shoulder", x: w.x, z: w.z, speed, vx, vz, slot: w.slot, woman: womanly(w.slot) });
    }
  }

  /** Someone in the traffic is not there any more. */
  function sendOff(m: Mover) {
    cars.leave(m);
    honked.delete(m);
    if (m.kind === "bicycle") {
      cyclists.delete(m.slot);
      looks.delete(m.slot);
    } else {
      going.delete(m.slot);
      hide(m.slot);
      spare.unshift(m.slot);
    }
  }
  function passing(w: Walker): Passing {
    const { with: along, high } = looks.get(w.slot)!,
      who = lookOf(w.slot);
    return {
      ...{ slot: w.slot, who, x: w.x, z: w.z, heading: w.heading, move: w.move, gone: w.gone },
      y: high ?? town.level(w.x, w.z),
      raised: high !== undefined,
      with: along,
      fall: falls.of(w.slot),
      reel: w.reel,
      dropped: w.down || w.limps,
      holds: w.limps && w.slot % 2 === 0,
      led: who.age === "child" ? w.mate?.slot : undefined,
    };
  }

  return {
    clock: () => cars.clock,
    /** The crossings with signals. */
    get turns() {
      return streets.network.turns;
    },
    /** The signals that lie on the ground. Whoever comes to their crossings stops and takes turns. */
    darken(out: ReadonlySet<Signal>) {
      for (const turn of streets.network.turns.values()) turn.dark = new Set(turn.signals.filter((s) => out.has(s)));
    },
    /** People come out once their shapes are there. */
    populateWith(all: readonly Known[], how?: Record<"front" | "back", Lying>) {
      shapes = all;
      if (how) falls.learn(how);
    },
    /** Lays out the sidewalks that life needs to begin around a place, and those across the streets where they end. */
    settle: (x: number, z: number) => streets.ways.laid(x, z, strollers + 80),
    /**
     * Lays the streets out anew, as when more of the city comes up or some of it goes, and hands
     * back a step that brings everyone onto them where they are.
     */
    *relay(plan: StreetsHere, works: Works | undefined, x: number, z: number): Chore<() => void> {
      const next = yield* laidOut(plan, works);
      const nearby = yield* next.ways.laid(x, z, strollers + 80);
      // People may already be halfway across the next street at the handoff.
      for (const way of nearby) for (const end of way.ends) yield* next.ways.opened(end);
      return () => {
        streets = next;
        opening = nothing();
        // The numbers of ways and corners mean something else on these streets.
        walks = [];
        corners = [];
        Object.assign(centre, { x: Infinity, z: Infinity });
        for (const m of cars.relay(next.network)) sendOff(m);
        for (const w of people.relay(next.ways, 60)) {
          const best = !w.mate && wayBeside(w.x, w.z);
          if (!best) {
            leave(w);
            continue;
          }
          const [hx, hz] = onWay(best.way, best.s, best.back);
          Object.assign(w, { way: best.way, s: best.s, back: best.back, dx: w.x - hx, dz: w.z - hz, hx, hz, goes: undefined, stand: undefined });
        }
      };
    },
    /** Cars that come to drive about, or that go with the part of the city they belong to. */
    enlist(more: Iterable<number>) {
      for (const n of more) {
        roving.add(n);
        home.set(n, [...fleet.row(n)]);
        if (!started) continue;
        hide(n);
        spare.push(n);
      }
    },
    /** Lets go of cars. Hands back those that stay for now, since they are on their way. */
    release(some: Iterable<number>): number[] {
      const busy: number[] = [],
        parted = new Set<number>();
      for (const n of some) {
        if (going.has(n) || dazed.has(n)) {
          busy.push(n);
          // Home is gone, so it waits out of sight when everyone goes home.
          if (roving.has(n)) home.set(n, [nowhere, 0, nowhere, 0, ...fleet.row(n).slice(4)]);
          continue;
        }
        roving.delete(n);
        home.delete(n);
        parted.add(n);
      }
      spare = spare.filter((n) => !parted.has(n));
      return busy;
    },
    /** Life begins around a place. */
    start(x: number, z: number, driven?: number) {
      if (started) return;
      started = true;
      spare = [];
      for (const n of roving) {
        if (n === driven) dazed.set(n, { rested: -Infinity });
        else {
          hide(n);
          spare.push(n);
        }
      }
      look(x, z);
      populate(x, z, undefined);
    },
    /** How fast a car goes that someone runs into. */
    speedOf(n: number): [number, number] | undefined {
      const m = going.get(n);
      return m && [Math.cos(m.heading) * m.pace, -Math.sin(m.heading) * m.pace];
    },
    /** A car in the traffic stops for someone who comes to its door. It drives on when they don't. */
    halt(n: number) {
      const mover = going.get(n);
      if (!mover) return;
      cars.leave(mover);
      going.delete(n);
      dazed.set(n, { mover, rested: -4 });
    },
    /** The driver of a car gets out at a place, and walks away. Says whether there was one. */
    oust(n: number, [x, z]: Point) {
      this.halt(n);
      const state = dazed.get(n);
      if (!state?.mover) return false;
      state.mover = undefined;
      state.rested = -Infinity;
      if (!shapes) return true;
      const best = wayBeside(x, z);
      if (!best) return true;
      const slot = nextSlot++,
        who = driverOf(shapes, n);
      looks.set(slot, who);
      const w = people.add(slot, who.shape, best.way, best.s, best.back);
      w.pace = lookOf(slot).pace;
      w.dx = x - w.hx;
      w.dz = z - w.hz;
      Object.assign(w, { x, z, waits: 0, move: "idle", before: "idle" });
      return true;
    },
    /**
     * Everyone goes on for a moment, around someone at the wheel or on foot. Says who loses their
     * patience.
     */
    advance(
      dt: number,
      x: number,
      z: number,
      ride: Ride | undefined,
      sees: Sees,
      /** The cars that were hit and slide. */
      pile: Pile | undefined = ride?.pile,
      /** What fell over and lies about. */
      lying: readonly Round[] = [],
    ) {
      if (shapes && people.all.size === 0 && !cyclists.size) {
        // The first people are there when they are first drawn.
        populate(x, z, undefined);
      }
      // Newcomers can wait a moment.
      if ((beat += dt) > 0.12) {
        beat = 0;
        look(x, z);
        populate(x, z, sees);
        if (shapes) atRest(x, z, sees);
      }
      // One sidewalk at a time, so that no frame waits for all of them.
      if (opening.next().done && corners.length) opening = streets.ways.opened(corners.pop()!);
      const others: Round[] = [],
        threats: Round[] = [];
      const stands = (
        b: Omit<Body, "spin" | "mass">,
        of: unknown,
      ) => {
        const { vx, vz, wide: radius } = b;
        for (const [u, v] of rounds(b as Body)) {
          const r = { x: u, z: v, radius, vx, vz, of };
          others.push(r);
          if (Math.hypot(vx, vz) > 1.6) threats.push(r);
        }
      };
      for (const r of lying) if (Math.hypot(r.x - x, r.z - z) < drivers) others.push(r);
      for (const [n, b] of pile?.awake ?? []) {
        stands(b, n);
        const m = going.get(n),
          state = dazed.get(n);
        if (m) {
          cars.leave(m);
          going.delete(n);
          dazed.set(n, { mover: m, rested: 0 });
        } else if (state) state.rested = Math.min(0, state.rested);
        else dazed.set(n, { parked: !roving.has(n), rested: 0 });
      }
      if (ride) {
        stands(ride.me, "player");
        const mover = going.get(ride.car);
        if (mover) {
          cars.leave(mover);
          going.delete(ride.car);
        }
        // It stays where its driver leaves it, for as long as the game goes on.
        if (!dazed.get(ride.car)?.kept)
          dazed.set(ride.car, { parked: !roving.has(ride.car), rested: -Infinity, kept: true });
      } else others.push({ x, z, radius: 0.35, vx: 0, vz: 0, of: "player" });
      standing = 0;
      for (const [n, state] of dazed) {
        const row = fleet.row(n);
        const away = Math.hypot(row[0] - x, row[2] - z);
        if (!state.parked && !state.kept) standing++;
        // Whoever cannot drive on puts the hazard lights on.
        const hurt = Boolean(state.mover) && (fleet.marks?.harm(n)?.total ?? 0) > broken;
        if (n !== ride?.car) row[5] = (row[5] % 32) + (state.mover ? (hurt && state.rested > 0.8 ? 64 : 32) : 0);
        if (n === ride?.car || pile?.awake.has(n)) continue;
        const [long, wide] = fleet.halves[Math.floor(row[4])];
        stands({ x: row[0], z: row[2], heading: row[3], long, wide, vx: 0, vz: 0 }, n);
        state.rested += dt;
        if (!state.kept && away > 120 && !sees(row[0], row[1], row[2], 5)) {
          dazed.delete(n);
          if (state.parked) pile?.restore(n);
          else {
            hide(n);
            spare.unshift(n);
          }
        } else if (state.mover && !hurt && state.rested > 3) {
          if (cars.rejoin(state.mover, row[0], row[2], row[3])) {
            going.set(n, state.mover);
            dazed.delete(n);
          } else state.rested = -5;
        }
      }

      const strikers = [...(ride ? [ride.me] : []), ...(pile?.awake.values() ?? [])].filter(({ vx, vz }) => Math.hypot(vx, vz) > 1.2);
      if (shapes && strikers.length) collide(strikers, pile);
      if (ride) stroll = undefined;
      else {
        runDown(x, z, pile);
        shove(x, z, dt);
      }
      others.push(...falls.rounds());
      const street = [...others];
      for (const m of cars.movers) for (const r of m.rounds) street.push(r);
      people.advance(dt, cars.clock, street, threats);
      for (const w of [...people.all]) {
        if (w.leap) {
          const [vx, vz] = w.leap;
          knockOver(w, "stands", [0, 0], { vx, vz, high: 0.9, up: 1.9 }, 0);
        }
        others.push(...seenAs(w));
      }
      falls.advance(dt, people.all, (u, v) =>
        fleet.nearby(u, v, 7).map((n): Block => {
          const [p, , q, heading, model] = fleet.row(n),
            [long, wide] = fleet.halves[Math.floor(model)],
            tall = fleet.heights?.[Math.floor(model)];
          const b = n === ride?.car ? ride.me : pile?.awake.get(n);
          if (b) return { ...b, tall };
          const pace = going.get(n)?.pace ?? 0;
          return { x: p, z: q, heading, long, wide, tall, vx: Math.cos(heading) * pace, vz: -Math.sin(heading) * pace };
        }),
      );
      falls.clear((u, y, v) => Math.hypot(u - x, v - z) > 30 && !sees(u, y + 0.4, v, 1));
      for (const m of [...cars.movers])
        if (m.rider && steer(m, m.rider, threats, dt, chance(m.slot, 3), rideable) && shapes)
          unseat(m, { vx: Math.cos(m.heading) * m.pace, vz: -Math.sin(m.heading) * m.pace, high: 0.9, up: 0.4 }, 0);
      const gone = cars.advance(dt, others);
      const impatient: Mover[] = [];
      for (const m of [...cars.movers, ...gone]) {
        const away = Math.hypot(m.x - x, m.z - z);
        const left = gone.includes(m);
        const lost =
          away > drivers + 40 ||
          // A bus at the end of its line goes to the garage as soon as nobody looks.
          (isBus([m.long, m.wide]) && !m.line && streets.network.lines.size > 0 && away > 60 && !sees(m.x, town.level(m.x, m.z) + 1.5, m.z, 6)) ||
          (m.stuck > 40 && away > 70 && !sees(m.x, town.level(m.x, m.z), m.z, 6));
        if (left || lost) {
          sendOff(m);
          continue;
        }
        if (m.kind === "car") {
          seat(m, dt);
          // It could not stop in time.
          if (pile && m.pace > 0.4)
            for (const n of dazed.keys()) {
              const row = fleet.row(n);
              if (n !== ride?.car && Math.abs(row[0] - m.x) < 6 && Math.abs(row[2] - m.z) < 6) pile.disturb(n, m.slot);
            }
        }
        if (m.blocker === "player" && m.stuck > (m.kind === "car" ? 2.5 : 1)) {
          const next = honked.get(m) ?? 0;
          if (cars.clock > next) {
            honked.set(m, cars.clock + 4 + luck() * 6);
            impatient.push(m);
          }
        }
      }
      const kept = new Set(waiting.values());
      for (const w of people.all)
        if (
          (!w.mate && !kept.has(w) && Math.hypot(w.x - x, w.z - z) > strollers + 25) ||
          // Whoever stayed on the ground was helped by the time someone comes back.
          (falls.downs.get(w.slot)?.stage === "sits" && Math.hypot(w.x - x, w.z - z) > 25 && !sees(w.x, town.level(w.x, w.z) + 0.6, w.z, 1.5))
        )
          leave(w);
      lead(dt);
      return impatient;
    },
    /** Who and what was hit since the last question. */
    knocks: falls.knocks,
    /** Those on their way through the streets. */
    movers: cars.movers as ReadonlySet<Mover>,
    /** The cars to draw where they are now. */
    *moving() {
      yield* going.keys();
      yield* dazed.keys();
    },
    /** The buses on the move, each with its line. */
    buses: () => [...going].filter(([, m]) => isBus([m.long, m.wide])).map(([car, m]) => ({ car, line: m.line?.line })),
    /** The cars that someone sits in who drives them. */
    *driven() {
      yield* going.keys();
      for (const [n, { mover }] of dazed) if (mover) yield n;
    },
    /** Everyone in the street. Whoever leads someone comes before them. */
    figures(): Passing[] {
      if (!shapes) return [];
      const all = [...people.all].map(passing);
      for (const m of cars.movers) {
        if (m.kind !== "bicycle") continue;
        const { slot, x, z, heading, rolled } = m;
        all.push({ slot, x, z, heading, who: lookOf(slot), y: town.level(x, z), move: "ride", gone: rolled / gear, balance: m.rider });
      }
      return all;
    },
    dogs: () => dogs.values(),
    bicycles(): Ridden[] {
      const all: Ridden[] = [];
      for (const m of cars.movers) {
        if (m.kind !== "bicycle" || !shapes) continue;
        const { x, z, heading, slot, rolled } = m;
        const c = Math.cos(heading) * 0.5,
          s = -Math.sin(heading) * 0.5;
        all.push({
          slot,
          x,
          y: town.level(x, z),
          z,
          heading,
          slope: town.level(x + c, z + s) - town.level(x - c, z - s),
          rolled,
          roll: m.rider?.lean,
        });
      }
      all.push(...falls.bicycles());
      return all;
    },
    /** Everyone goes home, and the cars are where they were. */
    rest() {
      if (!started) return;
      started = false;
      for (const m of [...cars.movers]) cars.leave(m);
      for (const w of [...people.all]) people.leave(w);
      going.clear();
      dazed.clear();
      cyclists.clear();
      waiting.clear();
      looks.clear();
      dogs.clear();
      honked.clear();
      falls.rest();
      stroll = undefined;
      centre.x = Infinity;
      for (const [n, row] of home) fleet.row(n).set(row);
    },
  };
}
/** The same without stopping. */
export const bustle = (...from: Parameters<typeof gathered>) => atOnce(gathered(...from));
export type Bustle = ReturnType<typeof bustle>;
