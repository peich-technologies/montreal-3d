import {
  body,
  drive,
  driven,
  idling,
  redline,
  rounds,
  speeds,
  type Body,
  type Controls,
} from "./car.ts";
import { builds, type Build } from "./builds.ts";
import type { Dents } from "./dents.ts";
import { ailing, sag, signOf, type Ails } from "./faults.ts";
import { follower, type Bulk } from "./follower.ts";
import { pileup, type Pile } from "./pile.ts";
import { suspension, type Four } from "./suspension.ts";
import { fall, lifted } from "./tilt.ts";
import type { Roads, Ground } from "./town.ts";

/** The cars of the district, by their number. A row holds x, y, z, heading, model, look and two slopes. */
export type Fleet = {
  /** The cars within a square around a place, added to a list if there is one. */
  nearby(x: number, z: number, limit: number, found?: number[]): number[];
  row(car: number): Float32Array;
  halves: [long: number, wide: number][];
  /** How tall each model stands. */
  heights?: number[];
  /** Where the wheels of each model turn: front and rear axle, height of the hubs and half the track. */
  axles?: (readonly [front: number, rear: number, hub: number, track: number])[];
  /** How a car is built and drives. */
  build?(car: number): Build;
  /** What crashes did to each of them. */
  marks?: Dents;
  /** Makes a car the best looking one of its kind, for whoever sits behind it first. */
  spruce?(car: number): void;
};
/** What the drawing of the driven car needs beside its place. */
export type Helm = {
  steer: number;
  /** Metres that the front and the rear wheels have rolled. */
  rolled: number;
  rolledRear: number;
  braking: boolean;
  /** How far each wheel moves up in its arch: front right, front left, rear right, rear left. */
  hop: Four;
};
/** What a driver hears and feels of the car, told anew with every `advance`. */
export type Gauges = {
  /** Turns of the engine per minute, with its idle and its red line. */
  turns: number;
  readonly idling: number;
  readonly redline: number;
  /** -1 backs up, 1 to 5 go ahead. */
  gear: number;
  /** The clutch is down for a change of gear. */
  shifting: boolean;
  /** How hard the engine pulls, from 0 to 1. It pushes back when it is below the pace of the wheels. */
  load: number;
  /** Speed ahead, in metres per second. */
  pace: number;
  /** How fast the tyres of each axle scrub over the ground, in metres per second. Grip is lost from about 1. */
  slip: { front: number; rear: number };
  /** The driven wheels turn this much faster than the ground goes by. */
  wheelspin: number;
  braking: boolean;
  handbrake: boolean;
  /** What the wheels are on. */
  surface: Ground;
  /** 1 on a dry road, about half in snow. */
  grip: number;
  /** How hard something was hit since the last frame, in metres per second. */
  knock: number;
  /** How fast the car slides along a wall or another car, in metres per second. */
  scrape: number;
  /** How much the car is still thrown about by a hit, from 0 to 1. */
  shaken: number;
  /** How hard the wheels went over a kerb since the last frame, from 0 to 1. */
  kerb: number;
  /** What is wrong with the car, once something is. */
  ails?: Ails;
};

const roomOf = (fleet: Fleet, car: number) =>
  fleet.halves[Math.floor(fleet.row(car)[4])];

/** How high the roof of a car is above the ground at a place, or nothing. */
export function roofAt(fleet: Fleet, x: number, z: number) {
  for (const car of fleet.nearby(x, z, 3.2)) {
    const [u, , v, heading, model] = fleet.row(car),
      [long, wide] = fleet.halves[Math.floor(model)];
    const c = Math.cos(heading),
      s = -Math.sin(heading),
      ahead = (x - u) * c + (z - v) * s,
      aside = (z - v) * c - (x - u) * s;
    if (Math.abs(aside) > wide || Math.abs(ahead) > long) continue;
    // The bonnet is lower than the roof.
    return (fleet.heights?.[Math.floor(model)] ?? 1.5) * (Math.abs(ahead) < long * 0.5 ? 1 : 0.65);
  }
  return 0;
}

/** The car to take from a place: a near one, sooner with free road ahead of it. */
export function carToTake(
  fleet: Fleet,
  x: number,
  z: number,
  reach: number,
  /** Whether a car there can set off: it stands on the road. */
  onRoad: (x: number, z: number) => boolean = () => true,
) {
  let best: number | undefined,
    least = Infinity;
  const near = fleet.nearby(x, z, reach + 12);
  for (const car of near) {
    const [u, , v, heading] = fleet.row(car);
    const away = Math.hypot(u - x, v - z);
    if (away > reach) continue;
    const c = Math.cos(heading),
      s = -Math.sin(heading);
    const blocked = near.some((other) => {
      const [p, , q] = fleet.row(other);
      const ahead = (p - u) * c + (q - v) * s,
        aside = (q - v) * c - (p - u) * s;
      return other !== car && ahead > 2 && ahead < 9 && Math.abs(aside) < 1.6;
    });
    const dead = (fleet.marks?.harm(car)?.faults.engine ?? 0) >= 1;
    const cost = away + (blocked ? 25 : 0) + (onRoad(u, v) ? 0 : 80) + (dead ? 200 : 0);
    if (cost < least) {
      least = cost;
      best = car;
    }
  }
  return best;
}

/** Someone at the wheel of one of the parked cars. */
export function ride(
  fleet: Fleet,
  car: number,
  town: Roads,
  /** 1 on a dry road. */
  hold: () => number,
  /** The speed of a car that someone else drives. */
  speedOf: (car: number) => readonly [number, number] | undefined = () =>
    undefined,
  /** The cars that were hit and still move, which outlast the ride. */
  pile: Pile = pileup(fleet, town, hold, speedOf),
) {
  const heightOf = (n: number) =>
    fleet.heights?.[Math.floor(fleet.row(n)[4])] ?? 1.5;
  const sliding = pile.take(car),
    [startX, , startZ, facing] = fleet.row(car);
  const build = fleet.build?.(car) ?? builds.sedan,
    [long, wide] = roomOf(fleet, car),
    axles = fleet.axles?.[Math.floor(fleet.row(car)[4])] ?? [long * 0.6, long * -0.6, 0.33, wide * 0.8];
  const me = driven(
    body(startX, startZ, facing, long, wide, heightOf(car), build.mass),
    build,
    axles[0] - axles[1],
  );
  [me.vx, me.vz] = sliding ? [sliding.vx, sliding.vz] : (speedOf(car) ?? [0, 0]);
  const pushed = pile.awake;
  const mine = fleet.row(car),
    half = me.base / 2,
    track = axles[3];
  const springs = suspension(mine[1], mine[6], mine[7], build);
  const camera = follower(me, heightOf(car), town);
  const gauges: Gauges = {
    turns: idling,
    idling,
    redline,
    gear: 1,
    shifting: false,
    load: 0,
    pace: 0,
    slip: { front: 0, rear: 0 },
    wheelspin: 0,
    braking: false,
    handbrake: false,
    surface: "road",
    grip: 1,
    knock: 0,
    scrape: 0,
    shaken: 0,
    kerb: 0,
  };
  let ails: Ails | undefined;
  const faults = () => fleet.marks?.harm(car)?.faults;
  const wrong = faults();
  if (wrong) ails = ailing(build, Math.random, wrong.engine < 1);
  let lastKnock = 0;
  let feet: [number, number, number][] = [];
  // The row of the car as it would be without springs.
  let grounded = mine.slice();
  let stood: Four | undefined,
    beside: number[] = [];
  /** Worn asphalt and turf are never quite even. */
  const uneven = (x: number, z: number, under: Ground) =>
    (under === "grass" ? 0.016 : 0.0035) *
    (Math.sin(x * 1.9 + z * 0.7) + Math.sin(x * 0.6 - z * 2.3));
  /** Where the four wheels stand: front right, front left, rear right, rear left. */
  function wheels(b: Body, u: number, v: number) {
    const c = Math.cos(b.heading),
      s = -Math.sin(b.heading);
    return [
      [u, v],
      [u, -v],
      [-u, v],
      [-u, -v],
    ].map(([p, q]): [number, number] => [b.x + c * p - s * q, b.z + s * p + c * q]);
  }

  /** Lets the driven car sink and lean on its springs. */
  function settle(dt: number, pull: [number, number], under: Ground) {
    const spots = wheels(me, half, track);
    const ground = spots.map(
      ([x, z]) => town.level(x, z) + uneven(x, z, under) + 0.004,
    ) as Four;
    const steps = ground.map((h, i) => Math.abs(h - (stood?.[i] ?? h)));
    stood = ground;
    feet = spots.map(([x, z], i) => [x, ground[i], z]);
    const pace = Math.hypot(me.vx, me.vz);
    gauges.kerb = Math.max(...steps) > 0.05 ? Math.min(1, 0.25 + pace / 16) : 0;
    if (gauges.kerb && pace > 13)
      steps.forEach((step, i) => step > 0.05 && fleet.marks?.kerb(car, i, pace, build));
    const f = ails && faults();
    // A flat tyre is lower, and thumps where it is folded.
    const stands = f
      ? (ground.map((h, i) => h - sag(f, i) + (f.tyres[i] >= 1 ? 0.022 * Math.max(0, Math.cos((me.rolled + i) * 3)) * Math.min(1, pace) : 0)) as Four)
      : ground;
    springs.advance(dt, stands, pull, half, track);
    [mine[0], mine[2], mine[3]] = [me.x, me.z, me.heading];
    const [fr, fl, br, bl] = ground;
    grounded = mine.slice();
    grounded[1] = (fr + fl + br + bl) / 4;
    grounded[6] = (fr + fl - br - bl) / (4 * half);
    grounded[7] = (fr + br - fl - bl) / (4 * track);
    [mine[1], mine[6], mine[7]] = springs.lie;
    if (fall(pile.tilt, dt, half, track)) {
      mine[1] += lifted(pile.tilt, half, track);
      mine[6] += pile.tilt.pitch;
      mine[7] += pile.tilt.roll;
    }
  }

  return {
    car,
    me,
    build,
    pushed,
    pile,
    /** Gets out. A car that still moves goes on by itself. */
    leave() {
      pile.leave(car, me);
    },
    get helm(): Helm {
      const { steer, rolled, rolledRear, braking } = me;
      return { steer, rolled, rolledRear, braking, hop: springs.hop };
    },
    gauges,
    camera,
    /** Its row in the fleet with the height and slopes of the road under it, where its shadow lies. */
    get footing() {
      return grounded;
    },
    /** How high the car stands. */
    get height() {
      return mine[1];
    },
    /** Where the wheels touch the ground: front right, front left, rear right, rear left. */
    get feet() {
      return feet;
    },
    /** Its hurt parts as a number for the bar, and whether it will never run again. */
    get sign() {
      const f = faults();
      return f ? signOf(f) : 0;
    },
    get dead() {
      return Boolean(ails && !ails.running && (faults()?.engine ?? 0) >= 1);
    },
    /** The end of the exhaust. */
    get pipe(): [number, number, number] {
      const c = Math.cos(me.heading),
        s = -Math.sin(me.heading);
      const u = -me.long - 0.05,
        v = me.wide * 0.55;
      return [me.x + c * u - s * v, mine[1] + 0.32, me.z + s * u + c * v];
    },
    /** Speed ahead, in metres per second. */
    get pace() {
      return speeds(me)[0];
    },
    /** Goes on for a moment. Says how hard something was hit and which cars came to rest. */
    advance(dt: number, asked: Controls) {
      const f = faults();
      if (!f) ails = undefined;
      else ails ??= ailing(build);
      gauges.ails = ails;
      const to = f && ails ? ails.advance(dt, f, asked, speeds(me)[0], me.rolled, lastKnock) : asked;
      me.limp = ails?.limp;
      town.approach(me.x, me.z);
      const under = town.under(me.x, me.z);
      const grass = under === "grass";
      const c = Math.cos(me.heading),
        s = -Math.sin(me.heading);
      const footing = {
        grip: hold() * (grass ? 0.7 : 1),
        drag: grass ? 0.9 : 0,
        slope:
          (town.level(me.x + c * 1.4, me.z + s * 1.4) -
            town.level(me.x - c * 1.4, me.z - s * 1.4)) /
          2.8,
      };
      // A kerb is a bump, not a hill.
      footing.slope = Math.max(-0.12, Math.min(0.12, footing.slope));
      beside = fleet.nearby(me.x, me.z, 16);
      pile.begin(me, car);
      const pull: [number, number] = [0, 0];
      const blow: [number, number] = [0, 0];
      let knock = 0;
      const steps = Math.max(1, Math.ceil(dt * 120)),
        step = dt / steps;
      for (let i = 0; i < steps; i++) {
        const [x, z] = [me.x, me.z];
        drive(me, to, footing, step);
        pull[0] += me.pull[0] / steps;
        pull[1] += me.pull[1] / steps;
        const [ahead, left] = speeds(me);
        knock = Math.max(knock, pile.step(step));
        const wet = rounds(me).find(([u, v]) => town.closed(u, v));
        if (wet) {
          const away = Math.hypot(me.x - wet[0], me.z - wet[1]) || 1;
          const back: [number, number] = [
            (me.x - wet[0]) / away,
            (me.z - wet[1]) / away,
          ];
          const into = Math.max(0, -(me.vx * back[0] + me.vz * back[1]));
          me.x = x;
          me.z = z;
          me.vx += back[0] * into * 1.2;
          me.vz += back[1] * into * 1.2;
          knock = Math.max(knock, into);
        }
        const after = speeds(me);
        blow[0] += after[0] - ahead;
        blow[1] += after[1] - left;
      }
      if (knock > 0.8) {
        springs.blow(...blow);
        camera.shake(knock);
      }
      lastKnock = knock;
      settle(dt, pull, under);
      Object.assign(gauges, {
        turns: me.turns,
        gear: me.gear,
        shifting: me.shifting > 0,
        load: me.load,
        pace: speeds(me)[0],
        wheelspin: me.wheelspin,
        braking: me.braking,
        handbrake: to.handbrake,
        surface: under,
        grip: footing.grip,
        knock,
        scrape: 0,
        shaken: me.dazed,
      });
      for (let i = 0; i < pile.clashing; i++) {
        const { a, b, rub } = pile.clashes[i];
        if (a === car || b === car) gauges.scrape = Math.max(gauges.scrape, rub);
      }
      [gauges.slip.front, gauges.slip.rear] = me.scrub;
      const rested = pile.settle(dt);
      return { knock, rested, under };
    },
    /** Whether anything still moves. */
    get moving() {
      return (
        pushed.size > 0 ||
        pile.tilt.roll !== 0 ||
        pile.tilt.pitch !== 0 ||
        Math.hypot(me.vx, me.vz) > 0.02 ||
        Math.abs(me.steer) > 0.002 ||
        camera.moving
      );
    },
    /** Where the camera flies along, and what it looks at. */
    chase: (dt: number, portrait = false) =>
      camera.follow(dt, springs.lie, portrait, () =>
        beside
          .filter((n) => n !== car)
          .map((n): Bulk => {
            const [x, , z, heading] = fleet.row(n);
            return [x, z, heading, ...roomOf(fleet, n), heightOf(n)];
          }),
      ),
    /** Free ground beside the car, on the driver's side if there is room. */
    door(free: (x: number, z: number) => boolean): [number, number] {
      const c = Math.cos(me.heading),
        s = -Math.sin(me.heading);
      const side = me.wide + 0.75,
        end = me.long + 0.9;
      const spots: [number, number][] = [
        [0.3, -side],
        [0.3, side],
        [-end, 0],
        [end, 0],
      ].map(([u, v]) => [me.x + c * u - s * v, me.z + s * u + c * v]);
      return spots.find(([x, z]) => free(x, z)) ?? [me.x, me.z];
    },
  };
}
export type Ride = ReturnType<typeof ride>;
