import * as T from "three";
import type { Chores } from "./chores";
import type { District } from "./geo";
import { landmarks, type Models } from "./landmarks/index";
import type { Daylight } from "./light";
import type { SkyUniforms } from "./sky";
import { parkScene, type Park } from "./park";
import type { pavement } from "./pavement";
import { openWater } from "./shoreline";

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
  const arena = (await models.arena?.())?.(data.heights, paths.snow, phone);
  await pause();
  const water = fields && openWater(data, fields, paths, sky, light, phone);
  return {
    monuments,
    park,
    arena,
    water,
    parts: [monuments, park, arena, water].filter((part) => part !== undefined),
    setWinter(on: boolean) {
      park?.setWinter(on);
      arena?.setWinter(on);
      water?.setWinter(on);
    },
    solid: (x: number, z: number) => Boolean(park?.solid(x, z)) || Boolean(arena?.solid(x, z)),
  };
}
export type Outskirts = Awaited<ReturnType<typeof outskirts>>;
