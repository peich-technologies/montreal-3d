import type { Post } from "./driving/obstacles";
import type { Fronts } from "./driving/frontSolids";
import type { SiteFence } from "./driving/siteFences";
import { unpack, type Load } from "./freight.ts";
import type { Drafter, Joiner } from "./facades.ts";
import type { Seen } from "./homes.ts";
import type { Observation } from "./observations.ts";
import type { Chunk } from "./outfit.ts";
import type { Portrait } from "./shopPortraits";
import { layout, type Layout } from "./landmarks/signs.ts";
import { crew } from "./tasks.ts";
import type { Floor } from "./onfoot/frontFloors.ts";
import type { Cover } from "./skyline.ts";
import type { Facts } from "./place.ts";
import type { TownFiles } from "./town.ts";
import type { Trims } from "./trims.ts";
import * as T from "three";

export type MasonTasks = {
  /** Hands over one of the map files or what is known about the area, or tells that it does not come. */
  file: (name: keyof TownFiles, content?: ArrayBuffer | Facts) => void;
  open: (
    records: Observation[],
    phone: boolean,
    /** The address below which the files of the area lie. */
    folder: string,
  ) => {
    /** The blocks of buildings there are. */
    places: string[];
    /** The regions of fronts there are. */
    regions: string[];
  };
  /** The fronts of a region in outline. */
  outline: (region: string) => Load;
  /** Stairs, porches and fences in a square of fronts, as lines on the ground. */
  solids: (x: number, z: number) => Fronts & { posts: Post[]; fences: SiteFence[] };
  /** What a blow can take off the fronts of a square. */
  trims: (x: number, z: number) => Trims;
  /** What someone can stand on before the fronts of a square: treads, porches and balconies. */
  floors: (x: number, z: number) => Floor[];
  /** Buildings by block, plainly or with everything on them. */
  plain: (key: string) => Load;
  full: (key: string) => { load: Load; chunks: Chunk[]; cover: Cover };
  municipal: () => Load;
  /** A finer model of a landmark, by its place in the list, with the signs where the page has them. */
  monument: (site: number, level: number, signs: Layout) => Load;
  /** The details of the homes around a spot, and what they show of shops. */
  approach: (
    x: number,
    z: number,
    near: number,
  ) => { shops: Record<string, Portrait>; seen: [home: number, seen: Seen][] };
  /** The fronts of a square of 80 m. */
  frontsFull: (x: number, z: number) => { full: Load; plants: Load };
  frontsPlain: (x: number, z: number) => Load;
};
const names = ["facts", "district", "shops", "grounds", "homes"] as const;
/** Makes the shapes of the buildings and their fronts outside the page's own thread. */
export function mason(
  files: TownFiles,
  records: Observation[],
  phone: boolean,
  signal: AbortSignal,
  folder: string,
) {
  // A mason holds what it has read, which a phone can hardly spare. One without work goes home,
  // and the next task calls another.
  const hire = () =>
    crew<MasonTasks, ReturnType<MasonTasks["open"]>>(
      () => new Worker(new URL("./mason.worker.ts", import.meta.url), { type: "module" }),
      (ask) => {
        const built = ask("open", records, phone, folder);
        // Each file is read there while the others are still on their way.
        const handed = names.map(async (name) => ask("file", name, await files[name]));
        return Promise.all([built, ...handed]).then(([answer]) => answer);
      },
      phone ? 1500 : 60000,
      signal,
    );
  // One raises the buildings while the other makes their fronts, so neither waits for the other.
  // A phone gives both jobs to one worker, which holds just one copy of the district.
  const builder = hire(),
    { ask, first: opened } = builder,
    { ask: askJoiner, first: joining } = phone ? builder : hire();
  joining.catch(() => {});
  const join: Joiner & Drafter = {
    async full(x, z) {
      const { full, plants } = await askJoiner("frontsFull", x, z);
      return { full: unpack(full), plants: unpack(plants) };
    },
    plain: async (x, z) => unpack(await askJoiner("frontsPlain", x, z)),
    outline: async (region) => unpack(await askJoiner("outline", region)),
  };
  return {
    opened,
    join,
    solids: (x: number, z: number) => askJoiner("solids", x, z),
    floors: (x: number, z: number) => askJoiner("floors", x, z),
    trims: (x: number, z: number) => askJoiner("trims", x, z),
    plain: (key: string) => ask("plain", key),
    full: (key: string) => ask("full", key),
    municipal: () => ask("municipal"),
    async monument(site: number, level: number) {
      const group = unpack(await ask("monument", site, level, layout()));
      return (group.children[0] as T.Mesh).geometry;
    },
    approach: (x: number, z: number, near: number) =>
      askJoiner("approach", x, z, near),
  };
}
export type Mason = Awaited<ReturnType<typeof mason>>;
