import { walkingOnly } from "../bustle/lights.ts";
import { signalTop, walkingTop } from "../furniture.ts";
import type { Post, Wall } from "./obstacles.ts";
import type { Broken, Frail, Stuff } from "./strength.ts";

type Rows = readonly (readonly number[])[];
/** What a car can knock over on the sidewalks. */
export type Knocked = "hydrants" | "post" | "signs" | "buses" | "racks" | "shelters" | Upright;
/** Tall things, which fall over their foot. */
export type Upright = "lamps" | "poles" | "signals";
export type Furniture = Record<"hydrants" | "post" | "buses" | Upright, Rows> & { signs?: Rows; racks?: Rows };

/** How far from its middle a tree stops a car, by its height. */
export const trunkOf = (tall: number) => Math.min(0.36, 0.05 + tall * 0.018);
/**
 * The trees as posts, by their height. Those whose thickness in centimetres is known can break.
 */
export function* trunks(trees: Rows, girths?: readonly number[], of?: string): Generator<Post> {
  for (const [index, [x, z, tall]] of trees.entries())
    if (tall > 1.5) yield girths ? [x, z, trunkOf(tall), { index, girth: girths[index], of }] : [x, z, trunkOf(tall)];
}

/** How thick each thing on the sidewalk is, what breaks and how tall it stands. */
const knocked: Record<Exclude<Knocked, "shelters">, [radius: number, stuff: Stuff, tall: number]> = {
  hydrants: [0.16, "hydrant", 0.8],
  post: [0.32, "mailbox", 1.2],
  signs: [0.05, "sign", 2.6],
  buses: [0.05, "sign", 2.9],
  racks: [0.1, "rack", 1.05],
  lamps: [0.12, "lamp", 9],
  poles: [0.17, "pole", 10.6],
  signals: [0.13, "signal", signalTop],
};
/** Hydrants, mailboxes, signs, bicycle racks, bus shelters, lamps, signals and poles, which give way. */
export function sidewalkThings(
  things: Furniture,
  fell: (kind: Knocked, row: readonly number[], one: Broken) => void = () => {},
): { walls: Wall[]; posts: Post[] } {
  const posts: Post[] = [],
    walls: Wall[] = [];
  for (const kind of Object.keys(knocked) as (keyof typeof knocked)[]) {
    const [radius, stuff, tall] = knocked[kind];
    for (const row of things[kind] ?? [])
      posts.push([row[0], row[1], radius, undefined, undefined, { stuff, tall: kind === "signals" && walkingOnly(row) ? walkingTop : tall, fell: (one) => fell(kind, row, one) }]);
  }
  for (const row of things.buses) {
    const [x, z, heading, shelter] = row;
    if (!shelter) continue;
    // Its glass back and its two ends, open to the road.
    const c = Math.cos(heading),
      s = Math.sin(heading);
    const at = (u: number, v: number) => [x + u * c + v * s, z - u * s + v * c] as const;
    const frail: Frail = { stuff: "shelter", tall: 2.45, whole: true, fell: (one) => fell("shelters", row, one) };
    const [back, front, from, to] = [-2, -0.55, shelter - 1.8, shelter + 1.8];
    walls.push([...at(back, from), ...at(back, to), frail]);
    // People who look for a way around things find posts.
    for (let v = from; v <= to; v += 0.9) posts.push([...at(back, v), 0.12, undefined, undefined, frail]);
    for (const v of [from, to]) walls.push([...at(back, v), ...at(front, v), frail]);
  }
  return { walls, posts };
}
