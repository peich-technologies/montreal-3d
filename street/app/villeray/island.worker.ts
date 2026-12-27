import type { IslandTasks, Opened } from "./openCity.ts";
import { paint } from "./island/cover.ts";
import { dressing, standing } from "./island/dressing.ts";
import { crowns } from "./island/looks.ts";
import { namedStreets } from "./island/names.ts";
import { bodies, decks, ground, levelAt, plans, type Plan } from "./island/shapes.ts";
import { tileOf, unzipped, type Tile } from "./island/tiles.ts";
import { serve } from "./tasks.ts";

const read = async (address: string, across?: number) => tileOf(await unzipped(await fetch(address)), across);
function painted(tile: Tile, plan: Plan, wide: number, high: number) {
  const sheet = new OffscreenCanvas(wide, high);
  paint(sheet.getContext("2d", { willReadFrequently: true })!, tile, plan, wide, high);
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
  async paint(address, wide) {
    const picture = await painted(await read(address), plans.near, wide, wide);
    return [picture, [picture as unknown as ArrayBuffer]];
  },
  async open(address, kind, { wide, high, across, every }) {
    const plan = plans[kind],
      tile = await read(address, across);
    const found: Opened = {
      ground: ground(tile, plan),
      bodies: bodies(tile, plan),
      decks: tile.deckPoints.length ? decks(tile, plan) : undefined,
      cover: await painted(tile, plan, wide, high),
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
      found.outlines = { x, z, rings, corners, home, touch, waterRings, waterX, waterZ };
      found.street = { ...standing(tile, plan), names: namedStreets(tile, plan) };
    }
    const { heights, outlines, street, ...shapes } = found;
    return [{ ...found, heights: heights.slice() }, [...heldBy(shapes), found.cover as unknown as ArrayBuffer]];
  },
});
