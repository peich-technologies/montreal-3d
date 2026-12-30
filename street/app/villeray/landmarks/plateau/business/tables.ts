import { storefront, brass, coal, ivory } from "./front.ts";

export const hamel = storefront(
  "Fromagerie Hamel",
  [337.744, -582.794, 341.967, -589.07],
  ["554794-10-112"],
  (f, w) => {
    const gray = "#3d4146";
    f.box(0.04, w - 0.04, -0.24, 3.7, ["brick", "#985846"], 0.078);
    f.pane(0.42, 5.05, 0.36, 2.98, gray, 2);
    f.pane(5.19, 6.87, 2.53, 3.43, gray);
    f.door(5.23, 6.75, 2.52, gray);
    f.box(0.32, 5.17, 2.85, 3.52, gray, 0.38);
    f.label("FROMAGERIE HAMEL", 2.81, 3.06, 0.264, ivory, 0.396);
    f.disk(0.68, 3.16, 0.171, brass, 0.403);
    if (f.kit.fine) {
      for (let i = 0; i < 3; i++) {
        const x = 0.74 + i * 0.51;
        f.box(x, x + 0.465, 0.94, 1.68, [ivory, "#ea9d94", "#9fb3b9"][i], 0.154, 0.12);
      }
      for (let i = 0; i < 4; i++) f.disk(3.1 + i * 0.461, 1.19, 0.206, brass, 0.19, 0.12);
    }
  },
);

export const chloe = storefront(
  "Les Chocolats de Chloé",
  [1179.965, -433.203, 1176.419, -427.511],
  ["1e972274-eedf-4da8-a80f-74c9370ad875"],
  (f, w) => {
    const lemon = "#ffcb06";
    f.box(0.03, w - 0.03, -0.3, 3.57, lemon, 0.094);
    f.box(0, w, 3.29, 3.58, lemon, 0.27);
    f.door(0.19, 1.13, 2.93, lemon, 0.45);
    f.pane(1.23, 2.95, 0.4, 3.12, lemon);
    f.door(3.29, 4.39, 2.51, lemon, 0.39);
    f.pane(4.63, 6.43, 0.37, 3.13, lemon);
    for (const x of [2.09, 5.52]) {
      f.label("CHOCOLATS", x, 1.66, 0.154, ivory, 0.143);
      f.label("CHLOÉ", x, 1.34, 0.225, ivory, 0.143);
      if (f.kit.fine)
        for (let i = 0; i < 7; i++) {
          const y = 0.64 + 0.096 * (i % 3);
          f.box(
            x - 0.69 + i * 0.197,
            x - 0.54 + i * 0.197,
            y,
            y + 0.231,
            [lemon, "#df4547", "#2697bb"][i % 3],
            0.149,
            0.122,
          );
        }
    }
    f.disk(3.82, 2.58, 0.096, "#b18629", 0.165, 0.094);
  },
);

export const vivres = storefront(
  "Aux Vivres",
  [74.633, -310.686, 85.303, -303.665],
  ["521878-00-114"],
  (f, w) => {
    const leaf = "#347433",
      orange = "#da6429";
    f.box(0.04, w - 0.06, -0.25, 3.67, ["ashlar", "#c8bca4"], 0.091);
    f.pane(0.37, 4.47, 0.51, 2.69, ivory, 3);
    f.door(4.82, 5.89, 2.62, ivory);
    f.door(5.94, 6.99, 2.62, ivory);
    f.pane(7.4, 12.49, 0.56, 2.69, ivory, 4);
    f.box(0.08, w - 0.06, 3.46, 3.71, ["boards", "#926033"], 1.13);
    f.box(3.39, 8.5, 2.71, 3.43, leaf, 0.246);
    f.disk(3.9, 3.08, 0.26, orange, 0.277, 0.248);
    f.label("AUX VIVRES", 6.24, 2.89, 0.397, ivory, 0.269);
    f.blade(3, 0.66, (b) => {
      b.box(-0.63, 0.63, 2.57, 3.45, leaf, 0.075);
      b.disk(0.01, 3.29, 0.287, leaf, 0.094, 0.075);
      b.disk(0.01, 3.34, 0.149, orange, 0.104, 0.094);
      b.label("AUX VIVRES", 0, 2.92, 0.141, ivory, 0.103, 0.705);
      b.label("RESTO VÉGANE", 0, 2.72, 0.086, ivory, 0.103);
    });
    f.label("4631", 5.89, 2.49, 0.119, coal, 0.193);
  },
);

export const arahova = storefront(
  "Arahova",
  [-946.597, -486.936, -961.472, -463.62],
  ["598a102a-47b9-4354-bccf-c70c3e255d2e"],
  (f, w) => {
    const cobalt = "#173865",
      red = "#9f2427";
    f.box(0.04, w - 0.08, -0.26, 3.56, ["brick", "#d1c6ae"], 0.08);
    f.box(0.04, w - 0.08, -0.24, 0.21, cobalt, 0.14);
    for (const x of [0.74, 5.36, 14.37, 18.92, 23.22]) f.pane(x, x + 3.67, 0.47, 2.86, cobalt, 3);
    for (let i = 0; i < 2; i++) f.door(10.27 + i * 1.32, 11.54 + i * 1.32, 2.8, cobalt);
    f.awning(0.09, w - 0.04, 2.83, 0.71, 0.88, "#a8422d");
    if (f.kit.fine)
      for (let i = 0; i < 88; i++) {
        const x = 0.14 + i * 0.31;
        f.box(x, x + 0.054, 2.82, 3.02, red, 0.894, 0.875);
      }
    f.box(8.63, 14.94, 2.94, 5.17, ivory, 0.992, 0.76);
    f.label("ARAHOVA", 11.81, 3.52, 0.81, red, 1);
    f.label("SOUVLAKI", 11.81, 3.09, 0.326, cobalt, 1);
    f.disk(11.77, 4.78, 0.3, cobalt, 1.009, 0.992);
    f.disk(11.77, 4.78, 0.223, ivory, 1.021);
  },
);
