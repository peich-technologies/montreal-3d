import { plots as all, type Plot } from "./place.ts";
import { zoneOf, type Zone, type ZoneOutline } from "./zone.ts";

/** Where an area lies that is built in detail, in the metres of the page. */
export type ZoneThere = { plot: Plot; zone: ZoneOutline };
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
