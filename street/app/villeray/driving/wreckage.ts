import * as T from "three";
import { breaker, type Breaker } from "./breaking.ts";
import type { Fallout } from "./fallout.ts";
import { fountain } from "./fountain.ts";
import { rubble, type Part } from "./rubble.ts";
import type { Sparks } from "./sparks.ts";
import { strengths, type Broken, type Strength, type Stuff } from "./strength.ts";

const colors = (...all: string[]) => all.map((c) => new T.Color(c));
/** The small stuff that bursts off, by what one hears. */
const bits: Partial<Record<Strength["sound"], { colors: T.Color[]; count: number; size: number; chip: boolean }>> = {
  wood: { colors: colors("#8a7a66", "#b39a78", "#5f5346"), count: 16, size: 0.045, chip: true },
  stone: { colors: colors("#8f8a80", "#a89c8c", "#6e675d", "#b9b2a6"), count: 60, size: 0.05, chip: true },
  leaves: { colors: colors("#3f5a24", "#5c7a35", "#2c4419"), count: 90, size: 0.05, chip: false },
  glass: { colors: colors("#dfe9e6", "#a9c0ba", "#f4faf8"), count: 150, size: 0.03, chip: true },
};

/** What has electricity in it. */
const live = new Set<Stuff>(["lamp", "signal", "pathLamp"]);

/** All that gives way before a car: what flies, what is heard of it and what is left. */
export function wreckage(
  phone: boolean,
  ground: (x: number, z: number) => number,
  air: Pick<Fallout, "shower">,
  /** The sparks, once they are there. */
  fire: () => Pick<Sparks, "fly"> | undefined = () => undefined,
  /** What something tall falls on or against. */
  under?: Parameters<typeof rubble>[3],
) {
  const group = new T.Group();
  const heap = rubble(phone, ground, Math.random, under),
    water = fountain(phone);
  // What broke is known by the area that it stood in, so that it goes with it.
  const breakers = new Map<string, Breaker>();
  group.add(heap, water);
  return Object.assign(group, {
    /** Breaks what stands in one area. */
    breaker(area: string): Breaker {
      if (!breakers.has(area)) breakers.set(area, breaker(heap));
      return breakers.get(area)!;
    },
    /** Where tall things lie, for whoever has to go around them. */
    lying: () => [...breakers.values()].flatMap((one) => one.lying()),
    /** Forgets an area that goes, and all that is of other materials than those `still` in use. */
    leave(area: string, still: ReadonlySet<T.Material>) {
      breakers.get(area)?.leave();
      breakers.delete(area);
      heap.keep(still);
    },
    /** Readies what may break, so that nothing has to be made at the first blow. */
    expect(parts: Iterable<Part>) {
      for (const part of parts) heap.expect(part);
    },
    /**
     * Takes away what gave way and throws its pieces about. Returns the loudest of it with its speed.
     */
    strike(all: readonly Broken[], bare: boolean): { stuff: Stuff; hard: number } | undefined {
      let loudest: { stuff: Stuff; hard: number } | undefined;
      for (const one of all) {
        const { stuff, tall } = one.frail,
          [x, z] = one.at;
        one.frail.fell(one);
        if (!loudest || strengths[stuff].energy > strengths[loudest.stuff].energy) loudest = { stuff, hard: one.hard };
        const floor = ground(x, z);
        // The mains in its foot are torn.
        if (live.has(stuff) && !one.dented) fire()?.fly(phone ? 22 : 45, [x, floor + 0.15, z], [one.by.vx * 0.15, 2.4, one.by.vz * 0.15], 2.6, floor);
        if (stuff === "hydrant") water.burst(x, floor + 0.1, z);
        const small = bits[strengths[stuff].sound];
        if (!small || (small === bits.leaves && bare)) continue;
        air.shower({
          at: [x, floor + tall * 0.55, z],
          spread: [0.8, tall * 0.4],
          way: [one.by.vx * 0.45, 1.2, one.by.vz * 0.45],
          wild: 1.4 + one.hard * 0.1,
          floor: floor + 0.01,
          ...small,
        });
      }
      return loudest;
    },
    /** Chips of brick that come off a wall. `out` points away from it. */
    crumbs(at: readonly [number, number, number], out: readonly [number, number], hard: number) {
      air.shower({
        at,
        spread: [0.6, 0.4],
        way: [out[0] * hard * 0.25, 1.2, out[1] * hard * 0.25],
        wild: 1.2 + hard * 0.1,
        floor: ground(at[0], at[2]) + 0.01,
        ...bits.stone!,
      });
    },
    /** Goes on for a moment. Says how much came to rest, or nothing while all lies still. */
    advance(dt: number) {
      const flows = water.advance(dt),
        rested = heap.advance(dt);
      return rested ?? (flows ? 0 : undefined);
    },
    /** Everything stands again as it did. */
    mend() {
      for (const one of breakers.values()) one.mend();
      water.clear();
    },
  });
}
export type Wreckage = ReturnType<typeof wreckage>;
