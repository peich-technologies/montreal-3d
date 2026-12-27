import type { IslandTasks, Opened } from "./openCity.ts";
import { paint } from "./island/cover.ts";
import { crowns } from "./island/looks.ts";
import { bodies, decks, ground, levelAt, plans } from "./island/shapes.ts";
import { tileOf, unzipped } from "./island/tiles.ts";
import { serve } from "./tasks.ts";

serve<IslandTasks>({
  async open(address, kind, { wide, high, across, every }) {
    const plan = plans[kind],
      tile = tileOf(await unzipped(await fetch(address)), across);
    const sheet = new OffscreenCanvas(wide, high);
    paint(sheet.getContext("2d", { willReadFrequently: true })!, tile, plan, wide, high);
    const found: Opened = {
      ground: ground(tile, plan),
      bodies: bodies(tile, plan),
      decks: tile.deckPoints.length ? decks(tile, plan) : undefined,
      cover: await createImageBitmap(sheet),
      heights: tile.heights,
      leaves: kind === "near" ? undefined : tile.leaves,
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
    }
    // Every list that does not lie in the same memory as another moves instead of being copied.
    const held = new Set<ArrayBuffer>();
    const collect = (value: unknown) => {
      if (ArrayBuffer.isView(value)) held.add(value.buffer as ArrayBuffer);
      else if (value && typeof value === "object" && !(value instanceof ImageBitmap)) Object.values(value).forEach(collect);
    };
    const { heights, leaves, outlines, ...shapes } = found;
    collect(shapes);
    return [{ ...shapes, cover: found.cover, heights: heights.slice(), leaves: leaves?.slice(), outlines }, [...held, found.cover as unknown as ArrayBuffer]];
  },
});
