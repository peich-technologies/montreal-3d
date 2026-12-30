import { storefront, brass, coal, ivory } from "./front.ts";

export const avenue = storefront(
  "L’Avenue",
  [-289.24, 395.403, -292.778, 400.664],
  ["506206-00-106"],
  (f, w) => {
    const grey = "#65696b",
      navy = "#252e44";
    f.box(0.07, w - 0.04, -0.22, 3.5, ["ashlar", "#beb19d"], 0.069);
    f.door(0.36, 1.45, 2.73, grey);
    f.door(1.49, 2.59, 2.73, grey);
    f.pane(2.77, 5.92, 0.22, 2.73, grey, 3);
    for (const [l, r, name] of [
      [0.12, 2.67, "L'AVENUE"],
      [2.77, 6.21, "DU PLATEAU"],
    ] as const) {
      f.box(l, r, 2.686, 3.42, navy, 0.631);
      f.box(l + 0.09, r - 0.09, 3.29, 3.375, ivory, 0.654, 0.63);
      f.box(l + 0.09, r - 0.09, 2.746, 2.779, ivory, 0.654, 0.63);
      f.label(name, (l + r) / 2, 2.878, 0.284, ivory, 0.657);
    }
    if (f.kit.fine) for (let i = 0; i < 3; i++) f.disk(3.28 + i, 2.2, 0.095, ivory, 0.138);
  },
);

export const jano = storefront("Jano", [943.794, 249.34, 947.584, 251.822], ["281436-00-108"], (f, w) => {
  const umber = "#542f1e";
  f.box(0.01, w - 0.02, -0.21, 3.64, ["boards", umber], 0.084);
  f.pane(0.14, 2.75, 0.42, 2.95, "#997e64");
  f.door(2.82, 4.17, 2.94, "#9f988f", 0.21);
  f.box(0.03, w - 0.04, 2.9, 3.02, umber, 0.69);
  f.label("JANO", 1.31, 1.97, 0.456, brass, 0.124);
  f.label("1974", 3.49, 0.68, 0.165, ivory, 0.135);
  if (!f.kit.far) {
    f.disk(1.36, 1.32, 0.371, brass, 0.137);
    f.disk(1.36, 1.32, 0.295, "#bd3323", 0.155);
    f.box(1.224, 1.493, 1.12, 1.49, ivory, 0.169, 0.156);
    f.disk(1.36, 1.31, 0.078, "#235479", 0.18);
  }
  for (const x of [0.29, 3.93]) f.box(x, x + 0.31, 2.851, 2.912, brass, 0.64, 0.414);
});

export const darling = storefront(
  "Darling",
  [430.853, -57.431, 421.543, -63.289],
  ["281315-00-106"],
  (f, w) => {
    const wood = "#382823";
    f.box(0.02, w - 0.03, -0.24, 3.91, ["boards", wood], 0.089);
    for (let j = 0; j < 4; j++) {
      const x = 0.28 + j * 2.08;
      f.pane(x, x + 1.97, 0.39, 2.99, wood);
      f.pane(x, x + 1.97, 3.02, 3.62, wood, 2);
      if (f.kit.fine) {
        f.disk(x + 0.97, 2.49, 0.091, brass, 0.146);
        f.box(x + 0.02, x + 1.93, 0.71, 0.776, brass, 0.151, 0.125);
      }
    }
    f.door(8.65, 9.67, 2.91, "#644938");
    f.door(9.69, 10.72, 2.91, "#644938");
    f.pane(8.6, 10.77, 2.95, 3.62, wood, 2);
    f.box(0.01, w - 0.04, 3.66, 3.89, wood, 0.299);
    f.label("DARLING", 1.29, 1.711, 0.286, brass, 0.126);
    f.label("DARLING", 1.28, 1.74, 0.286, "#be502a", 0.148);
    for (const x of [2.32, 4.4, 6.48, 8.56])
      f.box(x - 0.058, x + 0.058, 0.1, 3.71, ["metal", "#684a30"], 0.224);
  },
);

export const santropol = storefront(
  "Café Santropol",
  [703.141, 310.58, 700.258, 308.785],
  ["c4a5da65-d1e7-4fd9-9937-031dde153628"],
  (f, w) => {
    const blue = "#454579",
      green = "#3b6342";
    f.box(0.04, w - 0.05, -0.22, 3.56, ["boards", blue], 0.08);
    f.pane(0.21, 1.94, 0.51, 2.74, green, 2, 3);
    f.door(2.04, 3.19, 2.71, green, 0.41);
    f.box(0.02, 3.31, 2.82, 3.49, green, 0.34);
    f.label("CAFÉ", 0.71, 3.17, 0.16, ivory, 0.345);
    f.label("SANTROPOL", 1.79, 2.963, 0.221, ivory, 0.345);
    if (f.kit.fine) {
      for (const x of [0.27, 1.69]) {
        f.box(x - 0.131, x + 0.131, 0.22, 0.49, "#a26743", 0.292);
        for (let i = 0; i < 4; i++)
          f.disk(x + 0.062 * (i % 2), 0.56 + i * 0.127, 0.115, i % 2 ? "#4c864a" : "#83a452", 0.245);
      }
    }
  },
);

export const popolo = storefront(
  "Casa del Popolo",
  [-93.831, -420.342, -89.174, -417.281],
  ["521928-00-110"],
  (f, w) => {
    const wood = "#3c2a27";
    f.box(0.05, w - 0.04, -0.23, 3.54, ["boards", wood], 0.078);
    f.pane(0.2, 2.14, 0.41, 2.87, wood, 2);
    f.door(2.21, 3.36, 2.86, wood, 0.56);
    f.pane(3.43, w - 0.22, 0.41, 2.87, wood, 2);
    f.box(0.12, w - 0.14, 2.92, 3.55, wood, 0.253);
    f.label("CASA DEL POPOLO", w / 2, 3.072, 0.336, ivory, 0.261);
    for (const x of [0.68, 1.54, 3.93, 4.78]) {
      f.box(x - 0.268, x + 0.268, 0.67, 1.39, x < 1 ? "#99433d" : "#b8ac93", 0.132, 0.12);
      if (f.kit.fine) {
        f.disk(x, 1.08, 0.155, x < 2 ? coal : "#305252", 0.146);
        for (let i = 0; i < 3; i++)
          f.box(x - 0.19, x + 0.19, 0.72 + i * 0.044, 0.738 + i * 0.044, wood, 0.144, 0.134);
      }
    }
  },
);
