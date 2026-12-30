import type { Site } from "../../index.ts";
import { circle, facing, rect, type Finish, type P2 } from "../../kit.ts";
import { box, cross, letters, masonry, plot, saddle, steps, type Light } from "../../parts.ts";
import { buff, centres, entry, glass, iron, lights, stone, trim, wing, zinc } from "./elevations.ts";

const gold: Finish = ["yellowbrick", "#b28e67"];
const brick: Finish = ["brick", "#9e5642"];
const maroon: Finish = ["paint", "#884635"];
const pale: Finish = ["limestone", "#ded9c9"];
const doubles = { leaves: 2, rows: 2 };

export const plateau: Site = {
  name: "École Le Plateau", origin: [706.98, 556.07], degrees: -147.7, roofs: [141], radius: 49,
  build(kit) {
    wing(kit, [[-35.27, 30.22], [-19.52, 30.22], [-19.52, 18.21], [14.68, 18.21],
      [14.68, 30.29], [35.14, 30.29], [35.14, 2.73], [14.68, 2.73], [14.68, 6.78],
      [7.16, 6.78], [7.16, -30.28], [-11.49, -30.28], [-11.49, 6.66], [-19.52, 6.66],
      [-19.52, 2.7], [-35.27, 2.7]], 16.14, gold, (wall, w, i) => {
      if (w < 5) return [];
      if (i === 0 || i === 4) {
        const door = entry(kit, wall, 0, 3.72, 3.19, .54, 6.81, "flat", maroon);
        trim(kit, wall, [door], .68);
        cross(kit, wall.move(0, 8.79, .1), 4.27, buff, { t: .14 });
        kit.block(wall, 0, 9.27, 15.82, i ? 17.41 : 16.85, -1.53, .18, gold);
        return [door, ...lights([-5.84, 5.84], [5.56], 1.71, 1.76, doubles)];
      }
      const xs = centres(Math.floor(w / 2.87), 2.81);
      const panes = lights(xs, [8.29, 12.17], 1.53, 2.61, doubles);
      for (const x of xs) kit.panel(wall, rect(x - .78, 10.91, x + .78, 12.15), iron, .06);
      if (i === 2) {
        const door = entry(kit, wall, 0, 2.61, 3.26, .65, 5.22, "flat", maroon);
        trim(kit, wall, [door], .51);
        panes.push(door);
        kit.block(wall, 0, w, 6.79, 7.94, -.1, .26, stone);
        letters(kit, wall, "ÉCOLE PRIMAIRE SUPÉRIEURE", 0, 7.08, .58, .3, iron);
      }
      return [...panes, ...lights(xs.filter(x => i !== 2 || Math.abs(x) > 3), [1.08, 4.12], 1.52, 2.34, doubles)];
    }, { dress: { frame: maroon, glass, sill: stone } });
    box(kit, [26.73, -4, -6.34], [16.84, 15.62, 18.11], gold, { top: zinc });
  },
};

export const salette: Site = {
  name: "Ancienne école Notre-Dame-de-la-Salette", origin: [1150.85, 1101.7], degrees: 34, roofs: [789], radius: 20,
  build(kit) {
    wing(kit, plot(-5.11, -16.59, 8.14, 16.59), 9.57, pale, (wall, w, i) => {
      if (i === 0) {
        const door = entry(kit, wall, -4.92, 1.86, 2.32, .21, 2.7);
        for (let r = 0; r < 12; r++) for (let c = 0; c < 3; c++) {
          const x = -5.99 + c * .69, y = 2.91 + r * .52;
          kit.panel(wall, rect(x, y, x + .65, y + .48), [glass, maroon, zinc][(r + c * 2) % 3], .04);
        }
        return [door];
      }
      if (i === 2) return lights([2.55, 4.16], [2.2, 5.33, 8.47], .71, .59);
      const xs = centres(12, 2.28, -1.99);
      if (i === 1) for (const x of xs) kit.block(wall, x - 1.14, .19, -3, 9.58, 0, .37, stone);
      return lights(xs, [.44, 3.55, 6.62], 2.06, 2.79, doubles);
    }, { dress: { frame: zinc, glass, depth: .14 } });
    box(kit, [-6.66, -3, 13.75], [3.11, 12.53, 2.5], pale);
    box(kit, [1.8, 9.52, 0], [14.89, .28, 34.12], zinc);
  },
};

export const lafontaine: Site = {
  name: "École Lafontaine", origin: [897, -557.03], degrees: 33.3, roofs: [394], radius: 35,
  build(kit) {
    wing(kit, [[-27.67, 17.85], [-16.74, 17.85], [-16.74, 16.61], [16.74, 16.61], [16.74, 17.85], [27.74, 17.85],
      [27.74, -17.84], [16.6, -17.84], [16.6, -3.82], [-16.6, -3.82], [-16.6, -17.84], [-27.67, -17.84]],
      13.48, gold, (wall, w, i) => {
        if (w < 2) return [];
        kit.block(wall, 0, w, 3.67, 3.91, 0, .24, pale);
        kit.block(wall, 0, w, 12.52, 12.89, 0, .37, stone);
        if (i === 2) {
          const portal: Light = { at: [0, 3.94, 2.19, 3.67], head: "segment", transom: 1.17, door: { leaves: 2, wood: iron } };
          kit.block(wall, 0, 4.23, 3.55, 3.94, 0, 2.36, stone);
          for (const s of [-1, 1]) {
            const stairs = wall.move(2.11 * s, 0, 1.21).turn(s * 90);
            const [u, , v] = stairs.at(0, 0, 6.32);
            steps(kit, stairs, -1.11, 1.11, 3.94, 22, (3.94 - kit.ground(u, v)) / 22, .287, stone);
            kit.block(wall, 1.81 * s, .56, -3, 4.12, .03, 2.33, stone);
          }
          const xs = [-14, -10.9, -7.67, -4.71, 4.71, 7.67, 10.9, 14];
          kit.block(wall, 0, 6.47, 13.09, 14.43, -.62, .17, stone);
          trim(kit, wall, [portal], .35);
          const panes = lights(xs, [4.77, 9.13], 2.19, 2.89, doubles);
          trim(kit, wall, panes, .18);
          return [portal, ...panes, ...lights(xs, [1.18], .86, 1.87), ...lights([0], [9.14], 2.6, 2.89, doubles)];
        }
        const xs = centres(Math.floor(w / 2.69), 2.57);
        return [...lights(xs, [4.76, 9.1], 1.95, 2.92, doubles), ...lights(xs, [.97], 1.05, 1.86)];
      });
  },
};

export const ballet: Site = {
  name: "Maison de la danse du Québec", origin: [196.15, -866.17], degrees: -147.5, roofs: [391], radius: 30,
  build(kit) {
    const concrete: Finish = ["ashlar", "#b8a486"];
    wing(kit, [[-16.4, 22.96], [16.4, 22.96], [16.4, -22.75], [-15.16, -22.97]], 10.59, concrete, (wall, w, i) => {
      if (i === 2) {
        const xs = [-10.11, 0, 10.11].flatMap(x => centres(5, 1.45, x));
        return [entry(kit, wall, 0, 3.74, 3.26, .13, 6.3, "flat", iron), ...lights([-10.12, 10.12], [.72], 7.71, 2.75, { leaves: 5 }),
          ...lights(xs, [6.44], .93, 2.16, { rows: 2 })];
      }
      if (!i) {
        kit.panel(wall, rect(-15.86, 3.12, -12.28, 10.46), ["paint", "#535461"], .06);
        letters(kit, wall, "DANSE", -14.12, 6.33, .57, .13, pale);
        return [entry(kit, wall, -13.81, 2.94, 2.65, .13, 3.19), entry(kit, wall, -1.46, 2.21, 2.43, .19),
          ...lights([-9.07, -4.09, 2.38, 7.22, 12.69], [3.14, 6.99], 3.83, 1.73, { leaves: 3 })];
      }
      return lights(centres(6, 6.71), [3, 7.02], 3.28, 1.67, { leaves: 3 });
    });
    box(kit, [.34, 10.41, -11.54], [31.16, .09, 21.79], pale);
    box(kit, [4.93, 10.22, 8.53], [7.66, 3.35, 7.97], zinc, { top: pale });
  },
};

export const santaCruz: Site = {
  name: "Mission Santa Cruz", origin: [591.86, 167.75], degrees: -145.9, roofs: [268], radius: 40,
  build(kit) {
    wing(kit, plot(-17.57, 19.22, 12.63, 34.19), 18.46, brick, (wall, w, i) => {
      const xs = i === 0 ? [-12.92, -10.19, -7.46, -3.45, 3.45, 7.46, 10.19, 12.92] : centres(Math.floor(w / 3.2), 3);
      const openings = lights(xs, [5.15, 9.62, 13.96], 1.55, 2.84, { head: "round", ...doubles });
      if (i === 0) {
        openings.push(entry(kit, wall, 0, 2.64, 2.99, .55, 4.71));
        openings.push(...lights([0], [5.19, 9.56], 2.47, 3.02, doubles),
          ...lights([0], [13.38], 2.83, 3.74, { head: "round", ...doubles }));
        trim(kit, wall, openings.slice(-2), .24);
        kit.block(wall, 0, 11.1, 18.11, 19.65, -.58, .24, brick);
        saddle(kit, wall, 2.28, 3.75, 4.76, -.08, 2.12, zinc);
      }
      return [...openings, ...lights(xs, [1.15], 1.48, 2, doubles)];
    });
    box(kit, [-2.79, -3, 13.47], [20.98, 20.88, 11.61], brick);
    box(kit, [-2.79, -3, .58], [22.61, 13.13, 14.31], brick, { top: zinc });
    // Each transverse bay climbs a little toward the sanctuary.
    const roof: Finish = ["tile", "#b56c50"];
    for (let i = 0; i < 8; i++) {
      const wall = facing(18.1 - i * 4.54, -20.22, 90);
      const ridge = 12.17 + .81 * i, eave = ridge - 5.98;
      const half = 13.01 + (i ? .22 : 0);
      const gable: P2[] = [[-half, -4], [half, -4], [half, eave], [0, ridge], [-half, eave]];
      const doors = i ? [] : [-3.43, 0, 3.43].map(x => entry(kit, wall, x, 2.84, 4.51, .57, 3.31, "round"));
      masonry(kit, wall, gable, pale, doors);
      if (!i) {
        trim(kit, wall, doors, .19);
        const rose = circle(0, 7.02, 1.19, kit.sides(24));
        kit.panel(wall, rose, glass, .08);
        kit.band(wall, rose, 0, .23, 0, .21, stone, { closed: true });
        cross(kit, wall.move(0, ridge), 1.4, zinc);
      }
      for (const s of [-1, 1]) {
        const side = wall.move(half * s, 0, -2.27).turn(90 * s);
        kit.panel(side, rect(-2.27, -4, 2.27, eave), pale);
        kit.block(side, 2 * s, .34, -3, eave, -.03, .48, stone);
      }
      saddle(kit, wall, half, eave, ridge, -4.55, .1, roof, { over: .26 });
      if (i === 7) kit.panel(wall.move(0, 0, -4.54).turn(180), gable, pale);
    }
  },
};
