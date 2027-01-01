import list from "./closedMedians.json" with { type: "json" };
import type { Point } from "./geo.ts";
import type { Area } from "./place.ts";

/**
 * Where a street ends at both sides of a median, although its halves face each other and nothing on
 * the map stands between them. Neither the city's street network nor OpenStreetMap has a way for cars
 * there. In the metres of the map of an area; the list has them in the city's grid (EPSG:2950).
 */
export const closedMedians = ({ origin: [east, north] }: Pick<Area, "origin">): Point[] =>
  list.map(({ at: [x, y] }) => [x - east, north - y]);
