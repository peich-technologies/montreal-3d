import { covers, owns, type Heights } from "./grid.ts";
import { pavementHeight } from "./slabs.ts";

/** Metres from the edge of a map up to which its ground is known in detail. */
const edge = 18;

/** How high the ground is anywhere: as the maps that are up know it, and the plain city elsewhere. */
export function wholeGround() {
  const maps: Heights[] = [];
  let outer: ((x: number, z: number) => number) | undefined;
  /** Outside the ground of the maps that are up. Without a plain city, the nearest height that one of them knows. */
  const beyond = (x: number, z: number) => {
    if (outer) return outer(x, z);
    const map = maps.find((one) => covers(one, x, z, edge)) ?? maps[0];
    return map ? pavementHeight(map, x, z) : 0;
  };
  /** The height of ground that is on a map that is up. */
  const known = (x: number, z: number) => {
    const map = maps.find((one) => owns(one, x, z));
    return map && pavementHeight(map, x, z);
  };
  return {
    /** A map comes up. Gives a way to take it down again. */
    join(map: Heights) {
      maps.push(map);
      return () => void maps.splice(maps.indexOf(map), 1);
    },
    /** Tells how high the plain city around the maps is. */
    surround: (height: typeof outer) => void (outer = height),
    beyond,
    known,
    at: (x: number, z: number) => known(x, z) ?? beyond(x, z),
  };
}
export type WholeGround = ReturnType<typeof wholeGround>;
