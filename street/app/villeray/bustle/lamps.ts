import * as T from "three";
import { signalLights } from "../furniture.ts";
import { blind, colourOf, figureOf, walkingOnly, walkingSignals, type Signal, type Turn } from "./lights.ts";

const order = ["red", "yellow", "green"] as const;
const dark = ["#2a0b0a", "#2c2008", "#08261a"].map((c) => new T.Color(c));
const lit = signalLights.map(({ colour, glow }) =>
  new T.Color(colour).multiplyScalar(glow),
);
const walk = new T.Color("#e9efe9").multiplyScalar(1.6),
  hand = new T.Color("#d8480f").multiplyScalar(3),
  out = new T.Color("#0b0b0c");

/** The lamps of the traffic lights near the viewer, as they change. */
export function signalLamps(
  ground: (x: number, z: number) => number,
  limit: number,
) {
  /** The lamps for drivers, and the walking signals, each with the way it faces and its group. */
  type Lit = { turn: Turn; pole: Signal; heading: number; group: number };
  let drivers: Lit[] = [],
    walkers: Lit[] = [];
  const material = new T.MeshBasicMaterial({
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  const make = (shape: T.BufferGeometry, count: number, name: string) => {
    const mesh = new T.InstancedMesh(shape.rotateY(Math.PI / 2), material, count);
    mesh.setColorAt(0, out);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = name;
    return mesh;
  };
  const lamps = make(new T.CircleGeometry(0.127, 14), limit * 3, "signal lamps"),
    figures = make(new T.PlaneGeometry(0.102, 0.17), limit * 4, "walking signals");
  const group = new T.Group();
  group.add(lamps, figures);
  let near: Lit[] = [],
    walking: Lit[] = [],
    was = "";
  const centre = { x: Infinity, z: Infinity };
  const place = new T.Matrix4(),
    spot = new T.Vector3();
  return Object.assign(group, {
    /** The crossings with signals that there are now. */
    lay(turns: Iterable<Turn>) {
      drivers = [];
      walkers = [];
      for (const turn of turns)
        for (const pole of turn.signals) {
          if (!walkingOnly(pole)) drivers.push({ turn, pole, heading: pole[2], group: pole[4] });
          for (const [heading, group] of walkingSignals(pole)) walkers.push({ turn, pole, heading, group });
        }
      centre.x = Infinity;
    },
    /** Shows them at this moment, up to `reach` metres from a place. */
    show(x: number, z: number, reach: number, clock: number) {
      if (Math.hypot(x - centre.x, z - centre.z) > 8) {
        Object.assign(centre, { x, z });
        const off = ({ pole }: Lit) => Math.hypot(pole[0] - x, pole[1] - z);
        const closest = (all: Lit[], most: number) =>
          all
            .filter((one) => !one.turn.dark?.has(one.pole) && off(one) < reach + 8)
            .sort((a, b) => off(a) - off(b))
            .slice(0, most);
        near = closest(drivers, limit);
        walking = closest(walkers, limit * 2);
        const at = (mesh: T.InstancedMesh, n: number, { pole: [u, v], heading }: Lit, out: number, up: number) => {
          place.makeRotationY(heading);
          spot.set(out, up, 0.3).applyMatrix4(place);
          mesh.setMatrixAt(n, place.setPosition(u + spot.x, ground(u, v) + spot.y, v + spot.z));
        };
        near.forEach((one, i) => order.forEach((_, k) => at(lamps, i * 3 + k, one, 0.1375, 4.23 - k * 0.33)));
        walking.forEach((one, i) => {
          at(figures, i * 2, one, 0.1335, 3.03);
          at(figures, i * 2 + 1, one, 0.1335, 2.7);
        });
        lamps.count = near.length * 3;
        figures.count = walking.length * 2;
        lamps.instanceMatrix.needsUpdate = figures.instanceMatrix.needsUpdate = true;
        was = "";
      }
      const flash = clock % 1 < 0.5;
      // Where one lies on the ground, the others blink red, and the walking signals are out.
      const on = near.map(({ turn, group }) => (blind(turn) ? (flash ? 0 : -1) : order.indexOf(colourOf(turn, group, clock))));
      const feet = walking.map(({ turn, group }) => {
        const figure = blind(turn) ? undefined : figureOf(turn, group, clock);
        return !figure || (figure === "blinking" && !flash) ? 0 : figure === "walk" ? 2 : 1;
      });
      const now = on.join() + "," + feet.join();
      if (now === was) return;
      was = now;
      on.forEach((which, i) => order.forEach((_, k) => lamps.setColorAt(i * 3 + k, k === which ? lit[k] : dark[k])));
      feet.forEach((foot, i) => {
        const colour = [out, hand, walk][foot];
        figures.setColorAt(i * 2, colour);
        figures.setColorAt(i * 2 + 1, colour);
      });
      if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
      if (figures.instanceColor) figures.instanceColor.needsUpdate = true;
    },
    /** Some were knocked over, or stand again. */
    renew() {
      centre.x = Infinity;
    },
    dispose() {
      for (const m of [lamps, figures]) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    },
  });
}
