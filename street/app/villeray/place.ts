import list from "./areas.json" with { type: "json" };
import { openFuel, type FuelList } from "./fuelPlan.ts";
import { modelHere, modelsOf } from "./landmarks/index.ts";
import { dock, type Station } from "./stationPlan.ts";
import { outlineHere, type Zone } from "./zone.ts";
import type { Point } from "./geo.ts";

/** A part of the city with a map of its own. */
export type Area = {
  slug: string;
  /** Whether visitors get to see it. One without this mark is still being built. */
  released?: boolean;
  name: string;
  /** The quarter that it covers, as the city names it. */
  quartier: string;
  /** The middle of its map in the city's grid (EPSG:2950): metres east and north. */
  origin: Point;
  /** Metres from west to east and from north to south. */
  size: Point;
  /** The folder of its files, below the root of the site. */
  base: string;
  /** Where a visit without an address starts: beside a car that waits there. */
  start: Point;
  /** The boroughs its map touches, as the city's list of street works writes them. */
  boroughs: string[];
};
/** Every area on the list, those that are still being built too. */
export const areas = list as unknown as readonly Area[];
/** The released areas of a list but those that are `missing`, and the one that somebody works on. */
export const shownWith = (list: readonly Area[], own?: string, missing = "") => list.filter((a) => a.slug === own || (a.released && !missing.split(" ").includes(a.slug)));
/** The areas that this map shows. A build with AREA=<slug> shows that one as well, and does without released ones that are not on the machine (`next.config.mjs` hands both to the page). */
export const shown = shownWith(areas, process.env.AREA, process.env.MISSING);
/** The area of a link. One without or with an unknown `area` means the first. */
export const areaOf = (search: string) => {
  const asked = new URLSearchParams(search).get("area");
  return shown.find((a) => a.slug === asked) ?? areas[0];
};
/** How far places move between the maps of two areas: add it to a place in the first. */
export const shiftOf = (from: Area, to: Area): Point => [from.origin[0] - to.origin[0], to.origin[1] - from.origin[1]];

/**
 * A part of the city that the page puts up and takes down as one. Its files count their metres from
 * the origin of the first area, as everything on the page does.
 */
export type Plot = {
  slug: string;
  area: Area;
  /** The folder of its files, below the root of the site. */
  base: string;
  /** Its middle in the one frame, and its size. */
  middle: Point;
  size: Point;
};
export const plotOf = (area: Area): Plot => ({
  slug: area.slug,
  area,
  base: area === areas[0] ? area.base : `/plots/${area.slug}`,
  middle: shiftOf(area, areas[0]),
  size: area.size,
});
export const plots: readonly Plot[] = shown.map(plotOf);

/** Where a visit to an area starts, in the metres of the page. */
export const startOf = (area: Area): Point => {
  const { middle } = plotOf(area);
  return [area.start[0] + middle[0], area.start[1] + middle[1]];
};

/** The area someone is in, or was in last, and the name of the place where they are now. */
export type Whereabouts = { area: Area; name: string };

/** What someone wrote down about an area, apart from its map. Whatever is missing is not there. */
export type Facts = {
  area: Area;
  zone?: Zone;
  bixiStations?: Station[];
  fuelStations?: FuelList;
};
const lists = ["zone", "bixiStations", "fuelStations"] as const;
/** Fetches what is known about an area, from the folder of its files or of its plot. */
export async function factsOf(area: Area, read: (path: string) => Promise<unknown>, base = area.base): Promise<Facts> {
  const found = await Promise.all(lists.map((name) => read(`${base}/place/${name}.json`).catch(() => undefined)));
  return { area, ...Object.fromEntries(lists.map((name, i) => [name, found[i]])) };
}
const up = new Set<string>();
/** From now on the stations of an area count wherever someone asks about a place. */
export function comeIn({ area, bixiStations, fuelStations }: Facts) {
  up.add(area.slug);
  dock(area.slug, bixiStations);
  openFuel(area.slug, fuelStations);
}
/** An area is taken down. */
export function goOut(slug: string) {
  up.delete(slug);
  dock(slug);
  openFuel(slug);
}
/** Everything here is about this area alone from now on, as in a worker or a build. */
export async function settleIn(facts: Facts) {
  modelHere(await modelsOf(facts.area.slug));
  outlineHere(facts.area, facts.zone);
  for (const slug of [...up]) goOut(slug);
  comeIn(facts);
}
