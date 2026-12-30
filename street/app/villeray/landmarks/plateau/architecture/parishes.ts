import type { Site } from "../../index.ts";
import { arch, around, facing, rect, type Finish, type P2 } from "../../kit.ts";
import { box, cross, louvres, plot, saddle } from "../../parts.ts";
import { centres, entry, glass, gravel, grey, iron, lights, nave, stone, trim, wing, zinc } from "./elevations.ts";

const red: Finish = ["brick", "#874836"];
const slate: Finish = ["slate", "#52606a"];
const copper: Finish = ["copper", "#649789"];
const smoke: Finish = ["leaded", "#3f5153"];

export const casimir: Site = {
  name: "Église Saint-Casimir des Lituaniens", origin: [1035.11, -240.91], degrees: -146.5, roofs: [497], radius: 28,
  build(kit) {
    const front = facing(0, 20.36);
    const burgundy: Finish = ["paint", "#7a302b"];
    const portal = entry(kit, front, 0, 8.41, 9.62, 1.75, 11.9, "pointed", burgundy);
    portal.door = { leaves: 6, wood: burgundy, lights: .23 };
    portal.glass = ["leaded", "#69454c"];
    nave(kit, 0, 9.24, -20.41, 20.36, 6.11, 17.26, grey, ["metal", "#737f85"],
      [portal, ...lights([-6.83, 6.83], [2.63], 1.86, 2.11, { leaves: 3, head: "segment" })],
      lights(centres(8, 4.68), [2.12], 1.31, 3.21, { head: "pointed", rows: 3 }));
    trim(kit, front, [portal], .49);
    for (const s of [-1, 1]) {
      kit.block(front, s * 1.86, .42, 1.71, 9.03, -.21, .25, stone);
      box(kit, [s * 11.63, -3, -8.05], [5, 9.43, 6.78], grey, { top: zinc });
      const arm = facing(s * 11.63, -8.05, s * 90);
      saddle(kit, arm, 3.38, 6.38, 8.39, -4.68, 2.61, zinc);
      kit.panel(arm, [[-3.39, 6.35], [3.39, 6.35], [0, 8.4]], grey, 2.5);
      box(kit, [s * 10.22, -3, -15.94], [2.01, 9.04, 8.93], grey, { top: copper });
    }
    const sill = portal.at[1] + 2.43;
    kit.panel(front, arch(0, sill, 8.26, 7.12, "pointed"), portal.glass, .015);
    if (!kit.far) {
      for (const y of [sill + .5, sill + 1.32, sill + 2.23, sill + 3.1, sill + 4, sill + 4.9])
        kit.block(front, 0, Math.min(7.75, 8.63 - (y - sill) * 1.01), y, y + .11, .02, .12, stone);
      kit.block(front, 0, .18, sill, sill + 7.16, -.16, .18, stone);
    }
    cross(kit, front.move(0, 17.21), 1.33, iron);
    box(kit, [-10.72, -3, 15.07], [4.94, 20.73, 5.04], grey, { top: copper });
    for (const { wall } of around(-10.72, 15.07, 4.93, 5.03)) {
      kit.panel(wall, rect(-2, 15.24, 2, 17.51), smoke, .04);
      if (!kit.far) louvres(kit, wall, 0, 15.24, 4, 2.28, "flat", .07, iron);
      kit.block(wall, 0, .28, 7.3, 18.28, 0, .21, stone);
      kit.block(wall, 0, 5.28, 17.44, 17.81, 0, .24, copper);
    }
    kit.lathe([-10.72, 17.73, 15.07], [[2.07, 0], [.07, 13.43]], 4, copper, { flat: true, phase: 45 });
    cross(kit, facing(-10.72, 15.07, 0, 31), 1.86, iron);
  },
};

export const sign: Site = {
  name: "The Sign of the Theotokos", origin: [266.77, -1042.48], degrees: 123.5, roofs: [794], radius: 19,
  build(kit) {
    const front = facing(-.7, 11.54);
    const lancet = lights([0], [3.17], 5.83, 8.16, { head: "pointed", leaves: 5, rows: 4, glass: smoke });
    nave(kit, -.7, 6.81, -12.71, 11.54, 7.63, 15.09, red, slate,
      [...lancet, ...lights([-1.81, 0, 1.81], [.64], 1.43, 1.76, { leaves: 2 })],
      lights(centres(4, 5.4), [2.17], 1.6, 4.79, { head: "pointed", rows: 3 }));
    trim(kit, front, lancet, .29);
    for (const x of [-6.08, 6.08]) kit.block(front, x, .86, -3, 8.15, 0, .36, red);
    wing(kit, plot(6.06, 5.63, 10.58, 11.41), 6.28, red, (wall, w, i) => {
      if (i) return [];
      const door = entry(kit, wall, 0, 1.96, 3.48, .49, 3.42, "pointed");
      trim(kit, wall, [door], .23);
      return [door];
    });
    box(kit, [-9.01, -4, -8.01], [3.12, 10.26, 9.41], red, { top: slate });
    wing(kit, plot(6.06, -12.72, 10.43, -3.31), 7.17, red, (_, w, i) =>
      i === 1 ? lights([0], [2.39], 5.65, 2.68, { leaves: 5 }) : []);
  },
};

export const hutchison: Site = {
  name: "Église orthodoxe grecque, rue Hutchison", origin: [-122.91, 156.39], degrees: 31.2, roofs: [922], radius: 16,
  build(kit) {
    const front = facing(.2, 9.14);
    const ivory: Finish = ["yellowbrick", "#e2dcd3"];
    const blue: Finish = ["paint", "#123f65"];
    const tile: Finish[] = [blue, ["tile", "#d4bd91"], ["tile", "#5b8e94"], ["tile", "#dcd2ad"]];
    nave(kit, .2, 5.83, -6.68, 9.14, 8.49, 11.22, ivory, slate, [],
      lights(centres(5, 2.41), [2.01], 1.36, 4.55, { head: "round", rows: 4, glass: smoke }));
    for (const s of [-1, 1]) {
      const tower = front.move(s * 5.05, 0, .52);
      kit.block(tower, 0, 1.93, -3, 10.84, -2.39, .13, ivory);
      kit.block(tower, 0, 2.11, 10.84, 10.98, -2.48, .19, slate);
      kit.panel(tower, arch(0, 8.42, .73, 1.97), blue, .17);
    }
    const point = (r: number, a: number): P2 => [r * Math.cos(a), 3.91 + r * Math.sin(a) * .81];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 12, b = (i + 1) * Math.PI / 12, r = j * 1.24;
      const loop = [point(r, a), point(r + 1.24, a), point(r + 1.24, b)];
      if (j) loop.push(point(r, b));
      kit.panel(front, loop, tile[(j * 3 + i) % 4], .05);
    }
    const porch = front.move(0, 0, 1.46);
    kit.block(porch, 0, 8.57, -3, 3.53, -1.5, -.06, blue);
    for (const x of [-2.71, 0, 2.71]) {
      const door = entry(kit, porch, x, 2.43, x ? 3.67 : 4.02, .94, 2.7, "round", blue);
      kit.slab(porch, arch(...door.at), -.13, .04, ["leaded", "#152936"]);
      trim(kit, porch, [door], .13, blue);
      if (!kit.far) for (const u of [-.62, 0, .62]) kit.block(porch, x + u, .064, door.at[1], 4.12, .04, .09, blue, 0);
    }
    kit.lathe([.63, 0, -6.6], [[3.81, -4], [3.81, 8.44]], 14, ivory, { from: 90, to: 270 });
    kit.lathe([.63, 8.4, -6.6], [[3.93, 0], [0, 1.4]], 14, zinc);
    cross(kit, front.move(0, 11.21), 1.42, iron);
  },
};

export const gilford: Site = {
  name: "Église de la rue Gilford", origin: [271.05, -910.06], degrees: 123.1, roofs: [631], radius: 24,
  build(kit) {
    const brick: Finish = ["brick", "#9e6650"];
    wing(kit, plot(-11.46, -17.96, 9.98, 4.64), 8.46, brick, (_, w, i) =>
      i ? lights(centres(5, 3.95), [1.19, 4.67], 2.87, 2.31, { leaves: 3 }) : []);
    wing(kit, plot(-11.46, 4.61, 11.46, 15.58), 11.36, brick, (wall, w, i) => {
      if (!i) return [entry(kit, wall, 0, 3.05, 2.96, .6, 6.26, "flat", zinc), ...lights([6.46], [.74], 2.11, 2.31)];
      return i % 2 ? lights([-2.86, 1.13], [1.42, 5.25, 8.23], 2.97, 2.15, { leaves: 3 }) : [];
    });
    const front = facing(0, 15.58);
    kit.block(front, -.77, 16.98, 4.06, 10.89, -.15, 2.24, brick);
    kit.block(front, -1.1, 18.66, 3.93, 4.22, 0, 3.24, zinc);
    kit.panel(front, rect(-5.98, 4.28, 5.83, 10.01), glass, 2.3);
    if (!kit.far) {
      for (const x of centres(11, 1.17)) kit.block(front, x, .08, 4.26, 10.07, 2.29, 2.43, zinc, 0);
      for (const y of [6.41, 8.67]) kit.block(front, 0, 11.82, y, y + .16, 2.29, 2.44, zinc, 0);
    }
    kit.block(front, -7.59, 3.08, -4, 13.06, -.14, 3.1, brick);
    kit.block(front, -6.54, 1.09, -4, 14.02, 0, 3.24, brick);
    kit.block(front, -7.55, .25, 4.35, 12.58, 3.08, 3.27, zinc);
    kit.block(front, -6.47, .12, 14, 19, 2.28, 2.4, zinc, 0);
  },
};

export const basile: Site = {
  name: "Pensionnat Saint-Basile, bibliothèque du Plateau-Mont-Royal", origin: [535.08, -725.66], degrees: -57.7, roofs: [308], radius: 33,
  build(kit) {
    const front = facing(.08, 21.64);
    const stonework: Finish = ["rockface", "#998a78"];
    wing(kit, [[-22.37, 19.53], [-6.5, 19.53], [-6.5, 21.64], [6.66, 21.64], [6.66, 19.53], [22.48, 19.53],
      [22.48, .34], [-22.37, .34]], 18.55, stonework, (wall, w, i) => {
      if (w < 3) return [];
      const bays = i === 2 ? [-4.31, -.78, .78, 4.31] : centres(Math.floor(w / 3.11), 3.1);
      const windows = [...lights(bays, [10.68, 15.21], 1.21, 2.53, { rows: 2 }),
        ...lights(i === 2 ? [-4.31, 4.31] : bays, [1.09], 1.21, 2.53, { rows: 2 })];
      if (i === 2) {
        windows.push(entry(kit, wall, 0, 2.78, 3.37, 5.53, 5.02, "round"));
        for (const x of [-2.39, 2.39]) kit.block(wall, x, .42, -3, 9.68, 3.44, 3.91, stone);
        saddle(kit, wall, 2.66, 9.51, 10.93, 0, 4.16, zinc, { edge: stone });
      }
      for (const h of [4.71, 9.97, 17.99]) kit.block(wall, 0, w, h, h + .26, -.03, .34, stone);
      return [...windows, ...lights(i === 2 ? [-4.31, 4.31] : bays, [5.94], 1.21, 2.65, { rows: 2 })];
    });
    box(kit, [0, -3, -10.53], [46.04, 8.41, 21.73], stonework, { top: gravel });
    for (const x of [-17.46, 17.46]) {
      wing(kit, plot(x - 5.19, -18.54, x + 5.19, .33), x < 0 ? 15.26 : 18.31, stonework,
        (_, w) => lights(centres(Math.floor(w / 3.1), 3.09), [6.67, 10.89], 1.28, 2.48, { rows: 2 }));
    }
    for (const x of [-14, -5.3, 5.3, 14]) {
      box(kit, [x, 18.33, 16.8], [3.24, 2.31, 3.48], slate);
      kit.lathe([x, 20.61, 16.8], [[2.53, 0], [0, 1.48]], 4, zinc, { phase: 45, flat: true });
    }
    wing(kit, plot(-2.62, 15.67, 2.78, 21.61), 24.32, zinc, (_, w) =>
      lights([0], [19.59], 2.17, 3.59, { head: "round", glass: smoke }));
    kit.lathe([.08, 24.31, 18.65], [[3.03, 0], [2.13, 1.61], [2.33, 2.51], [1.91, 4.32], [.67, 5.49], [.12, 6.1]], 12, zinc);
    cross(kit, front.move(0, 30.32, -2.98), 1.84, iron);
  },
};
