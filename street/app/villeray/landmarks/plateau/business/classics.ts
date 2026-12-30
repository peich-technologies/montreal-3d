import { storefront, brass, coal, ivory } from "./front.ts";

export const fairmount = storefront(
  "Fairmount Bagel",
  [-451.003, -504.756, -455.192, -498.165],
  ["4d305349-e9d9-49fe-8f55-117664ff0696"],
  (f, w) => {
    const green = "#106255",
      red = "#c94c2e",
      blue = "#19468e";
    f.box(0.25, w - 0.2, -0.28, 3.2, ["brick", "#9e5142"], 0.085);
    f.pane(0.76, 1.73, 0.65, 2.71, green, 1, 2);
    f.pane(4.55, 7.03, 0.6, 2.68, green, 2);
    f.pane(4.55, 7.03, 2.68, 3.03, green, 2);
    f.box(4.42, 7.15, 0.49, 0.61, ["limestone", "#d4c8af"]);
    const porch = f.turn(2.17, 0.57, 0);
    f.box(2.14, 3.96, -0.29, 3.26, green, 0.59);
    porch.door(0.08, 0.89, 2.27, green, 0.52);
    porch.door(0.91, 1.72, 2.27, green, 0.52);
    porch.box(0.02, 1.78, 2.27, 2.86, ivory);
    porch.label("BAGEL", 0.9, 2.38, 0.29, brass, 0.2);
    f.kit.slab(
      f.frame,
      [
        [1.86, 2.88],
        [4.24, 2.88],
        [3.61, 3.42],
        [2.49, 3.42],
      ],
      0,
      0.88,
      ["metal", "#303740"],
    );
    f.vee(4.35, 6.1, 13, (face, side) => {
      const x = side * 1.525,
        ink = x + side * 0.65,
        picture = x - side * 0.8;
      face.box(x - 1.52, x + 1.52, 3.99, 5.52, "#ebd76b", 0.11);
      face.box(x - 1.46, x + 1.46, 4.05, 5.46, ivory, 0.125, 0.11);
      face.box(picture - 0.63, picture + 0.63, 4.08, 5.43, "#5282b9", 0.135, 0.125);
      face.label("FAIRMOUNT", ink, 4.75, 0.22, blue, 0.14, 0.69);
      face.label("BAGEL", ink, 4.19, 0.393, red, 0.14, 0.68);
      if (!f.kit.fine) return;
      face.label("L'ORIGINAL", ink, 5.0, 0.174, blue, 0.14);
      face.label("LA MAISON DE", ink, 5.25, 0.115, red, 0.14);
      face.disk(picture, 5.08, 0.17, ivory, 0.154);
      face.box(picture - 0.33, picture + 0.33, 4.17, 4.94, "#d6d3c7", 0.15, 0.135);
      for (const a of [-0.4, 0, 0.4]) {
        face.disk(picture + a, 4.4, 0.18, brass, 0.17);
        face.disk(picture + a, 4.4, 0.066, "#79401e", 0.181);
      }
    });
  },
);

export const wilensky = storefront(
  "Wilensky",
  [-417.412, -555.738, -422.049, -548.602],
  ["76355b87-28da-4082-b466-052367408c5a"],
  (f, w) => {
    const jade = "#018869",
      dark = "#164937";
    // The two upper balconies form a diamond on the municipal outline.
    const corner = f.turn(w + 1.96, 0.68, 45);
    const left = f.turn(w - 1.92, 0, 0);
    const right = f.turn(w + 1.32, -1.31, 90);
    for (const cheek of [f.turn(w, 0, -45), f.turn(w + 2.62, 0.03, 135)]) {
      cheek.box(0, 1.85, -0.2, 3.32, ["brick", "#974330"], 0.04);
      cheek.box(0, 1.85, 2.77, 2.94, jade, 0.12);
    }
    for (const bay of [left, right]) {
      bay.box(0, 1.83, -0.26, 2.98, ["brick", "#974330"], 0.08);
      bay.pane(0.05, 1.78, 0.51, 2.79, jade);
      bay.box(0.02, 1.82, 0.38, 0.53, jade);
      bay.box(0.02, 1.82, 2.77, 2.94, jade);
      bay.box(0.12, 1.72, 0.57, 0.9, dark, 0.155, 0.12);
      bay.label("WILENSKY", 0.92, 1.39, 0.232, brass, 0.14);
      bay.label("MOE WILENSKY", 0.92, 0.68, 0.102, ivory, 0.16);
    }
    corner.box(-0.93, 0.93, -0.22, 3.32, jade, 0.05);
    corner.door(-0.29, 0.82, 2.24, jade, 0.65);
    corner.pane(-0.87, -0.29, 0.67, 2.24, jade, 1, 3);
    corner.pane(-0.87, 0.82, 2.24, 2.75, dark);
    corner.box(-0.18, 0.18, 2.11, 2.235, ivory, 0.17);
    corner.label("34", 0, 2.13, 0.08, coal, 0.18);
    corner.box(-1, 1, 2.89, 3.21, jade, 0.44);
    if (f.kit.far) return;
    corner.box(-0.93, 0.93, 3.21, 5.52, ["brick", "#974330"], 0.07);
    corner.pane(-0.56, 0.56, 3.21, 5.34, ivory, 2);
    for (const y of [3.21, 4.16]) corner.box(-0.96, 0.96, y, y + 0.045, coal, 0.45, 0.39);
    for (let i = 0; i <= 12; i++) {
      const x = -0.94 + i * 0.156;
      corner.box(x - 0.012, x + 0.012, 3.21, 4.16, coal, 0.432, 0.408);
    }
  },
);

export const schwartz = storefront(
  "Schwartz’s",
  [915.88, 232.86, 926.51, 239.67],
  ["281429-00-106", "281426-10-128"],
  (wall) => {
    // Both entrances sit on the projecting ground floor under the two signs.
    wall.box(0.55, 12.58, -0.25, 3.28, ["brick", "#9d4738"], 0.31);
    const f = wall.turn(0, 0.31, 0);
    const orange = "#cc5d30",
      red = "#9b2824",
      steel = "#aea59a";
    f.box(0.55, 6.46, -0.3, 3.34, ["brick", "#9d4738"], 0.053);
    f.pane(0.7, 3.52, 0.36, 2.68, steel, 2);
    f.door(3.55, 4.59, 2.68, steel);
    f.box(0.56, 4.77, 2.58, 3.25, ivory, 0.41);
    f.label("SCHWARTZ'S", 2.66, 2.76, 0.296, red, 0.418);
    f.box(0.6, 4.75, 2.49, 2.62, red, 0.71);
    f.box(6.47, 12.58, -0.25, 3.28, ["tile", "#bcb2a4"], 0.057);
    f.pane(6.64, 9.05, 0.51, 2.61, steel);
    f.door(9.13, 10.18, 2.58, "#534239");
    f.pane(10.25, 12.41, 0.58, 2.61, steel);
    f.box(6.55, 12.5, 2.52, 2.75, coal, 0.95);
    f.box(6.55, 12.5, 2.56, 2.61, ivory, 0.965, 0.95);
    const mid = 9.54;
    f.vee(mid, 5.5, 12, (wall, side) => {
      const x = side * 1.375;
      wall.box(x - 1.375, x + 1.375, 2.92, 4.12, coal, 0.11);
      wall.box(x - 1.34, x + 1.34, 2.97, 4.07, orange, 0.125, 0.11);
      wall.box(x - 1.28, x + 1.28, 3, 4.04, ivory, 0.14, 0.125);
      wall.label("CHARCUTERIE", x, 3.68, 0.248, coal, 0.146, 0.76);
      if (f.kit.fine) wall.label("HÉBRAÏQUE", x, 3.32, 0.255, coal, 0.146);
      wall.label("DE MONTREAL INC.", x, 3.1, 0.124, coal, 0.146);
    });
    f.box(mid - 0.09, mid + 0.09, 4.2, 6.53, coal, 0.21);
    f.blade(mid, 0.61, (wall) => {
      wall.box(-0.45, 0.45, 4.16, 6.56, coal, 0.13);
      wall.box(-0.41, 0.41, 4.21, 6.51, orange, 0.143, 0.13);
      wall.box(-0.33, 0.33, 4.43, 6.45, ivory, 0.152, 0.143);
      [..."SCHWARTZ'S"].forEach((c, i) => wall.label(c, 0, 6.255 - 0.192 * i, 0.148, coal, 0.16));
    });
  },
);
