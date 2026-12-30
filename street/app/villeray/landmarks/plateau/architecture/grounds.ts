import type { Site } from "../../index.ts";
import { facing, rect, type Finish } from "../../kit.ts";
import { balcony, box, plot, saddle } from "../../parts.ts";
import { centres, entry, glass, gravel, iron, lights, stone, wing, zinc } from "./elevations.ts";

const russet: Finish = ["brick", "#965343"];
const concrete: Finish = ["limestone", "#b2aa98"];
const pale: Finish = ["paint", "#e1dbc9"];

export const jeanneMance: Site = {
  name: "École secondaire Jeanne-Mance", origin: [543.71, -208.53], degrees: -146.6, roofs: [26], radius: 78,
  build(kit) {
    // Two adjoining classroom wings have their own survey roofs, 416 and 75.
    const brick: Finish = ["brick", "#9b7866"];
    for (const s of [-1, 1]) {
      const x = s * 33.94, z = s > 0 ? -41.1 : -42.02;
      wing(kit, plot(x - 12.91, z - 15.59, x + 12.91, z + 15.59), 6.87, brick, (wall, w, i) => {
        if (i === 2) return [entry(kit, wall, 0, 3.74, 5.63, .16, 4.21, "flat", zinc),
          ...lights([-9.38, -5.63, 5.63, 9.38], [.55, 3.93], 2.72, 1.99, { leaves: 3 })];
        if (i === (s > 0 ? 3 : 1)) return [];
        return lights(centres(i ? 8 : 6, 3.52), [.55, 3.93], 2.71, 1.97, { leaves: 3 });
      });
      box(kit, [s * 47.56, -3, z], [1.7, 9.78, 1.34], brick);
      box(kit, [s * 17.32, -3, -34.44], [7.64, 7.33, 5.58], concrete, { top: gravel });
      box(kit, [s * 12.31, -3, -22.05], [2.85, 7.61, 30.2], concrete, { top: gravel });
    }
    wing(kit, plot(-21.17, -55.56, 21.18, -36.85), 4.84, concrete, (wall, w, i) =>
      i === 2 ? lights(centres(9, 4.48), [2.48], 3.64, 1.34, { leaves: 4 }) : []);
    wing(kit, [[-11.41, 3.61], [4.1, 3.61], [4.1, -6.72], [10.75, -6.72], [10.75, -36.94], [-11, -36.94]],
      13.06, concrete, (wall, w, i) => i === 3 || i === 5 ?
        lights(centres(5, 5.08), [6.12, 9.95], 2.71, 1.81, { leaves: 3 }) : []);
    wing(kit, plot(-22.13, 3.49, 12.27, 21.56), 18.49, concrete, (wall, w, i) => {
      if (i % 2) return [];
      for (const x of centres(7, 5.1)) kit.block(wall, x, .51, 12.99, 18.48, -.04, .34, concrete);
      return lights(centres(6, 5.1), [14.57], 3.79, 2.03, { leaves: 4 });
    });
    for (const x of [-17.4, -6.42, 4.62]) {
      box(kit, [x, 18.14, 13.02], [3.38, 2.96, 6.5], zinc);
      box(kit, [x, 18.15, 6.24], [2.6, 1.85, 3.2], gravel);
    }
    wing(kit, plot(-13.93, 21.52, 3.94, 31.98), 12.96, concrete, (wall, w, i) =>
      i % 2 ? [entry(kit, wall, 0, 4.08, 3.03, .34, 6.26, "flat", iron),
        ...lights([0], [4.68, 8.56], 7.41, 2.63, { leaves: 6 })] : []);
    wing(kit, [[-20.58, 53.92], [-12, 53.92], [-12, 52.82], [-5.7, 52.82], [-5.7, 55.46], [4.98, 55.46],
      [4.98, 48.52], [3.75, 48.52], [3.75, 31.91], [-20.58, 31.91]], 12.48, concrete, (wall, w, i) => {
      if (i === 0) return [entry(kit, wall, -.65, 3.41, 3.09, .24, 4.34, "flat", iron)];
      if (i === 4) return lights([-3.97, -3.1], [1.26], .52, 1.65);
      return (i === 9 || i === 7) ? lights(centres(4, 3.85), [1.04, 5.09, 9.06], 2.66, 1.95, { leaves: 3 }) : [];
    });
    const front = facing(-9.95, 57.53);
    kit.block(front, 0, 4.22, -3, 11.63, -4.75, .02, concrete);
    kit.block(front, 0, 4.49, 11.42, 11.79, -4.77, .27, zinc);
    for (const x of [-1.32, -.55]) kit.panel(front, rect(x, .71, x + .44, 10.45), glass, .04);
  },
};

export const moreau: Site = {
  name: "Maison Henriette-Moreau et centre jeunesse", origin: [768.98, -189.15], degrees: -146.3, roofs: [128], radius: 52,
  build(kit) {
    // The villa has its own ridge east of the enclosed yard.
    const front = facing(32.82, 14.93);
    const threshold = entry(kit, front.move(0, 0, .64), 0, 1.69, 3.02, 1.96, 3.06);
    wing(kit, plot(25.81, 1.21, 39.83, 14.93), 10.26, russet, (wall, w, i) => {
      kit.block(wall, 0, w, -4, 1.82, -.02, .16, stone);
      if (i) return lights(centres(3, 3.97), [2.64, 6.73], 1.35, 2.34, { rows: 2 });
      return [threshold,
        ...lights([-4.69, 4.69], [2.67, 6.73], 1.57, 2.41, { rows: 2 }),
        ...lights([0], [6.29], 1.67, 2.91, { leaves: 2 })];
    }, { dress: { frame: pale, glass, depth: .24 } });
    saddle(kit, facing(32.82, 8.07, 90), 6.86, 10.23, 13.73, -7.26, 7.26, zinc, { edge: pale });
    for (const s of [-1, 1]) {
      const gable = facing(32.82 + s * 7.01, 8.07, s * 90);
      kit.panel(gable, [[-6.86, 10.19], [6.86, 10.19], [0, 13.7]], russet);
      for (const x of [-1.37, 1.37]) kit.panel(gable, rect(x - .45, 10.84, x + .45, 12.13), glass, .03);
      for (const x of [3.84, 5.45]) box(kit, [32.82 + s * x, 10.21, 13.19], [.81, 2.37, 1.09], russet);
    }
    kit.panel(front, [[-2.27, 10.14], [2.27, 10.14], [0, 12.56]], russet);
    saddle(kit, front, 2.28, 10.16, 12.62, -4.75, .44, zinc, { edge: pale });
    balcony(kit, front, 0, threshold.at[1], 13.5, 1.29, pale, pale, { gap: [-1.54, 1.54] });
    balcony(kit, front, 0, 6.04, 13.5, 1.38, zinc, pale);
    for (const x of [-6.49, -3.18, -1.68, 1.68, 3.18, 6.49]) kit.block(front, x, .24, -2, 6.08, 1.03, 1.28, pale);

    box(kit, [20.25, -3, 7.83], [11.38, 7.48, 6.46], concrete, { top: gravel });
    box(kit, [22.08, -3, 2.99], [7.48, 7.55, 3.57], concrete, { top: gravel });
    wing(kit, plot(-21.24, 5.9, 14.92, 28.78), 6.24, russet, (wall, w, i) => {
      if (!i) {
        kit.block(wall, 0, w, .19, 5.95, 0, .09, glass);
        for (const x of centres(17, 2.24)) kit.block(wall, x, .12, .05, 6.18, 0, .24, pale);
        for (const h of [2.22, 3.18, 4.56, 5.92]) kit.block(wall, 0, w, h, h + .11, 0, .19, pale);
        for (const [h, col] of [[2.33, "#a84736"], [4.67, "#ae8241"]] as const)
          kit.panel(wall, rect(-w / 2, h, w / 2, h + .83), ["paint", col], .16);
      }
      if (i === 1) return [entry(kit, wall, -1.59, 2.98, 3.03, .19, 4.31, "flat", pale),
        ...lights([5.21], [.87, 3.73], 6.34, 1.74, { leaves: 5 })];
      return i === 2 ? lights(centres(6, 4.39), [1.48, 4.56], 3.23, 1.38, { leaves: 3 }) : [];
    });
    for (const [z0, z1, top] of [[-15.18, 6.09, 10.81], [6.09, 22.82, 6.27]]) {
      wing(kit, plot(-35.56, z0, z1 > 7 ? -21.18 : -16.24, z1), top, russet, (wall, w, i) =>
        i === 3 ? lights(centres(5, 2.94), z1 > 7 ? [1.33, 4.37] : [1.74, 5.53, 8.53], 2.01, 1.55, { leaves: 2 }) : []);
    }
    kit.lathe([-23.5, 0, 21.98], [[4.5, -3], [4.5, 6.3], [0, 6.3]], 16, zinc);
    wing(kit, plot(-37.47, -25.34, 17.24, -15.09), 13.68, russet, (wall, w, i) => {
      const windows = i === 2 ? centres(10, 3.67, -8.32) : i % 2 ? centres(3, 2.92) : centres(6, 3.87, 5.53);
      for (const y of [3.12, 6.53, 9.85, 13.24]) kit.block(wall, 0, w, y, y + .22, -.11, .18, pale);
      return lights(windows, [.76, 4.02, 7.38, 10.73], i % 2 ? 1.27 : 2.61, 1.69, { leaves: 2 });
    }, { dress: { frame: pale, glass } });
    kit.lathe([-19.85, 0, -23.71], [[4.98, -3], [4.98, 17.5], [0, 17.5]], 20, russet);
    box(kit, [-19.66, 13.27, -19.18], [9.89, 4.44, 6.85], russet, { top: gravel });
    box(kit, [13.28, -3, -11.2], [7.79, 9.09, 7.96], concrete, { top: zinc });
  },
};
