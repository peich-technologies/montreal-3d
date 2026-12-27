import { speeds, type Driven } from "./car.ts";
import { ease, spring, turnBetween } from "./springs.ts";
import type { Roads } from "./town.ts";

type Vec = [x: number, y: number, z: number];
/** Which way a camera looks that hangs behind someone. */
export type Hung<V> = { view: V; way: number; tilt: number; glance: number };
/** From behind, from closer, or from above the bonnet. */
export const views = ["far", "near", "bonnet"] as const;
export type View = (typeof views)[number];
/** Where the camera stands, what it looks at, the angle of its lens from top to bottom and how it leans. */
export type Shot = { eye: Vec; at: Vec; lens: number; lean: number };
/** Cars around the camera: their place, and how long, wide and tall they are. */
export type Bulk = [
  x: number,
  z: number,
  heading: number,
  long: number,
  wide: number,
  top: number,
];

const between = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));
const smooth = (low: number, high: number, v: number) => {
  const t = between((v - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
/** How the camera comes after the car and turns in the hand. Angles in radians, times in seconds. */
export const follows = {
  /** Of the way still to turn, how much it turns in a second. */
  pull: 2,
  /** The most it turns by itself in a second, and how soon it gets there. */
  most: 1.75,
  onset: 9,
  /** The speeds of the car between which it starts to follow, in metres per second. */
  from: 0.5,
  to: 5,
  /** How long it stays where the driver turned it while the car drives, and how long it takes to follow again. */
  stay: 1.3,
  again: 0.9,
  /** What a stick pushed all the way turns it in a second, to the side and up. */
  aside: 2.1,
  up: 1.2,
};
/** Something that never jumps and never repeats soon. */
const sway = (t: number) =>
  0.6 * Math.sin(t) + 0.4 * Math.sin(t * 1.73 + 1.3);

/** The camera of someone who drives. */
export function follower(me: Driven, tall: number, town: Roads) {
  let view: View = "far",
    // Which way it looks from above, whatever the car does, and how fast it turns by itself.
    way = me.heading,
    turning = 0,
    // Above the bonnet it turns with the car, and only looks aside.
    glance = 0,
    tilt = 0,
    // Seconds driven since the driver last turned it.
    idle = Infinity,
    // How far a stick is pushed, and how fast that turns the camera.
    held: [aside: number, up: number] | undefined,
    aside = 0,
    up = 0,
    behind = false,
    backing = 0,
    trauma = 0,
    clock = 0,
    share = 1,
    calm = false;
  const pull = spring(0, 3.4, 0.72),
    wide = spring(0, 3, 0.95),
    lift = spring(0, 5, 1);
  let height: number | undefined;
  const long = me.long;
  const turnBy = (left: number, higher: number) => {
    way = turnBetween(0, way + left);
    glance = between(glance + left, -2.6, 2.6);
    tilt = between(tilt + higher, -0.25, 0.95);
  };
  /** Turns it by hand, or after the car. */
  function swing(dt: number, along: number, pace: number) {
    const [toSide, toUp] = held ?? [0, 0];
    // It gathers speed under the thumb and stops soon after.
    const soon = ease(held ? 9 : 20, dt);
    aside += (toSide * follows.aside - aside) * soon;
    up += (toUp * follows.up - up) * soon;
    turnBy(aside * dt, up * dt);
    if (held) idle = 0;
    else if (pace > 1.5) idle += dt;
    const free = smooth(follows.stay, follows.stay + follows.again, idle);
    const strength = free * smooth(follows.from, follows.to, pace);
    const steps = Math.max(1, Math.ceil(dt * 120)),
      step = dt / steps;
    for (let i = 0; i < steps; i++) {
      const wish =
        between(turnBetween(way, along) * follows.pull, -follows.most, follows.most) *
        strength;
      turning += (wish - turning) * ease(follows.onset, step);
      way += turning * step;
    }
    const back = ease(follows.pull * strength, dt);
    glance *= 1 - back;
    tilt *= 1 - back;
  }

  return {
    get view() {
      return view;
    },
    set view(to: View) {
      view = to;
      glance = 0;
    },
    /** Which way it looks, to go on the same way in another place. */
    get hung(): Hung<View> {
      return { view, way, tilt, glance };
    },
    set hung(to: Hung<View>) {
      ({ view, way, tilt, glance } = to);
    },
    /** Without shaking, for those it makes sick. */
    set calm(on: boolean) {
      calm = on;
    },
    /** Turns the camera, in radians to the left and upwards. It stays there for a while. */
    look(left: number, higher: number) {
      turnBy(left, higher);
      turning = 0;
      idle = 0;
    },
    /** Goes on turning for as long as a stick is pushed, from -1 to 1 to the left and upwards. */
    lean(left: number, higher: number) {
      held = left || higher ? [left, higher] : undefined;
    },
    /** Looks back for as long as it is asked to. */
    behind(on: boolean) {
      behind = on;
    },
    /** Whether a stick still turns it. */
    get moving() {
      return Boolean(held);
    },
    /** Shakes for a moment, more after a harder blow. */
    shake(speed: number) {
      if (calm) return;
      trauma = Math.min(1, Math.max(trauma, speed * 0.062));
    },
    /** The next picture. `lie` is the body of the car: its height and its slope to the nose and the right. */
    follow(
      dt: number,
      lie: readonly [number, number, number],
      portrait: boolean,
      around: () => Bulk[],
    ): Shot {
      const [ahead, left] = speeds(me);
      const pace = Math.hypot(ahead, left);
      clock += dt;
      trauma = Math.max(0, trauma - dt * 1.9);

      // It follows where the car goes more than where its nose points, so a slide shows its flank.
      const slip = ahead > 1 ? between(Math.atan2(left, ahead), -1.3, 1.3) : 0;
      // Backing up turns it round after a moment, but not to get out of a parking space.
      if (ahead < -2.5) backing += dt;
      else if (ahead > 0.4) backing = 0;
      const along =
        me.heading + (backing > 0.7 ? Math.PI : slip * 0.8 * smooth(2, 7, pace));
      swing(dt, along, pace);

      const rush = 1 - Math.exp(-Math.max(0, ahead) / 15);
      const shaking = trauma * trauma;
      const jolt = (n: number) => shaking * sway(clock * 41 + n * 11);
      const [y, pitch, roll] = lie;

      if (view === "bonnet") {
        // A tall flat front has no bonnet to look over.
        const flat = tall > 2.1;
        const u = long * (flat ? 1.02 : 0.46),
          h = tall * (flat ? 0.62 : 0.82);
        const nose = me.heading + glance + (behind ? Math.PI : 0);
        const c = Math.cos(me.heading),
          s = -Math.sin(me.heading);
        const place = behind ? -long * 0.98 : u;
        const eye: Vec = [
          me.x + c * place,
          y + h + place * pitch + jolt(1) * 0.02,
          me.z + s * place,
        ];
        const down = pitch * 0.55 * Math.cos(glance) - 0.035 - tilt * 0.5 + jolt(2) * 0.012;
        return {
          eye,
          at: [eye[0] + Math.cos(nose) * 8, eye[1] + down * 8, eye[2] - Math.sin(nose) * 8],
          lens: (portrait ? 74 : 56) + 9 * wide.follow(rush, dt),
          lean: -roll * 0.6 * Math.cos(glance) + jolt(3) * 0.01,
        };
      }

      const near = view === "near";
      const facing = way + (behind ? Math.PI : 0);
      const back = near ? 3.1 : portrait ? 5.4 : 4.3;
      const far =
        back + long + Math.max(0, tall - 1.9) * 2.4 + pace * 0.03 + pull.follow(between(me.pull[0] * 0.1, -0.7, 0.75), dt);
      const rise = tall + (near ? 0.42 : portrait ? 1.05 : 0.72) + Math.max(0, long - 2.6) * 0.15;
      const flat = far * Math.cos(between(tilt, 0, 1.2) * 0.9);
      const spot = town.solid.clear(
        me.x - Math.cos(facing) * flat,
        me.z + Math.sin(facing) * flat,
        0.4,
      );
      const seen = town.solid.sight([me.x, me.z], spot);
      const free = seen < 1 ? Math.max(0.2, seen - 0.06) : 1;
      share = free < share ? free : share + (free - share) * ease(3, dt);
      const x = me.x + (spot[0] - me.x) * share,
        z = me.z + (spot[1] - me.z) * share;
      // Over the roof of whatever else stands there.
      let over = 0;
      for (const [u, v, heading, l, w, top] of around()) {
        const c = Math.cos(heading),
          s = -Math.sin(heading);
        const p = Math.abs((x - u) * c + (z - v) * s) - l,
          q = Math.abs((z - v) * c - (x - u) * s) - w;
        const inside = 1 - smooth(0.3, 1.5, Math.max(p, q));
        over = Math.max(over, inside * (top + 0.4 - rise));
      }
      height = height === undefined ? y : height + (y - height) * ease(9, dt);
      const above = height + rise + lift.follow(Math.max(over, (1 - share) * 1.3), dt);
      const eye: Vec = [
        x,
        Math.max(town.level(x, z) + 0.5, above + Math.sin(tilt) * far) + jolt(1) * 0.05,
        z,
      ];
      // Level enough for the horizon to stand above the roof of the car.
      const slope = portrait ? 0.15 : near ? 0.055 : 0.07;
      const reach = 3;
      const fix = height + rise - (far + reach) * slope;
      const down = fix + (tall * 0.6 - fix + 0.3) * smooth(0, 0.5, Math.abs(tilt));
      return {
        eye,
        at: [
          me.x + Math.cos(facing) * reach,
          down + jolt(2) * 0.09,
          me.z - Math.sin(facing) * reach,
        ],
        lens: (portrait ? 66 : near ? 56 : 51) + (portrait ? 11 : 15) * wide.follow(rush, dt),
        lean: jolt(3) * 0.014,
      };
    },
  };
}
export type Follower = ReturnType<typeof follower>;
