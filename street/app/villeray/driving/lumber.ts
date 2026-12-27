import * as T from "three";
import type { gardens, Pose } from "../gardens.ts";
import type { Body } from "./car.ts";
import type { Fallout, Shower } from "./fallout.ts";
import type { FrontShrubs } from "./frontShrubs.ts";
import type { Struck } from "./obstacles.ts";
import { lowPlants, paceLost, squash, sway, topple } from "./timber.ts";

type Trees = Pick<ReturnType<typeof gardens>, "pose" | "stand" | "plantAt" | "low">;
type Air = Pick<Fallout, "shower" | "stump">;
/** What a driver hears and feels of the plants that were hit in one frame. */
export type Felt = { broke: number; rustle: number; jolt: number };

const green = ["#4f6b33", "#6b8a45", "#38512a"].map((c) => new T.Color(c));

/** What a car does to the trees and shrubs: some fall, some give way and the others shake. */
export function lumber(
  trees: Trees,
  air: Air,
  ground: (x: number, z: number) => number,
  /** The bushes and flowers before the homes. */
  bushes?: Pick<FrontShrubs, "struck" | "advance" | "stand">,
) {
  const low = lowPlants(trees.low);
  type Motion = { advance(dt: number): boolean; pose(): Partial<Pose>; falls: boolean };
  const moving = new Map<number, Motion>();

  /** Leaves from the crown, or twigs and snow where there are none. */
  function shed(index: number, by: Body, count: number, rush: number, kind: "falls" | "shakes" | "low" = "falls") {
    const p = trees.plantAt(index);
    const bare = p.full <= 0,
      small = kind === "low";
    const shower: Shower = {
      // A shaken crown drops most from its lower boughs, where a driver sees it.
      at: [p.x, p.y + p.height * { falls: 0.62, shakes: 0.45, low: 0.5 }[kind], p.z],
      spread: [p.radius * 0.9, p.height * (kind === "shakes" ? 0.2 : 0.3)],
      way: [by.vx * rush, 0.4, by.vz * rush],
      wild: small ? 1.6 : 2.2,
      count: Math.round(count * (bare ? 0.35 : 0.5 + 0.5 * p.full)),
      colors: bare ? [p.bark] : p.leaves,
      size: bare ? 0.05 : { falls: 0.055, shakes: 0.07, low: 0.035 }[kind],
      chip: bare,
      floor: p.y + 0.02,
    };
    air.shower(shower);
  }
  function chips({ index, by, hard }: Struck, count: number) {
    const p = trees.plantAt(index);
    air.shower({
      at: [p.x, p.y + 0.5, p.z],
      spread: [p.trunk + 0.05, 0.25],
      way: [by.vx * 0.25, 1, by.vz * 0.25],
      wild: 1.2 + hard * 0.12,
      count,
      colors: [p.bark, p.bark, p.bark.clone().lerp(p.bark.clone().setRGB(0.6, 0.44, 0.25), 0.8)],
      size: 0.035,
      chip: true,
      floor: p.y + 0.02,
    });
  }

  /** Something soft drags along the car. */
  function brush(car: Body, felt: Felt) {
    car.vx *= 0.985;
    car.vz *= 0.985;
    felt.rustle = Math.max(felt.rustle, 0.5);
    felt.jolt = Math.max(felt.jolt, 1.3);
  }

  return {
    /** The trees that were run into, and the low plants under the car. */
    hit(struck: readonly Struck[], car: Body): Felt {
      const felt: Felt = { broke: 0, rustle: 0, jolt: 0 };
      for (const one of struck) {
        const { index, broken, hard, by, girth } = one;
        const p = trees.plantAt(index);
        if (broken) {
          const way = topple(by, p);
          moving.set(index, {
            falls: true,
            advance: (dt) => way.advance(dt),
            pose: () => ({ x: way.x, y: ground(way.x, way.z) + way.lift + p.trunk * 0.6 * Math.sin(way.tilt), z: way.z, lean: way.lean }),
          });
          air.stump(p.x, p.y, p.z, p.trunk);
          shed(index, by, 170, 0.35);
          chips(one, 16);
          felt.broke = Math.max(felt.broke, girth);
          felt.jolt = Math.max(felt.jolt, paceLost(girth) * 2.2);
        } else if (!moving.has(index)) {
          const way = sway(by, hard, girth);
          moving.set(index, { falls: false, advance: (dt) => way.advance(dt), pose: () => ({ lean: way.lean }) });
          shed(index, by, Math.min(260, 30 + hard * 20), 0, "shakes");
          chips(one, Math.min(40, 6 + hard * 3));
          felt.rustle = Math.max(felt.rustle, Math.min(1, hard / 10));
        }
      }
      for (const index of low.struck(car)) {
        const way = squash(car);
        moving.set(index, {
          falls: true,
          advance: (dt) => way.advance(dt),
          pose: () => ({ tall: way.tall, wide: way.wide, lean: way.lean }),
        });
        shed(index, car, 12, 0.3, "low");
        brush(car, felt);
      }
      for (const [x, foot, z, wide] of bushes?.struck(car, ground) ?? []) {
        air.shower({
          at: [x, foot + 0.35, z],
          spread: [wide / 2, 0.2],
          way: [car.vx * 0.3, 0.4, car.vz * 0.3],
          wild: 1.6,
          count: 12,
          colors: green,
          size: 0.035,
          chip: false,
          floor: foot + 0.02,
        });
        brush(car, felt);
      }
      return felt;
    },
    /** Goes on for a moment. Says how many plants came to lie, or nothing while all is still. */
    advance(dt: number) {
      const flat = bushes?.advance(dt);
      if (!moving.size) return flat;
      let lies = flat ?? 0;
      for (const [index, motion] of moving) {
        const goes = motion.advance(dt);
        trees.pose(index, motion.pose());
        if (goes) continue;
        moving.delete(index);
        if (motion.falls) lies++;
      }
      return lies;
    },
    /** Everything grows again where it stood. */
    stand() {
      moving.clear();
      low.stand();
      const rose = bushes?.stand();
      return trees.stand() || Boolean(rose);
    },
  };
}
export type Lumber = ReturnType<typeof lumber>;

/** The plants of all parts of the city that are up, and the leaves and splinters in the air. */
export function wholeWoods(parts: () => Iterable<{ slug: string; woods?: Lumber }>, air: Pick<Fallout, "drift" | "clear">) {
  const all = () => [...parts()].flatMap(({ slug, woods }) => (woods ? [{ slug, woods }] : []));
  return {
    hit(struck: Struck[], car: Body): Felt {
      const felt = all().map(({ slug, woods }) => woods.hit(struck.filter(({ of }) => of === slug), car));
      const most = (key: keyof Felt) => Math.max(0, ...felt.map((f) => f[key]));
      return { broke: most("broke"), rustle: most("rustle"), jolt: most("jolt") };
    },
    /** Goes on for a moment. Says how many plants came to lie, or nothing while all is still. */
    advance(dt: number) {
      const flying = air.drift(dt);
      const lies = all().flatMap(({ woods }) => woods.advance(dt) ?? []);
      return lies.length ? lies.reduce((sum, n) => sum + n) : flying ? 0 : undefined;
    },
    /** Everything grows again where it stood. */
    stand() {
      air.clear();
      return all().map(({ woods }) => woods.stand()).some(Boolean);
    },
  };
}
