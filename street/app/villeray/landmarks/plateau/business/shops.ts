import { storefront, brass, coal, ivory } from "./front.ts";

export const echange = storefront(
  "Librairie L’Échange",
  [601.395, -783.383, 604.645, -788.467],
  ["535654-00-100"],
  (f, w) => {
    const navy = "#2f4b67",
      zinc = "#909ba0";
    f.box(0.01, w - 0.01, -0.25, 3.44, ["boards", navy], 0.056);
    f.pane(0.24, 3.43, 0.46, 2.96, navy, 2);
    f.door(3.5, 4.57, 2.45, zinc, 0.16);
    f.pane(3.5, 4.57, 2.48, 2.92, navy);
    f.pane(4.61, 5.78, 0.46, 2.92, navy);
    f.box(0.06, w - 0.06, 2.94, 3.46, navy, 0.36);
    f.label("L'ÉCHANGE", w / 2, 3.064, 0.255, ivory, 0.365);
    f.label("713", 4.04, 2.62, 0.15, brass, 0.175);
    if (f.kit.fine)
      for (const [x, n] of [
        [0.37, 12],
        [2.04, 10],
        [4.75, 7],
      ]) {
        for (let j = 0; j < 2; j++) {
          const y = 0.58 + j * 0.48;
          f.box(x - 0.06, x + n * 0.124, y, y + 0.037, ivory, 0.162, 0.125);
          for (let i = 0; i < n; i++)
            f.box(
              x + i * 0.124,
              x + i * 0.124 + 0.103,
              y + 0.04,
              y + 0.29 + 0.03 * ((i * 2 + j) % 5),
              [ivory, brass, "#bb4938", "#4e8784"][i % 4],
              0.154,
              0.12,
            );
        }
      }
  },
);

export const nantel = storefront(
  "Nantel Musique",
  [95.536, -272.861, 86.307, -278.847],
  ["520535-02-100"],
  (f, w) => {
    const trim = "#252525";
    f.box(0.04, w - 0.04, -0.21, 6.64, ["limestone", "#a89f92"], 0.075);
    f.pane(0.23, 5.22, 0.48, 5.96, trim, 4, 5);
    f.pane(5.26, 7.98, 0.48, 5.96, trim, 2, 5);
    f.pane(8.03, 10.64, 2.89, 5.96, trim, 2, 3);
    f.pane(8.04, 8.64, 0.49, 2.86, trim);
    f.door(8.65, 9.54, 2.62, trim);
    f.door(9.58, 10.48, 2.62, trim);
    f.box(8.02, 10.69, 2.63, 3.17, coal, 0.44);
    f.label("NANTEL", 9.36, 2.84, 0.205, ivory, 0.445);
    f.label("MUSIQUE", 9.36, 2.691, 0.108, ivory, 0.445);
    f.box(5.66, 7.51, 3.33, 5.37, coal, 0.27, 0.13);
    for (let i = 0; i < 7; i++)
      f.box(
        5.84 + i * 0.217,
        6.02 + i * 0.217,
        4 + 0.129 * (i % 3),
        5.08,
        ["#9657db", "#118bd9", "#67cbd4", "#f88a71"][i % 4],
        0.285,
        0.27,
      );
    if (f.kit.fine) {
      for (let i = 0; i < 8; i++) {
        const x = 0.51 + i * 0.551;
        const wood = i % 2 ? brass : "#b6633c";
        f.disk(x, 1.33, 0.188, wood, 0.14);
        f.disk(x, 1.53, 0.153, wood, 0.144);
        f.disk(x, 1.49, 0.057, coal, 0.16);
        f.box(x - 0.027, x + 0.027, 1.56, 2.11, coal, 0.162, 0.12);
      }
    }
  },
);

export const roulant = storefront(
  "Santropol Roulant",
  [1115.465, 217.435, 1121.409, 208.179],
  ["399e6a27-86e0-4b3b-9397-e6ecfb9bd9e8"],
  (f, w) => {
    const mint = "#84bdbe";
    f.box(0.04, w - 0.04, -0.22, 6.38, mint, 0.066);
    if (!f.kit.far)
      for (let i = 0; i < 12; i++)
        for (let j = 0; j < 5; j++) {
          const x = 0.48 + i * 0.91,
            y = 0.58 + j * 1.19;
          const flip = (i + j) % 2 ? 1 : -1;
          f.kit.panel(
            f.frame,
            [
              [x - 0.4 * flip, y - 0.47],
              [x + 0.043 * flip, y + 0.42],
              [x + 0.41 * flip, y + 0.56],
              [x + 0.19 * flip, y - 0.12],
            ],
            ["paint", ["#275968", "#468a87", ivory][(i * 2 + j) % 3]],
            0.073,
          );
        }
    for (let i = 0; i < 3; i++) {
      const x = 1.16 + i * 3.39;
      f.pane(x, x + 1.9, 4.1, 5.54, coal, 2);
      if (f.kit.fine)
        for (let j = 0; j < 6; j++) f.box(x, x + 1.09, 4.19 + j * 0.22, 4.32 + j * 0.22, coal, 0.19, 0.12);
    }
    f.pane(0.94, 5.02, 0.39, 2.74, coal, 3);
    f.door(6.3, 7.41, 2.69, "#784431", 1.33);
    f.door(7.44, 8.56, 2.69, "#784431", 1.33);
    f.box(0.8, 5.5, 2.65, 2.92, "#405d43", 0.82);
    if (f.kit.fine)
      for (let i = 0; i < 12; i++)
        f.box(
          1 + i * 0.365,
          1.13 + i * 0.365,
          2.33 - (i % 4) * 0.17,
          2.73,
          ["leaves", "#547634"],
          0.859,
          0.801,
        );
  },
);

export const bifteck = storefront(
  "Bar Bifteck",
  [1181.179, 423.952, 1177.594, 421.667],
  ["173138-00-104"],
  (f, w) => {
    const tile = ["tile", "#444445"] as const;
    f.box(0, w, -0.3, 4.41, tile, 0.09);
    f.pane(0.23, 2.94, 0.16, 2.59, coal);
    f.pane(0.23, 2.94, 2.61, 2.94, coal, 3);
    f.door(3.14, 4.08, 2.89, coal);
    f.label("3702", 3.61, 3.01, 0.178, ivory, 0.117);
    f.label("BAR", 1.62, 3.76, 0.218, ivory, 0.11, 1.19);
    f.label("BIFTECK", 1.62, 3.36, 0.303, ivory, 0.11, 1.26);
    f.box(0.05, w, 4.06, 4.26, coal, 0.251);
    f.box(0.24, 2.91, 0.89, 0.946, coal, 0.32, 0.26);
    if (!f.kit.far)
      for (let i = 0; i < 18; i++) f.box(0.26 + i * 0.152, 0.292 + i * 0.152, 0.04, 0.9, coal, 0.309, 0.275);
  },
);
