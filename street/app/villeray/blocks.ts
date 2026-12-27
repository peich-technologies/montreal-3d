import * as T from "three";
import { unpack } from "./freight.ts";
import type { Mason } from "./mason";
import { block } from "./geo.ts";
import { outfit, type Chunk } from "./outfit";
import { openingMaterial, plainWalls } from "./panels";
import { grain, roofMaterial } from "./roofSurface";
import type { Cover, Skyline } from "./skyline.ts";

// Beyond this many metres the drawn fronts are replaced by their openings alone.
export const frontsUpTo = 500;

const discard = (group: T.Group) =>
  group.traverse((o) => (o as Partial<T.Mesh>).geometry?.dispose());
type Block = {
  key: string;
  x: number;
  z: number;
  plain?: T.Group;
  full?: T.Group;
  /** Whether it has been asked for, plainly and in full. */
  laid?: boolean;
  asked?: boolean;
};

/**
 * Every building as plain walls under its true roof. Parapets, windows, galleries and what stands
 * on the roofs follow around the view, once `approach` asks for them. A mason cuts them all.
 */
export function buildings(
  mason: Mason,
  snow: { value: number },
  tiles: T.DataArrayTexture | undefined,
  phone: boolean,
  motion: { moving: boolean },
  changed: () => void,
  /** Readies the programs of a part before it is shown. */
  poised: (part: T.Object3D) => Promise<void>,
  /** Hears which buildings hide what stands behind them. */
  skyline: Skyline,
  signal: AbortSignal,
  /** The part of the city that these belong to. */
  of = "",
) {
  const noise = grain();
  const materials = {
    walls: plainWalls(tiles, noise),
    roofs: roofMaterial(noise, snow),
    panels: openingMaterial(tiles, noise, snow),
  };
  const group = new T.Group();
  const blocks = new Map<string, Block>();
  let read = true,
    beyond = false;
  let municipal: T.Group | undefined;
  function show() {
    if (municipal) municipal.visible = !read;
    for (const { plain, full } of blocks.values()) {
      if (plain) plain.visible = read && !full;
      if (!full) continue;
      full.visible = read;
      const far = full.getObjectByName("far");
      if (far) far.visible = beyond;
    }
  }

  const dressing = outfit(snow);
  let spot: [x: number, z: number, reach: number] | undefined;
  const away = ({ x, z }: Block) => {
    const gap = (from: number, at: number) =>
      Math.max(0, from * block - at, at - (from + 1) * block);
    return Math.hypot(gap(x, spot![0]), gap(z, spot![1]));
  };
  const lacking = () =>
    [...blocks.values()]
      .filter((p) => !p.full && !p.asked && away(p) < spot![2])
      .sort((a, b) => away(a) - away(b));
  // Metres around the spot within which every building stands at least plainly.
  let wide = 0,
    laying = 0;
  // Those about to come in full are not made plainly first, unless the whole map waits for them.
  const bare = () =>
    [...blocks.values()]
      .filter(
        (p) =>
          !p.plain && !p.full && !p.laid && away(p) < wide && !(p.asked && wide < Infinity),
      )
      .sort((a, b) => away(a) - away(b));
  let awaited: (() => void)[] = [];
  // Metres around the street that has to stand in full before anything further away is made.
  const close = 60;
  const pressing = () =>
    wide < Infinity && [...blocks.values()].some((p) => !p.full && away(p) < close);
  /** Has the missing buildings made plainly, a few blocks at a time. */
  function lay() {
    while (spot && laying < 3) {
      const [next] = bare();
      if (!next || (away(next) > 300 && pressing())) break;
      next.laid = true;
      laying++;
      mason
        .plain(next.key)
        .then((load) => {
          if (signal.aborted) return;
          next.plain = unpack(load, materials);
          group.add(next.plain);
        })
        .catch((error) => {
          next.laid = false;
          throw error;
        })
        .finally(() => {
          laying--;
        })
        .then(() => {
          if (signal.aborted) return;
          lay();
          if (laying && laying + bare().length > 2) return;
          show();
          changed();
          if (!laying && !pressing()) for (const done of awaited.splice(0)) done();
        })
        .catch(failed);
    }
    if (!laying && blocks.size && !pressing())
      for (const done of awaited.splice(0)) done();
  }
  let made: { place: Block; full: T.Group; chunks: Chunk[]; cover: Cover }[] = [],
    busy = 0;
  // Several blocks appear together, so the picture settles only a few times.
  function place() {
    for (const { place, full, chunks, cover } of made) {
      place.asked = false;
      place.full = full;
      group.add(place.full);
      dressing.keep(place.key, chunks);
      skyline.keep(place.x, place.z, cover, of);
    }
    made = [];
    for (const place of blocks.values())
      if (place.full && away(place) > spot![2] * 1.5 + block) {
        discard(place.full);
        group.remove(place.full);
        place.full = undefined;
        dressing.keep(place.key, []);
        skyline.keep(place.x, place.z, undefined, of);
      }
    show();
    changed();
    ask();
    lay();
  }
  // Asks for two blocks at a time, so that a new view never waits long for its turn.
  function ask() {
    while (busy < 2) {
      const [next] = lacking();
      if (!next || (busy && away(next) > close && pressing())) break;
      next.asked = true;
      busy++;
      mason
        .full(next.key)
        .then(async ({ load, chunks, cover }) => {
          const full = unpack(load, materials);
          await poised(full);
          if (signal.aborted) return;
          busy--;
          made.push({ place: next, full, chunks, cover });
          const near = away(next) === 0;
          // The last block missing from the street itself is not kept back for others.
          const complete =
            pressing() &&
            [...blocks.values()].every(
              (p) => p.full || away(p) >= close || made.some(({ place }) => place === p),
            );
          if (made.length >= (near ? 4 : 8) || complete || !(busy || lacking().length))
            settled();
          ask();
        })
        .catch(failed);
    }
  }
  // A moving view keeps its rhythm: the blocks wait for a frame.
  const settled = () =>
    motion.moving
      ? requestAnimationFrame(() => !signal.aborted && place())
      : place();
  const failed = (error: unknown) => {
    if (!signal.aborted) console.error("Buildings unavailable", error);
  };
  mason.opened
    .then(({ places }) => {
      for (const key of places) {
        const [x, z] = key.split(" ").map(Number);
        blocks.set(key, { key, x, z });
      }
      if (!spot) return;
      ask();
      lay();
    })
    .catch(failed);
  return Object.assign(group, {
    outfit: dressing,
    /** Once every building around the last spot stands. */
    first: () =>
      new Promise<void>((done) => {
        awaited.push(done);
        lay();
      }),
    /** Whether the view still lacks buildings in full detail within `near` metres. */
    waiting: (near: number) =>
      !blocks.size ||
      (Boolean(spot) &&
        [...blocks.values()].some((p) => !p.full && away(p) < near)),
    /** Asks for full detail around a place, seen from `range` metres. */
    approach(x: number, z: number, range: number) {
      // From the street nobody sees further than this, and from above everything.
      const across = range < 165 ? 1300 : Infinity;
      const reach = T.MathUtils.clamp(range * 2 + 220, 420, phone ? 950 : 1300);
      if (
        spot &&
        Math.hypot(x - spot[0], z - spot[1]) < 40 &&
        Math.abs(reach - spot[2]) < 60 &&
        across === wide
      )
        return;
      spot = [x, z, reach];
      wide = across;
      ask();
      lay();
    },
    /** What the photographs showed or only the city's records, and fronts as seen from afar. */
    show(photographed: boolean, afar: boolean) {
      if (read === photographed && beyond === afar) return;
      read = photographed;
      beyond = afar;
      if (!read && !municipal) {
        municipal = new T.Group();
        group.add(municipal);
        mason
          .municipal()
          .then((load) => {
            municipal!.add(unpack(load, materials));
            changed();
          })
          .catch(failed);
      }
      show();
    },
    dispose() {
      for (const place of blocks.values())
        for (const g of [place.plain, place.full]) if (g) discard(g);
      noise.dispose();
    },
  });
}
