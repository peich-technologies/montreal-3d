import type { IslandTasks, Opened } from "./openCity.ts";
import { mountainTile, type MountainPark } from "./island/mountainPark.ts";
import { paint } from "./island/cover.ts";
import { dressing, standing } from "./island/dressing.ts";
import { crowns } from "./island/looks.ts";
import { namedStreets } from "./island/names.ts";
import { paveRink, royal } from "./island/royal.ts";
import { stade } from "./island/stade.ts";
import { bodies, decks, ground, levelAt, plans, type Plan } from "./island/shapes.ts";
import { tileOf, unzipped, type Tile } from "./island/tiles.ts";
import { serve } from "./tasks.ts";

const read = async (address: string, across?: number) => tileOf(await unzipped(await fetch(address)), across);
async function readPark(url: string): Promise<MountainPark | undefined> {
  try {
    return JSON.parse(new TextDecoder().decode(await unzipped(await fetch(url))));
  } catch (error) {
    console.warn("Park detail unavailable", url, error);
  }
}
function painted(tile: Tile, plan: Plan, wide: number, high: number, i: number, j: number, paths?: MountainPark["paths"]) {
  const sheet = new OffscreenCanvas(wide, high);
  paint(sheet.getContext("2d", { willReadFrequently: true })!, tile, plan, wide, high, paths && { paths, i, j });
  return createImageBitmap(sheet);
}
/** Every list that does not lie in the same memory as another moves instead of being copied. */
function heldBy(value: unknown, held = new Set<ArrayBuffer>()) {
  if (ArrayBuffer.isView(value)) held.add(value.buffer as ArrayBuffer);
  else if (value && typeof value === "object" && !(value instanceof ImageBitmap)) for (const one of Object.values(value)) heldBy(one, held);
  return held;
}

serve<IslandTasks>({
  async dress(address) {
    const shape = dressing(await read(address), plans.near, { cars: false });
    return [shape, [...heldBy(shape)]];
  },
  async paint(address, wide, i, j, paths) {
    const tile = await read(address);
    paveRink(tile, "near", i, j);
    const picture = await painted(tile, plans.near, wide, wide, i, j, paths);
    return [picture, [picture as unknown as ArrayBuffer]];
  },
  async open(address, kind, { i, j, wide, high, across, every }) {
    const plan = plans[kind],
      url = mountainTile(kind, i, j),
      [tile, park] = await Promise.all([read(address, across), url ? readPark(url) : undefined]),
      mountain = royal(tile, kind, i, j),
      stadium = stade(tile, kind, i, j);
    const found: Opened = {
      ground: ground(tile, plan),
      bodies: bodies(tile, plan, mountain?.replaced ?? stadium?.replaced),
      landmarks: mountain?.shape ?? stadium?.shape,
      decks: tile.deckPoints.length ? decks(tile, plan) : undefined,
      park,
      cover: await painted(tile, plan, wide, high, i, j, park?.paths),
      heights: tile.heights,
      shares: kind === "near" ? undefined : Uint8Array.from({ length: tile.leaves.length * 2 }, (_, n) => (n % 2 ? tile.built[n >> 1] ?? 0 : tile.leaves[n >> 1])),
    };
    if (kind === "near") {
      const wood = crowns(tile, (x, z) => levelAt(tile, plan, x, z), { value: 0 }, () => true, every);
      found.trees = {
        places: wood.instanceMatrix.array as Float32Array,
        tones: (wood.instanceColor?.array ?? new Float32Array()) as Float32Array,
        homes: tile.treeHome.filter((_, i) => i % every === 0),
      };
      const { x, z, rings, corners, home, touch, waterRings, waterX, waterZ } = tile;
      found.outlines = { x, z, rings, corners, home, touch, waterRings, waterX, waterZ, absent: mountain?.rink === undefined ? (stadium?.absent ?? []) : [mountain.rink], footings: mountain?.footing ? [mountain.footing] : stadium?.footings };
      found.street = { ...standing(tile, plan), names: namedStreets(tile, plan) };
    }
    const { heights, outlines, street, ...shapes } = found;
    return [{ ...found, heights: heights.slice() }, [...heldBy(shapes), found.cover as unknown as ArrayBuffer]];
  },
});
