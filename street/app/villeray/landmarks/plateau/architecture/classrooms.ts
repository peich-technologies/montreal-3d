import type { Site } from "../../index.ts";
import { facing, rect, type Finish } from "../../kit.ts";
import { box, plot } from "../../parts.ts";
import { centres, entry, glass, grey, iron, lights, stone, trim, wing, zinc } from "./elevations.ts";

const brown: Finish = ["brick", "#815441"];
const dark: Finish = ["brick", "#6f4439"];
const cream: Finish = ["ashlar", "#d5cec0"];
const white: Finish = ["paint", "#ebebdf"];
const double = { leaves: 2, rows: 2 };

export const byng: Site = {
  name: "École Baron Byng", origin: [476.11, 94.23], degrees: 32.9, roofs: [127], radius: 47,
  build(kit) {
    const buff: Finish = ["yellowbrick", "#9e7952"];
    for (const s of [-1, 1]) {
      wing(kit, plot(-27.97, s * 24.85 - 10.81, 23.21, s * 24.85 + 10.81), 15.3, buff, (wall, w, i) => {
        if (i !== (s === 1 ? 0 : 2))
          return i === 1 || i === 3 ? lights(centres(6, 3.11), [1.17, 5.33, 9.65], 1.55, 2.84, double) : lights(centres(10, 4.54), [7.85, 11.57], 2.05, 2.54, double);
        const xs = centres(4, 13.29).flatMap(x => centres(4, 2.11, x));
        for (const x of [-13.29, 0, 13.29]) {
          const h = x ? 15.93 : 16.79;
          kit.block(wall, x, x ? 3.85 : 5.31, 14.12, h, -.52, .18, buff);
          kit.block(wall, x, x ? 4 : 5.51, h, h + .19, -.63, .27, stone);
          for (const dx of [-1.77, 1.77]) kit.block(wall, x + dx, .54, -3, 14.35, 0, .15, stone);
        }
        const centre = lights([-13.29, 0, 13.29], [5.1, 9.62], 2.72, 3.28, { rows: 2, leaves: 3 });
        const door = entry(kit, wall, 0, 2.44, 3.26, .36, 4.61, "segment");
        trim(kit, wall, [...centre, door], .31);
        kit.block(wall, 0, 51.2, 4.31, 4.57, 0, .21, stone);
        return [door, ...centre, ...lights(xs, [1.01, 5.19, 9.68], 1.32, 3.11, { rows: 2 })];
      });
      box(kit, [18.18, 14.96, 20.37 * s], [8.68, 3.67, 4.38], buff, { top: zinc });
    }
    wing(kit, plot(8.98, -14.04, 22.43, 14.04), 15.23, buff,
      (_, w, i) => i % 2 ? lights(centres(8, 3.3), [1, 5.26, 9.57], 2.37, 3.05, double) : []);
    box(kit, [-.49, -4, 0], [18.97, 10.95, 28.14], buff, { top: zinc });
    box(kit, [23.24, -3, -6.2], [2.26, 19.37, 2.4], brown);
  },
};

export const bullion: Site = {
  name: "High School of Montreal, centre d’éducation des adultes", origin: [1280.62, 235.35], degrees: 33.4, roofs: [184], radius: 53,
  build(kit) {
    const biscuit: Finish = ["yellowbrick", "#ae8561"];
    wing(kit, [[-48.8, 13.11], [13, 13.11], [13, 10.84], [18.81, 10.84], [18.81, -12.64], [-48.8, -12.64]],
      12.4, biscuit, (wall, width, i) => {
        if (i === 0 || i === 4) {
          const xs = centres(10, 5.88, i === 0 ? -1.6 : -1.32);
          const groups = lights(xs, [4.95, 8.87], 4.93, 2.42, { leaves: 5, rows: 2 });
          if (i === 0) {
            kit.block(wall, 9.22, 10, 3.45, 3.79, 0, 3.74, cream);
            for (const x of [5.41, 13.02]) kit.block(wall, x, .35, -3, 3.46, 3, 3.41, grey);
            groups.push(entry(kit, wall, 9.22, 3.94, 2.89, .25, 7.04, "flat", zinc));
          }
          return [...groups, ...lights(xs.filter(x => i || Math.abs(x - 9.22) > 5), [1.06], 4.93, 2.26, { leaves: 5 })];
        }
        if (i === 5) return lights([0], [1.1, 5.06, 8.87], 7.1, 2.54, { leaves: 5, rows: 2 });
        return [];
      }, { dress: { frame: white, glass, sill: stone } });
    box(kit, [-8.14, 12.03, 10.04], [6.48, 2.12, 6.74], biscuit);
    box(kit, [18.21, -3, -.14], [1.73, 9.18, 23.4], cream);
    wing(kit, plot(18.86, -12.72, 38.91, 12.51), 6.94, brown,
      (_, w, i) => i % 2 ? [] : lights([0], [3.67], 12.42, 1.41, { leaves: 8 }));
    box(kit, [43.91, -3, -3.03], [10.11, 7.56, 19.83], brown, { top: zinc });
  },
};

export const gravelSchool: Site = {
  name: "École secondaire Robert-Gravel", origin: [-332.46, -697.7], degrees: 123.8, roofs: [235], radius: 46,
  build(kit) {
    const steel: Finish = ["metal", "#69727c"];
    box(kit, [-32, -3, 1.6], [17.42, 10.98, 24.29], brown, { top: white });
    box(kit, [-15.44, -3, .49], [15.71, 10.88, 22.87], brown, { top: white });
    wing(kit, plot(-8.39, -13.7, 40.6, 10.76), 11.1, steel, (wall, w, i) => {
      if (i !== 0) return lights(centres(i === 2 ? 8 : 4, 5.68), [4.13, 7.7], 4.41, 2.66, double);
      return [entry(kit, wall, -2, 3.97, 2.96, .15, 5.48, "flat", iron),
        ...lights([5, 11, 17.05], [.64], 5.2, 2.27, { leaves: 4 })];
    });
    const front = facing(16.1, 13.43);
    kit.block(front, 0, 48.93, 3.22, 11.04, -2.84, 0, ["metal", "#bdc4cd"]);
    for (const x of centres(5, 9.77)) {
      kit.block(front, x, .56, -2, 3.23, -1.45, -.92, cream);
      kit.block(front, x, 6.1, 3.13, 10.97, -.05, .43, steel);
      for (const a of [-1.44, 1.44]) for (const y of [4.37, 8.04]) {
        kit.panel(front, rect(x + a - 1.16, y, x + a + 1.16, y + 2.41), glass, .46);
        if (!kit.far) {
          kit.block(front, x + a, .11, y, y + 2.41, .46, .51, white);
          kit.block(front, x + a, 2.35, y + 1.52, y + 1.62, .46, .51, white);
        }
      }
    }
    box(kit, [12, 10.87, -2.15], [6.09, 2.12, 1.84], steel);
  },
};

export const bancroft: Site = {
  name: "École Bancroft", origin: [84.62, -138.97], degrees: 33.2, roofs: [238], radius: 42,
  build(kit) {
    wing(kit, plot(-37.04, -2.29, 37.04, 14.25), 20.06, dark, (wall, w, i) => {
      if (i !== 0) return i === 2 ? lights(centres(18, 4), [11.31, 15.72], 2.16, 3.24, double)
        : lights(centres(5, 2.96), [1.4, 5.8, 10.21, 14.89], 1.89, 3.09, double);
      const sides = [-1, 1].flatMap(s => centres(4, 4.39, 15.3 * s));
      const windows = lights(sides.flatMap(x => [x - .96, x + .96]), [6.05, 10.58, 15.07], 1.51, 2.86, { rows: 3 });
      const low = lights([...sides, -31.34, 31.34], [1.3], 2.84, 2.72, { leaves: 3, rows: 2 });
      for (const x of [-31.9, 31.9]) {
        kit.block(wall, x, 7.19, 4.91, 19.19, -.05, .16, brown);
        for (const y of [8.03, 15.14]) kit.block(wall, x, 4.03, y, y + .31, .1, .29, dark);
      }
      const entryway = entry(kit, wall, 0, 2.61, 3.57, .93, 7.48, "flat", iron);
      for (const x of [-25.84, 25.84]) {
        kit.block(wall, x, 3.95, 19.95, 20.96, -.72, .49, dark);
        for (const c of [-1.7, 1.7]) kit.block(wall, x + c, .63, -2, 20.7, -.12, .4, brown);
        windows.push(...lights([x], [5.65, 10.16, 14.73], 2.09, 3.2, double));
      }
      windows.push(...lights([-3.61, 0, 3.61], [15.88], 2.65, 3.15, { ...double, head: "segment" }),
        ...lights([-3.78, 0, 3.78], [6.09, 10.63], 1.76, 2.85, double));
      trim(kit, wall, [...low, entryway], .19);
      for (const x of [-4.69, -2.51, 2.51, 4.69]) kit.block(wall, x, .71, -2, 4.98, 0, .63, stone);
      for (const h of [4.92, 19.29]) kit.block(wall, 0, 74.16, h, h + .19, 0, .19, stone);
      kit.block(wall, 0, 11.53, 20, 21.77, -1.42, .19, dark);
      kit.block(wall, 0, 11.83, 21.77, 22.01, -1.52, .26, stone);
      return [entryway, ...windows, ...low];
    }, { dress: { frame: cream, glass, sill: stone } });
    for (const x of [-30, 0, 30]) wing(kit, plot(x - (x ? 7 : 10.5), -14.47, x + (x ? 7 : 10.5), -2.29),
      19.97, dark, (_, w, i) => i ? lights(centres(3, 3.74), [1.38, 6, 10.54, 15.24], 2.28, 2.87, double) : []);
    for (const x of [-16.75, 16.75]) box(kit, [x, -2, -7.32], [12.52, 12.19, 10.09], dark, { top: zinc });
  },
};

export const closse: Site = {
  name: "École Lambert-Closse", origin: [-1129.73, -849.84], degrees: 33.2, roofs: [243], radius: 35,
  build(kit) {
    wing(kit, plot(-19.81, -26.42, 19.81, 5.33), 12.31, brown, (wall, w, i) => {
      const xs = centres(i % 2 ? 3 : 4, 7.83).flatMap(x => [x - 1.26, x + 1.26]);
      const panes = lights(xs, [4.32, 8.11], 1.12, 3.29, { rows: 2 });
      if (i === 2) panes.push(entry(kit, wall, 7.85, 2.64, 2.95, .21, 4.18));
      for (const x of xs) if (!kit.far) kit.block(wall, x - .77, .27, 3.82, 11.87, 0, .33, grey);
      for (const y of [3.42, 11.61]) kit.block(wall, 0, w, y, y + .66, 0, .16, stone);
      return [...panes, ...lights(centres(5, 6.16).filter(x => i !== 2 || Math.abs(x - 7.85) > 4), [.91], 3.8, 2.05, { leaves: 3 })];
    });
    box(kit, [0, -2, 7.13], [35.06, 6.64, 3.64], zinc);
    wing(kit, plot(-19.4, 8.91, 19.4, 26.56), 6.65, brown, (_, w, i) =>
      i % 2 ? lights([0], [4.25], 11.1, 1.39, { leaves: 7 }) : []);
  },
};
