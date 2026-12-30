import { storefront, brass, coal, ivory } from "./front.ts";

export const beautys = storefront(
  "Beautys",
  [154.646, -72.806, 158.178, -78.352],
  ["6d2b2167-64c8-4bf8-af3b-787d43566ba9"],
  (f, w) => {
    const trim = "#ece6db",
      zinc = "#55606c";
    for (const [side, span] of [
      [f, w],
      [f.turn(0, 0, -48.4), 1.91],
    ] as const) {
      const x = side === f ? 0 : -span;
      side.box(x, x + span, -0.3, 4.17, ["brick", "#bc6748"], 0.066);
      side.box(x, x + span, 1.97, 4.17, zinc, 0.177);
      if (!f.kit.far)
        for (let j = 0; j < 11; j++)
          side.box(x, x + span, 2.02 + j * 0.19, 2.05 + j * 0.19, ["metal", "#66737e"], 0.215, 0.177);
    }
    for (const x of [0.29, 3.62]) {
      f.pane(x, x + 2.53, 0.665, 1.95, trim, 2);
      f.box(x - 0.1, x + 2.62, 0.54, 0.66, trim, 0.223);
      if (f.kit.fine)
        for (const a of [0.61, 1.82]) {
          f.box(x + a, x + a + 0.02, 1.62, 1.93, coal, 0.149, 0.125);
          f.disk(x + a, 1.59, 0.102, ivory, 0.155);
        }
    }
    f.label("BEAUTYS", 1.91, 2.38, 0.402, trim, 0.229);
    const entrance = f.turn(0, 0, -48.4);
    entrance.door(-1.56, -0.35, 2.22, trim);
    entrance.box(-1.91, 0, 2.24, 2.43, zinc, 0.73);
  },
);

export const claudette = storefront(
  "Chez Claudette",
  [-46.178, -887.128, -44.272, -890.271],
  ["5971e6e4-f101-484f-bbac-c390c1c8b3d0"],
  (f, w) => {
    const cream = "#d9b675",
      red = "#bd3235";
    f.box(0.03, w, -0.26, 3.14, cream, 0.089);
    f.pane(0.44, w - 0.14, 0.82, 2.89, cream);
    f.label("RESTAURANT", 1.68, 2.13, 0.124, ivory, 0.142);
    f.label("CHEZ CLAUDETTE", 1.66, 1.62, 0.188, ivory, 0.142);
    f.label("OUVERT", 1.53, 2.51, 0.126, "#ed535b", 0.14);
    const entry = f.turn(0, 0, -47.2);
    entry.box(-2.81, 0, -0.22, 3.2, cream, 0.072);
    entry.door(-2.41, -1.42, 2.38, "#797785");
    entry.door(-1.39, -0.4, 2.38, "#797785");
    entry.awning(-2.76, -0.04, 2.4, 0.55, 0.82, "#4d4a62");
    if (f.kit.fine) {
      for (let i = 0; i < 6; i++) {
        const x = 0.73 + 0.489 * i;
        f.disk(x, 0.474, 0.19, [ivory, red, "#638f48"][i % 3], 0.12, 0.09);
        f.disk(x - 0.06, 0.666, 0.057, "#236643", 0.132);
      }
      f.disk(2.98, 2.27, 0.15, red, 0.136);
      f.box(2.8, 3.16, 1.49, 2.08, "#3159ad", 0.15, 0.12);
      f.box(2.8, 3.16, 1.61, 1.85, red, 0.155, 0.15);
    }
  },
);

export const bagelEtc = storefront(
  "Bagel Etc.",
  [438.767, -52.289, 435.27, -54.589],
  ["281312-00-100"],
  (f, w) => {
    const red = "#8f2928";
    f.box(0.02, w - 0.03, -0.22, 3.53, ["tile", "#252229"], 0.08);
    f.pane(0.12, 1.01, 0.45, 2.55, red);
    f.door(1.06, 1.92, 2.49, red);
    f.door(1.93, 2.76, 2.49, red);
    f.pane(2.82, 4.06, 0.45, 2.55, red);
    f.pane(0.14, 4.05, 2.61, 3.29, coal, 5);
    f.box(2.83, 4.08, 0.06, 0.38, "#276345", 0.32);
    f.label("BAGEL", 3.39, 2.04, 0.21, "#ee6036", 0.129);
    f.label("ETC.", 3.6, 1.77, 0.21, "#ee6036", 0.129);
    if (f.kit.fine)
      for (let i = 0; i < 8; i++) f.disk(2.96 + i * 0.14, 0.43 + (i % 3) * 0.051, 0.114, "#72a052", 0.326);
  },
);

export const belmont = storefront(
  "Le Belmont",
  [259.424, -190.332, 267.374, -185.313],
  ["500002-00-104"],
  (f, w) => {
    const wood = ["boards", "#44382d"] as const;
    f.box(0.06, w - 0.05, -0.23, 3.82, wood, 0.071);
    for (let j = 0; j < 2; j++) f.door(0.28 + j * 1.17, 1.42 + j * 1.17, 2.81, coal);
    f.pane(2.7, 6.83, 0.41, 2.96, coal, 3, 2);
    f.box(0.04, w - 0.02, 3.19, 3.58, coal, 0.362);
    f.box(7.13, 9.15, 0.97, 2.99, coal, 0.187);
    f.disk(8.14, 1.98, 0.862, ivory, 0.234, 0.187);
    f.disk(8.14, 1.98, 0.821, coal, 0.258, 0.233);
    f.label("B", 8.14, 1.692, 0.631, ivory, 0.269, 1.27);
    f.label("LE BELMONT", 8.14, 2.449, 0.132, ivory, 0.269);
    f.label("LE BOULEVARD", 8.14, 1.447, 0.11, ivory, 0.269);
  },
);

export const dieu = storefront(
  "Dieu du Ciel!",
  [-300.933, -481.932, -297.296, -487.727],
  ["566386-00-106"],
  (f, w) => {
    const olive = "#525340";
    f.box(0.02, w - 0.01, -0.22, 3.83, ["boards", olive], 0.065);
    f.pane(0.18, 2.31, 0.44, 2.78, coal, 2);
    f.door(2.424, 3.57, 2.78, coal);
    f.pane(3.68, 6.59, 0.46, 2.78, coal, 3);
    f.box(0.13, w - 0.12, 2.77, 3.77, olive, 0.236);
    f.label("DIEU DU CIEL", 3.32, 3.05, 0.443, ivory, 0.24);
    for (let i = 0; i < 6; i++) {
      const x = 0.58 + i * 1.12;
      f.box(x, x + 0.075, 3.61, 3.68, coal, 0.65);
      f.box(x - 0.11, x + 0.17, 3.55, 3.62, coal, 0.72, 0.48);
    }
    f.box(6.49, 6.55, 3.95, 4.01, coal, 1.16);
    f.blade(6.52, 0.81, (b) => {
      b.disk(0, 3.67, 0.325, coal, 0.049, 0);
      b.label("DDC", 0, 3.601, 0.156, ivory, 0.052);
    });
  },
);
