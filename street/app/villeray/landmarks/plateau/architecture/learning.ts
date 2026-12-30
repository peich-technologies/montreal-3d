import type { Site } from "../../index.ts";
import { circle, facing, rect, type Finish } from "../../kit.ts";
import { box, cross, plot, saddle } from "../../parts.ts";
import { buff, centres, entry, glass, iron, lights, stone, trim, wing, zinc } from "./elevations.ts";

const ochre: Finish = ["brick", "#a37353"];
const red: Finish = ["brick", "#8a4b39"];
const white: Finish = ["paint", "#d8d6d1"];
const pairs = { leaves: 2, rows: 2 };

export const meuble: Site = {
  name: "École nationale du meuble et de l’ébénisterie", origin: [-459.88, -1114.86], degrees: 32.7, roofs: [180], radius: 41,
  build(kit) {
    const beige: Finish = ["yellowbrick", "#d5b995"];
    wing(kit, [[-32.67, 20.7], [14, 20.7], [14.8, -21.5], [-1.27, -21.65], [-1.27, -15.8],
      [-8.49, -15.8], [-8.49, -9.74], [-17.52, -9.74]], 15.43, beige, (wall, w, i) => {
      if (i === 0) {
        const xs = centres(5, 8.43, -2.12).flatMap(x => [x - 1.57, x + 1.57]);
        const panes = lights(xs, [2.29, 5.4, 9.08, 12.57], 1.99, 1.92, pairs);
        for (const x of xs) kit.panel(wall, rect(x - 1, 4.21, x + 1, 5.4), iron, .04);
        kit.panel(wall, rect(-6.35, 7.95, 12.14, 8.56), red, .09);
        panes.push(entry(kit, wall, 21.96, 2.02, 3.19, .16, 2.65, "flat", iron));
        panes.push(...lights([21.96], [3.55], 2.13, 11.73, { leaves: 2, rows: 6 }));
        return panes;
      }
      if (i === 1 || w < 10) return [];
      return lights(centres(Math.floor(w / 4.25), 4.12), [2.2, 5.49, 9.08, 12.57], 1.92, 1.9, pairs);
    });
    wing(kit, [[14, 21.71], [26.67, 21.71], [27.45, -21.39], [14.8, -21.39]], 16.27, beige,
      (_, w, i) => i === 3 ? [] : lights(centres(i === 1 ? 10 : 3, i === 1 ? 4.07 : 3.26), [2.3, 5.69, 9.08, 12.57], 2.08, 2.06, pairs));
    box(kit, [29.82, -3, -16.48], [5.61, 18.33, 8], beige, { top: zinc });
    for (const x of [-13, -5, 7, 17]) for (const z of [-5, 9]) box(kit, [x, 15.1, z], [3, 2.1, 3.4], zinc);
  },
};

export const champagnat: Site = {
  name: "Centre Champagnat", origin: [-794.18, 159.27], degrees: -147.2, roofs: [195], radius: 37,
  build(kit) {
    wing(kit, plot(-29.9, -17, 3.59, 17), 11.73, ochre, (wall, w, i) => {
      const xs = centres(4, 7.78, i === 2 ? 1.47 : 0);
      if (i % 2 === 0) cross(kit, wall.move(i ? -15.31 : 15.31, 8.92, .13), 1.9, buff);
      for (const x of xs) for (const y of [3.32, 6.92, 10.53]) kit.block(wall, x, 2.81, y, y + .58, 0, .08, stone);
      return lights(xs, [1.47, 5.07, 8.67], 2.68, 1.83, { leaves: 2 });
    });
    box(kit, [7.23, -4, 0], [7.29, 8.23, 24.13], ochre, { top: zinc });
    wing(kit, plot(10.82, -12.07, 29.9, 12.07), 6.93, ochre,
      (_, w, i) => i === 3 ? [] : lights(centres(i === 1 ? 4 : 3, 5.26), [3.34], 4.56, 1.72, { leaves: 4 }));
    // An enclosed ramp with circular lights climbs along each side of the taller block.
    for (const sign of [-1, 1]) {
      const wall = facing(-4.4, sign * 17, sign > 0 ? 0 : 180);
      const out = wall.move(0, 0, 2.9);
      kit.slab(wall, [[-8, 2 + sign * 1.07], [8, 2 - sign * 1.07], [8, 6 - sign * 1.07], [-8, 6 + sign * 1.07]], -.03, 2.9, white);
      for (const x of [-5.77, -2.16, 2.16, 5.77]) {
        const loop = circle(x, 4.42 - x * sign * .134, .59, kit.sides(20));
        kit.panel(out, loop, glass, .04);
        if (!kit.far) kit.band(out, loop, 0, .064, 0, .12, iron, { closed: true });
      }
      for (const x of [-7, 0]) kit.block(wall, x * sign, .44, -3, 2.3 - x * .134, .17, 2.18, stone);
      const door = wall.move(sign * 6.57, 0, 2.92);
      kit.block(door, 0, 2.8, -3, 1.97, -2.73, -.05, white);
      const threshold = entry(kit, door, 0, 2.13, 2.45, .32, 2.66).at[1];
      kit.panel(door, rect(-1.11, threshold, 1.11, threshold + 2.45), glass, .03);
      kit.block(door, 0, .07, threshold, threshold + 2.45, .03, .12, iron);
    }
  },
};

export const sablon: Site = {
  name: "Centre sablon, Centre Père-Sablon", origin: [476.33, -130.05], degrees: 33.3, roofs: [261], radius: 34,
  build(kit) {
    wing(kit, plot(-15.2, -11.23, 15.2, 23.5), 17.61, ochre, (wall, w, i) => {
      if (i === 0) {
        const tall = lights([-12.38, -8.37, 8.37, 12.38], [6.96], 2.67, 5.75, { leaves: 2, rows: 4 });
        return [...tall, ...lights(centres(7, 4.12), [14.06], 2.74, 1.83, pairs),
          ...lights([-4.12, 4.12], [7.25, 10.69], 3.37, 1.8, { leaves: 3 }),
          ...lights([0], [2], 3.46, 10.81, { leaves: 2, rows: 7 }),
          ...lights([-10.41, 10.41], [1.97], 6.85, 3.97, { leaves: 5, rows: 3 })];
      }
      return lights(centres(i === 2 ? 6 : 7, 4.57), [2.44, 6.64, 10.56, 14.25], 2.73, 1.79, { leaves: 3 });
    });
    box(kit, [-6.75, -4, -19.97], [16.63, 9.15, 17.48], ochre, { top: zinc });
    box(kit, [8.37, -4, -17.52], [13.61, 9.56, 12.58], ochre, { top: zinc });
    box(kit, [0, 4.8, -14.2], [5.85, 12.39, 6.15], ochre, { top: zinc });
    box(kit, [0, 17.25, 4.23], [5.27, 2.39, 12.09], zinc);
    box(kit, [0, -2, 24.18], [9.36, 6, 1.39], ochre);
    wing(kit, plot(-7, 24.84, 7, 28.66), 3.86, ochre, (wall, w, i) => i ? [] :
      [entry(kit, wall, 0, 2.56, 2.87, .17, 4.25, "flat", white), ...lights([-4.35, 4.35], [.35], 3.74, 2.68, pairs)]);
    const porch = facing(0, 28.66);
    kit.panel(porch, [[-2.88, 4], [2.88, 4], [0, 6.65]], glass);
    saddle(kit, porch, 2.88, 4, 6.65, -5.16, .19, glass, { over: 0, edge: white, thick: .19 });
    if (!kit.far) for (const z of [-4.9, -3.2, -1.6, .19]) {
      kit.tube([porch.at(-2.9, 4, z), porch.at(0, 6.7, z), porch.at(2.9, 4, z)], .08, white, 5);
    }
  },
};

export const gonzague: Site = {
  name: "École Jean-Paul-Riopelle, bâtiment Saint-Louis-de-Gonzague", origin: [911.11, -657.62], degrees: 36.1, roofs: [484], radius: 29,
  build(kit) {
    const brick: Finish = ["yellowbrick", "#ad805b"];
    wing(kit, [[-16.3, 19.6], [2.8, 18.9], [1.4, -19.4], [-17.8, -18.9]], 15.85, brick, (wall, w, i) => {
      const xs = i % 2 ? [-16.57, -12.56, -4.53, 4.53, 12.56, 16.57] : [-6.23, -2.08, 2.08, 6.23];
      const panes = [...lights(xs, [6.54, 10.85], 3.13, 2.75, { leaves: 3, rows: 3 }),
        ...lights(xs, [1.83], 3.18, 3.02, { leaves: 3, rows: 3, head: "segment" })];
      if (i % 2) {
        panes.push(...lights([-9.43, -7.61, 7.61, 9.43], [1.95, 6.54, 10.85], .99, 2.73, { rows: 3 }));
        panes.push(...lights([-1.87, 0, 1.87], [6.54, 10.85], 1.22, 2.75, { rows: 3 }));
        for (const x of [-10.52, -6.72, 6.72, 10.52]) kit.block(wall, x, .34, -2, 15.83, 0, .26, brick);
        if (i === 3) {
          const door = entry(kit, wall, 0, 2.87, 3.8, 1.16, 5.21, "round", buff);
          trim(kit, wall, [door], .35, stone);
          panes.push(door);
        }
      }
      kit.block(wall, 0, w, 5.48, 5.71, 0, .2, stone);
      return panes;
    });
    box(kit, [-8.24, 15.44, -15.1], [4.17, 2.47, 7.55], ochre, { top: zinc });
    box(kit, [3.5, -3, -.34], [3.8, 10, 6.2], brick);
    wing(kit, plot(5.21, -5.91, 17.58, 4.96), 7.67, brick,
      (_, w, i) => i === 3 ? [] : lights([-3.54, 0, 3.54], [1.48, 4.62], 2.25, 2.06, pairs));
  },
};

export const oratoire: Site = {
  name: "Église baptiste française de l’Oratoire", origin: [-107.62, -600.98], degrees: 34, roofs: [772], radius: 16,
  build(kit) {
    const brick: Finish = ["brick", "#724334"];
    wing(kit, [[-4.91, 9.81], [5.08, 9.81], [5.08, .22], [9.74, .22], [9.74, -9.8], [-9.64, -9.8], [-9.64, .22], [-4.91, .22]],
      8.85, brick, (wall, w, i) => {
        if (i) return lights(centres(Math.max(1, Math.floor(w / 3.11)), 2.91), [3.55], 1.19, 3.52, { head: "round", rows: 4 });
        const door = entry(kit, wall, 0, 2.18, 3.33, .94, 6.25, "round", buff);
        trim(kit, wall, [door], .18, red);
        const eye = circle(0, 7.35, .85, kit.sides(24));
        kit.panel(wall, eye, glass, .04);
        kit.band(wall, eye, 0, .18, 0, .17, red, { closed: true });
        for (const x of [-3.21, 3.21]) kit.block(wall, x, .68, -2, 7.47, 0, .48, brick);
        kit.block(wall, 0, 5.92, 8.82, 9.57, -.41, .13, brick);
        kit.block(wall, 0, 6.12, 9.57, 9.68, -.43, .22, stone);
        kit.block(wall, 0, 3.74, 4.58, 4.71, 0, .29, stone);
        return [door, ...lights(centres(5, .67), [4.79], .48, .86, { head: "round" })];
      });
  },
};
