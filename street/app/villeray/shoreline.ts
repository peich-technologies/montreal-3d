import * as T from "three";
import type { Daylight } from "./light";
import type { SkyUniforms } from "./sky";
import { inside, ringBounds, type District } from "./geo";
import { pondLevels } from "./ponds";
import type { Park } from "./park";
import type { pavement } from "./pavement";
import { pavementHeight } from "./slabs";
import { shore } from "./shore";
import { waters, type Basin } from "./water";

// How long the ripples keep moving after the last touch, and how often they are drawn.
const lull = 24_000,
  beat = [1000 / 30, 1000 / 20];

/** The pond of the area, if it has one, and its pools, with their banks. */
export function openWater(
  data: District,
  fields: Park,
  paths: ReturnType<typeof pavement>,
  sky: SkyUniforms,
  light: Daylight,
  phone: boolean,
) {
  const y = (x: number, z: number) => pavementHeight(data.heights, x, z);
  const ponds = pondLevels(data.jarry.pond, fields);
  const pools: Basin[] = (fields.outlines.pool ?? []).map((rings) => ({
    rings,
    level: Math.min(...rings[0].map(([x, z]) => y(x, z))) - 0.09,
  }));
  if (!ponds.length && !pools.length) return;
  const sun = { way: light.direction, light: light.color };
  const water = waters(ponds, pools, sky, sun, paths.snow, phone);
  const paving = ["concrete", "asphalt"].flatMap((kind) => fields.outlines[kind] ?? []);
  const banks = (ponds.length ? ponds : [undefined]).map((pond, i) =>
    shore(
      pond,
      i === 0 ? pools : [],
      {
        reeds: fields.shore?.reeds ?? [],
        stones: fields.shore?.stones ?? [],
        fountain: (fields.items.fountain ?? []).filter(([x, z]) => pond && inside([x, z], pond.rings)),
      },
      paving,
      y,
      paths.ground,
      paths.scans,
      water.uniforms.waterTime,
      phone,
    ),
  );
  const bounds = ponds.map(({ rings }) => ringBounds(rings));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const group = new T.Group();
  group.add(water, ...banks);
  let touched = 0,
    shown = 0;
  return Object.assign(group, {
    setWinter: (on: boolean) => banks.forEach((bank) => bank.setWinter(on)),
    setRange(range: number, x: number, z: number) {
      banks.forEach((bank, i) => {
        if (!bounds[i]) return;
        const [x0, z0, x1, z1] = bounds[i];
        const distance = Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));
        bank.setRange(Math.max(range, distance), x, z);
      });
    },
    frame: water.frame,
    reflect: water.reflect,
    drain: water.drain,
    /** Moves the ripples on when they are close. Says whether the picture keeps changing. */
    flow(camera: T.Camera, time: number, moved: boolean) {
      if (still || !water.ripplesShow(camera)) return false;
      if (moved) touched = time;
      if (time - touched > lull) return false;
      water.uniforms.waterTime.value += Math.min(0.1, (time - shown) / 1000);
      shown = time;
      return true;
    },
    beat: beat[phone ? 1 : 0],
  });
}
