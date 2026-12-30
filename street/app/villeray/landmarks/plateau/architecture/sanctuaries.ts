import type { Site } from "../../index.ts";
import { arch, circle, facing, rect, type Finish, type Frame, type Kit } from "../../kit.ts";
import { box, cross, hipped, louvres, plot, rose, saddle, tiers } from "../../parts.ts";
import { centres, entry, glass, grey, iron, lights, nave, stone, trim, wing, zinc } from "./elevations.ts";

const tile: Finish = ["tile", "#9b5240"];
const patina: Finish = ["copper", "#6a9680"];
const tin: Finish = ["metal", "#c3c6c3"];
const leaded: Finish = ["leaded", "#404454"];
const granite: Finish = ["rockface", "#9e958c"];

function transept(kit: Kit, x: number, z: number, span: number, depth: number, eave: number, ridge: number, finish: Finish) {
  wing(kit, plot(x - span, z - depth, x + span, z + depth), eave, granite, (wall, w, i) => {
    if (!(i % 2)) return [];
    kit.panel(wall, [[-depth, eave - .06], [depth, eave - .06], [0, ridge]], granite);
    const panes = lights(centres(3, 2.46), [eave - 9.34], 1.63, 7.82, { head: "round", rows: 4, glass: leaded });
    trim(kit, wall, panes);
    return panes;
  });
  saddle(kit, facing(x, z, 90), depth, eave, ridge, -span - .21, span + .21, finish, { seams: .83 });
}

function arcading(kit: Kit, wall: Frame, count: number, y: number, pitch: number, slope = 0) {
  if (kit.far) return;
  for (const x of centres(count, pitch)) {
    const base = y - slope * Math.abs(x);
    const arc = arch(x, base, pitch - .04, pitch * 1.33, "round");
    kit.band(wall, arc, 0, .135, -.03, .26, stone);
  }
}

export const claver: Site = {
  name: "Église Saint-Pierre-Claver", origin: [-36.82, -730.79], degrees: 123.6, roofs: [103], radius: 49,
  build(kit) {
    const x = -8.63;
    const front = facing(x, 31.57);
    const terra: Finish = ["paint", "#982a28"];
    nave(kit, x, 9.15, -15.13, 31.57, 22.32, 27.83, granite, zinc, [],
      lights(centres(8, 5.19), [14.77], 2.06, 6.02, { head: "round", rows: 4, glass: leaded }));
    transept(kit, x, -7.99, 19.49, 12.91, 13.36, 18.51, zinc);
    kit.lathe([x, 0, -14.81], [[8.89, 9.36], [8.89, 21.64]], 16, grey, { from: 90, to: 270 });
    kit.lathe([x, 21.63, -14.81], [[9.11, 0], [0, 3.85]], 16, zinc);
    kit.panel(front, circle(0, 18.44, 1.77), leaded, .05);
    rose(kit, front, 18.44, 1.86, .1, stone);
    arcading(kit, front, 11, 24.04, 1.06, .59);
    cross(kit, front.move(0, 27.75), 1.71, iron, { ring: .34 });

    // Three red openings behind a shallow stone porch under the rose.
    wing(kit, plot(x - 8.03, 31.52, x + 8.03, 34.06), 12.94, grey, (wall, w, i) => {
      if (i) return [];
      const doors = centres(3, 4.07).map(u => entry(kit, wall, u, 3.17, 5.52, 1.18, 4.06, "round", terra));
      for (const door of doors) {
        door.door = { leaves: 2, wood: terra, lights: .12 };
        door.glass = ["leaded", "#663032"];
        door.transom = 2.2;
      }
      trim(kit, wall, doors, .42);
      arcading(kit, wall, 13, 10.79, 1.12);
      for (const u of [-6.25, -2.06, 2.06, 6.25]) kit.block(wall, u, .47, .91, 6, -.11, .48, stone);
      return [...doors, ...lights([-5.92, -4.91, -2.06, 2.06, 4.91, 5.92], [10.23], .56, 1.44, { head: "round" })];
    });
    hipped(kit, [x - 8.12, 31.34, x + 8.12, 34.06], 12.93, .51, tile, iron, { over: .37 });
    for (const s of [-1, 1]) {
      const u = x + s * 10.65;
      wing(kit, plot(u - 3.94, 24.76, u + 3.94, 33.57), 31.34, grey, (wall, w, i) => {
        const bays = centres(3, 1.54);
        const bells = lights(bays, [24.06], 1.18, 4.46, { head: "round", glass: iron });
        if (!kit.far) {
          trim(kit, wall, bells, .17);
          for (const a of bays) louvres(kit, wall, a, 24.06, 1.18, 4.46, "round", .07, iron);
          for (const y of [22.44, 28.87]) arcading(kit, wall, 6, y, .95);
        }
        for (const y of [21.69, 23.67, 30.69]) kit.block(wall, 0, w + .25, y, y + .28, 0, .27, stone);
        if (i === (s > 0 ? 3 : 1)) return bells;
        return [...bells, ...lights([0], [16.19], .53, 2.59, { head: "round" }),
          ...lights([-.55, .55], [4.46], .71, 2.65, { head: "round" })];
      });
      hipped(kit, [u - 3.94, 24.76, u + 3.94, 33.57], 31.33, .62, tile, iron, { over: 1 });
      cross(kit, facing(u, 29.16, 0, 34.38), 1.72, iron);
      wing(kit, plot(x + s * 10.72 - 1.63, 4.82, x + s * 10.72 + 1.63, 24.81), 10.42, grey, (_, w, i) =>
        i === (s > 0 ? 1 : 3) ? lights(centres(4, 4.58), [3.62], 1.56, 5.4, { head: "round", rows: 3 }) : []);
    }
    wing(kit, plot(-28.72, -33.57, 11.5, -20.78), 11.17, grey, (_, w, i) =>
      i ? lights(centres(i === 2 ? 10 : 3, 3.62), [1.63, 5.23, 8.46], 1.42, 1.87, { rows: 2 }) : []);
    box(kit, [6.47, -3, 21.64], [5.66, 14.75, 10.88], grey, { top: zinc });
    wing(kit, plot(9.23, 15.09, 30.68, 31.09), 12.18, grey, (wall, w, i) => {
      const bays = i % 2 ? centres(4, 3.01) : centres(7, 2.95);
      if (i === 3) return [];
      return [...lights(bays, [6.78, 9.72], 1.25, 1.92, { head: "round" }),
        ...lights(i ? bays : bays.slice(1), [3.49], 1.22, 2.04, { head: "round" }),
        ...(!i ? [entry(kit, wall, bays[0], 1.56, 3.35, .75, 2.29, "round")] : [])];
    });
    hipped(kit, [9.23, 15.09, 30.68, 31.09], 12.16, .23, tile, stone, { over: .21 });
    box(kit, [25.95, -4, 10.88], [9.03, 16.82, 9.01], grey, { top: zinc });
  },
};

export const denis: Site = {
  name: "Église Saint-Denis", origin: [96.35, -1020.41], degrees: 123, roofs: [196], radius: 48,
  build(kit) {
    const x = -11.29, ochre: Finish = ["boards", "#965626"];
    wing(kit, plot(-29.84, -27.38, 7.94, -11.66), 10.71, grey, (_, w, i) => i ?
      lights(centres(i === 2 ? 10 : 4, 3.49), [1.15, 4.77, 8.04], 1.29, 1.92, { rows: 2 }) : []);
    nave(kit, x, 16.45, -17.92, 20.72, 13.31, 21.02, granite, patina,
      lights([-12.41, 12.41], [6.47], 2.51, 5.54, { head: "round", rows: 3 }),
      lights(centres(8, 4.33), [5.03], 1.79, 6.46, { head: "round", rows: 4 }));
    transept(kit, x, 3.42, 22.37, 6.38, 15.76, 20.82, patina);
    kit.lathe([x, 18.19, 3.42], [[8.24, 0], [8.24, 3.59], [.12, 7.06]], 8, patina, { flat: true, phase: 22.5 });
    kit.lathe([x, 10.44, -17.87], [[9.11, 0], [9.11, 4.23], [0, 10.44]], 10, patina, { from: 90, to: 270, flat: true });

    wing(kit, plot(x - 4.26, 20.68, x + 4.26, 26.62), 18.63, granite, (wall, w, i) => {
      if (i) return [];
      arcading(kit, wall, 8, 16.39, 1.02);
      const lightsAbove = lights([-3.16, -.86, .86, 3.16], [10.26], 1.14, 4.68, { head: "round", rows: 4 });
      const main = entry(kit, wall, 0, 4.26, 5.74, 1.16, 6.78, "round", ochre);
      main.door = { wood: ochre, leaves: 4, lights: .29 };
      trim(kit, wall, lightsAbove);
      trim(kit, wall, [main], .49);
      for (const a of [-3.15, 3.15]) kit.block(wall, a, .64, -3, 6.77, .94, 1.69, grey);
      kit.band(wall, arch(0, 1.26, 6.18, 7.11, "round"), 0, .56, 0, 1.67, stone);
      saddle(kit, wall, 3.55, 6.87, 8.91, -.17, 2.13, patina, { edge: stone });
      return [main, ...lightsAbove];
    });
    for (const s of [-1, 1]) {
      const u = x + s * 6.48, tall = s < 0, top = tall ? 31.8 : 22.66;
      wing(kit, plot(u - 2.61, 21.69, u + 2.61, 27.16), top, grey, (wall, w, i) => {
        const bells = lights(centres(3, 1.13), [19.59], .83, tall ? 6.13 : 2.13, { head: "round", glass: iron });
        for (const y of [18.23, top - .53]) kit.block(wall, 0, w + .36, y, y + .38, -.03, .27, stone);
        if (tall) {
          kit.panel(wall, circle(0, 28.43, 1.31), iron, .05);
          kit.band(wall, circle(0, 28.43, 1.29), 0, .25, 0, .24, stone, { closed: true });
          kit.block(wall, 0, .1, 28.43, 29.42, .08, .16, tin);
          kit.block(wall, .34, .68, 28.39, 28.49, .09, .17, tin);
        }
        trim(kit, wall, bells, .13);
        for (const a of [-2.13, 2.13]) kit.block(wall, a, .39, 18.46, top + .55, 0, .21, granite);
        if (i) return bells;
        const door = entry(kit, wall, 0, 1.98, 4.37, 1.09, 3.37, "round", ochre);
        trim(kit, wall, [door], .23);
        return [door, ...bells, ...lights([0], [9.48], .69, 5.76, { head: "round" })];
      });
      kit.lathe([u, top - .1, 24.43], [[3.73, 0], [2.72, 1.03], [.11, tall ? 5.14 : 2.88]], 4, patina, { flat: true, phase: 45 });
      cross(kit, facing(u, 24.43, 0, top + (tall ? 4.99 : 2.75)), 1.44, iron);
    }
    box(kit, [8.16, -4, 21.26], [11.98, 10.52, 5.54], grey, { top: patina });
    wing(kit, plot(14.12, 9.91, 33.68, 27.55), 13.41, granite, (wall, w, i) => {
      const row = centres(i % 2 ? 4 : 5, 3.64);
      kit.block(wall, 0, w, 12.22, 12.57, 0, .19, stone);
      return [...lights(row, [5.67, 9.54], 1.49, 2.37, { leaves: 2, rows: 2 }),
        ...lights(i ? row : row.filter(x => x), [1.53], 1.49, 2.37, { leaves: 2 }),
        ...(!i ? [entry(kit, wall, 0, 1.84, 3.36, 1.01, 3.25, "round")] : [])];
    });
  },
};

function mansard(kit: Kit, left: number, right: number, z: number, eave: number, count: number, centre = false) {
  const tinwork: Finish = ["metal", "#777879"];
  const cream: Finish = ["paint", "#ede7d8"];
  const top = eave + 3.64;
  tiers(kit, [{ y: eave - .13, plan: plot(left - .11, 15.64, right + .11, z + .31) },
    { y: top, plan: plot(left + .62, 16.57, right - .62, z - 1.01) }], tinwork);
  const face = facing((right + left) / 2, z);
  kit.block(face, 0, right - left + .34, eave - .58, eave, 0, .42, stone);
  for (const a of centres(count, (right - left) / count)) {
    const w = centre ? 3.5 : 1.53, h = centre ? 3.44 : 2.64;
    kit.block(face, a, w, eave, eave + h, -1.05, .19, cream);
    kit.panel(face, rect(a - w / 2 + .21, eave + .19, a + w / 2 - .21, eave + h - .34), glass, .24);
    if (!kit.far) for (const x of centre ? [-.52, .52] : [0])
      kit.block(face, a + x, .11, eave + .07, eave + h, .22, .34, cream);
    const hood = face.move(a, 0, .25);
    kit.panel(hood, [[-w / 2, eave + h], [w / 2, eave + h], [0, eave + h + w * .31]], cream);
    saddle(kit, hood, w / 2, eave + h, eave + h + w * .31, -1.86, .18, tinwork, { edge: cream, over: .14 });
  }
}

export const sacrement: Site = {
  name: "Sanctuaire du Saint-Sacrement", origin: [640.4, -746.67], degrees: 122.2, roofs: [244], radius: 52,
  build(kit) {
    const red: Finish = ["brick", "#964e3c"];
    const x = 12.24;
    const stonework: Finish = ["rockface", "#a79888"];
    wing(kit, plot(-1.11, -28.93, 25.17, -17.48), 13.24, stonework, (_, w, i) =>
      i ? lights(centres(i === 2 ? 7 : 3, 3.61), [1.43, 5.68, 9.63], 1.81, 2.43, { rows: 2, leaves: 2 }) : []);
    kit.lathe([x, 12.91, -17.42], [[7.97, 0], [7.97, 4.83]], 18, grey);
    kit.lathe([x, 17.73, -17.42], [[8.09, 0], [0, 3.99]], 18, tin);
    nave(kit, x, 9.57, -17.52, 21.02, 17.24, 21.81, grey, tin, [],
      [...lights(centres(7, 4.48), [6.78], 2.3, 8.24, { head: "round", glass: leaded, rows: 5, leaves: 2 }),
        ...lights(centres(7, 4.48), [1.02], 1.86, 2.9, { rows: 2 })]);
    for (const s of [-1, 1]) {
      const side = facing(x + s * 9.57, 1.75, s * 90);
      for (const a of centres(8, 4.48)) kit.block(side, a, .76, -3, 13.24, -.05, .77, stonework);
      box(kit, [x + s * 12.71, -3, 6.82], [6.47, 10.23, 4.34], stonework, { top: zinc });
    }
    // The chapel bell sits on a square drum just behind the three paired dormers.
    wing(kit, plot(x - 1.97, 18.97, x + 1.97, 22.91), 25.41, tin, () =>
      lights([0], [21.89], 1.74, 2.91, { head: "round", glass: iron }));
    kit.lathe([x, 25.39, 20.94], [[3.22, 0], [1.49, 2.1], [.09, 5.06]], 4, zinc, { flat: true, phase: 45 });
    cross(kit, facing(x, 20.94, 0, 30.35), 1.41, iron);
    box(kit, [-18.84, -4, 12.82], [9.16, 18.43, 5.33], stonework, { top: zinc });

    for (const [left, right, n, eave] of [[-38.63, -23.35, 5, 8.29], [-23.35, 3.4, 8, 11.88], [21.81, 38.68, 5, 11.88]]) {
      const low = left < -30;
      wing(kit, plot(left, 15.32, right, 28.01), eave, low ? red : stonework, (wall, w, i) => {
        if ((i === 1 && right < 30) || (i === 3 && !low)) return [];
        const row = centres(i % 2 ? 4 : n, w / (i % 2 ? 4 : n));
        const doors = !i && !low ? [entry(kit, wall, row.at(-1)!, 1.58, 2.82, .92, 2.49)] : [];
        for (const h of low ? [3.83] : [3.83, 7.58]) kit.block(wall, 0, w, h, h + .16, -.14, .1, stone);
        return [...doors, ...lights(doors.length ? row.slice(0, -1) : row, [1.14], 1.26, 2.16, { rows: 2 }),
          ...lights(row, low ? [4.85] : [4.85, 8.36], 1.26, 2.15, { rows: 2 })];
      });
      mansard(kit, left, right, 28.01, eave, n);
    }
    wing(kit, plot(3.39, 15.31, 21.82, 28.82), 12.48, stonework, (wall, w, i) => {
      if (i) return [];
      const windows = lights([-7.51, -4.91, -1.02, 1.02, 4.91, 7.51], [4.9, 8.66], 1.23, 2.23, { rows: 2 });
      const doors = centres(3, 1.81).map(u => entry(kit, wall, u, 1.47, 3.21, 1.06, 1.81));
      for (const u of [-3.11, 3.11]) kit.block(wall, u, .54, .23, 4.38, .85, 1.67, stone);
      kit.block(wall, 0, 7.51, 4.23, 4.63, -.04, 2.04, stone);
      trim(kit, wall, windows, .14);
      return [...windows, ...doors, ...lights([-7.51, -4.91, 4.91, 7.51], [1.14], 1.21, 2.14)];
    });
    mansard(kit, 3.4, 21.82, 28.82, 12.48, 3, true);
  },
};
