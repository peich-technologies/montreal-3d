import { height } from "../geo.ts";
import type { Heights } from "../grid.ts";
import type { Site } from "../landmarks/index.ts";
import { pavementHeight } from "../slabs.ts";

export type Crossing = (x: number, z: number) => number | "rail" | undefined;

/** A landmark and its walking surface share a local frame, including the district offset. */
export function footbridges(sites: readonly Site[], heights: Heights): Crossing | undefined {
  const decks = sites.flatMap(({ origin: [x, z], degrees, radius, deck }) => {
    if (!deck) return [];
    const angle = degrees * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const base = height(heights, x, z);
    const ground = (u: number, v: number) => pavementHeight(heights, x + u * c - v * s, z + u * s + v * c) - base;
    return [(east: number, south: number) => {
      const dx = east - x, dz = south - z;
      if (Math.abs(dx) > radius || Math.abs(dz) > radius) return;
      const floor = deck(dx * c + dz * s, dz * c - dx * s, ground);
      return typeof floor === "number" ? base + floor : floor;
    }];
  });
  if (!decks.length) return;
  return (x, z) => {
    for (const deck of decks) {
      const floor = deck(x, z);
      if (floor !== undefined) return floor;
    }
  };
}
