import type { Works } from "../bustle/streets.ts";
import { shuts } from "./places.ts";
import { inSite, onSite, overWalk, type Worksite } from "./setup.ts";

/** The works that reach within so many metres of a place, roughly. */
export const nearTo = (sites: readonly Worksite[], x: number, z: number, room: number) =>
  sites.filter((w) => Math.abs(w.x - x) < w.reach + 14 + room && Math.abs(w.z - z) < w.reach + 14 + room);

/** What works do to the cars, bicycles and people who pass, with the streets that works on another map close. */
export function passing(sites: readonly Worksite[], elsewhere: readonly number[] = []): Works {
  const blocks = new Map<number, Worksite[]>();
  for (const w of sites) blocks.set(w.site.axis, [...(blocks.get(w.site.axis) ?? []), w]);
  const closed = new Set([...elsewhere, ...sites.flatMap((w) => w.site.blocks)]);
  return {
    takes: (x, z, room) =>
      nearTo(sites, x, z, room).some(({ site }) => {
        if (onSite(site, x, z, room)) return true;
        const { at, fromKerb } = inSite(site, x, z);
        if (at < site.from - 1 || at > site.to + 1) return false;
        const over = -fromKerb,
          across = fromKerb - site.right - site.left;
        return (
          (over > 0 && over < overWalk(site, site.side) + room) ||
          (across > 0 && across < overWalk(site, site.side > 0 ? -1 : 1) + room)
        );
      }),
    at: (axis) => blocks.has(axis),
    shut: (axis, way) => closed.has(axis) || (blocks.get(axis)?.some((w) => shuts(w.site, way)) ?? false),
    barred: (axis, side) =>
      blocks.get(axis)?.some(({ site }) => (side === site.side ? site.walk : site.far) === "closed") ?? false,
  };
}

/**
 * The works of several maps as one, whose streets come one map after the other in one list. Each
 * comes with how many streets it has.
 */
export function together(maps: readonly { works: Works; streets: number }[]): Works {
  const parts = maps.map(({ works }, n) => ({ works, from: maps.slice(0, n).reduce((sum, { streets }) => sum + streets, 0) }));
  /** The map that a street is on, and its number there. */
  const own = (axis: number) => {
    const part = parts.findLast(({ from }) => from <= axis)!;
    return [part.works, axis - part.from] as const;
  };
  return {
    takes: (x, z, room) => parts.some(({ works }) => works.takes(x, z, room)),
    at(axis) {
      const [works, n] = own(axis);
      return works.at(n);
    },
    shut(axis, way) {
      const [works, n] = own(axis);
      return works.shut(n, way);
    },
    barred(axis, side) {
      const [works, n] = own(axis);
      return works.barred(n, side);
    },
  };
}
