import * as T from "three";
import type { Chores } from "./chores";
import type { District } from "./geo";
import { landmarks, type Models } from "./landmarks/index";
import type { Daylight } from "./light";
import type { SkyUniforms } from "./sky";
import { parkScene, type Park } from "./park";
import type { pavement } from "./pavement";
import { waterInView } from "./neighbours";

/** What stands and lies away from the homes: landmarks, parks, the stadium and open water. */
export async function outskirts(
  stage: {
    data: District;
    /** What is modelled by hand there. */
    models: Models;
    fields?: Park;
    render: T.WebGLRenderer;
    paths: ReturnType<typeof pavement>;
    sky: SkyUniforms;
    light: Daylight;
    phone: boolean;
    signal: AbortSignal;
    immediate: boolean;
    add(part: T.Object3D, solid: boolean): void;
    work: Pick<Chores, "give">;
  },
  carve: (site: number, level: number) => Promise<T.BufferGeometry>,
  changed: () => void,
  /** Lets the page draw between two of them. */
  pause: () => Promise<unknown>,
) {
  const { data, models, fields, render, paths, sky, light, phone, work } = stage;
  const monuments = landmarks(data, models.sites, render, phone, paths.snow, carve, changed);
  await pause();
  const park =
    fields &&
    parkScene(fields, data.heights, paths.ground, data.jarry.items, phone, paths.scans, work);
  await pause();
  async function buildArena(model: NonNullable<Models["arena"]>) {
    const build = await model.load();
    stage.signal.throwIfAborted();
    return build(data.heights, paths.snow, phone);
  }
  async function buildWater(grounds: Park) {
    const { openWater } = await import("./shoreline");
    stage.signal.throwIfAborted();
    return openWater(data, grounds, paths, sky, light, phone);
  }
  let arena = stage.immediate && models.arena ? await buildArena(models.arena) : undefined;
  await pause();
  const nearWater = fields && waterInView(data.jarry.pond, [...(fields.outlines.pond ?? []), ...(fields.outlines.pool ?? [])]);
  let water = stage.immediate && fields ? await buildWater(fields) : undefined;
  let askedArena = stage.immediate, askedWater = stage.immediate, winter = false;
  const unavailable = (e: unknown) => {
    if (!stage.signal.aborted) console.warn("Scenery unavailable", e);
  };
  return {
    monuments,
    park,
    get arena() {
      return arena;
    },
    get water() {
      return water;
    },
    approach(x: number, z: number, range: number) {
      if (!askedArena && models.arena?.needed(x, z, range)) {
        askedArena = true;
        buildArena(models.arena).then((made) => {
          if (stage.signal.aborted) return;
          arena = made;
          arena.setWinter(winter);
          stage.add(arena, true);
        }).catch(unavailable);
      }
      if (!askedWater && fields && nearWater?.(x, z, range)) {
        askedWater = true;
        buildWater(fields).then((made) => {
          if (!made || stage.signal.aborted) return;
          water = made;
          water.setWinter(winter);
          stage.add(water, false);
        }).catch(unavailable);
      }
    },
    parts: [monuments, park, arena, water].filter((part) => part !== undefined),
    setWinter(on: boolean) {
      winter = on;
      park?.setWinter(on);
      arena?.setWinter(on);
      water?.setWinter(on);
    },
    solid: (x: number, z: number) => Boolean(park?.solid(x, z)) || Boolean(arena?.solid(x, z)),
  };
}
export type Outskirts = Awaited<ReturnType<typeof outskirts>>;
