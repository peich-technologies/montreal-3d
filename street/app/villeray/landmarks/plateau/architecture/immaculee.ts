import type { Site } from "../../index.ts";
import { around, facing, rect, type Finish } from "../../kit.ts";
import { cross, louvres, masonry, saddle } from "../../parts.ts";
import { centres, entry, grey, iron, lights, sashes, stone, trim, wing, zinc } from "./elevations.ts";

const granite: Finish = ["rockface", "#8a847d"];
const lancets = { ...sashes, frame: stone, glass: ["leaded", "#34404a"] as Finish };
const pair = { leaves: 2, rows: 5, head: "round" } as const;
const spire = { flat: true, phase: 22.5, soft: false };

export const immaculee: Site = {
  name: "Église de l’Immaculée-Conception",
  origin: [561.65, -97.7], degrees: 33.9, roofs: [132], radius: 48,
  build(kit) {
    const facade = facing(0, 36.25);
    const sides = [-1, 1];
    for (const sign of sides) {
      const wall = facing(12.8 * sign, 17.6, sign * 90);
      const bays = centres(7, 5.2);
      const windows = lights(bays, [7.1], 2.3, 9.7, pair);
      masonry(kit, wall, rect(-18.65, -4, 18.65, 19.1), granite, [
        ...windows, ...lights(bays, [2], 1.17, 2.9, pair),
      ], lancets);
      trim(kit, wall, windows);
      for (const x of centres(8, 5.2)) {
        kit.block(wall, x, 0.85, -3, 18.18, -0.1, 0.58, granite);
        if (!kit.far) for (const y of [5.2, 13.81, 18.08]) kit.block(wall, x, 1, y, y + 0.18, 0, 0.71, stone);
      }
      const end = facing(20 * sign, -7.5, sign * 90);
      const transept = [...lights([-1.19, 1.19], [6.25], 1.89, 8.48, pair),
        ...lights([-1.39, 0, 1.39], [16.48], 1.03, 3.24, { head: "round", rows: 2 })];
      masonry(kit, end, [[-6.45, -4], [6.45, -4], [6.45, 18], [0, 25.59], [-6.45, 18]], granite, transept, lancets);
      trim(kit, end, transept);
      for (const side of sides) {
        const wall = facing(16.4 * sign, -7.5 + side * 6.45, side > 0 ? 0 : 180);
        kit.panel(wall, rect(-3.6, -4, 3.6, 18), granite);
        kit.block(end, 5.99 * side, 0.91, -3, 18.05, -0.15, 0.38, grey);
      }
      saddle(kit, end, 6.45, 18, 25.6, -15.25, 0.33, zinc, { seams: 0.82 });
      cross(kit, end.move(0, 25.4), 1.72, iron);
      const corner = sign * 12.14;
      kit.lathe([corner, 0, 35.77], [[0.8, -4], [0.8, 20], [1, 20.21], [0.73, 20.4], [0.73, 23.5]], 8, grey, spire);
      kit.lathe([corner, 0, 35.77], [[0.88, 23.4], [0.04, 27.68]], 8, zinc, spire);
    }
    const fronts = [...lights([-8.7, 8.7], [7.47], 2.7, 8.36, pair),
      ...lights([-10.28, -8.7, -7.12, 7.12, 8.7, 10.28], [2.03], 1.15, 3.34, pair)];
    masonry(kit, facade, [[-12.8, -4], [12.8, -4], [12.8, 19.1], [0, 30], [-12.8, 19.1]], granite, fronts, lancets);
    trim(kit, facade, fronts);
    saddle(kit, facing(0, 0), 12.8, 19.1, 30, -18.45, 36.56, zinc, { seams: 0.9 });
    kit.panel(facing(0, -18.4, 180), [[-12.8, 9], [12.8, 9], [12.8, 19.1], [0, 30], [-12.8, 19.1]], granite);
    for (const sign of sides) kit.panel(facing(sign * 12.8, -16.175, sign * 90), rect(-2.225, 9, 2.225, 19.1), granite);
    kit.lathe([0, 0, -18.32], [[8.7, 9], [8.7, 18.9]], 16, granite, { ...spire, from: 90, to: 270, phase: 0 });
    kit.lathe([0, 0, -18.32], [[9, 18.8], [0, 27.4]], 16, zinc, { ...spire, from: 90, to: 270, phase: 0 });
    wing(kit, [[-20.54, -13.95], [20.45, -13.95], [20.45, -40.2], [10.91, -40.2], [10.91, -34.9],
      [6.48, -34.9], [6.48, -40.45], [-0.25, -40.45], [-0.25, -31.9], [-20.54, -31.9]],
    9.92, grey, (wall, w, i) => {
      if (!i || w < 5) return [];
      const xs = centres(Math.floor(w / 3.9), 3.8);
      const panes = lights(xs, [5.47], 1.47, 2.85, { rows: 2, leaves: 2 });
      if (i === 9) panes.push(entry(kit, wall, xs.at(-1)!, 1.93, 3.39, 0.69, 3.25, "round"));
      panes.push(...lights(i === 9 ? xs.slice(0, -1) : xs, [1.2], 1.47, 2.67, { rows: 2, leaves: 2 }));
      return panes;
    });
    wing(kit, [[-20.52, -31.92], [-10.1, -31.92], [-10.1, -39.62], [-20.52, -39.62]], 4.78, grey,
      (_, w, i) => i ? lights(centres(3, 2.26), [1.36], 1.25, 2.1, { rows: 2 }) : []);

    // The belfry has two open arches on every face above the narrower, blind stages.
    for (const { wall, turn } of around(0, 35.73, 9.48, 9.48)) {
      const bells = lights([-1.32, 1.32], [34.36], 1.94, 6.07, { head: "round", glass: ["dark", "#191816"] });
      const windows = [...bells];
      if (!turn) {
        const porch = entry(kit, wall, 0, 3.32, 5.32, 1.52, 6.2, "round");
        windows.push(porch, ...lights(centres(5, 1.21), [9.2], 0.85, 3.19, pair),
          ...lights([-1.34, 1.34], [15.48], 2.08, 7.34, pair), ...lights([-2, 0, 2], [25.36], 1.3, 3.22, pair));
        trim(kit, wall, [porch], 0.81);
      }
      masonry(kit, wall, rect(-4.74, -4, 4.74, 42.38), granite, windows, lancets);
      trim(kit, wall, windows, 0.29);
      for (const x of [-4.1, 4.1]) kit.block(wall, x, 1.3, -4, 42.2, -0.08, 0.29, grey);
      for (const y of [7.28, 13.51, 23.57, 31.46, 33.04, 41.81]) {
        if (kit.far && y < 31) continue;
        kit.block(wall, 0, 10.56, y, y + (y > 31 ? 0.57 : 0.29), 0, 0.56, stone);
      }
      if (!kit.far) for (const x of [-1.32, 1.32]) louvres(kit, wall, x, 34.36, 1.94, 6.07, "round", 0.055, iron);
      kit.slab(wall, [[-3.9, 42.35], [3.9, 42.35], [0, 46.61]], -0.55, 0.18, stone);
      kit.panel(wall, [[-3.03, 42.66], [3.03, 42.66], [0, 45.94]], grey, 0.19);
    }
    for (const x of [-4.08, 4.08]) for (const z of [31.65, 39.81]) {
      kit.lathe([x, 42.2, z], [[1.06, 0], [0.89, 1.75], [1, 1.98], [0, 5.66]], 8, zinc, spire);
    }
    kit.lathe([0, 42.27, 35.73], [[5.25, 0], [4.32, 2.09], [0.32, 15.19], [0, 15.33]], 8, zinc, spire);
    cross(kit, facing(0, 35.73, 0, 57.28), 2.8, iron, { ring: 0.52 });
  },
};
