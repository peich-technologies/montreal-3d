import type { Hung } from "../driving/follower.ts";
import { follows, type Bulk, type Shot } from "../driving/follower.ts";
import { ease, turnBetween } from "../driving/springs.ts";
import type { Point } from "../geo.ts";
import { paces } from "./stroll.ts";

/** What a camera has to stay clear of. */
export type Clearing = {
  clear(x: number, z: number, room: number): Point;
  sight(from: Point, to: Point): number;
  /** How much of a line is free of the floors above and below it. */
  open?(from: readonly [number, number, number], to: readonly [number, number, number]): number;
};
type Walked = { x: number; y: number; z: number; heading: number; pace: number };
/** Behind the shoulder, or through the eyes. */
export const sights = ["shoulder", "eyes"] as const;
export type Seen = (typeof sights)[number];

const smooth = (low: number, high: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const between = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** The camera of someone on foot. It goes where the thumb turns it, and drifts behind a runner. */
export function overShoulder(
  me: Walked,
  world: Clearing,
  ground: (x: number, z: number) => number,
  heading = me.heading,
) {
  let way = heading,
    tilt = 0.12,
    idle = Infinity,
    view: Seen = "shoulder",
    held: Point | undefined,
    aside = 0,
    up = 0,
    share = 1,
    height: number | undefined,
    rush = 0,
    raised = 0;
  const turnBy = (left: number, higher: number) => {
    way = turnBetween(0, way + left);
    tilt = between(tilt + higher, view === "eyes" ? -1.2 : -0.55, 1.15);
  };
  return {
    /** The way it looks. */
    get way() {
      return way;
    },
    /** How far it looks down. */
    get tilt() {
      return tilt;
    },
    get view() {
      return view;
    },
    set view(to: Seen) {
      view = to;
      tilt = to === "eyes" ? 0.03 : 0.12;
    },
    /** Which way it looks, to go on the same way in another place. */
    get hung(): Hung<Seen> {
      return { view, way, tilt, glance: 0 };
    },
    set hung(to: Hung<Seen>) {
      ({ view, way, tilt } = to);
    },
    /** Turns it, in radians to the left and upwards over the head. */
    look(left: number, higher: number) {
      turnBy(left, higher);
      idle = 0;
    },
    /** Goes on turning for as long as a stick is pushed. */
    lean(left: number, higher: number) {
      held = left || higher ? [left, higher] : undefined;
    },
    get moving() {
      return Boolean(held) || Math.abs(aside) + Math.abs(up) > 0.01;
    },
    follow(dt: number, portrait: boolean, around: () => readonly Bulk[]): Shot {
      const soon = ease(held ? 9 : 20, dt);
      aside += ((held?.[0] ?? 0) * follows.aside - aside) * soon;
      up += ((held?.[1] ?? 0) * follows.up - up) * soon;
      turnBy(aside * dt, up * dt);
      if (held) idle = 0;
      else if (me.pace > 0.3) idle += dt;
      if (view === "shoulder") {
        // Someone who runs aside turns it slowly, and one who runs towards it not at all.
        const off = turnBetween(way, me.heading);
        const free = smooth(0.9, 2, idle) * Math.min(1, me.pace / paces.jog);
        way = turnBetween(0, way + Math.sin(off) * free * 1.15 * dt);
        tilt += (0.12 - tilt) * ease(0.7 * free, dt);
      }
      const c = Math.cos(way),
        s = -Math.sin(way);
      height = height === undefined ? me.y : height + (me.y - height) * ease(10, dt);
      rush += (smooth(paces.jog, paces.sprint, me.pace) - rush) * ease(3, dt);
      if (view === "eyes") {
        const eye: Shot["eye"] = [me.x + c * 0.12, height + 1.66, me.z + s * 0.12];
        const flat = Math.cos(tilt) * 8;
        return {
          eye,
          at: [eye[0] + c * flat, eye[1] - Math.sin(tilt) * 8, eye[2] + s * flat],
          lens: (portrait ? 78 : 62) + 6 * rush,
          lean: 0,
        };
      }
      const far = (portrait ? 4.2 : 3.7) + 0.7 * rush,
        beside = portrait ? 0.12 : 0.42;
      // It looks past the right shoulder.
      const px = me.x - s * beside,
        pz = me.z + c * beside,
        // The buttons of a phone cover the lower part of the picture.
        py = height + (portrait ? 1.05 : 1.42);
      const flat = far * Math.cos(tilt);
      const spot = world.clear(px - c * flat, pz - s * flat, 0.25);
      const seen = world.sight([me.x, me.z], spot);
      // Porches and balconies hang over some places.
      const under = world.open?.([me.x, py, me.z], [spot[0], py + Math.sin(tilt) * far + 0.12, spot[1]]) ?? 1;
      const free = Math.min(seen < 1 ? Math.max(0.12, seen - 0.08) : 1, under < 1 ? Math.max(0.12, under) : 1);
      share = free < share ? free : share + (free - share) * ease(4, dt);
      const x = me.x + (spot[0] - me.x) * share,
        z = me.z + (spot[1] - me.z) * share;
      let y = py + Math.sin(tilt) * far * share + 0.12;
      // Over the roof of whatever stands there.
      let over = 0;
      for (const [u, v, heading, l, w, top] of around()) {
        const e = Math.cos(heading),
          f = -Math.sin(heading);
        const p = Math.abs((x - u) * e + (z - v) * f) - l,
          q = Math.abs((z - v) * e - (x - u) * f) - w;
        over = Math.max(over, (1 - smooth(0.15, 0.9, Math.max(p, q))) * (ground(x, z) + top + 0.3 - y));
      }
      raised += (over - raised) * ease(over > raised ? 9 : 4, dt);
      y = Math.max(y + raised, ground(x, z) + 0.28);
      const ahead = 6;
      return {
        eye: [x, y, z],
        at: [
          px + c * ahead * Math.cos(tilt),
          py - Math.sin(tilt) * ahead - raised * 0.8,
          pz + s * ahead * Math.cos(tilt),
        ],
        lens: (portrait ? 64 : 52) + 7 * rush,
        lean: 0,
      };
    },
  };
}
export type OverShoulder = ReturnType<typeof overShoulder>;

/** Flows from one view into another one that may itself move. */
export function flow(from: Shot, seconds: number) {
  let t = 0;
  const { eye, at } = { eye: [...from.eye], at: [...from.at] };
  return {
    get done() {
      return t >= 1;
    },
    to(shot: Shot, dt: number): Shot {
      t = Math.min(1, t + dt / seconds);
      const k = t * t * (3 - 2 * t);
      const mix = (a: number[], b: readonly number[]) => a.map((v, i) => v + (b[i] - v) * k) as Shot["eye"];
      return {
        eye: mix(eye, shot.eye),
        at: mix(at, shot.at),
        lens: from.lens + (shot.lens - from.lens) * k,
        lean: from.lean + (shot.lean - from.lean) * k,
      };
    },
  };
}
