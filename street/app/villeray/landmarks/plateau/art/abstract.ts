import { facing, inset, type P2, type P3, type Finish } from "../../kit.ts";
import { artwork, dark, granite, box, plinth } from "./materials.ts";

export const colours = artwork("Neuf couleurs au vent", [843.5, 955.7], 89, 15, (k) => {
  const palette = ["#212325", "#284088", "#f4c621", "#b33b41", "#398450"];
  for (let i = -4; i <= 4; i++) {
    const x = i * 3,
      y = k.ground(x, 0);
    k.lathe(
      [x, y, 0],
      [
        [0.1, -0.36],
        [0.06, 16.43],
        [0, 16.5],
      ],
      k.sides(10),
      ["metal", "#b6bdbb"],
    );
    const n = k.far ? 3 : 13,
      rows = k.fine ? 6 : 1;
    const at = (j: number, t: number): P3 => {
      const u = j / n,
        v = t / rows;
      return [x - 0.055 - u * 1.95, y + 7.1 + 9 * v - u * 0.55, u * (0.33 * Math.cos(7 * u + 3 * v + i) - 0.55)];
    };
    for (let j = 0; j < n; j++) {
      const paint: Finish = ["paint", j % 2 ? "#fffdf2" : palette[Math.abs(i)]];
      for (let t = 0; t < rows; t++) {
        const loop = [at(j, t), at(j, t + 1), at(j + 1, t + 1), at(j + 1, t)];
        k.face(loop, paint);
        k.face(loop.reverse(), paint);
      }
    }
  }
});

export const obelisk = artwork("Obélisque en hommage à Charles de Gaulle", [920.4, 465.7], -76, 2.1, (k, base) => {
  const blue: Finish = ["paint", "#224a9a"];
  const side = (y: number, x: number, z: number): P3 => {
    const scale = 1 - (0.925 * Math.max(y, 0)) / 17.8;
    return [x * scale, base + y, z * scale];
  };
  // The fracture follows the seven separate courses, exposing a vein of blue.
  const levels = [-0.4, 2.6, 5.15, 7.8, 10.45, 12.95, 15.5, 17.8];
  for (let i = 0; i < 7; i += k.far ? 7 : 1) {
    const colours: Finish = ["limestone", i % 2 ? "#bcbab3" : "#c4c2bc"];
    const section = (j: number) => {
      const y = levels[j],
        bend = Math.sin(j * 2.4) * 0.22;
      return [
        [-1.2, -1.35],
        [1.2, -1.35],
        [1.2, 1.35],
        [0.21 + bend, 1.35],
        [bend, 1.05],
        [bend - 0.18, 1.22],
        [-1.2, 1.35],
      ].map(([x, z]) => side(y, x, z));
    };
    const a = section(i),
      b = section(k.far ? 7 : i + 1);
    for (let j = 0; j < a.length; j++) {
      const q = (j + 1) % a.length;
      k.face([a[j], b[j], b[q], a[q]], j === 3 || j === 4 ? blue : colours);
    }
    if (k.far || i === 6) k.face(b.reverse(), colours);
    if (k.fine && i)
      for (const s of [-1, 1])
        k.tube([side(levels[i] + 0.3, 0.48 * s, -1.35), side(levels[i] + 0.3, 0.48 * s, -1.38)], 0.025, dark);
  }
});

export const delos = artwork(
  "Delos, septième porte de la perfection et de l’immortalité, Convoi III",
  [1119, -458.2],
  13,
  2.5,
  (k, y) => {
    const steel: Finish = ["metal", "#89452f"];
    if (!k.far) for (const s of [-1, 1]) box(k, 0, 4.45, y - 0.18, y + 0.11, s * 0.33 - 0.02, s * 0.33 + 0.02, steel, 0);
    box(k, 0, 3.6, k.far ? y - 0.18 : y + 0.11, y + 0.14, -0.69, 0.69, steel, 0);
    const steps: P2[] = [[-1.54, 0.14]];
    const levels = [0.57, 0.78, 0.99, 1.2, 1.41, 1.76, 1.41, 1.2, 0.99, 0.78, 0.57];
    levels.forEach((h, i) => steps.push([-1.54 + i * 0.28, h], [-1.54 + (i + 1) * 0.28, h]));
    steps.push([1.54, 0.14]);
    k.slab(facing(0, 0, 0, y), steps, -0.62, 0.62, steel, { bevel: 0.013, back: true });
  },
);

export const joy = artwork("Évolution de joie", [158.76, 674.72], 33, 2.1, (k, y) => {
  plinth(k, y, 2.96, 1.37, 0.65);
  box(k, 0, 3.35, y + 0.65, y + 0.84, -0.825, 0.825, granite);
  const yellow: Finish = ["paint", "#f1ac17"];
  for (const [x, h, z, r, turn] of [
    [0, 1.82, -0.18, 0.71, 3],
    [-0.76, 1.54, 0.4, 0.66, 37],
    [0.73, 1.55, -0.45, 0.65, -38],
    [-1.22, 1.42, -0.2, 0.53, -53],
    [1.21, 1.47, 0.21, 0.59, 60],
    [-0.59, 1.87, -0.52, 0.43, -19],
    [0.74, 1.28, 0.49, 0.41, -39],
  ]) {
    const face = facing(x, z, turn, y + h);
    const loop: P2[] = [];
    const count = k.sides(36);
    for (let j = 0; j <= count; j++) {
      const t = 0.16 + (j * (2 * Math.PI - 0.32)) / count;
      loop.push([r * Math.sin(t), r * Math.cos(t)]);
    }
    for (let j = 0; j <= 6; j++)
      loop.push([-r * Math.sin(0.16) * Math.cos((j * Math.PI) / 6), r * (0.46 - 0.16 * Math.sin((j * Math.PI) / 6))]);
    k.slab(face, loop, -0.015, 0.015, yellow, { back: true, bevel: 0 });
  }
  for (const x of [-1.22, 1.21]) box(k, x, 0.04, y + 0.84, y + 1.1, x * 0.17 - 0.02, x * 0.17 + 0.02, yellow);
});

export const family = artwork("Non titré, sculpture de Heinrich Streubel", [68.9, -1040.2], -57, 2, (k, y) => {
  plinth(k, y, 2.74, 2.42, 0.1);
  box(k, 0, 1.78, y + 0.1, y + 0.39, -0.88, 0.88, dark);
  const quartz: Finish = ["rockface", "#aa9882"];
  for (const [x, z, h, turn] of [
    [0, 0.19, 2.43, -12],
    [-0.23, -0.1, 1.92, 52],
    [0.24, -0.13, 1.61, 116],
  ]) {
    const shape = facing(x, z, turn, y + 0.39);
    const body: P2[] = [
      [-0.29, 0],
      [-0.35, 0.24],
      [-0.56, 0.42],
      [-0.57, 0.58],
      [-0.42, 0.72],
      [-0.12, 0.82],
      [0.14, 0.81],
      [0.38, 0.7],
      [0.56, 0.5],
      [0.43, 0.31],
      [0.31, 0],
    ];
    const curve = body.map(([u, v]): P2 => [u, h * v]);
    k.slab(shape, [...inset(curve, 0.09, false), ...inset(curve, -0.09, false).reverse()], -0.1, 0.1, quartz, {
      bevel: 0.012,
      back: true,
    });
    const head = shape.at(0, 0.91 * h, 0);
    k.lathe(
      head,
      [
        [0.21, -0.13 * h],
        [0.18, 0.05 * h],
        [0.1, 0.09 * h],
        [0, 0.09 * h],
      ],
      k.sides(14),
      quartz,
    );
  }
});
