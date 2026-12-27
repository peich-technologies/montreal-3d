import { stationPoints, type Station } from "./stationPlan.ts";
import type { Outfit } from "./streetOutfit";

/** Every rack, and points along every station of rented bicycles. */
export const bikeStands = ({ racks }: Pick<Outfit, "racks">, stations?: readonly Station[]) => [
  ...racks.map(([x, z]) => [x, z]),
  ...stationPoints(stations),
];

/** A round foot on the ground. */
export type Upright = [x: number, z: number, radius: number];
/** Everything of the city's that stands on the sidewalks: posts, hydrants, mailboxes and bus shelters. */
export const uprights = ({ lamps, signals, stops, bikeSigns, hydrants, post, buses }: Pick<Outfit, "lamps" | "signals" | "stops" | "bikeSigns" | "hydrants" | "post" | "buses">): Upright[] => {
  const feet = (rows: readonly (readonly number[])[], radius: number) => rows.map(([x, z]): Upright => [x, z, radius]);
  return [
    ...feet(lamps, 0.15),
    ...feet(signals, 0.15),
    ...feet([...stops, ...bikeSigns, ...buses], 0.06),
    ...feet(hydrants, 0.2),
    ...feet(post, 0.35),
    ...buses.flatMap(([x, z, heading, along]) =>
      along
        ? [-1.2, 0, 1.2].map((v): Upright => {
            const [c, s] = [Math.cos(heading), Math.sin(heading)];
            return [x - 1.27 * c + (along + v) * s, z + 1.27 * s + (along + v) * c, 0.9];
          })
        : [],
    ),
  ];
};
