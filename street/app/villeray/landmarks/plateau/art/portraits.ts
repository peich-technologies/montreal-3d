import { type Finish, type Kit, type P3, type P2 } from "../../kit.ts";
import { artwork, box, dark, granite, plinth } from "./materials.ts";

const black: Finish = ["metal", "#3c3533"];
export const ochre: Finish = ["metal", "#95744b"];
const pale: Finish = ["limestone", "#cec6b9"];

export function oval(k: Kit, centre: P3, rx: number, ry: number, rz: number, metal: Finish) {
  const rings = k.fine ? 7 : k.far ? 3 : 5;
  const profile = Array.from({ length: rings + 1 }, (_, i): P2 => {
    const t = (i * Math.PI) / rings;
    return [rx * Math.sin(t), -ry * Math.cos(t)];
  });
  k.lathe(centre, profile, k.sides(14), metal, {
    lobes: (t) => rz / Math.hypot(rz * Math.sin(t), rx * Math.cos(t)),
  });
}

export function head(k: Kit, [x, y, z]: P3, r: number, f: Finish, hair = 1) {
  oval(k, [x, y, z], r, r * 1.34, r * 1.1, f);
  if (k.far) return;
  oval(k, [x, y + r * 0.47, z - r * 0.33], r * hair, r * hair, r * 1.15, f);
  if (!k.fine) return;
  oval(k, [x, y - 0.16 * r, z + 1.02 * r], r * 0.17, r * 0.32, r * 0.3, f);
  for (const s of [-1, 1]) {
    oval(k, [x + s * r, y - 0.03 * r, z], r * 0.13, r * 0.33, r * 0.23, f);
    k.tube(
      [
        [x + r * s * 0.16, y + 0.19 * r, z + 1.08 * r],
        [x + r * s * 0.68, y + r * 0.22, z + 0.8 * r],
      ],
      r * 0.085,
      f,
      5,
    );
  }
}

function portrait(k: Kit, y: number, r: number, f: Finish, crown = false) {
  oval(k, [0, y + 0.92 * r, 0], 2.02 * r, 1.21 * r, 1.12 * r, f);
  oval(k, [0, y + 2 * r, 0], 0.82 * r, 1.28 * r, 0.78 * r, f);
  head(k, [0, y + 3.21 * r, 0.11 * r], r, f, crown ? 1 : 1.14);
  if (crown) {
    k.lathe(
      [0, y, 0],
      [
        [1.08 * r, 3.83 * r],
        [1.13 * r, 4.15 * r],
        [1.25 * r, 4.6 * r],
        [0, 4.6 * r],
      ],
      k.sides(20),
      f,
    );
    if (!k.far)
      for (let i = 0; i < 9; i++) {
        const a = (2 * Math.PI * i) / 9;
        oval(k, [r * Math.cos(a), y + r * 4.61, r * Math.sin(a)], r * 0.21, r * 0.39, r * 0.21, f);
      }
  }
  if (k.far) return;
  for (const s of [-1, 1]) {
    if (crown)
      k.tube(
        [
          [s * r * 0.8, y + 3.55 * r, 0],
          [s * r, y + 2 * r, 0.1 * r],
          [s * r * 1.39, y + r, 0],
        ],
        0.36 * r,
        f,
      );
    k.tube(
      [
        [s * r * 0.7, y + 2.1 * r, r * 0.53],
        [s * r * 1.42, y + r * 1.41, r * 0.69],
        [0, y, 0.78 * r],
      ],
      0.15 * r,
      f,
    );
  }
}

export const nelligan = artwork("Monument à Émile Nelligan", [1499.61, 234.55], -147, 1, (k, y) => {
  plinth(k, y, 1.12, 1.32, 0.16);
  box(k, 0, 0.56, y + 0.16, y + 1.93, -0.3, 0.3, pale);
  portrait(k, y + 1.93, 0.17, black);
  if (k.fine)
    for (const [w, h] of [
      [0.32, 1.72],
      [0.09, 1.67],
      [0.14, 1.63],
    ])
      box(k, 0, w, y + h, y + h + 0.01, 0.3, 0.303, dark, 0);
});

export const isabelle = artwork("Monument à Isabelle la Catholique", [-745.25, -89.6], -57, 1.1, (k, y) => {
  plinth(k, y, 1.52, 1.07, 0.18);
  box(k, 0, 0.96, y + 0.18, y + 2.04, -0.47, 0.47, granite);
  box(k, 0, 0.58, y + 1.12, y + 1.72, 0.47, 0.51, dark);
  box(k, 0, 0.94, y + 2.04, y + 2.46, -0.47, -0.22, granite);
  portrait(k, y + 2.04, 0.18, ochre, true);
});

export const cremazie = artwork("Monument à Louis-Octave Crémazie", [1552.5, 113.21], -151, 1.97, (k, y) => {
  for (let i = 0; i < 4; i++)
    box(k, 0, 3 - 0.33 * i, i ? y + i * 0.14 : y - 0.3, y + (i + 1) * 0.14, -0.94, 0.94 - 0.15 * i, pale);
  box(k, 0, 2.17, y + 0.56, y + 0.83, -0.86, -0.43, pale);
  k.lathe(
    [0, y, -0.22],
    [
      [0.85, 0.55],
      [0.85, 0.8],
      [0.47, 2.29],
      [0.5, 2.34],
      [0.48, 2.47],
      [0, 2.47],
    ],
    4,
    pale,
    { flat: true, phase: 45 },
  );
  portrait(k, y + 2.47, 0.15, dark);
  oval(k, [0, y + 1.09, 0.37], 0.25, 0.45, 0.23, dark);
  head(k, [-0.06, y + 1.49, 0.56], 0.098, dark);
  for (const s of [-1, 1]) {
    k.tube(
      [
        [0, y + 0.8, 0.42],
        [-0.26, y + 0.76, 0.65 + s * 0.07],
        [-0.64, y + 0.47, 0.85 + s * 0.08],
      ],
      0.089,
      dark,
    );
    k.tube(
      [
        [s * 0.16, y + 1.26, 0.35],
        [s * 0.32, y + 0.99, 0.43],
        [s * 0.36, y + 0.69, 0.51],
      ],
      0.061,
      dark,
    );
  }
  if (!k.far) {
    k.tube(
      [
        [-0.23, y + 2.08, 0.21],
        [-0.14, y + 1.76, 0.27],
        [0.13, y + 1.76, 0.27],
        [0.22, y + 2.08, 0.21],
      ],
      0.037,
      dark,
    );
    for (let j = -2; j <= 2; j++)
      k.tube(
        [
          [0.05 * j, y + 1.76, 0.27],
          [0.05 * j, y + 2.02, 0.22],
        ],
        0.009,
        dark,
        4,
      );
    k.tube(
      [
        [-0.22, y + 2.02, 0.22],
        [0.22, y + 2.02, 0.22],
      ],
      0.02,
      dark,
    );
  }
});

export const poet = artwork("Hommage à Mihai Eminescu", [1011.75, 412.86], 34, 1.18, (k, y) => {
  plinth(k, y, 1.49, 1.21, 0.21, dark);
  for (const s of [-1, 1]) {
    oval(k, [s * 0.1, y + 0.26, 0.053], 0.08, 0.06, 0.16, ochre);
    oval(k, [s * 0.1, y + 0.42, 0], 0.065, 0.18, 0.08, ochre);
  }
  k.lathe(
    [0, y, 0],
    [
      [0.24, 0.46],
      [0.24, 0.88],
      [0.21, 1.56],
      [0.264, 1.88],
      [0.1, 1.99],
      [0.087, 2.15],
    ],
    k.sides(24),
    ochre,
    { lobes: (t) => 0.92 - 0.15 * Math.cos(2 * t) + 0.023 * Math.sin(13 * t) },
  );
  head(k, [0, y + 2.22, 0.01], 0.143, ochre);
  for (const s of [-1, 1]) {
    const hand: P3 = [s * 0.18, y + (s > 0 ? 1.43 : 1.73), 0.31];
    k.tube([[s * 0.18, y + 1.86, 0], [s * 0.36, y + 1.5, 0.012], hand], 0.09, ochre);
    if (!k.far) oval(k, hand, 0.07, 0.091, 0.093, ochre);
  }
});
