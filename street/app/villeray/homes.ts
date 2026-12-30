import type { Drawing, Sign } from "./facades";
import type { Closer, Portrait } from "./shopPortraits";
import type { Cut, Patch, SignLook } from "./facades";
import { block, type Point, type Roof } from "./geo.ts";
import type { RoofRecords } from "./roofs.ts";
import type { Plan } from "./typical.ts";
import { unpacked } from "./unpacked.ts";

// The small pieces of a home, which only matter close by.
export type Detail = Pick<
  Drawing,
  "boxes" | "rods" | "parts" | "path" | "paths" | "rampRails" | "plants"
> & {
  // By number: what photos show close by of its shops, and the letters of their signs.
  shops?: [number, Closer][];
  looks?: [number, SignLook][];
};
/** A home without its shape: where it stands, its colours, its shops and signs. */
export type Sketch = Drawing;
export function sketch(d: Drawing): Sketch {
  const { name, roof, a, b, height, projection, survey, piece, side, read } = d;
  const { hedges, paving, drive, drives, plaque, brick, iron, signs, fronts } = d;
  return {
    ...{ name, roof, a, b, height, projection, survey, piece, side, read },
    ...{ hedges, paving, drive, drives, plaque, brick, iron, signs, fronts },
    ...{ wall: [], boxes: [], rods: [], flight: [] },
  };
}
/** What an outline adds to a sketch: walls, large boxes, stairs and the parts of its roof. */
export type Shell = Partial<Drawing>;
function shell(outline: Drawing): Shell {
  const known = sketch(outline);
  return Object.fromEntries(
    Object.entries(outline).filter(
      ([key]) => !(key in known) || ["wall", "boxes", "rods", "flight"].includes(key),
    ),
  );
}
/** One file: the shells of the homes of a block of buildings, and the records of its roofs. */
export type Shells = { homes: [index: number, shell: Shell][]; roofs: RoofRecords };
/** What everyone needs of all homes at once. */
export type Town = {
  version: string;
  /** The files there are, of details and of shells. */
  squares: string[];
  blocks: string[];
  homes: Sketch[];
  /** The borrowed drawings that have a shop at street level. */
  lent: Sketch[];
  /** Who borrows the drawing of a similar home. */
  plans: Plan[];
  /** What the paths and driveways of all fronts cut out of the ground, and where they lie. */
  cuts: { axis: Quad; span: Quad }[];
  hedges: [number, number, number][];
  walks: Patch[];
  /** The outlines of the back lanes, where no gallery stands. */
  lanes?: Point[][];
  /** Rear walls without room for a gallery beside a neighbouring front. */
  tightYards?: string[];
};
type Quad = [number, number, number, number];
export const quads = ({ axis, span }: Cut) => ({
  axis: axis.toArray() as Quad,
  span: span.toArray() as Quad,
});

export const blockOf = ([x, z]: readonly number[]) =>
  Math.floor(x / block) + "_" + Math.floor(z / block);
/** The file that holds the shell of each home: that of the building it belongs to. */
export function blocksOf(homes: Drawing[], buildings: Pick<Roof, "id" | "center">[]) {
  const centers = new Map(buildings.map((b) => [b.id, b.center]));
  return homes.map(({ roof, a }) => blockOf(centers.get(roof) ?? a));
}
/** Divides the outlines and the records of the roofs by blocks of buildings. */
export function shells(
  outlines: Drawing[],
  buildings: Pick<Roof, "id" | "center">[],
  records: RoofRecords,
) {
  const files: Record<string, Shells> = {};
  const at = (key: string) => (files[key] ??= { homes: [], roofs: {} });
  blocksOf(outlines, buildings).forEach((key, i) => at(key).homes.push([i, shell(outlines[i])]));
  for (const b of buildings)
    if (records[b.id]) at(blockOf(b.center)).roofs[b.id] = records[b.id];
  return files;
}

// Every home in outline. `squares` lists the files that hold the rest.
export type Outlines = {
  version: string;
  squares: string[];
  homes: Drawing[];
};
export type Details = [index: number, detail: Detail][];
/** One file: the homes of a square, and the shops on its walls that no drawing covers. */
export type Square = { homes: Details; shops: Record<string, Portrait> };

// Metres along each side of one file of details.
export const square = 160;
export const squareOf = ({ a, b }: Pick<Drawing, "a" | "b">) =>
  [0, 1].map((i) => Math.floor((a[i] + b[i]) / 2 / square)).join("_");

const area = ([, , , w, h, depth]: Drawing["boxes"][number]) =>
  w * Math.max(h, depth);
const cm = (n: number) => Math.round(n * 100) / 100;

function detail({
  boxes,
  rods,
  parts,
  path,
  paths,
  rampRails,
  plants,
}: Omit<Detail, "shops" | "looks">): Detail {
  return { boxes, rods, parts, path, paths, rampRails, plants };
}
function photographed({ fronts, signs }: Drawing): Pick<Detail, "shops" | "looks"> {
  const shops = (fronts ?? []).flatMap((f, i): [number, Closer][] => (f.closer ? [[i, f.closer]] : []));
  const looks = (signs ?? []).flatMap((s, i): [number, SignLook][] => (s[8] ? [[i, s[8]]] : []));
  return { ...(shops.length ? { shops } : {}), ...(looks.length ? { looks } : {}) };
}
/** What the photos show of the shops of a home, added to its own fronts and signs. */
export type Seen = Pick<Detail, "shops" | "looks">;
export function show(d: Drawing, more: Seen) {
  for (const [i, closer] of more.shops ?? []) d.fronts![i].closer = closer;
  for (const [i, look] of more.looks ?? []) d.signs![i][8] = look;
}
/** Adds the details to a home. Its fronts and signs stay the same objects, which others hold. */
function fill(d: Drawing, more: Detail) {
  Object.assign(d, detail(more));
  show(d, more);
  return d;
}

/** Walls, panes, balconies, stairs and entry paths: what a home shows from afar. */
export function outline(d: Drawing): Drawing {
  const paths = [d.path ?? [], d.paths ?? []].flat();
  const large = new Set<number>();
  if (d.parts?.length)
    for (const [kind, from, to] of d.parts) {
      if (!["window", "door", "deck"].includes(kind) || from === to) continue;
      let best = from;
      for (let i = from; i < to; i++)
        if (area(d.boxes[i]) > area(d.boxes[best])) best = i;
      large.add(best);
    }
  else
    d.boxes.forEach((box, i) => {
      if (area(box) > 0.8) large.add(i);
    });
  for (const i of paths) large.delete(i);
  const rounded = [...large].map(
    (i) =>
      d.boxes[i].map((v) =>
        typeof v === "number" ? cm(v) : v,
      ) as Drawing["boxes"][number],
  );
  const shown: Drawing = {
    ...d,
    ...(d.fronts ? { fronts: d.fronts.map(({ closer: _, ...front }) => front) } : {}),
    ...(d.signs ? { signs: d.signs.map((s) => (s[8] ? (s.slice(0, s[7] ? 8 : 7) as Sign) : s)) } : {}),
    boxes: [...paths.map((i) => d.boxes[i]), ...rounded],
    rods: [],
    path: paths.length ? 0 : undefined,
    paths: paths.length > 1 ? paths.slice(1).map((_, i) => i + 1) : undefined,
  };
  delete shown.parts;
  delete shown.rampRails;
  delete shown.plants;
  return shown;
}

/** One light file with every home, and the details by square. */
export function divide(
  drawings: Drawing[],
  version: string,
  stores: (Pick<Drawing, "a" | "b"> & { key: string })[] = [],
  portraits: Record<string, Portrait> = {},
) {
  const squares: Record<string, Square> = {};
  const at = (place: Pick<Drawing, "a" | "b">) =>
    (squares[squareOf(place)] ??= { homes: [], shops: {} });
  drawings.forEach((d, i) => at(d).homes.push([i, { ...detail(d), ...photographed(d) }]));
  for (const s of stores) if (portraits[s.key]) at(s).shops[s.key] = portraits[s.key];
  const outlines: Outlines = {
    version,
    squares: Object.keys(squares),
    homes: drawings.map(outline),
  };
  return { outlines, squares };
}

export const complete = (d: Drawing, more: Detail): Drawing =>
  fill(
    {
      ...d,
      ...(more.shops ? { fronts: d.fronts!.map((f) => ({ ...f })) } : {}),
      ...(more.looks ? { signs: d.signs!.map((s) => [...s] as Sign) } : {}),
    },
    more,
  );

/** Fetches files by their key, each once. What fails is asked for again the next time. */
export function library<A>(load: (key: string) => Promise<A>, arrived: (found: A) => void) {
  const state = new Map<string, "loading" | "ready">();
  const loads = new Map<string, Promise<void>>();
  return {
    ready: (key: string) => state.get(key) === "ready",
    bring(key: string) {
      if (!state.has(key)) {
        state.set(key, "loading");
        loads.set(
          key,
          load(key).then(
            (found) => {
              arrived(found);
              state.set(key, "ready");
            },
            (error) => {
              state.delete(key);
              throw error;
            },
          ),
        );
      }
      return loads.get(key)!;
    },
  };
}

/** Fetches the details around a spot and adds them to the homes they belong to. */
export function surroundings(
  { version, squares, homes }: Pick<Outlines, "version" | "squares" | "homes">,
  arrived: (found: Square) => void,
  signal: AbortSignal,
  load: (file: string) => Promise<Square> = async (file) => {
    const response = await fetch(file, { signal });
    if (!response.ok) throw Error("Missing " + file);
    return unpacked(response);
  },
  /** Brings what the details are added to. */
  shelled: (found: Square) => Promise<unknown> = async () => {},
) {
  const known = new Set(squares);
  const files = library(
    async (key) => {
      const found = await load(`/district/homes/${version}-${key}.bin`);
      await shelled(found);
      return found;
    },
    (found) => {
      for (const [i, more] of found.homes) fill(homes[i], more);
      if (!signal.aborted) arrived(found);
    },
  );
  const within = (x: number, z: number, near: number) => {
    const found: string[] = [];
    const at = (v: number) => Math.floor(v / square);
    for (let i = at(x - near); i <= at(x + near); i++)
      for (let j = at(z - near); j <= at(z + near); j++)
        if (known.has(i + "_" + j)) found.push(i + "_" + j);
    return found;
  };
  return {
    /** Loads the squares around a spot. Answers once all have arrived, or fails with one of them. */
    async approach(x: number, z: number, near: number) {
      await Promise.all(within(x, z, near).map(files.bring));
    },
    ready: (x: number, z: number, near: number) => within(x, z, near).every(files.ready),
  };
}
