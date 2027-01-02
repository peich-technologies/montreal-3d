import type { Car } from "../cars.ts";
import type { Lamp, Spill } from "../lampField.ts";

/** What can stand along the streets of a tile, and what of it stands. */
export type Furnished = {
  cars: Car[];
  lamps: Lamp[];
  parked: Set<Car>;
  leave: ((which: (car: Car) => boolean) => void)[];
  lit: Lamp[];
  /** What else throws light there: fuel stations. */
  spills?: readonly Spill[];
  shed?: readonly Spill[];
  darken?: () => void;
};
export type Furnishers = {
  /** Parks cars among those of the whole city. Gives a way to take some of them away. */
  park: (cars: Car[]) => (which: (car: Car) => boolean) => void;
  /** Lights lamps, and gives a way to put them out. */
  light: (lamps: Lamp[], spills?: readonly Spill[]) => () => void;
};

/** Parks the cars and lights the lamps of a tile where it alone draws the street, and takes away the others. */
export function furnish(street: Furnished, free: (x: number, z: number) => boolean, { park, light }: Furnishers) {
  for (const leave of street.leave) leave(([x, z]) => !free(x, z));
  const now = new Set(street.cars.filter(([x, z]) => free(x, z))),
    more = [...now].filter((car) => !street.parked.has(car));
  if (more.length) street.leave.push(park(more));
  street.parked = now;
  const lit = street.lamps.filter(([x, z]) => free(x, z));
  if (lit.length === street.lit.length && lit.every((lamp, k) => lamp === street.lit[k]) && street.shed === street.spills) return;
  street.darken?.();
  street.darken = lit.length || street.spills?.length ? light(lit, street.spills) : undefined;
  street.lit = lit;
  street.shed = street.spills;
}

/** Takes away all that a tile parked and lit. */
export function clear(street: Furnished) {
  for (const leave of street.leave) leave(() => true);
  street.darken?.();
  street.leave = [];
  street.parked = new Set();
  street.lit = [];
  street.shed = undefined;
  street.darken = undefined;
}
