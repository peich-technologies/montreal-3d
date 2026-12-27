import type { Outfit } from "./streetOutfit";
import type { Surface } from "./roadworks";
import type { Town } from "./homes";
import type { Permit } from "./works/records";
import type { Named } from "./works/places";
import type { Point } from "./geo";

/** The rows of things on the streets that a plot also asks its neighbours for. */
export const shared = ["stops", "signals", "lamps", "hydrants", "buses", "post", "bikeSigns", "islands"] as const;
type Shared = Pick<Outfit & Surface, (typeof shared)[number]>;

/**
 * What of the other areas lies along the edge of a plot. The plot draws none of it, but works its
 * own streets out with it, and so in the same way whether or not its neighbours are up.
 * `beyond.mjs` writes it.
 */
export type Beyond = Shared &
  Pick<Surface, "axes"> & {
    names: Named[];
    trees: Point[];
    /** What driveways cut out of the ground, as in the homes of a plot. */
    cuts: Town["cuts"];
    /** The outlines of the areas next to this one, and the kept permits close to the edge. */
    zones: Point[][];
    summer: Permit[];
    winter: Permit[];
  };
export const nothingBeyond = (): Beyond => ({
  stops: [],
  signals: [],
  lamps: [],
  hydrants: [],
  buses: [],
  post: [],
  bikeSigns: [],
  islands: [],
  axes: [],
  names: [],
  trees: [],
  cuts: [],
  zones: [],
  summer: [],
  winter: [],
});

/** The things on the streets of a plot, with those next to them that belong to another. The streets stay its own. */
export const withBeyond = <L extends Shared>(life: L, beyond: Shared): L => ({
  ...life,
  ...Object.fromEntries(shared.map((name) => [name, [...life[name], ...beyond[name]]])),
});
