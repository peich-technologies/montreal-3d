import type { Site } from "../../index.ts";
import { around, facing, rect, type Finish } from "../../kit.ts";
import { box, letters, plot } from "../../parts.ts";
import { centres, entry, gravel, iron, lights, stone, wing, zinc } from "./elevations.ts";

const concrete: Finish = ["ashlar", "#bfb9ad"];
const clinker: Finish = ["brick", "#86503b"];
const reflective: Finish = ["glass", "#466784"];

export const henriJulien: Site = {
  name: "Édifice Henri-Julien, Conservatoire et ENAP", origin: [242.86, -566.2], degrees: -146.8, roofs: [12], radius: 73,
  build(kit) {
    const charcoal: Finish = ["metal", "#545657"];
    wing(kit, plot(-63.38, -32.4, 63.38, 32.4), 4.62, charcoal, (wall, w, i) => {
      if (i === 1) {
        letters(kit, wall, "MUSIQUE", -17, .14, 3.68, .09, concrete);
        const door = entry(kit, wall, 0, 4.9, 3.62, .16, 7, "flat", zinc);
        return [door, ...lights([5, -5], [.2], 4.74, 3.63, { leaves: 3 })];
      }
      if (!i) {
        letters(kit, wall, "ENAP", -46, .41, 3.72, .13, concrete);
        return [entry(kit, wall, 19.81, 4.21, 3.63, .17, 6.12, "flat", zinc),
          ...lights([5.24, 12.43, 27.18, 34.71], [.4], 6.72, 3.53, { leaves: 5 })];
      }
      return lights(centres(Math.floor(w / 8), 7.84), [1.12], 5.82, 2.66, { leaves: 4 });
    }, { coping: zinc });
    wing(kit, plot(-63.21, -32.17, -36.71, 32.22), 12.69, ["metal", "#aab4ba"],
      (_, w, i) => i % 2 ? lights(centres(8, 7.78), [6.22], 3.31, 3.36, { glass: reflective }) : [], { base: 4.3, coping: zinc });
    box(kit, [-18.67, 4.17, 0], [36.33, 4.9, 9.31], iron);
    box(kit, [-15.09, 8.97, 0], [27.84, 1.57, 8.98], reflective);
    for (const z of [-18.35, 18.35]) box(kit, [-18.6, 4.28, z], [24.28, .48, 16.06], ["leaves", "#697248"]);
    box(kit, [20.08, 4.18, 0], [32.1, 4.58, 57.76], charcoal);
    box(kit, [20.08, 8.21, 0], [41.62, 17.98, 63.69], reflective, { top: gravel, under: true });
    for (const { wall, half } of around(20.08, 0, 41.62, 63.69)) {
      for (const x of centres(half < 25 ? 5 : 8, 7.95))
        kit.block(wall, x, .78, 4.52, 8.35, -1.98, -1.18, concrete);
      if (!kit.far) {
        for (const x of centres(Math.floor(half * 1.15), 1.72))
          kit.block(wall, x, .07, 8.21, 26.22, 0, .071, zinc, 0);
        for (const y of centres(11, 1.78, 17.2)) kit.block(wall, 0, 2 * half, y, y + .085, 0, .077, zinc, 0);
      }
    }
    box(kit, [20, 26.13, 0], [17.76, 2.47, 42.41], zinc);
    for (const z of [-15, -9]) for (const x of [15, 21, 27])
      box(kit, [x, 28.5, z], [4.49, 3.31, 4.49], concrete, { top: iron });
  },
};

export const patineuses: Site = {
  name: "Aréna des Patineuses", origin: [-773.33, -1005.65], degrees: -146.9, roofs: [148], radius: 42,
  build(kit) {
    wing(kit, plot(-33.14, -19.78, 33.14, 22.81), 8.16, ["brick", "#987562"], (wall, w, i) => {
      const n = i % 2 ? 7 : 11;
      for (const x of centres(n + 1, (w - .41) / n))
        kit.block(wall, x, .4, -2, 7.15, -.04, .18, concrete);
      kit.block(wall, 0, w, 5.87, 8.12, 0, .23, concrete);
      const xs = centres(n, (w - .41) / n);
      const panes = lights(xs, [4.91], 5.49, .88, { leaves: 5 });
      if (i === 2) panes.push(entry(kit, wall, xs[n - 2], 1.94, 3.93, .16, 3.52, "flat", iron));
      return panes;
    }, { coping: zinc, roof: zinc });
    box(kit, [0, -3, -21.36], [7.86, 8.72, 3.28], concrete);
    for (const x of [-26, -21]) for (const z of [-14, -10, -6])
      box(kit, [x, 7.79, z], [3.9, 2.14, 3.08], zinc, { top: iron });
    const wall = facing(0, -22.95, 180);
    kit.slab(wall, [[-22, -2], [1, 2.8], [1, 3.42], [-22, .23]], -.1, 2, stone);
  },
};

export const enfant: Site = {
  name: "École Saint-Enfant-Jésus", origin: [29.96, -445.61], degrees: -57.7, roofs: [266], radius: 38,
  build(kit) {
    wing(kit, plot(-19.75, -25.53, 20.61, 6.23), 11.14, ["brick", "#9a735b"], (wall, w, i) => {
      const xs = centres(i % 2 ? 5 : 6, i % 2 ? 6.21 : 6.56);
      for (const x of xs) {
        for (const a of [-.89, .89]) kit.block(wall, x + a, .38, 3.44, 11.73, -.1, .33, stone);
      }
      kit.block(wall, 0, w, 3.17, 3.66, 0, .21, greyBand);
      kit.block(wall, 0, w, 10.57, 11.27, 0, .17, concrete);
      const panes = lights(xs, [4, 7.47], 1.23, 2.86, { rows: 2 });
      if (i === 1) panes.push(entry(kit, wall, -11, 2.5, 2.7, .16, 3.44));
      return panes;
    });
    box(kit, [-12.76, -3, 10.29], [25.31, 7.47, 8.39], greyBand, { top: zinc });
    wing(kit, plot(-.55, 6.23, 25.31, 25.47), 5.31, clinker,
      (wall, w, i) => i ? [] : [entry(kit, wall, -8.73, 2.38, 2.78, .18, 3), ...lights([1.13, 8.46], [2.35], 4.37, 1.73, { leaves: 3 })]);
  },
};

const greyBand: Finish = ["ashlar", "#88857e"];
