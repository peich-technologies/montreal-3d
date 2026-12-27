import type { Point } from "./geo.ts";
import { plots as all, type Plot } from "./place.ts";
import { zoneOf, type Zone, type ZoneOutline } from "./zone.ts";

/** Where an area lies that is built in detail, in the metres of the page. */
export type ZoneThere = { plot: Plot; zone: ZoneOutline };
/** Two zones with less than this between them touch. */
const touching = 30;

/** The zones of all areas that have one drawn. */
export async function zonesOf(read: (path: string) => Promise<unknown>, plots: readonly Plot[] = all): Promise<ZoneThere[]> {
  const found = await Promise.all(
    plots.map(async (plot) => {
      const drawn = (await read(`${plot.base}/place/zone.json`).catch(() => undefined)) as Zone | undefined;
      return drawn ? [{ plot, zone: zoneOf(drawn) }] : [];
    }),
  );
  return found.flat();
}
/** Whether the city goes on in detail there, on the other side of an outline. */
export const goesOn = (others: readonly Pick<ZoneThere, "zone">[], x: number, z: number) => others.some(({ zone }) => zone.away(x, z) < touching);

/** All zones as one. The street between two that touch belongs to it. */
export const wholeZone = (zones: () => readonly Pick<ZoneThere, "zone">[]) => ({
  away(x: number, z: number) {
    const [least = Infinity, next = Infinity] = zones().map(({ zone }) => zone.away(x, z)).sort((a, b) => a - b);
    return least > 0 && next < touching ? -1 : least;
  },
});
