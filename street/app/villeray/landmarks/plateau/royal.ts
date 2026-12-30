import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { floor, lobby, signpost, swingDoors } from "../metro.ts";
import { box, plot } from "../parts.ts";

const frame: Finish = ["metal", "#282c30"],
  reveal: Finish = ["paint", "#161e23"],
  cast: Finish = ["limestone", "#b2aca0"],
  edge: Finish = ["metal", "#87888a"],
  sheet: Finish = ["gravel", "#d2d1cd"],
  paving: Finish = ["tile", "#bbb8b1"];
const glass = ["#374b51", "#41575d", "#36484d", "#405459", "#42595b"];

// u runs towards Rivard, v towards avenue du Mont-Royal. The glazed entrance
// sits under a metre of overhang between the centre pier and the end pane.
const hall: P2[] = [
  [-9.21, 13], [1.35, 13], [1.35, 12], [12.37, 12], [12.37, -12.2],
  [-7.94, -12.2], [-7.94, -0.6], [-9.21, -0.6],
];

/** The sheet folds down to the rear corner by Rivard. */
function height(u: number, v: number) {
  return 5.78 - 1.62 * Math.max(0, Math.min(1, (u - 1) / 11.37, (-v - 0.6) / 5.5));
}

function roof(kit: Kit) {
  const at = ([u, v]: P2, d = 0): P3 => [u, height(u, v) + d, v];
  const planes: P2[][] = [
    [[-9.21, 13], [12.37, 13], [12.37, -0.6], [1, -0.6], [1, -12.2], ...hall.slice(5)],
    [[1, -0.6], [12.37, -0.6], [12.37, -6.1]],
    [[1, -0.6], [12.37, -6.1], [12.37, -12.2], [1, -12.2]],
  ];
  planes.forEach((points, i) => {
    kit.face(points.map((p) => at(p)), i ? ["gravel", "#8b8b88"] : sheet);
    if (kit.fine) kit.face(points.map((p) => at(p, -0.34)).reverse(), ["boards", "#9d8f7f"]);
  });
  const rim: P2[] = [[-9.21, 13], [12.37, 13], [12.37, -0.6], [12.37, -6.1], [12.37, -12.2], [1, -12.2], ...hall.slice(5)];
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % rim.length];
    kit.face([at(p, -0.34), at(q, -0.34), at(q), at(p)], frame);
    if (!kit.far) {
      const wall = between(p, q);
      const trim = (r: P2, h: number) => wall.at(reach(p, r), height(...r) + h, 0.035);
      kit.face([trim(p, -0.2), trim(q, -0.2), trim(q, -0.055), trim(p, -0.055)], edge);
    }
  });
  if (!kit.fine) kit.face(plot(1.35, 12, 12.37, 13).reverse().map((p) => at(p, -0.34)), cast);

  // The planted vault rises over the stairs. Its glazed end faces Rivard.
  const vault: P2[] = [[10.05, 5.8], [8.15, 7.04], [7.45, 7.2], [6.45, 7.17], [0.1, 5.8]];
  const west = facing(0.65, 0, 90), east = facing(-7.8, 0, -90);
  const end = (v: number, h: number) => west.at(-v, h);
  kit.face(vault.map(([v, h]) => end(v, h)).reverse(), ["hall", "#29393f"]);
  kit.face(vault.map(([v, h]) => east.at(v, h)), frame);
  for (let i = 1; i < vault.length; i++) {
    const [v, y] = vault[i - 1], [z, h] = vault[i];
    kit.face([east.at(v, y), end(v, y), end(z, h), east.at(z, h)], ["gravel", i === 1 ? "#748237" : "#919049"]);
    if (kit.far) continue;
    for (const u of [-7.8, 0.65]) kit.face([[u - 0.1, y + 0.025, v], [u + 0.1, y + 0.025, v], [u + 0.1, h + 0.025, z], [u - 0.1, h + 0.025, z]], frame);
    kit.face([[0.69, y, v], [0.69, y - 0.15, v], [0.69, h - 0.15, z], [0.69, h, z]], frame);
  }
  if (!kit.far) {
    for (const [v, y] of [[8.1, 6.94], [6.5, 7.1], [4.9, 6.78], [3.3, 6.39]]) kit.block(west, -v, 0.085, 5.78, y, 0, 0.04, frame, 0);
    for (const [u0, v0, u1, v1] of [[1, 8.4, 12.1, 10.4], [-7, -8.9, 0.65, -4.9], [-7, -11.9, 0.65, -11.1]]) {
      kit.face(plot(u0, v0, u1, v1).map(([u, v]) => [u, 5.8, v]), ["gravel", "#777778"]);
    }
  }
}

/** Full-height glass, with the concrete structure visible behind it. */
function curtain(kit: Kit, a: P2, b: P2, count: number, piers: number[] = []) {
  const wall = between(a, b), width = reach(a, b);
  const top = (x: number) => height(...a) + (height(...b) - height(...a)) * x / width - 0.34;
  const bays = kit.far ? 1 : count;
  for (let i = 0; i < bays; i++) {
    const x = width * i / bays, end = width * (i + 1) / bays;
    const pane: P2[] = [[x, -0.5], [end, -0.5], [end, top(end)], [x, top(x)]];
    if (kit.fine) kit.pane(pane.map(([u, y]) => wall.at(u, y)), "#afc6c3");
    else kit.panel(wall, pane, lobby(i, glass));
  }
  if (kit.far) return;
  const sill = (x: number) => {
    const [u, , v] = wall.at(x, 0);
    return kit.ground(u, v) + 0.195;
  };
  kit.panel(wall, [[0, -0.5], [width, -0.5], [width, sill(width)], [0, sill(0)]], frame, 0.04);
  for (let i = 0; i <= count; i++) {
    const x = width * i / count;
    kit.block(wall, x, i === 0 || i === count ? 0.12 : 0.052, -0.5, top(x), -0.16, 0.025, frame, 0);
  }
  for (const x of piers) kit.block(wall, x, 0.92, -0.5, top(x), -0.78, kit.fine ? -0.34 : 0.01, cast, 0);
}

/** Visible from the square through the full-height glazing. */
function fareHall(kit: Kit) {
  const lit: Finish = ["hall", "#394b52"];
  box(kit, [0.9, -0.24, 0.5], [0.38, 5.67, 21.9], cast);
  box(kit, [-4.2, -0.25, -1.8], [9.9, 5.68, 2.5], reveal);
  box(kit, [5.85, 0, -4.1], [9.45, 3.45, 3.1], lit);
  box(kit, [2.3, 0, 2.1], [2.35, 2.7, 3.1], lit);
  box(kit, [2.3, 2.7, 2.1], [2.55, 0.19, 3.25], frame);
  for (const x of [-8, -4, -1.3, 2.3, 6.5, 10.4]) {
    box(kit, [x, 5.29, 6.4], [0.13, 0.1, 10], ["paint", "#f8ecca"], { under: true });
  }
  for (let i = 0; i < 7; i++) {
    const x = 3.9 + i * 1.14;
    box(kit, [x, 0.05, 2.1], [0.27, 1.21, 1.9], edge);
    box(kit, [x, 1.26, 2.1], [0.29, 0.1, 1.93], frame);
    box(kit, [x, 1.37, 2.76], [0.24, 0.11, 0.46], ["paint", "#3469a2"]);
  }
  for (const x of [-7.65, -3.2]) {
    box(kit, [x, 0, 4.7], [0.3, 1.22, 8.9], frame);
    box(kit, [x, 1.22, 4.7], [0.33, 0.08, 8.96], edge);
  }
  box(kit, [6.9, 3.14, 2], [7.65, 0.29, 0.21], reveal);
  box(kit, [6.9, 3.31, 2.11], [7.63, 0.09, 0.025], ["paint", "#f18435"], { bevel: 0 });
}

/** A screen of standing fins over the service rooms. */
function fins(kit: Kit, a: P2, b: P2, n: number) {
  const wall = between(a, b), width = reach(a, b);
  kit.panel(wall, [[0, 0], [width, 0], [width, height(...b) - 0.34], [0, height(...a) - 0.34]], reveal, 0.035);
  if (kit.far) return;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    kit.block(wall, width * t, 0.067, 0, height(...a) * (1 - t) + height(...b) * t - 0.34, 0.03, 0.22, edge, 0);
  }
}

function entrances(kit: Kit) {
  for (const [u, v, angle, width] of [[4.05, 12, 0, 3.4], [7.55, 12, 0, 3.4], [-7.94, -6.87, -90, 1.88], [-4.19, -12.2, 180, 1.88]]) {
    const wall = facing(u, v, angle, kit.ground(u, v) + 0.125);
    swingDoors(kit, wall, 0, 0, width, 2.44, 0.065, "MONT-ROYAL");
    if (kit.fine) kit.panel(wall, rect(-0.68, 2.27, -0.59, 2.36), ["paint", "#f58629"], 0.13);
  }
  if (!kit.far) {
    const front = facing(1.35, 13);
    kit.block(front, 0, 0.34, -0.4, 5.46, -1.18, 0.035, cast);
    kit.block(front, 10.95, 0.14, -0.4, 5.46, -1.07, 0, frame, 0);
    kit.block(front, 5.55, 10.8, 2.97, 3.04, -1.02, -0.88, frame, 0);
  }
}

function square(kit: Kit) {
  const ground: P2[] = [[-12.1, 35.3], [32, 34.95], [33.8, 33], [33.8, -18.7], [31, -21.8], [27, -23.85], [-6, -23.85], [-10, -22.95], [-12.1, -19.4], [-13.2, -14], [-13.2, 31]];
  floor(kit, ground, paving, { w: 2.4, lift: 0.115 });
  signpost(kit, -8.5, 33.3, 0, { foot: false });
  if (kit.far) return;
  box(kit, [-8.5, kit.ground(-8.5, 33.3), 33.3], [0.24, 0.31, 0.24], edge);
  for (const [start, end] of [[-15.5, 10.2], [16.8, 30.5]]) {
    floor(kit, plot(21.8, start, 32.25, end), ["gravel", "#665540"], { lift: 0.17 });
    for (const x of [21.8, 32.25]) {
      const segments = Math.ceil((end - start) / 2.5);
      for (let i = 0; i < segments; i++) {
        const length = (end - start) / segments, z = start + (i + 0.5) * length;
        const h = kit.ground(x, z);
        box(kit, [x, h - 0.1, z], [0.48, 0.57, length], cast, { bevel: 0 });
        box(kit, [x, h + 0.47, z], [0.53, 0.075, length - 0.012], ["boards", "#946643"], { bevel: 0 });
      }
    }
  }
  for (const v of [14.8, 17.6, -13.4]) floor(kit, plot(-9.1, v, 12.35, v + 0.22), frame, { lift: 0.155 });
}

export const royal: Site = {
  name: "Métro Mont-Royal",
  origin: [610, -689],
  degrees: 123,
  radius: 48,
  roofs: [776],
  // OpenStreetMap way 143508465 v11 includes the extension towards Rivard.
  surveyBounds: [592.347, -703.785, 624.557, -672.026],
  closed: [hall],
  build(kit) {
    square(kit);
    roof(kit);
    curtain(kit, hall[0], hall[1], 7, [1, 8.8]);
    curtain(kit, hall[2], hall[3], 7);
    curtain(kit, hall[3], [12.37, -0.6], 9, [2, 7.7, 10.9]);
    curtain(kit, [12.37, -0.6], [12.37, -6.1], 4);
    curtain(kit, [12.37, -6.1], hall[4], 4, [0.85, 4.9]);
    curtain(kit, hall[4], [1, -12.2], 7, [1]);
    curtain(kit, [1, -12.2], hall[5], 6, [7.8]);
    curtain(kit, hall[5], hall[6], 8);
    curtain(kit, hall[7], hall[0], 9);
    kit.panel(between(hall[6], hall[7]), rect(0, -0.5, 1.27, 5.44), cast);
    fins(kit, [3.75, -12.2], [-1.3, -12.2], 21);
    fins(kit, [-9.21, 3.6], [-9.21, 8.3], 19);
    if (kit.fine) kit.sheltered(() => fareHall(kit));
    entrances(kit);
  },
};
