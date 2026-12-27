import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { area, files, pilot } from "./here.mjs";

/**
 * How much of what the rules forbid may still be on the map of each area. These are ceilings: lower one
 * when a rule gets better. An area without its own is held to those of the second, which was looked at place by place
 * too, by its number of buildings.
 */
const first = {
  /** Metres of sidewalk through a post, and people on islands, of all that were looked at. */
  throughPosts: 0.004, onIslands: 0.004,
  /** Ways over a street with lights where nobody sees a walking signal. */
  withoutFigure: 0,
  /** Things that a car, a truck or a bus touches on its way. */
  touched: 4,
  /** Crowns that reach more than a metre into a wall. */
  crownsInWalls: 25,
  /** Points of lanes that touch the works of the summer. */
  lanesInWorks: 0,
  /** Pairs that stand in each other, by class. */
  pairs: { "gallery x pole": 3, "gallery x window": 12, "tree x yard fence": 0 },
};
const others = {
  "petite-patrie": {
    // One corner beside a park, which the map takes for an island, and the corner of a street that is newer than its photo.
    throughPosts: 0.006, onIslands: 0.011, withoutFigure: 4,
    touched: 11, crownsInWalls: 30, lanesInWorks: 1,
    pairs: { "gallery x pole": 16, "gallery x window": 15, "tree x yard fence": 1 },
  },
};
const looked = { ...first, ...others["petite-patrie"] };
const buildings = pilot || others[area.slug] ? 0 : JSON.parse(gunzipSync(readFileSync(new URL("district/district.bin", files)))).buildings.length;
/** A ceiling for as many buildings as this area has. What may never happen stays at nothing. */
export const bySize = (most) => (buildings ? Math.ceil(most * Math.max(1, (1.5 * buildings) / 2900)) : most);
const scaled = {
  ...looked, touched: bySize(looked.touched), crownsInWalls: bySize(looked.crownsInWalls), withoutFigure: bySize(looked.withoutFigure), lanesInWorks: bySize(looked.lanesInWorks),
  pairs: Object.fromEntries(Object.entries(looked.pairs).map(([pair, most]) => [pair, bySize(most)])),
};
/** Homes whose own front stair or porch reaches over the edge of a back lane, most by less than a hand. The drawings read from photos keep what the photo shows. */
const frontsInLanes = pilot ? 25 : area.slug === "petite-patrie" ? 0 : bySize(4);
export const leftovers = { ...(pilot ? first : others[area.slug] ? looked : scaled), frontsInLanes };
