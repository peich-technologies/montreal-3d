import { crossed, fromEdge, type FuelStation } from "../fuelPlan.ts";
import { inside, type Point } from "../geo.ts";
import tiles from "./fuelTiles.json" with { type: "json" };
import type { Tile } from "./tiles.ts";

/** What a tile knows of a station that stands in the next one. */
type Lot = Pick<FuelStation, "x" | "z" | "canopy" | "shop" | "wash" | "ground" | "mouths">;
/**
 * The fuel stations of a near tile, as `neighbourhood/island/fuel.py` lays them out in the metres of
 * the page, and what the plain city loses to them. Buildings are known by their first corner, in
 * tenths of a metre from the corner of the tile like everything in its file.
 */
export type FuelPlot = {
  stations: FuelStation[];
  guests: Lot[];
  gone: Point[];
  /** What is left of each of those buildings. */
  rest: { ring: Point[]; faces: number[] }[][];
};
/** The lots on a tile in metres from its corner, and where nothing may stand for them. */
export type Lots = {
  rings: Point[][];
  /** Whether a place is on a lot or in a building of a station, or within so many metres of one. */
  on(x: number, z: number, room?: number): boolean;
  /** Whether cars cross there on their way in or out. */
  entrance(x: number, z: number): boolean;
};
export type Served = Tile & { lots?: Lots };

const listed = new Set<string>(tiles);
/** Where the stations of a tile are, from the address of its file, or nothing where it has none. */
export function fuelOf(address: string) {
  const key = /\/near\/(-?\d+_-?\d+)\.bin$/.exec(address)?.[1];
  return key && listed.has(key) ? `/fuel/${key}.json` : undefined;
}

const perBody = ["floor", "low", "tall", "rise", "angle", "kind", "wall", "roof", "storeys", "flags", "home", "touch"] as const;
const perTree = ["treeX", "treeZ", "treeTall", "treeKind", "treeHome"] as const;
type Own = Int16Array | Uint16Array | Uint8Array;
const like = <L extends Own>(list: L, values: number[]) => new (list.constructor as new (values: number[]) => L)(values);

/** Takes the stations out of the plain buildings of a tile, and the trees off their lots. */
export function serve(tile: Tile, { stations, guests, gone, rest }: FuelPlot, west: number, north: number): Served {
  const cut = new Map(gone.map(([x, z], k) => [x + " " + z, rest[k]]));
  const bodies = perBody.map(() => [] as number[]),
    [rings, corners, xs, zs, faces] = Array.from({ length: 5 }, () => [] as number[]);
  let ring = 0,
    at = 0;
  for (let b = 0; b < tile.rings.length; b++) {
    const first = at,
      many = tile.rings[b],
      left = cut.get(tile.x[at] + " " + tile.z[at]);
    const own = tile.corners.subarray(ring, (ring += many));
    for (const n of own) at += n;
    const keep = () => perBody.forEach((name, k) => bodies[k].push(tile[name][b]));
    if (!left) {
      keep();
      rings.push(many);
      corners.push(...own);
      for (let k = first; k < at; k++) xs.push(tile.x[k]), zs.push(tile.z[k]), faces.push(tile.faces[k]);
    } else
      for (const part of left) {
        keep();
        rings.push(1);
        corners.push(part.ring.length);
        for (const [x, z] of part.ring) xs.push(x), zs.push(z);
        faces.push(...part.faces);
      }
  }
  const served: Served = { ...tile, lots: lotsOf([...stations, ...guests], west, north) };
  perBody.forEach((name, k) => Object.assign(served, { [name]: like(tile[name], bodies[k]) }));
  Object.assign(served, { rings: like(tile.rings, rings), corners: like(tile.corners, corners), x: like(tile.x, xs), z: like(tile.z, zs), faces: like(tile.faces, faces) });
  const trees = Array.from(tile.treeX, (_, k) => k).filter((k) => !served.lots!.on(tile.treeX[k] / 10, tile.treeZ[k] / 10, 1.5));
  for (const name of perTree) Object.assign(served, { [name]: like(tile[name], trees.map((k) => tile[name][k])) });
  return served;
}

function lotsOf(lots: Lot[], west: number, north: number): Lots {
  const from = (ring: Point[]) => ring.map(([x, z]): Point => [x - west, z - north]);
  const rings = lots.map(({ ground }) => from(ground)),
    built = lots.flatMap(({ canopy, shop, wash }) => [canopy, shop, wash].filter((r) => r !== null).map(from));
  return {
    rings,
    on: (x, z, room = 0) => [...rings, ...built].some((r) => inside([x, z], [r]) || (room > 0 && fromEdge([x, z], r) < room)),
    entrance: (x, z) => lots.some((s) => crossed(s, x + west, z + north)),
  };
}
