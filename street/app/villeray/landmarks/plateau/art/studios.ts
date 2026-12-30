import { facing, rect, type P3, type Finish } from "../../kit.ts";
import { artwork, dark, granite, front } from "./materials.ts";
import { oval } from "./portraits.ts";

export const column = artwork("Colonne (André Fournelle et Ducharme Marion)", [585.65, -57.53], 33, 0.72, (k, y) => {
  const n = k.fine ? 96 : k.far ? 10 : 32;
  for (const [b, h] of [
    [-0.25, 2.39],
    [2.44, 4.95],
    [5.11, 7],
  ]) {
    k.lathe(
      [0, y, 0],
      [
        [0, b],
        [0.62, b],
        [0.62, h],
        [0, h],
      ],
      n,
      granite,
      { flat: true, lobes: (t) => (k.far ? 1 : 0.965 + 0.035 * Math.cos(16 * t)) },
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * Math.PI) / 2;
    k.lathe(
      [0.37 * Math.cos(a), y, 0.37 * Math.sin(a)],
      [
        [0.043, 2.386],
        [0.043, 5.115],
      ],
      k.sides(8),
      dark,
    );
  }
});

export const ashapmouchouan = artwork("Ashapmouchouan", [235.63, -940.36], -57, 1.6, (k, y) => {
  const paint: Finish = ["paint", "#ad9277"];
  k.lathe(
    [0, y, 0],
    [
      [1, -0.33],
      [1, 0.14],
      [1.216, 0.15],
      [1.216, 0.92],
      [0, 0.92],
    ],
    k.fine ? 144 : k.far ? 12 : 36,
    granite,
    { flat: true, lobes: (a, h) => (h < 0.15 || !k.fine ? 1 : 0.97 + 0.03 * Math.cos(a * 36)) },
  );
  k.slab(
    front,
    [
      [-0.8, y + 0.92],
      [0.56, y + 0.92],
      [0.56, y + 3.19],
      [0.32, y + 3.19],
      [0.32, y + 1.78],
      [-0.3, y + 1.78],
      [-0.3, y + 2.64],
      [-0.8, y + 2.64],
    ],
    0.13,
    0.23,
    paint,
    { back: true },
  );
  k.slab(facing(-0.74, 0, 90), rect(-0.78, y + 0.92, 0.28, y + 3.21), -0.05, 0.05, paint, { back: true });
  k.slab(
    front,
    [
      [-0.84, y + 3.18],
      [0.67, y + 3.18],
      [0.67, y + 3.29],
      [-0.84, y + 3.29],
    ],
    -0.72,
    0.64,
    paint,
    { back: true },
  );
  k.slab(facing(0.62, 0, 90), rect(-0.62, y + 2.25, 0.72, y + 3.19), -0.04, 0.04, paint, { back: true });
  k.slab(
    front,
    [
      [-0.84, y + 3.29],
      [-0.21, y + 3.29],
      [-0.09, y + 3.88],
      [1.19, y + 3.92],
      [1.19, y + 4.17],
      [-0.65, y + 4.17],
    ],
    -0.135,
    -0.036,
    paint,
    { back: true },
  );
});

export const curled = artwork("Le malheureux magnifique", [1686.81, 167.88], 111, 1.97, (k, y) => {
  const white: Finish = ["paint", "#f3f2ec"];
  k.lathe(
    [0, y, 0],
    [
      [0.9, -0.24],
      [0.9, 0.54],
      [0.82, 0.61],
      [0, 0.61],
    ],
    12,
    white,
    { flat: true },
  );
  oval(k, [0, y + 1.95, -0.67], 1.128, 1.43, 0.843, white);
  oval(k, [0, y + 2.023, 0.871], 0.48, 0.511, 0.505, white);
  for (const s of [-1, 1]) {
    oval(k, [s * 0.299, y + 1.105, 0.564], 0.326, 0.661, 0.417, white);
    oval(k, [s * 0.576, y + 1.017, 0.032], 0.501, 0.457, 0.93, white);
    if (k.far) oval(k, [s * 0.857, y + 2.26, 0.177], 0.293, 1.117, 0.614, white);
    const arm: P3[] = [
      [s * 0.713, y + 2.984, -0.29],
      [s * 0.85, y + 2.921, 0.5],
      [s * 0.938, y + 2.786, 0.713],
      [s * 0.93, y + 1.643, 0.776],
      [s * 0.838, y + 1.446, 0.728],
      [s * 0.751, y + 1.418, 0.557],
      [s * 0.601, y + 1.781, 0.389],
      [s * 0.531, y + 2.38, 0.36],
      [s * 0.192, y + 2.564, 0.632],
    ];
    k.tube(arm, 0.241, white, k.fine ? 16 : 8);
    if (!k.far) oval(k, arm[arm.length - 1], 0.281, 0.135, 0.209, white);
  }
});
