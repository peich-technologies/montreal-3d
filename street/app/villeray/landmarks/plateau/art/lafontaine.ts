import { type Kit, type P3 } from "../../kit.ts";
import { artwork, box, dark, granite, plinth, front, bronze } from "./materials.ts";
import { head, oval } from "./portraits.ts";

function steps(k: Kit, y: number, w: number, d: number, n: number) {
  for (let i = 0; i < n; i++)
    box(k, 0, w - i * 0.44, y + (i ? i * 0.16 : -0.34), y + 0.16 * (i + 1), -d / 2 + 0.22 * i, d / 2 - 0.22 * i, granite);
}

export const cenotaph = artwork("Cénotaphe des combattants français", [721.79, 145.28], 35, 3.4, (k, y) => {
  steps(k, y, 3.96, 4.72, 3);
  k.slab(
    front,
    [
      [-1.04, y + 0.48],
      [1.04, y + 0.48],
      [0.76, y + 4.12],
      [-0.76, y + 4.12],
    ],
    -0.95,
    0.95,
    granite,
    { back: true, bevel: 0.044 },
  );
  box(k, 0, 1.03, y + 0.48, y + 4.3, -1, 1, granite);
  if (k.far) return;
  for (const s of [-1, 1]) {
    k.slab(
      front,
      [
        [s * 0.56, y + 0.48],
        [s * 0.87, y + 0.48],
        [s * 0.68, y + 3.88],
        [s * 0.56, y + 3.88],
      ],
      -0.99,
      0.99,
      granite,
      { back: true, bevel: 0.019 },
    );
    for (let j = 0; j < 6; j++)
      k.tube(
        [
          [0, y + 3.41, 1.02],
          [s * 0.23, y + 3.5 + j * 0.035, 1.03],
          [s * 0.29, y + 3.57 + j * 0.044, 1.01],
        ],
        0.016,
        granite,
      );
  }
  if (k.fine)
    [0.68, 0.34, 0.66, 0.35, 0.49, 0.34, 0.46, 0.4, 0.22, 0.48, 0.24].forEach((w, i) =>
      box(k, 0, w, y + 2.99 - 0.169 * i, y + 3.016 - 0.169 * i, 1, 1.003, dark, 0),
    );
});

// Life-size poses in a coordinate frame measured from the soles.
function standing(k: Kit, at: (x: number, h: number, z: number) => P3, scale: number, robe: boolean) {
  for (const s of [-1, 1]) {
    oval(k, at(s * 0.12, 0.048, 0.06), 0.09 * scale, 0.062 * scale, 0.166 * scale, dark);
    k.lathe(
      at(s * 0.12, 0, 0),
      [
        [0.09 * scale, 0.08 * scale],
        [0.106 * scale, 0.39 * scale],
        [0.115 * scale, 0.88 * scale],
        [0.09 * scale, 0.97 * scale],
      ],
      k.sides(14),
      dark,
    );
  }
  k.lathe(
    at(0, 0, 0),
    [
      [0.232 * scale, 0.8 * scale],
      [0.19 * scale, 1.05 * scale],
      [0.26 * scale, 1.39 * scale],
      [0.085 * scale, 1.49 * scale],
      [0.077 * scale, 1.59 * scale],
    ],
    k.sides(18),
    dark,
    { lobes: (t) => 0.874 - 0.154 * Math.cos(2 * t) },
  );
  head(k, at(0, 1.645, 0.026), 0.105 * scale, dark, robe ? 1 : 1.26);
  const right = robe ? at(-0.022, 1.23, 0.177) : at(-0.185, 0.93, 0.08);
  const left = robe ? at(0.389, 0.84, 0.115) : at(0.197, 1.357, 0.186);
  k.tube([at(-0.19, 1.38, 0), at(robe ? -0.346 : -0.431, 1.117, 0.04), right], 0.081 * scale, dark);
  k.tube([at(0.19, 1.38, 0), at(robe ? 0.32 : 0.291, 1.074, 0.105), left], 0.084 * scale, dark);
  if (!k.far) for (const hand of [left, right]) oval(k, hand, 0.056 * scale, 0.074 * scale, 0.061 * scale, dark);
  if (robe) {
    k.lathe(
      at(0, 0, -0.102),
      [
        [0.31 * scale, 0.16 * scale],
        [0.294 * scale, 0.76 * scale],
        [0.27 * scale, 1.398 * scale],
        [0.094 * scale, 1.49 * scale],
      ],
      k.sides(27),
      dark,
      { from: 63, to: 297, lobes: (t) => 1 + 0.055 * Math.cos(12 * t) },
    );
  } else {
    oval(k, at(0.237, 1.048, -0.073), 0.102 * scale, 0.435 * scale, 0.186 * scale, dark);
    k.tube(
      [at(0.2, 1.37, 0.13), at(0.256, 1.476, -0.025), at(0.295, 1.15, -0.13), at(0.284, 0.59, -0.14)],
      0.077 * scale,
      dark,
    );
  }
  if (k.fine)
    for (const s of [-1, 1])
      k.tube([at(s * 0.08, 1.49, 0.07), at(s * 0.122, 1.366, 0.18), at(0, 1.189, 0.17)], 0.017 * scale, dark);
}

export const judge = artwork("Monument à sir Louis-Hippolyte La Fontaine", [798.25, 808.55], -57, 4.45, (k, y) => {
  steps(k, y, 6.16, 5.87, 4);
  box(k, 0, 4.84, y + 0.64, y + 0.8, -1.99, 1.99, granite);
  box(k, 0, 1.42, y + 0.8, y + 1.59, -0.74, 0.74, granite);
  for (const s of [-1, 1]) box(k, s * 2.15, 0.5, y + 0.8, y + 1.35, -1.98, 0.125, granite);
  box(k, 0, 4.34, y + 0.8, y + 1.35, -1.98, -1.42, granite);
  for (let i = 0; i < 3; i++)
    box(k, 0, 1.22 - 0.14 * i, y + 1.59 + i * 0.91, y + 2.5 + i * 0.91, -0.61 + i * 0.07, 0.61 - i * 0.07, granite);
  box(k, 0, 0.8, y + 4.32, y + 4.55, -0.396, 0.395, granite);
  standing(k, (x, h, z) => [1.37 * x, y + 4.55 + 1.37 * h, 1.37 * z], 1.37, true);
  box(k, 0.53, 0.29, y + 5.31, y + 5.69, 0.115, 0.175, dark);
});

export const debout = artwork("Debout (Félix Leclerc)", [443.39, 390.35], 136, 1.37, (k, y) => {
  plinth(k, y, 1.72, 1.55, 0.13);
  box(k, 0, 1.68, y + 0.13, y + 0.245, -0.74, 0.74, dark);
  standing(k, (x, h, z) => [1.875 * x, y + 0.245 + 1.875 * h, 1.875 * z], 1.875, false);
});

export const dollard = artwork("Monument à Dollard des Ormeaux", [274.98, 523.15], 82, 5.08, (k, y) => {
  steps(k, y, 9.25, 3.45, 3);
  box(k, 0, 8.35, y + 0.48, y + 1.62, -1.09, 0.227, granite);
  for (const s of [-1, 1]) {
    box(k, s * 3.891, 0.51, y + 1.62, y + 1.86, -1.11, 0.25, granite);
    box(k, s * 2.46, 1.53, y + 0.81, y + 1.52, 0.227, 0.26, bronze);
    if (k.fine)
      for (let i = -3; i <= 3; i++)
        oval(k, [s * 2.46 + i * 0.177, y + 1.158 + 0.08 * Math.sin(i), 0.26], 0.087, 0.216, 0.025, bronze);
  }
  box(k, 0, 1.8, y + 0.48, y + 2.02, -0.99, 1.26, granite);
  k.slab(
    front,
    [
      [-1.1, y + 1.62],
      [1.1, y + 1.62],
      [0.517, y + 8],
      [-0.517, y + 8],
    ],
    -1.125,
    0.39,
    granite,
    { back: true, bevel: 0.046 },
  );
  box(k, 0, 1.54, y + 2.02, y + 2.14, 0.412, 1.224, bronze);
  k.lathe(
    [0, y, 0.636],
    [
      [0.586, 2.105],
      [0.466, 3.5],
      [0.567, 4.87],
      [0.309, 5.26],
      [0.101, 5.52],
    ],
    k.sides(30),
    bronze,
    { lobes: (t) => 0.948 + 0.057 * Math.sin(11 * t) },
  );
  oval(k, [0, y + 3.86, 0.968], 0.378, 0.563, 0.24, bronze);
  head(k, [0, y + 4.518, 1.014], 0.172, bronze);
  head(k, [0.2, y + 5.294, 0.82], 0.164, bronze);
  oval(k, [0.358, y + 3.489, 1.16], 0.32, 0.485, 0.105, bronze);
  oval(k, [-0.38, y + 2.41, 1.11], 0.318, 0.265, 0.202, bronze);
  for (const s of [-1, 1]) {
    k.tube(
      [
        [s * 0.25, y + 4.192, 1],
        [s * 0.456, y + 3.851, 1.13],
        [s * 0.058, y + 3.65, 1.274],
      ],
      0.109,
      bronze,
    );
    k.tube(
      [
        [s * 0.146, y + 3.493, 1.098],
        [s * 0.235, y + 2.92, 1.092],
        [s * 0.212, y + 2.174, 0.955],
      ],
      0.153,
      bronze,
    );
  }
  k.tube(
    [
      [-0.267, y + 4.94, 0.679],
      [-0.608, y + 5.56, 0.92],
      [-0.761, y + 6.072, 1.123],
    ],
    0.092,
    bronze,
  );
  if (k.fine)
    for (let i = -2; i <= 2; i++)
      k.tube(
        [
          [-0.761, y + 6.072, 1.123],
          [-0.757 + i * 0.043, y + 6.221, 1.13],
        ],
        0.021,
        bronze,
      );
});
