import { facing, type P3, type Kit, type Finish, type Frame } from "../../kit.ts";
import { artwork, dark, granite, box, front } from "./materials.ts";
import { oval, ochre } from "./portraits.ts";

const iron: Finish = ["metal", "#5c4940"];
const brass: Finish = ["metal", "#b78749"];

export const dog = artwork("Le chien du Québec", [1579.87, 108.37], 34, 1.41, (k, y) => {
  const timber: Finish = ["paint", "#796450"];
  for (const x of [-0.61, 0.61]) box(k, x, 0.183, y - 0.145, y + 0.088, -0.878, 0.878, timber);
  for (let i = -4; i <= 4; i++) box(k, 0, 1.67, y + 0.088, y + 0.172, i * 0.201 - 0.096, i * 0.201 + 0.096, timber);
  for (const [x, h, z, r, a, b] of [
    [-0.556, 0.234, 0.22, 0.16, 0.28, 0.16],
    [-0.424, 0.486, 0.196, 0.381, 0.18, 0.131],
    [-0.078, 0.45, 0.085, 0.364, 0.275, 0.262],
    [0.047, 0.813, 0.053, 0.189, 0.158, 0.17],
    [0.305, 0.204, -0.124, 0.355, 0.162, 0.219],
    [0.568, 0.295, -0.24, 0.2, 0.304, 0.18],
  ]) {
    k.lathe(
      [x, y + 0.172 + h, z],
      [
        [0, -a],
        [r * 0.8, -a * 0.76],
        [r, -a * 0.14],
        [r * 0.88, a * 0.73],
        [r * 0.6, a],
        [0, a],
      ],
      k.sides(19),
      iron,
      {
        flat: true,
        lobes: (t, p) =>
          (b / Math.hypot(b * Math.sin(t), r * Math.cos(t))) *
          (1 + 0.176 * Math.cos(6 * t + 13 * p) + 0.103 * Math.sin(11 * t)),
      },
    );
  }
});

function cloth(k: Kit, x: number, z: number, h: number, width: number, twist: number) {
  const base = k.ground(x, z);
  const at = (a: number, t: number): P3 => {
    const s = a + twist + 0.85 * t,
      pleat = 0.134 * Math.sin(6 * s) + 0.15 * Math.cos(4 * s + 0.2);
    return [
      x + width * ((1 - t * t) * (a + pleat) + 0.15 * Math.sin(6 * t)),
      base - 0.174 + t * (h + 0.174),
      z + width * (0.94 * Math.sin(a * 3 + twist) + pleat) * (1 - 0.8 * t),
    ];
  };
  const n = k.fine ? 24 : k.far ? 5 : 10,
    m = k.fine ? 11 : k.far ? 3 : 6;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = (i * 2) / n - 1,
        b = a + 2 / n,
        u = j / m,
        v = (j + 1) / m;
      const surface = [at(a, u), at(b, u), at(b, v), at(a, v)];
      k.face(surface, brass);
      k.face([...surface].reverse(), brass);
    }
  if (k.far) return;
  const [cx, cy, cz] = at(0, 1);
  oval(k, [cx, cy, cz], 0.061, 0.049, 0.11, ochre);
  for (let i = -2; i <= 2; i++)
    k.tube(
      [
        [cx + 0.023 * i, cy + 0.022, cz + 0.032],
        [cx + 0.022 * i, cy + 0.014, cz + 0.103],
        [cx + 0.023 * i, cy - 0.055, cz + 0.126],
      ],
      0.011,
      ochre,
      6,
    );
}

export const souffle = artwork("Notre souffle par-delà", [942.45, 684.82], 34, 3.32, (k) => {
  cloth(k, -1.678, -0.64, 1.54, 0.604, 2);
  cloth(k, 0.275, -1.434, 0.839, 0.548, 0);
  cloth(k, 0.845, 0.32, 1.871, 0.265, 1);
  cloth(k, 1.787, 0.24, 2.004, 0.285, 3);
});

function wheel(k: Kit, f: Frame, r: number, finish: Finish, spokes: number) {
  const n = k.fine ? 32 : 14;
  const rim = (a: number) => f.at(r * Math.cos(a), r * Math.sin(a), 0);
  k.tube(
    Array.from({ length: n + 1 }, (_, i) => rim((i / n) * 2 * Math.PI)),
    0.015,
    finish,
    6,
  );
  for (let j = 0; j < spokes; j++) k.tube([f.o, rim((j * 2 * Math.PI) / spokes)], 0.009, finish, 4);
}

function bell(k: Kit, f: Frame, r: number, length: number) {
  const n = k.sides(20);
  for (let j = 0; j < n; j++) {
    const point = (a: number, w: number, d: number) => f.at(w * r * Math.cos(a), w * r * Math.sin(a), length * d);
    const a = (j * 2 * Math.PI) / n,
      b = ((j + 1) * 2 * Math.PI) / n;
    for (const [w, d, q, z] of [
      [0.215, 0, 0.434, 0.636],
      [0.434, 0.636, 0.827, 0.96],
      [0.827, 0.96, 1, 1],
    ]) {
      const panel = [point(a, w, d), point(b, w, d), point(b, q, z), point(a, q, z)];
      k.face(panel, ochre);
      k.face([...panel].reverse(), iron);
    }
  }
}

export const ballet = artwork("Ballet pour les pauvres", [-1175.81, -746.63], 34, 1.79, (k, y) => {
  box(k, 0, 0.201, y - 0.186, y + 0.489, -0.113, 0.116, iron);
  box(k, -0.056, 1.67, y + 0.431, y + 0.517, -0.071, 0.071, iron);
  box(k, 0.571, 0.053, y + 0.513, y + 0.979, -0.052, 0.05, iron);
  k.tube(
    [
      [-0.72, y + 0.49, 0],
      [-0.47, y + 0.93, -0.18],
      [-0.39, y + 0.93, -0.154],
    ],
    0.056,
    iron,
  );
  bell(k, facing(-0.39, -0.15, -28, y + 0.93), 0.161, 0.409);
  bell(k, facing(0.576, 0, 93, y + 0.951), 0.121, 0.418);
  bell(k, facing(0.721, 0, 71, y + 0.472), 0.232, 0.475);
  k.tube(
    [
      [0.147, y + 0.497, 0],
      [0.381, y + 0.733, 0.045],
      [0.576, y + 0.946, 0],
    ],
    0.013,
    iron,
  );
  k.tube(
    [
      [0.61, y + 0.34, 0.145],
      [0.61, y + 0.34, 0],
      [0.534, y + 0.463, 0],
    ],
    0.024,
    iron,
  );
  wheel(k, facing(0.61, 0.145, 0, y + 0.34), 0.142, brass, 5);
  wheel(k, facing(0.351, 0.031, 0, y + 0.831), 0.161, ochre, 0);
  if (k.fine)
    for (let j = -2; j <= 2; j++) {
      const curl = Array.from({ length: 28 }, (_, i): P3 => [
        -0.226 + j * 0.204 + i * 0.004 * Math.sin(i / 3),
        y + 0.619 + i * 0.004 * Math.cos(i / 3),
        0.04,
      ]);
      k.tube([[-0.219 + j * 0.204, y + 0.514, 0.051], ...curl], 0.008, ochre, 5);
    }
});

export const twilight = artwork("Jardin du Crépuscule", [-1365.47, -1072.79], -15, 6.9, (k, y) => {
  k.lathe(
    [0, y, 0],
    [
      [0.784, -0.489],
      [0.762, 0.572],
      [0, 0.606],
    ],
    k.sides(10),
    granite,
    { flat: true, lobes: (t) => 1 + 0.159 * Math.cos(5 * t) },
  );
  for (const s of [-1, 1]) box(k, s * 0.143, 0.031, y + 0.58, y + 2, -0.021, 0.021, iron);
  for (let j = 0; j <= 4; j++) box(k, 0, 0.438, y + 0.69 + j * 0.257, y + 0.708 + j * 0.257, -0.022, 0.026, iron);
  wheel(k, facing(0, 0, 0, y + 2.248), 0.361, iron, 0);
  for (const s of [-1, 1])
    k.slab(
      front,
      [
        [s * 0.057, y + 2.31],
        [s * 0.32, y + 2.43],
        [s * 0.24, y + 2.083],
      ],
      -0.138,
      0.137,
      iron,
      { back: true },
    );
  const red: Finish = ["paint", "#c74c36"];
  const base = k.ground(-1.45, -0.761);
  box(k, -1.45, 0.102, base - 0.36, base + 1.985, -0.8, -0.721, red);
  wheel(k, facing(-1.45, -0.71, 0, base + 0.892), 0.313, red, 2);
  oval(k, [-1.45, base + 1.822, -0.73], 0.098, 0.415, 0.041, red);
  const foot = k.ground(4.12, -1.49);
  box(k, 4.12, 0.044, foot - 0.31, foot + 2.153, -1.512, -1.466, dark);
  for (const h of [1.982, 2.607]) box(k, 4.12, 0.774, foot + h, foot + h + 0.035, -1.87, -1.105, iron);
  for (const s of [-1, 1])
    for (const t of [-1, 1])
      box(k, 4.12 + s * 0.353, 0.031, foot + 2.016, foot + 2.61, -1.505 + t * 0.356, -1.474 + t * 0.356, iron);
  for (const s of [-1, 1]) wheel(k, facing(4.12, -1.48 + s * 0.356, 0, foot + 2.298), 0.259, iron, 6);
});
