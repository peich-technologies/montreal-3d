import { storefront, brass, coal, ivory } from "./front.ts";

export const taverne = storefront(
  "Aux Verres Stérilisés",
  [14.738, 739.07, 11.793, 743.637],
  ["c4f1159f-dbf6-4392-b24b-18b083d2c912"],
  (f, w) => {
    const wood = "#754330",
      navy = "#163c66";
    f.box(-0.3, w, -0.28, 3.57, ["ashlar", "#c6b298"], 0.09);
    for (const x of [0.6, 3.17]) {
      f.pane(x, x + 1.79, 0.64, 2.92, wood, 2);
      f.box(x - 0.09, x + 1.89, 0.52, 0.64, wood);
    }
    const door = f.turn(w, 0, 44.3);
    door.box(0, 2.44, -0.21, 3.5, ["ashlar", "#cabca7"], 0.073);
    door.door(0.49, 1.95, 2.43, wood, 1.8);
    door.box(0.38, 2.06, 2.48, 3.09, navy, 0.29);
    door.label("VERRES", 1.22, 2.85, 0.137, ivory, 0.305);
    door.label("STÉRILISÉS", 1.22, 2.59, 0.15, ivory, 0.305);
    door.blade(0.08, 1.07, (b) => {
      b.box(-0.36, 0.36, 3.09, 5.73, "#196f77", 0.097);
      b.box(-0.32, 0.32, 3.17, 5.68, navy, 0.107, 0.097);
      [..."TAVERNE"].forEach((c, i) => b.label(c, 0, 5.34 - i * 0.338, 0.247, ivory, 0.11, 1.17));
    });
    door.box(0.02, 0.14, 3.22, 3.29, coal, 0.8);
    door.box(0.02, 0.14, 5.56, 5.63, coal, 0.8);
  },
);

export const banquise = storefront(
  "La Banquise",
  [140.128, 545.855, 134.114, 555.065],
  ["ceee9a8a-b614-4406-83c7-2a47e5b2cd50"],
  (f, w) => {
    const yellow = "#edaf38",
      orange = "#d55d24",
      purple = "#352955";
    f.box(0.81, w - 0.06, -0.28, 5.42, ["yellowbrick", yellow], 0.09);
    f.box(0.81, w - 0.06, 3.01, 3.27, purple, 0.24);
    for (const x of [1.13, 6.82]) {
      f.pane(x, x + 1.83, 0.62, 2.83, yellow);
      f.box(x, x + 1.83, 0.05, 0.62, "#435b3a");
      f.box(x, x + 1.83, 0.62, 1.11, "#63adc7");
      f.door(x + 1.91, x + 3.13, 2.81, yellow);
      const canopy = f.awning(x - 0.29, x + 3.23, 2.65, 1.06, 0.92, orange);
      if (x < 5) canopy.label("LA BANQUISE", 0, 0.36, 0.343, purple, 0.012);
      f.pane(x + 0.39, x + 1.7, 3.57, 5.08, ivory, 2, 2);
      f.awning(x + 0.24, x + 1.84, 4.91, 0.71, 0.63, orange);
    }
    for (let i = 0; i < 2; i++) {
      const x = 4.41 + i * 0.94;
      f.door(x, x + 0.92, 2.59, yellow, 1.36);
      f.box(x + 0.1, x + 0.83, 1.31, 1.48, coal, 0.19);
    }
    f.box(5.21, 5.29, 5.16, 5.27, coal, 1.7);
    f.blade(5.25, 1.02, (b) => {
      b.disk(0, 4.36, 0.835, ivory, 0.11, 0);
      b.disk(0, 4.36, 0.733, orange, 0.123);
      b.disk(0, 4.36, 0.648, yellow, 0.129);
      b.label("LA BANQUISE", 0, 4.4, 0.163, purple, 0.14, 0.71);
      b.label("24H", 0, 4.02, 0.269, purple, 0.14);
    });
  },
);

export const poule = storefront(
  "Ma Poule Mouillée",
  [101.533, 572.584, 104.971, 567.398],
  ["711d5b58-c9f7-4410-84ab-d854c5ed3907"],
  (f, w) => {
    const red = "#d5392f";
    f.box(0.02, w - 0.02, -0.17, 3.49, ["brick", "#ae5d44"], 0.083);
    f.door(0.08, 1.12, 2.88, "#c6c5c0", 0.37);
    f.pane(1.13, 3.79, 0.35, 2.91, "#d8d7cc", 3);
    f.pane(0.08, 3.79, 2.9, 3.34, "#d8d7cc", 4);
    f.box(3.98, 6.05, 0.16, 2.63, ["brick", "#29272b"], 0.106);
    f.disk(5.02, 1.64, 0.747, ivory, 0.127);
    f.disk(5.02, 1.64, 0.72, coal, 0.142);
    for (const [x, y, r] of [
      [4.97, 1.78, 0.37],
      [5.13, 1.46, 0.29],
      [4.78, 2.08, 0.135],
      [5.01, 2.162, 0.12],
      [5.21, 2.086, 0.127],
    ])
      f.disk(x, y, r, red, 0.16);
    f.kit.panel(
      f.frame,
      [
        [4.39, 1.72],
        [4.74, 1.97],
        [4.76, 1.68],
      ],
      ["paint", red],
      0.17,
    );
    f.disk(4.82, 1.82, 0.038, coal, 0.18);
    f.label("MA POULE MOUILLÉE", 5.02, 0.46, 0.144, ivory, 0.114, 0.72);
    f.box(0.01, 6.16, 3.32, 3.47, coal, 0.34);
  },
);

export const barraca = storefront(
  "Barraca",
  [-166.898, 210.475, -170.902, 216.558],
  ["506152-00-118"],
  (f, w) => {
    const oak = "#84482c";
    f.box(0.05, w - 0.05, -0.26, 3.58, ivory, 0.07);
    f.pane(0.32, 2.2, 0.26, 2.99, oak, 2);
    f.door(2.32, 3.51, 2.96, oak);
    f.pane(3.67, 6.91, 0.23, 3, oak, 4, 2);
    f.box(0.13, 7.17, 2.92, 3.71, "#f0e7ce", 0.41);
    f.label("BARRACA", 4.69, 3.08, 0.418, oak, 0.42);
    f.blade(1.36, 0.77, (b) => {
      b.box(-0.66, 0.66, 2.79, 3.68, "#ba7e4b", 0.08);
      b.label("BARRACA", 0, 3.1, 0.164, coal, 0.09);
    });
    for (const x of [1, 5.96]) {
      f.box(x - 0.19, x + 0.19, 2.28, 2.53, oak, 0.48);
      for (let i = -2; i <= 2; i++) f.disk(x + i * 0.091, 2.52 + (i % 2) * 0.06, 0.084, "#bf3728", 0.51);
    }
    if (!f.kit.far) {
      f.box(3.66, 6.9, 0.87, 0.917, coal, 0.4, 0.36);
      for (let i = 0; i <= 16; i++) f.box(3.66 + i * 0.2, 3.683 + i * 0.2, 0.08, 0.91, coal, 0.392, 0.37);
    }
  },
);

export const viateur = storefront(
  "St-Viateur Bagel",
  [-976.38, -473.054, -971.771, -480.223],
  ["7df420de-6517-4a4b-88a1-1e600bc2b359"],
  (f, w) => {
    const green = "#1d5545",
      blue = "#14507c",
      silver = "#d5d6ce";
    f.box(0.05, w - 0.05, -0.21, 3.65, green, 0.084);
    f.pane(0.33, 3.65, 0.32, 2.78, silver, 3);
    f.door(3.68, 4.88, 2.57, silver);
    f.pane(4.94, 6.97, 0.32, 2.78, silver, 2);
    f.pane(0.33, 6.97, 2.77, 3.18, silver, 6);
    f.door(7.25, 8.26, 2.58, "#723f32", 1.1);
    f.box(0.01, 8.48, 3.3, 3.52, green, 0.32);
    f.label("ST-VIATEUR", 1.95, 1.99, 0.265, brass, 0.13);
    f.label("BAGEL", 1.96, 1.19, 0.58, brass, 0.13);
    f.label("SHOP", 1.92, 0.78, 0.241, brass, 0.13);
    f.label("24H", 5.97, 1.75, 0.33, brass, 0.13);
    f.blade(3.56, 0.79, (b) => {
      b.box(-0.75, 0.75, 3.03, 3.93, coal, 0.116);
      b.box(-0.705, 0.705, 3.08, 3.88, ivory, 0.13, 0.116);
      b.label("LA MAISON DU BAGEL", 0, 3.717, 0.096, blue, 0.142, 0.72);
      b.label("BOULANGERIE", 0, 3.166, 0.135, "#b34426", 0.142, 0.81);
      b.disk(0, 3.502, 0.18, "#b89d6a", 0.154);
      b.disk(0, 3.502, 0.085, ivory, 0.17);
      b.label("24H", 0.427, 3.44, 0.128, blue, 0.143);
    });
  },
);
