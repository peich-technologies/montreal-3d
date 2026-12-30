import type { Site } from "../index.ts";
import { arch, circle, facing, rect, type Finish, type Frame, type Kit, type P2, type P3 } from "../kit.ts";
import { box, column, cross, figure, handrail, hipped, masonry, mouldings, plot, row, saddle, steps, type Light } from "../parts.ts";

const stone: Finish = ["limestone", "#b6b2aa"];
const trim: Finish = ["limestone", "#cac4b8"];
const base: Finish = ["ashlar", "#a39d94"];
const rough: Finish = ["rockface", "#928e89"];
const shadow: Finish = ["ashlar", "#69635d"];
const copper: Finish = ["copper", "#78a197"];
const folded: Finish = ["patina", "#577f77"];
const glass: Finish = ["leaded", "#36404b"];
const bronze: Finish = ["metal", "#342f2b"];
const oak: Finish = ["boards", "#562e27"];
const dark: Finish = ["paint", "#282b2b"];
const dressing = { depth: 0.32, glass, frame: trim, sill: stone };
const front = facing(0, 35.7);
const sides = [-1, 1];

function oculus(kit: Kit, wall: Frame, x: number, y: number, r: number) {
  const loop = circle(x, y, r, kit.sides(24));
  kit.panel(wall, loop, glass, 0.035);
  if (kit.far) return;
  kit.band(wall, loop, 0, 0.19, 0, 0.14, stone, { closed: true });
  if (kit.fine && r > 0.75) {
    for (let i = 0; i < 6; i++) {
      const t = i * Math.PI / 3;
      kit.band(wall, circle(x + 0.66 * r * Math.sin(t), y + 0.66 * r * Math.cos(t), 0.32 * r, 12), 0, 0.055, 0.04, 0.1, base, { closed: true });
    }
  }
}

// The western views show two storeys of openings divided by a stone belt.
function bays(kit: Kit, wall: Frame, width: number, count: number, bottom = -2) {
  const openings: Light[] = [];
  row(-width / 2, width / 2, width / count, (x) => {
    if (bottom < 0) openings.push({ at: [x, 4.7, 1.65, 6.6], head: "round", leaves: 2, rows: 4 });
    oculus(kit, wall, x, 16.5, Math.min(1.2, width / count * 0.23));
  });
  masonry(kit, wall, rect(-width / 2, bottom, width / 2, 20.9), rough, openings, dressing);
  if (kit.far) return;
  row(-width / 2, width / 2, width / count, (x) => {
    kit.block(wall, x, 0.83, bottom, 20.4, -0.04, 0.29, rough);
    kit.block(wall, x, 1.05, 19.75, 20.2, 0, 0.39, stone);
  }, true);
  if (bottom < 0) {
    kit.block(wall, 0, width, -2, 2.6, -0.04, 0.23, base);
    kit.block(wall, 0, width, 12.45, 12.76, -0.04, 0.35, stone);
  }
}

function transept(kit: Kit, s: number) {
  const end = facing(s * 20.35, -2.85, s * 90);
  bays(kit, end, 22.3, 4);
  const chapel = end.move(0, 0, -0.94);
  const radius = 5.15;
  for (const angle of [-72, -36, 0, 36, 72]) {
    const wall = chapel.turn(angle).move(0, 0, radius);
    const half = radius * Math.tan(Math.PI / 10);
    masonry(kit, wall, rect(-half, -2, half, 12.8), rough, [
      { at: [0, 2.35, 1.04, 2.2] }, { at: [0, 7.4, 1.03, 3.4], head: "round" },
    ], dressing);
    if (!kit.far) kit.block(wall, -half, 0.48, -2, 12.8, -0.15, 0.19, rough);
  }
  const c = radius / Math.cos(Math.PI / 10);
  kit.lathe(chapel.o, [[c, 12.25], [c + 0.38, 12.67], [c + 0.38, 12.89]], 10, stone, { phase: 18, flat: true });
  kit.lathe(chapel.o, [[c + 0.42, 12.88], [3.2, 14.9], [0, 15.9]], 10, copper, { phase: 18, flat: true });
  // The small side entrance stands forward of the transept.
  const x = 20.05 * s;
  box(kit, [x, -2, 10.83], [5.05, 14.4, 5.64], rough);
  hipped(kit, [x - 2.52, 8, x + 2.52, 13.65], 12.4, 0.72, copper, folded, { over: 0.24 });
  const side = facing(x + 2.54 * s, 10.83, s * 90);
  const floor = kit.ground(side.o[0], side.o[2]) + 1.1;
  kit.block(side, 0, 2.75, floor, floor + 3.4, 0, 0.15, stone);
  kit.panel(side, rect(-1, floor, 1, floor + 2.95), oak, 0.16);
  if (kit.fine) kit.block(side, 0, 0.09, floor, floor + 2.95, 0.15, 0.19, bronze);
  oculus(kit, side, 0, 8.8, 0.54);
  steps(kit, side.move(0, 0, 0.24), -1.55, 1.55, floor, 7, 0.16, 0.27, base);
  for (const a of sides) handrail(kit, [side.at(a * 1.4, floor, 0.2), side.at(a * 1.4, floor - 1.14, 2.15)], 0.86, bronze);
}

function nave(kit: Kit) {
  for (const s of sides) {
    bays(kit, facing(s * 12.45, 16.75, 90 * s), 16.9, 3);
    bays(kit, facing(s * 12.45, -20, 90 * s), 12, 2, 13.7);
    bays(kit, facing(s * 16.4, 8.3), 7.9, 2);
    bays(kit, facing(s * 16.4, -14, 180), 7.9, 2);
    transept(kit, s);
  }
  box(kit, [0, -2, -14.55], [24.9, 16, 1.14], rough, { bevel: 0 });
  const axis = facing(0, -26, 180);
  const half = 12.45 * Math.tan(Math.PI / 16);
  for (let i = -3.5; i <= 3.5; i++)
    bays(kit, axis.turn(i * 22.5).move(0, 0, 12.45 * Math.cos(Math.PI / 16)), half * 2 * Math.cos(Math.PI / 16), 1, 13.7);
  const fan = { from: 90, to: 270, flat: true };
  kit.lathe(axis.o, [[12.45, 20], [12.95, 20.55], [12.95, 20.72]], 8, stone, fan);
  kit.lathe(axis.o, [[12.95, 20.62], [0, 30.8]], 8, copper, fan);
  saddle(kit, facing(0, 0), 12.45, 20.96, 30.8, -26, 25.2, copper, { seams: 0.85, edge: folded, over: 0.5 });
  // Above the towers' shared terrace the roof widens and rises to meet the pediment.
  for (const s of sides) {
    const sheet: P3[] = [[s * 10.1, 28.28, 35.3], [s * 3.2, 28.28, 25.1], [0, 30.8, 25.1], [0, 33.1, 35.3]];
    kit.face(s > 0 ? sheet : sheet.reverse(), copper);
  }
  hipped(kit, [-20.35, -14, 20.35, 8.3], 20.85, 0.83, copper, folded);
  for (const plan of [plot(-12.45, -26, 12.45, 25), plot(-20.35, -14, 20.35, 8.3)])
    kit.course(plan, 20, mouldings.cornice(0.58, 0.78), stone, { closed: true });
}

function belfry(kit: Kit, u: number) {
  const axis = facing(u, 28.7);
  const octagon = (profile: P2[], f: Finish) =>
    kit.lathe(axis.o, profile.map(([r, y]) => [r / Math.cos(Math.PI / 8), y]), 8, f, { flat: true, phase: 22.5, soft: false });
  const half = 4.15 * Math.tan(Math.PI / 8);
  for (let turn = 0; turn < 360; turn += 45) {
    const wall = axis.turn(turn).move(0, 0, 4.15);
    masonry(kit, wall, rect(-half, -2, half, 10.2), base, [
      { at: [0, 4.55, 1.03, 2.26], head: "round" },
    ], dressing);
    masonry(kit, wall, rect(-half, 10.2, half, 27.75), stone, [
      { at: [0, 13.8, 1.33, 6.1], head: "round", rows: 5 },
    ], dressing);
    oculus(kit, wall, 0, 22.5, 0.57);
    if (!kit.far) {
      kit.band(wall, arch(0, 13.78, 1.33, 6.12), 0, 0.25, 0, 0.12, trim);
      kit.block(wall, 0, 0.31, 19.86, 20.52, 0, 0.25, trim);
      kit.block(wall, 0, 0.34, 23.04, 23.6, 0, 0.22, trim);
    }
  }
  octagon([[4.15, 9.82], [4.6, 10.38], [4.6, 10.54], [4.15, 10.54]], trim);
  octagon([[4.15, 26.2], [4.28, 26.77], [4.95, 27.38], [4.95, 27.82], [3.6, 27.82]], stone);
  octagon([[4.99, 27.81], [4.99, 28], [3.57, 28], [3.57, 29.6], [3.14, 30.4], [2.85, 30.4]], folded);
  const n = kit.sides(40);
  kit.lathe(axis.o, [[3.25, 29.85], [3.15, 30.4], [3.22, 30.9], [3.22, 31.12], [0, 31.12]], n, copper);
  for (let i = 0; i < 12; i++) {
    const col = axis.turn(i * 30 + 15);
    const foot = col.at(0, 31.06, 2.67);
    if (kit.fine) column(kit, foot, 4.86, 0.295, trim, { plain: true });
    else kit.lathe(foot, [[0.32, 0], [0.32, 4.86]], 6, stone);
    if (kit.fine) {
      kit.block(col, 0, 0.48, 29.55, 30.74, 3.04, 3.36, folded);
      const chain = axis.turn(i * 30);
      kit.tube([chain.at(-0.81, 30.38, 3.19), chain.at(-0.55, 29.95, 3.32), chain.at(0, 29.83, 3.43),
        chain.at(0.55, 29.95, 3.32), chain.at(0.81, 30.38, 3.19)], 0.09, copper, 6);
    }
  }
  kit.lathe(axis.o, [[1.45, 31.1], [1.45, 35.94]], 12, dark);
  kit.lathe(axis.o, [[0, 35.87], [3, 35.87], [3.35, 36.35], [3.35, 36.56]], n, stone);
  const dome: P2[] = [[3.48, 36.53], [3.48, 36.88], [3.26, 36.96], [3.05, 37.86], [2.52, 38.73], [1.62, 39.37], [0.55, 39.7], [0, 39.78]];
  kit.lathe(axis.o, dome, n, copper);
  if (!kit.far) {
    for (let angle = 0; angle < 360; angle += 22.5)
      kit.tube(dome.slice(2).map(([r, y]) => axis.turn(angle).at(0, y, r)), 0.045, folded, 5);
  }
  cross(kit, axis.move(0, 39.67), 2.55, bronze, { t: 0.078, flare: 0.9 });
}

function pediment(kit: Kit, wall: Frame, half: number, rise: number) {
  const rim: P2[] = [[-half, 0], [0, rise], [half, 0]];
  kit.slab(wall, rim, -1.4, 0, stone, { back: true });
  kit.band(wall, rim, 0, 0.35, -1.45, 0.44, trim);
  kit.band(wall, rim, 0.35, 0.45, -1.5, 0.52, folded);
  kit.band(wall.turn(180), rim, 0, 0.45, 1.39, 1.48, folded);
  if (kit.fine) {
    row(-half + 0.7, half - 0.7, 0.55, (a) => {
      const y = (1 - Math.abs(a) / half) * rise;
      kit.block(wall, a, 0.21, y - 0.26, y, -0.1, 0.29, base);
    });
  }
}

function facade(kit: Kit) {
  box(kit, [0, -2, 29.05], [28.8, 30.2, 7.88], stone, { top: copper });
  for (const s of sides) {
    kit.panel(facing(14.4 * s, 34.3, s * 90), rect(-1.4, -2, 1.4, 28.2), stone);
  }
  const lights: Light[] = [{ at: [0, 12, 3.28, 11.83], head: "round", leaves: 3, rows: 8 }];
  for (const s of sides) lights.push({ at: [5.4 * s, 12.1, 1.1, 9.6], head: "round", leaves: 2, rows: 6 });
  masonry(kit, front, rect(-14.4, 10.4, 14.4, 28.25), stone, lights, dressing);
  for (const x of [-5.4, 0, 5.4]) {
    const top = x ? 21.7 : 23.83;
    const w = x ? 1.1 : 3.28;
    if (!kit.far) {
      kit.band(front, arch(x, 12.2, w, top - 12.2), 0, 0.23, 0, 0.15, trim);
      kit.slab(front, [[x - 0.27, top - 0.1], [x + 0.27, top - 0.1], [x + 0.68, top + 1.45], [x - 0.68, top + 1.45]], 0.01, 0.32, trim);
    }
  }
  if (!kit.far) {
    kit.band(front, circle(0, 22.15, 1.6, kit.sides(32)), 0, 0.14, -0.25, 0.1, trim, { closed: true });
    kit.block(front, 0, 0.08, 20.56, 23.7, -0.23, 0.12, trim);
    kit.block(front, 0, 3.15, 22.1, 22.2, -0.23, 0.12, trim);
  }
  for (const s of sides) {
    for (const a of [3.2, 7.9, 9.3, 12.4, 13.8]) {
      const x = a * s;
      kit.block(front, x, 0.94, 11.4, 25.85, -0.01, 0.37, trim);
      kit.block(front, x, 1.34, 25.55, 26.15, -0.03, 0.62, trim);
      if (kit.fine) {
        for (const t of [-0.4, 0, 0.4]) {
          kit.slab(front, [[x + t, 24.99], [x + t - 0.23, 25.89], [x + t + 0.23, 25.89]], 0.34, 0.59, base);
          kit.slab(front, circle(x + t, 25.76, 0.165, 10), 0.52, 0.69, stone);
        }
      }
    }
  }
  const plan = plot(-14.4, 26, 14.4, 35.7);
  kit.course(plan, 26.08, mouldings.cornice(0.6, 0.46), trim, { closed: true });
  kit.course(plan, 27.06, mouldings.cornice(1.03, 1.11), stone, { closed: true });
  box(kit, [0, 28.14, 30.85], [31, 0.22, 11.81], folded);
  pediment(kit, front.move(0, 28.31, 0.81), 10, 4.74);
  cross(kit, front.move(0, 33.36, 0.75), 2.31, bronze, { t: 0.079, flare: 0.7 });
}

function portico(kit: Kit) {
  const doors: Light[] = [-6.15, 0, 6.15].map((x) => ({
    at: [x, 2.1, x ? 3.14 : 3.84, 6.34], head: "round", transom: 2.9,
    door: { wood: oak, frame: bronze, leaves: 2, panels: 3, lights: 0.3 },
  }));
  for (const s of sides) {
    doors.push({ at: [s * 10.97, 4.55, 1.04, 2.26], head: "round" });
    const x = s * 13.17;
    kit.panel(front, arch(x, 4.51, 1.15, 2.3), shadow, 0.045);
    kit.block(front, x, 1.43, 4.12, 4.52, -0.01, 0.47, trim);
    if (!kit.far) figure(kit, front.move(x, 4.52, 0.23), 1.79, stone);
  }
  masonry(kit, front, rect(-14.4, -2, 14.4, 10.4), base, doors, { ...dressing, depth: 1.45, reveal: shadow });
  for (const { at: [x, y, w, h] } of doors) {
    if (!kit.far) kit.band(front, arch(x, y, w, h), 0, 0.27, 0, 0.16, stone);
  }
  kit.block(front, 0, 28.8, -2, 2.05, -0.25, 0.22, stone);
  kit.block(front, 0, 29.56, 10.03, 10.57, -0.1, 0.67, trim);
  const floor = 2.13;
  box(kit, [0, -2, 36.77], [20.8, floor + 2, 2.76], base);
  const stairs = facing(0, 38.14);
  // The sidewalk slopes down by about one metre between the outer columns.
  const run = 4.35;
  const rails = [-10.4, -5.02, -2.05, 2.05, 5.02, 10.4];
  for (let i = 0; i < rails.length - 1; i++) {
    const a = rails[i], b = rails[i + 1];
    const drop = floor - kit.ground((a + b) / 2, 38.14 + run) + 0.13;
    const count = Math.round(drop / 0.178);
    steps(kit, stairs, a, b, floor, count, drop / count, run / count, stone);
    handrail(kit, [stairs.at(a + 0.08, floor, 0), stairs.at(a + 0.08, floor - drop, run)], 0.94, bronze);
    if (i === rails.length - 2)
      handrail(kit, [stairs.at(b - 0.08, floor, 0), stairs.at(b - 0.08, floor - drop, run)], 0.94, bronze);
  }
  for (const s of sides) {
    for (const a of [3.375, 8.925])
      box(kit, [a * s, floor, 37.21], [2.79, 0.99, 1.69], base);
    for (const a of [2.65, 4.1, 8.2, 9.65])
      column(kit, [s * a, 3.12, 37.21], 6.56, 0.48, trim);
  }
  kit.block(front, 0, 21.1, 9.63, 11.42, -0.1, 2.51, stone);
  for (const [y, d] of [[9.63, 2.62], [10.04, 2.61], [11.33, 2.82], [11.72, 2.95]])
    kit.block(front, 0, 21.72, y, y + 0.23, -0.06, d, trim);
  kit.block(front, 0, 20.6, 11.5, 13.12, 0, 1.78, stone);
  kit.block(front, 0, 20.94, 13.12, 13.34, 0, 1.94, folded);
  pediment(kit, front.move(0, 11.89, 2.57), 5, 2.36);
  if (kit.far) return;
  for (const a of [-9.65, -8.2, -4.1, -2.65, 2.65, 4.1, 8.2, 9.65])
    kit.band(front, circle(a, 10.81, 0.23, 14), 0, 0.08, 2.51, 2.61, base, { closed: true });
  for (const a of [-8.45, -3.45, 0, 3.45, 8.45]) {
    const y = a ? 13.3 : 14.61;
    kit.block(front, a, 1.04, y - 0.07, y + 0.28, 0.86, 1.91, base);
    figure(kit, front.move(a, y + 0.28, 1.46), a ? 1.86 : 2.17, trim, { arms: a ? "folded" : "raised" });
  }
}

export const baptiste: Site = {
  name: "Église Saint-Jean-Baptiste",
  origin: [780.415, -316.646],
  degrees: -57,
  radius: 45,
  roofs: [62],
  // The presbytery and the north end of the block share this municipal roof.
  party: { side: "rear", at: -15.05 },
  build(kit) {
    nave(kit);
    facade(kit);
    portico(kit);
    for (const s of sides) belfry(kit, 14.1 * s);
  },
};
