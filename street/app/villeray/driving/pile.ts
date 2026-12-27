import { body, coast, type Body, type Driven } from "./car.ts";
import { outline, touches, trace, type Outline, type Touch } from "./contact.ts";
import type { Blow } from "./dents.ts";
import { sag, type Faults } from "./faults.ts";
import type { Fleet } from "./ride.ts";
import { ease } from "./springs.ts";
import { fall, lifted, tilt, toss, type Tilt } from "./tilt.ts";
import type { Roads } from "./town.ts";

/** A car that was hit and slides on its own. */
export type Wreck = Body & {
  car: number;
  shape: Outline;
  tilt: Tilt;
  /** Seconds that it has hardly moved. */
  still: number;
  /** Its row in the fleet as it would stand on four wheels, where its shadow lies. */
  footing: Float32Array;
};
/** What a crash was like, for the ear, the eye and the hands. */
export type Clash = {
  x: number;
  /** How high above the ground they met. */
  y: number;
  z: number;
  /** Away from what was hit. */
  nx: number;
  nz: number;
  /** How fast they met, and how fast they slid along each other. */
  hard: number;
  rub: number;
  /** The car, and the other one if there was one. */
  a: number;
  b: number;
  /** How fast the first one goes on. */
  vx: number;
  vz: number;
  /** Whether glass broke. */
  glass: boolean;
};

/** How a body lies on wheels of which some let it down: its height and its slopes to the nose and to the right. */
function leaning(f: Faults | undefined, u: number, v: number, by: [number, number, number]) {
  by[0] = by[1] = by[2] = 0;
  if (!f) return by;
  const fr = sag(f, 0),
    fl = sag(f, 1),
    br = sag(f, 2),
    bl = sag(f, 3);
  by[0] = -(fr + fl + br + bl) / 4;
  by[1] = -(fr + fl - br - bl) / (4 * u);
  by[2] = -(fr + br - fl - bl) / (4 * v);
  return by;
}

/** The cars that push each other about, around someone at the wheel or without anyone. */
export function pileup(
  fleet: Fleet,
  town: Roads,
  /** 1 on a dry road. */
  hold: () => number = () => 1,
  /** The speed of a car that someone else drives. */
  speedOf: (car: number) => readonly [number, number] | undefined = () => undefined,
) {
  const awake = new Map<number, Wreck>();
  /** Where cars stood before anyone hit them. */
  const origins = new Map<number, Float32Array>();
  // The same ones in a list, which is quicker to go through.
  const all: Wreck[] = [];
  const list = touches();
  const mine = outline(),
    sleeping = body(0, 0, 0, 1, 1),
    asleep = outline(),
    passing = body(0, 0, 0, 1, 1),
    passed = outline();
  const rested: number[] = [];
  let near: number[] = [];
  const clashes: Clash[] = [];
  let clashing = 0;
  const myTilt = tilt();
  const lean: [number, number, number] = [0, 0, 0];
  let me: Driven | undefined,
    myCar = -1,
    grip = 1;
  const blow: Blow = { x: 0, z: 0, dx: 0, dz: 0, speed: 0, share: 0, flat: false, round: 0 };
  const sizes = fleet.halves.map(
    ([long, wide], m) => [long, wide, fleet.heights?.[m] ?? 1.5] as const,
  );
  // No car reaches further from its middle.
  const longest = Math.max(...sizes.map(([long, wide]) => Math.hypot(long, wide)));
  const sizeOf = (car: number) => sizes[Math.floor(fleet.row(car)[4])];

  /** Writes into a body how a car of the fleet stands or drives. */
  function read(car: number, b: Body) {
    const row = fleet.row(car),
      [long, wide, tall] = sizes[Math.floor(row[4])];
    b.x = row[0];
    b.z = row[2];
    b.heading = row[3];
    b.long = long;
    b.wide = wide;
    b.mass = fleet.build?.(car).mass ?? long * wide * tall * 0.5;
    b.crush = fleet.marks?.harm(car)?.crush;
    const speed = speedOf(car);
    b.vx = speed ? speed[0] : 0;
    b.vz = speed ? speed[1] : 0;
    b.spin = 0;
  }
  function wake(car: number, from?: Body): Wreck {
    const b = body(0, 0, 0, 1, 1);
    read(car, b);
    if (!origins.has(car)) origins.set(car, fleet.row(car).slice());
    if (from) {
      b.vx = from.vx;
      b.vz = from.vz;
      b.spin = from.spin;
    }
    const w: Wreck = Object.assign(b, {
      car,
      shape: outline(),
      tilt: tilt(),
      still: 0,
      footing: fleet.row(car).slice(),
    });
    // It may already lie on a flat tyre.
    const [low, pitch, roll] = leaning(fleet.marks?.harm(car)?.faults, w.long * 0.6, w.wide * 0.8, lean);
    w.footing[1] -= low;
    w.footing[6] -= pitch;
    w.footing[7] -= roll;
    trace(w.shape, w);
    awake.set(car, w);
    all.push(w);
    return w;
  }
  function drop(w: Wreck) {
    awake.delete(w.car);
    all.splice(all.indexOf(w), 1);
  }
  const carOf = (b: Body) => (b === me ? myCar : (b as Wreck).car);

  /** The cars that rest or drive by themselves, met by one that slides or by the driver. */
  function meetOthers(a: Body, shape: Outline) {
    for (let i = 0; i < near.length; i++) {
      const car = near[i];
      if (car === myCar || awake.has(car)) continue;
      const row = fleet.row(car),
        dx = row[0] - a.x,
        dz = row[2] - a.z,
        far = shape.reach + longest;
      if (dx * dx + dz * dz > far * far) continue;
      read(car, sleeping);
      trace(asleep, sleeping);
      const from = list.count;
      if (!list.cars(a, shape, sleeping, asleep)) continue;
      let hard = 0;
      for (let n = from; n < list.count; n++) hard = Math.max(hard, list.all[n].hard);
      // Whoever only leans on it does not wake it.
      const other = hard > 0.06 ? wake(car) : undefined;
      for (let n = from; n < list.count; n++) list.all[n].b = other;
    }
  }
  /** Leaves on a body what a touch did to it. */
  function mark(b: Body, t: Touch, whole: number, sign: number) {
    const speed = whole / b.mass;
    if (speed < 0.3) return;
    const c = Math.cos(b.heading),
      s = Math.sin(b.heading);
    const nx = t.nx * sign,
      nz = t.nz * sign,
      ahead = nx * c - nz * s,
      right = nx * s + nz * c;
    const share = t.push / whole;
    toss(b === me ? myTilt : (b as Wreck).tilt, ahead * speed * share, -right * speed * share, sizeOf(carOf(b))[2]);
    if (b === me) me.dazed = Math.min(1, Math.max(me.dazed, (speed - 1.5) * 0.16));
    if (!fleet.marks) return;
    const dx = t.x - b.x,
      dz = t.z - b.z;
    blow.x = dx * c - dz * s;
    blow.z = dx * s + dz * c;
    blow.dx = ahead;
    blow.dz = right;
    blow.speed = speed;
    blow.share = share;
    blow.flat = !t.b;
    blow.round = t.round;
    const car = carOf(b);
    fleet.marks.hit(car, sizeOf(car), blow, fleet.build?.(car));
    b.crush = fleet.marks.harm(car)?.crush;
  }
  /** What breaks before a car dents it, by the speed that it took. */
  const broke = (t: Touch, lost: number) => {
    t.push = lost * t.a.mass;
    mark(t.a, t, t.push, 1);
  };
  /** Paint comes off where a side slides along something. */
  function rub(b: Body, i: number, two: boolean, much: number) {
    if (!fleet.marks) return;
    const t = list.all[i],
      u = two ? list.all[i + 1] : t;
    const c = Math.cos(b.heading),
      s = Math.sin(b.heading);
    const x0 = t.x - b.x,
      z0 = t.z - b.z,
      x1 = u.x - b.x,
      z1 = u.z - b.z,
      car = carOf(b);
    fleet.marks.scrape(car, sizeOf(car), x0 * c - z0 * s, x0 * s + z0 * c, x1 * c - z1 * s, x1 * s + z1 * c, much);
  }
  /** Notes a crash once a frame for each two that meet, as hard as it was at its worst. */
  function tell(i: number, slide: number, whole: number) {
    const t = list.all[i],
      a = carOf(t.a),
      b = t.b ? carOf(t.b) : -1;
    let c: Clash | undefined;
    for (let n = 0; n < clashing; n++)
      if (clashes[n].a === a && clashes[n].b === b) c = clashes[n];
    if (!c) {
      if (clashing === 24) return;
      c = clashes[clashing] ??= { x: 0, y: 0, z: 0, nx: 0, nz: 0, hard: 0, rub: 0, a, b, vx: 0, vz: 0, glass: false };
      clashing++;
      c.a = a;
      c.b = b;
      c.hard = c.rub = -1;
      c.glass = false;
    }
    if (t.hard > c.hard || slide > c.rub) {
      c.x = t.x;
      c.z = t.z;
      c.y = 0.55;
      c.nx = t.nx;
      c.nz = t.nz;
    }
    c.vx = t.a.vx;
    c.vz = t.a.vz;
    // The lighter one feels it most.
    const felt = whole / Math.min(t.a.mass, t.b?.mass ?? Infinity);
    c.hard = Math.max(c.hard, t.hard);
    c.rub = Math.max(c.rub, slide);
    c.glass ||= felt > 6;
  }

  return {
    /** Someone was hit at a place by a car, at so many metres per second. It loses a little of its speed. */
    touched(b: Body, x: number, z: number, speed: number, weight: number) {
      const c = Math.cos(b.heading),
        s = Math.sin(b.heading);
      const dx = x - b.x,
        dz = z - b.z;
      const ahead = Math.max(-b.long, Math.min(b.long, dx * c - dz * s)),
        right = Math.max(-b.wide, Math.min(b.wide, dx * s + dz * c));
      const lost = (speed * weight) / (b.mass + weight),
        pace = Math.hypot(b.vx, b.vz) || 1,
        kept = Math.max(0, 1 - lost / pace);
      b.vx *= kept;
      b.vz *= kept;
      // Bodies are soft, and sheet metal gives in only under a hard one.
      if (!fleet.marks || speed < 6) return;
      const front = b.long - Math.abs(ahead) < b.wide - Math.abs(right);
      Object.assign(blow, { x: ahead, z: right, dx: front ? -Math.sign(ahead) : 0, dz: front ? 0 : -Math.sign(right) });
      Object.assign(blow, { speed: 1.2 + (speed - 6) * 0.2, share: 1, flat: false, round: 0.4 });
      const car = carOf(b);
      fleet.marks.hit(car, sizeOf(car), blow);
      b.crush = fleet.marks.harm(car)?.crush;
    },
    awake: awake as ReadonlyMap<number, Wreck>,
    clashes,
    /** How many of the clashes are of this frame. */
    get clashing() {
      return clashing;
    },
    /** Those that came to rest in this frame. */
    rested,
    /** How the blows threw the driven car up. */
    get tilt() {
      return myTilt;
    },
    /** Someone gets in. Hands over the way it slides, if it does. */
    take(car: number): Body | undefined {
      const w = awake.get(car);
      if (w) drop(w);
      origins.delete(car);
      Object.assign(myTilt, w?.tilt ?? tilt());
      return w;
    },
    /** The driver gets out, and the car rolls on by itself. */
    leave(car: number, from: Body) {
      me = undefined;
      myCar = -1;
      if (Math.hypot(from.vx, from.vz) > 0.3 || myTilt.roll || myTilt.pitch || myTilt.hop)
        Object.assign(wake(car, from).tilt, myTilt);
    },
    /** Looks around at the start of a frame. */
    begin(driven?: Driven, car = -1) {
      me = driven;
      myCar = car;
      if (me && fleet.marks) {
        fleet.marks.keep = car;
        me.crush = fleet.marks.harm(car)?.crush;
      }
      clashing = 0;
      rested.length = near.length = 0;
      const first: Body | undefined = me ?? all[0];
      if (!first) return;
      grip = hold();
      let wide = 0;
      for (const w of all) wide = Math.max(wide, Math.abs(w.x - first.x), Math.abs(w.z - first.z));
      near = fleet.nearby(first.x, first.z, Math.min(90, wide + 14), near);
    },
    /** One short step of everyone, after the driven car made its own. Returns the hardest knock it felt. */
    step(dt: number) {
      list.clear();
      let knock = 0;
      if (me) {
        trace(mine, me);
        knock = town.solid.gather(me, mine, list, broke);
      }
      for (const w of all) {
        coast(w, dt, grip);
        trace(w.shape, w);
        town.solid.gather(w, w.shape, list, broke);
      }
      for (let i = 0; i < all.length; i++) {
        const w = all[i];
        if (me) list.cars(me, mine, w, w.shape);
        for (let k = 0; k < i; k++) list.cars(w, w.shape, all[k], all[k].shape);
      }
      const before = all.length;
      if (me) meetOthers(me, mine);
      for (let i = 0; i < before; i++) meetOthers(all[i], all[i].shape);
      if (!list.count) return knock;
      list.solve();
      for (let i = 0; i < list.count; i++) {
        const t = list.all[i],
          two = i + 1 < list.count && list.all[i + 1].second,
          whole = t.push + (two ? list.all[i + 1].push : 0);
        if (whole > 0) {
          const slide = Math.abs(t.rub);
          if (t.a === me || t.b === me) knock = Math.max(knock, t.hard, two ? list.all[i + 1].hard : 0);
          for (let n = i; n <= i + Number(two); n++) {
            mark(t.a, list.all[n], whole, 1);
            if (t.b) mark(t.b, list.all[n], whole, -1);
          }
          if (slide > 1.5) {
            const much = Math.min(0.05, slide * dt * 0.35);
            rub(t.a, i, two, much);
            if (t.b) rub(t.b, i, two, much);
          }
          if (t.hard > 0.8 || slide > 1.5) tell(i, slide, whole);
        }
        if (two) i++;
      }
      return knock;
    },
    /** Sets everyone on the ground at the end of a frame. */
    settle(dt: number) {
      const follow = ease(16, dt);
      for (let i = all.length - 1; i >= 0; i--) {
        const w = all[i],
          row = fleet.row(w.car),
          foot = w.footing;
        if (town.closed(w.x, w.z)) {
          // Nothing slides into the water.
          w.x = foot[0];
          w.z = foot[2];
          w.vx = w.vz = 0;
        }
        const c = Math.cos(w.heading),
          s = -Math.sin(w.heading),
          u = w.long * 0.6,
          v = w.wide * 0.8;
        const fr = town.level(w.x + c * u - s * v, w.z + s * u + c * v),
          fl = town.level(w.x + c * u + s * v, w.z + s * u - c * v),
          br = town.level(w.x - c * u - s * v, w.z - s * u + c * v),
          bl = town.level(w.x - c * u + s * v, w.z - s * u - c * v);
        foot[0] = w.x;
        foot[1] += ((fr + fl + br + bl) / 4 + 0.004 - foot[1]) * follow;
        foot[2] = w.z;
        foot[3] = w.heading;
        foot[6] += ((fr + fl - br - bl) / (4 * u) - foot[6]) * follow;
        foot[7] += ((fr + br - fl - bl) / (4 * v) - foot[7]) * follow;
        const tilted = fall(w.tilt, dt, u, v);
        const [low, pitch, roll] = leaning(fleet.marks?.harm(w.car)?.faults, u, v, lean);
        row[0] = foot[0];
        row[1] = foot[1] + low + lifted(w.tilt, u, v);
        row[2] = foot[2];
        row[3] = foot[3];
        row[6] = foot[6] + pitch + w.tilt.pitch;
        row[7] = foot[7] + roll + w.tilt.roll;
        const moves = w.vx * w.vx + w.vz * w.vz > 0.003 || Math.abs(w.spin) > 0.03 || tilted;
        w.still = moves ? 0 : w.still + dt;
        if (w.still < 0.25) continue;
        drop(w);
        rested.push(w.car);
      }
      return rested;
    },
    /** Wakes a car that rests when one that drives by itself has run into it. */
    disturb(car: number, by: number) {
      if (awake.has(car) || awake.has(by)) return;
      read(car, sleeping);
      trace(asleep, sleeping);
      read(by, passing);
      trace(passed, passing);
      list.clear();
      if (list.cars(passing, passed, sleeping, asleep)) wake(car);
    },
    /** Puts a car back where it stood, and makes it whole. Says whether it was ever moved. */
    restore(car: number) {
      const from = origins.get(car);
      fleet.marks?.mend(car);
      if (!from) return false;
      const w = awake.get(car);
      if (w) drop(w);
      fleet.row(car).set(from);
      origins.delete(car);
      return true;
    },
    /** Makes the car at hand whole. */
    mend(car: number) {
      fleet.marks?.mend(car);
      const b = car === myCar ? me : awake.get(car);
      if (b) b.crush = undefined;
    },
    /** Goes on for a moment without anyone at the wheel. */
    advance(dt: number) {
      this.begin();
      if (!all.length) return rested;
      const steps = Math.max(1, Math.ceil(dt * 120));
      for (let i = 0; i < steps; i++) this.step(dt / steps);
      return this.settle(dt);
    },
    /** Every car is whole and stands where it was. */
    end() {
      while (all.length) drop(all[0]);
      for (const [car, row] of origins) fleet.row(car).set(row);
      origins.clear();
      fleet.marks?.mendAll();
      me = undefined;
      myCar = -1;
      clashing = 0;
    },
  };
}
export type Pile = ReturnType<typeof pileup>;
