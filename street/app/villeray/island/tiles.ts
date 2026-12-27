/**
 * The files of the light layer: every building, street and slope of the island without its details.
 * `neighbourhood/island/tiles.py` writes them. Nothing here needs a page: it all runs in a worker too.
 */

/** Kinds of ground, in the order in which they lie over one another. */
export const grounds = ["park", "paved", "bare", "path", "water", "walk", "road"] as const;
export type Ground = (typeof grounds)[number];

type Kind = "i2" | "u2" | "u1";
const outline = <G extends string>(g: G) =>
  [[`${g}Rings`, "u2"], [`${g}X`, "i2"], [`${g}Z`, "i2"]] as const;
/** Name and type of every list, in the order of the file. */
export const lists = [
  ["heights", "i2"], ["quarter", "u1"], ["leaves", "u1"], ["built", "u1"],
  ["floor", "i2"], ["low", "i2"], ["tall", "u2"], ["rise", "u1"], ["angle", "u1"], ["kind", "u1"], ["wall", "u1"], ["roof", "u1"],
  ["storeys", "u1"], ["flags", "u1"], ["home", "u1"], ["touch", "u1"], ["rings", "u1"], ["corners", "u2"], ["x", "i2"], ["z", "i2"], ["faces", "u1"],
  ...outline("park"), ...outline("paved"), ...outline("bare"), ...outline("path"), ...outline("water"), ...outline("walk"), ...outline("road"),
  ["axisPoints", "u2"], ["axisX", "i2"], ["axisZ", "i2"], ["axisClass", "u1"], ["axisWay", "u1"], ["axisWidth", "u1"], ["axisName", "u2"], ["names", "u1"],
  ["deckPoints", "u2"], ["deckX", "i2"], ["deckZ", "i2"], ["deckY", "i2"], ["deckRise", "u1"], ["deckKind", "u1"], ["deckWidth", "u1"], ["deckHome", "u1"], ["deckTouch", "u1"],
  ["treeX", "i2"], ["treeZ", "i2"], ["treeTall", "u1"], ["treeKind", "u1"], ["treeHome", "u1"],
] as const satisfies readonly (readonly [string, Kind])[]; // prettier-ignore

type Array_<K extends Kind> = K extends "i2" ? Int16Array : K extends "u2" ? Uint16Array : Uint8Array;
/** Lists by name. Places count in tenths of a metre from the north-west corner of the tile. */
export type Tile = { [L in (typeof lists)[number] as L[0]]: Array_<L[1]> };

const magic = 0x314c494d;
/** Where steps from one value to the next are kept instead of the values. */
const stepped = /^(x|z|.*[XZ])$/;

/** The lists of an unpacked file. They look into its bytes, so nothing is copied. */
export function tileOf(bytes: ArrayBuffer, /** Nodes in a row, where a tile is no square. */ across?: number): Tile {
  const head = new Uint32Array(bytes, 0, 2);
  if (head[0] !== magic || head[1] !== lists.length)
    throw Error("Not a tile of the island, or one of another version");
  const many = new Uint32Array(bytes, 8, lists.length);
  let at = 8 + 4 * lists.length;
  const found: Record<string, Int16Array | Uint16Array | Uint8Array> = {};
  lists.forEach(([name, kind], i) => {
    const Type = kind === "i2" ? Int16Array : kind === "u2" ? Uint16Array : Uint8Array;
    const list = new Type(bytes, at, many[i]);
    at += (list.byteLength + 3) & ~3;
    if (stepped.test(name)) for (let k = 1; k < list.length; k++) list[k] += list[k - 1];
    found[name] = list;
  });
  const { heights } = found;
  across ??= Math.round(Math.sqrt(heights.length));
  levelled(heights as Int16Array, across);
  return found as Tile;
}

/** Heights are kept as steps along each row, whose first is a step from the row before. */
export function levelled(heights: Int16Array, across: number) {
  for (let k = 0; k < heights.length; k++)
    if (k % across) heights[k] += heights[k - 1];
    else if (k) heights[k] += heights[k - across];
}

export async function unzipped(file: Response): Promise<ArrayBuffer> {
  if (!file.ok || !file.body) throw Error(`No tile at ${file.url}`);
  return new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** What `index.json` says. */
export type Index = {
  origin: [number, number];
  /** Names of the city's quarters. Their numbers in the tiles start from 1. */
  quarters: string[];
  /** The north-west corner of the file of the whole island, and its cells. */
  corner: [number, number];
  farStep: number;
  farCells: [number, number];
  /** Column, row, bytes, lowest and highest point of every tile. */
  near: { size: number; tiles: number[][] };
  middle: { size: number; tiles: number[][] };
};

/**
 * The quarter among those drawn in detail that a thing belongs to, or 0: the one that holds its
 * middle, or else one that its outline touches.
 */
export const ownerOf = (home: number, touch: number, detailed: ReadonlySet<number>) =>
  detailed.has(home) ? home : detailed.has(touch) ? touch : 0;

/** The street names of a tile. */
export const namesOf = (tile: Tile) => new TextDecoder().decode(tile.names).split("\n");
