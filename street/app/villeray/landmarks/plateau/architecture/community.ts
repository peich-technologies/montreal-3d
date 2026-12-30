import type { Site } from "../../index.ts";
import { facing, rect, type Finish, type P2, type P3 } from "../../kit.ts";
import { box, cross, masonry, plot, saddle } from "../../parts.ts";
import { buff, centres, entry, glass, grey, iron, lights, sashes, stone, trim, wing, zinc } from "./elevations.ts";

const concrete: Finish = ["ashlar", "#b3a998"];
const brown: Finish = ["brick", "#935c42"];

export const centre: Site = {
  name: "Centre du Plateau", origin: [34.16, -1063.49], degrees: 124.1, roofs: [131], radius: 39,
  build(kit) {
    wing(kit, plot(-26.65, -23.24, 26.65, 21.85), 9.61, buff, (wall, width, i) => {
      if (i === 2) {
        for (const x of centres(21, 2.34)) {
          if (Math.abs(x) < 9.5) continue;
          for (const y of [2.64, 7.26]) {
            const loop: P2[] = [[x - .29, y - 1.03], [x + .29, y - 1.03], [x + .57, y], [x + .29, y + 1.03], [x - .29, y + 1.03], [x - .57, y]];
            kit.panel(wall, loop, glass, .05);
            if (!kit.far) {
              kit.band(wall, loop, 0, .13, 0, .14, stone, { closed: true });
              kit.block(wall, x, .83, y - .69, y - .63, .06, .16, zinc, 0);
            }
          }
        }
        return [entry(kit, wall, 0, 2.5, 2.98, .13, 7.8, "flat", iron),
          ...lights([-3.48, -2.07, 2.07, 3.48], [.15], 1.32, 2.94, { rows: 3 })];
      }
      if (i === 0) return lights([-19, -13, 13, 19], [5.74], 4.45, 2.51, { leaves: 4 });
      return lights(centres(6, 4.25, i === 1 ? -5.6 : 5.6), [1.34, 5.73], 2.62, 2.47, { leaves: 2 });
    });
    box(kit, [0, -2, 23.39], [6.69, 6.16, 3.1], stone);
    for (const s of [-1, 1]) {
      box(kit, [s * 28.11, -2, -14], [2.94, 6.04, 5.35], concrete);
      box(kit, [s * 5.86, 10.75, -19.7], [2.4, 1.42, 4.27], zinc);
    }
    // The split concrete relief projects over the glazing, following the two angled edges.
    const nose: P2[] = [[-9, -8.45], [9, -8.45], [9, -23.53], [0, -25], [-9, -23.53]];
    wing(kit, nose, 11.15, concrete, (wall, w, i) => {
      if (i !== 2 && i !== 3) return [];
      if (!kit.far) for (const [j, x] of centres(3, 2.95).entries()) {
        const y = 5.74 + (j % 2) * 1.07;
        const loop: P2[] = Array.from({ length: 22 }, (_, n) => {
          const t = n * 2 * Math.PI / 22;
          return [x + 1.32 * Math.sin(t) * (1 - .27 * Math.cos(t)), y + 2.06 * Math.cos(t)];
        });
        kit.slab(wall, loop, 0, .19, stone);
        kit.panel(wall, loop.map(([u, v]) => [x + .58 * (u - x), y + .54 * (v - y)]), concrete, .196);
        kit.block(wall, x, 2.47, 9.09, 10.69, 0, .12, stone, .12);
      }
      return [];
    }, { base: 3.66, coping: zinc });
    kit.face(nose.map(([x, z]): P3 => [x, 3.66, z]).reverse(), concrete);
  },
};

export const lanaudiere: Site = {
  name: "École Lanaudière", origin: [164.44, 173.44], degrees: -146.4, roofs: [238], radius: 37,
  build(kit) {
    const window = { leaves: 4, rows: 2 };
    wing(kit, [[-27.5, 21.2], [27.5, 21.2], [27.5, -.1], [19.3, -.1], [19.3, 1.9], [-27.5, 1.9]],
      8.42, brown, (wall, w, i) => {
        if (w < 5) return [];
        if (i === 1) {
          for (const x of [-9.1, -5.8]) kit.block(wall, x, .58, -2, 3.58, -.04, 1.87, concrete);
          kit.block(wall, -7.5, 4.69, 3.45, 3.84, -.05, 2.06, concrete);
          return [entry(kit, wall, -7.46, 2.26, 2.78, .46, 2.96), ...lights([-.87, 5.52], [1, 5.1], 5, 2.21, window)];
        }
        if (i === 2) return lights([0], [1, 5.1], 4.54, 2.2, window);
        const n = Math.floor(w / 6.7);
        return lights(centres(n, (w - 1.8) / n), [1, 5.1], 5.13, 2.18, window);
      }, { coping: zinc, dress: { ...sashes, frame: stone } });
    wing(kit, plot(-27.5, -21.2, -.6, -5.42), 7.29, brown, (_, w, i) =>
      i === 1 ? lights([0], [3.19], 6.02, 1.57, { leaves: 5 }) :
        i === 2 ? lights(centres(5, 4.87), [1.19, 4.51], 3.89, 1.84, window) : []);
    box(kit, [-15.57, -2, -1.76], [23.86, 9.38, 7.34], brown, { top: zinc });
  },
};

export const levesque: Site = {
  name: "Piscine Lévesque", origin: [-105.11, 447.99], degrees: -57.2, roofs: [556], radius: 22,
  build(kit) {
    const tile: Finish = ["brick", "#454448"];
    const hall = facing(-6.04, 0);
    for (const sign of [-1, 1]) {
      const end = hall.turn(sign === 1 ? 0 : 180).move(0, 0, 15.14);
      const wall = hall.turn(sign * 90).move(0, 0, 7.77);
      kit.panel(end, [[-7.77, -3], [7.77, -3], [7.77, 7.2], [0, 8.32], [-7.77, 7.2]], brown);
      kit.panel(wall, rect(-15.14, -3, 15.14, 7.2), brown);
      if (sign < 0) {
        kit.panel(wall, rect(-15.14, -3, 15.14, 2.36), tile, .025);
        if (!kit.far) kit.panel(wall, rect(-6, .96, 9, 2.18), glass, .06);
      }
    }
    saddle(kit, hall, 7.77, 7.2, 8.32, -15.31, 15.31, zinc, { over: .1, edge: iron });
    wing(kit, [[1.73, 9.22], [13.77, 9.22], [13.77, -.3], [10.4, -.3], [10.4, -15], [1.73, -15]],
      5.06, tile, (wall, w, i) => {
        if (i === 0) return lights([-4.09], [1], 3.44, 3.85, { leaves: 3, rows: 2 });
        if (i === 3) return lights([0], [1], 9.1, 1.3, { leaves: 6 });
        return [];
      }, { coping: iron });
    box(kit, [11.36, 4.65, 4.48], [4.83, 4.25, 9.47], tile, { top: zinc });
    wing(kit, plot(5.23, 9.18, 9.78, 12.02), 8.86, tile, (wall, w, i) => {
      if (i) return [];
      kit.block(wall, 0, 6.2, 4.12, 4.3, 0, 2.01, iron);
      return [entry(kit, wall, 0, 2.57, 2.95, .98, 4.32, "flat", iron)];
    }, { coping: iron });
  },
};

export const masson: Site = {
  name: "Cathédrale orthodoxe roumaine Saint-Jean-Baptiste", origin: [-556.76, -843.93], degrees: -57.3, roofs: [634], radius: 21,
  build(kit) {
    const front = facing(2.1, 12.61);
    const brick: Finish = ["brick", "#92563a"];
    const shingle: Finish = ["shingle", "#796658"];
    const centre = lights([-1.38, 0, 1.38], [4.28], 1.13, 6.87, { rows: 4, head: "pointed", glass: ["leaded", "#9e906d"] });
    const doors = [-1.08, 1.08].map(x => entry(kit, front, x, 1.99, 2.57, .46, 2.15));
    masonry(kit, front, [[-7.06, -4], [7.06, -4], [7.06, 9.1], [0, 13.61], [-7.06, 9.1]], brick,
      [...doors, ...centre, ...lights([-5.11, 5.11], [5.1], .7, 3.2, { rows: 3 })], { ...sashes, frame: buff });
    trim(kit, front, centre, .13);
    for (const x of [-6.68, -2.74, 2.74, 6.68]) {
      const h = Math.abs(x) < 3 ? 12.54 : 9.6;
      kit.block(front, x, .67, -3, h, -.03, .3, brick);
      kit.block(front, x, .76, h, h + .14, 0, .34, stone);
    }
    if (!kit.far) {
      kit.slab(front, [[-3.2, 3.09], [3.2, 3.09], [0, 5.04]], 1.67, 1.8, ["boards", "#bd9650"]);
      cross(kit, front.move(0, 3.27, 1.92), 1.24, iron);
    }
    saddle(kit, front, 3.2, 3.09, 5.05, -.02, 1.87, ["metal", "#793c33"], { over: .08 });
    saddle(kit, front, 7.06, 8.18, 12.57, -25.43, -.04, shingle, { over: .1 });
    const rear = facing(2.1, -12.65, 180);
    kit.panel(rear, [[-7.06, -3], [7.06, -3], [7.06, 8.18], [0, 12.57], [-7.06, 8.18]], brick);
    for (const sign of [-1, 1]) {
      const side = facing(2.1 + sign * 7.06, 0, sign * 90);
      masonry(kit, side, rect(-12.65, -3, 12.65, 8.18), brick,
        lights(centres(3, 3.15, -sign * 7.63), [2.8], .83, 4.21, { rows: 3 }), sashes);
    }
    wing(kit, plot(-13.23, -12.67, -4.96, 2.15), 6.47, brick, (_, w, i) =>
      i !== 1 ? lights(centres(Math.floor(w / 2.69), 2.61), [1.08, 3.88], 1.18, 1.84, { rows: 2 }) : []);
    box(kit, [11.19, -3, -2.97], [4.14, 9.91, 10.61], brick, { top: shingle });
  },
};
