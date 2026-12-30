import { storefront, brass, coal, ivory } from "./front.ts";
import { arch, circle } from "../../kit.ts";
export const amour = storefront(
  "Cinéma L’Amour",
  [799.49, 157.867, 805.891, 161.988],
  ["6b17fbad-9afe-4d80-b8a4-d16ac7f9ee96"],
  (f, w) => {
    const red = "#ba3027",
      yellow = "#f4c513";
    f.box(0.03, 7.58, -0.27, 3.23, ["ashlar", "#928878"], 0.05);
    for (let i = 0; i < 3; i++) {
      const x = 1.53 + i * 1.53;
      f.door(x, x + 0.74, 2.34, coal);
      f.door(x + 0.76, x + 1.5, 2.34, coal);
    }
    f.box(1.25, 6.37, 2.36, 2.87, red, 0.64);
    f.box(0.175, 7.435, 2.86, 4.13, coal, 0.45);
    f.box(0.24, 7.36, 2.93, 4.06, yellow, 0.48, 0.45);
    f.label("CINÉMA", 1.42, 3.45, 0.32, red, 0.49);
    f.label("L'AMOUR", 4.84, 3.19, 0.692, red, 0.49);
    f.box(2.7, 6.93, 3.04, 3.1, red, 0.503, 0.48);
    f.blade(w / 2, 0.5, (b) => {
      b.box(-0.5, 0.5, 4.13, 7.87, coal, 0.127);
      b.box(-0.44, 0.44, 4.19, 7.81, yellow, 0.15, 0.127);
      [..."LAMOUR"].forEach((c, i) => b.label(c, 0, 7.24 - i * 0.59, 0.465, red, 0.159, 1.2));
    });
    f.box(w / 2 - 0.112, w / 2 + 0.112, 4.1, 7.86, coal, 1.012, 0.999);
  },
);

export const quat = storefront(
  "Théâtre de Quat’Sous",
  [1198.637, 259.183, 1192.194, 269.592],
  ["49dc0b61-21c0-46b4-a814-174828bff663"],
  (f, w) => {
    const stone = "#e6e2d9",
      steel = "#a2a7a8";
    const wing = f.turn(-5.8, 0.55, 0);
    wing.box(0, 5.8, -0.25, 11.76, stone, 0.083);
    wing.pane(0.24, 5.55, 0.1, 2.86, coal, 4);
    wing.box(0.18, 5.6, 6.05, 11.74, coal, 0.21);
    for (let i = 0; i < 4; i++) {
      const x = 0.3 + i * 1.3;
      wing.box(x, x + 1.16, 3.25, 5.9, i % 2 ? "#958e86" : "#bab6ab", 0.135);
    }
    f.box(0, w, -0.2, 13.41, stone, 0.08);
    f.pane(0.2, 5.94, 0.08, 2.96, coal, 4);
    for (let i = 0; i < 3; i++) f.door(5.99 + i, 6.96 + i, 2.94, "#c4bcad", 0.15);
    f.box(-0.1, 9.3, 3, 11.92, ["tile", "#e8e4df"], 0.36);
    f.pane(9.3, 12.18, 3, 11.9, steel, 2, 4, 0.17);
    f.pane(0.01, 9.19, 11.93, 13.76, steel, 9);
    f.label("QUAT'SOUS", 10.75, 2.4, 0.22, coal, 0.12);
    if (!f.kit.far) {
      for (let x = 0.1; x < 9.24; x += 1.15) f.box(x, x + 0.026, 3, 11.89, steel, 0.375, 0.36);
      for (let y = 3.25; y < 11.9; y += 1.45) f.box(0, 9.25, y, y + 0.02, steel, 0.38, 0.36);
      const side = f.turn(w, 0, 90);
      side.pane(0.06, 4, 0.26, 11.9, steel, 3, 5);
    }
  },
  13,
);

export const moderne = storefront(
  "Cinéma Moderne",
  [-342.253, -557.678, -348.764, -561.882],
  ["d90d9a53-80d7-4b08-9129-36391e572257"],
  (f, w) => {
    const nickel = "#544b42",
      gold = "#ffd582";
    f.box(0.03, w - 0.03, -0.25, 3.77, coal, 0.068);
    f.pane(0.19, 1.98, 0.42, 2.94, nickel);
    f.door(2.06, 3.1, 2.43, nickel);
    f.pane(2.06, 3.1, 2.46, 2.94, ivory);
    f.pane(3.19, 7.43, 0.24, 2.98, nickel, 4);
    f.box(0.03, 7.64, 3, 3.49, coal, 0.62);
    f.label("CINÉMA MODERNE", 3.9, 3.1, 0.258, ivory, 0.63);
    if (f.kit.fine) {
      for (let i = 0; i < 34; i++) f.disk(0.24 + i * 0.216, 3.01, 0.047, gold, 0.68, 0.62);
      for (const x of [4.23, 5.22, 6.22]) {
        f.box(x - 0.008, x + 0.008, 2.02, 2.98, coal, 0.151, 0.125);
        f.disk(x, 2, 0.14, gold, 0.165);
      }
    }
  },
);

export const fairTheatre = storefront(
  "Théâtre Fairmount",
  [-718.274, -239.002, -722.673, -240.249],
  ["c066bb93-9c86-4521-9d6e-6318e4040696"],
  (f, w) => {
    const paper = "#d9d9ce",
      blue = "#203857";
    f.box(0.12, w - 0.16, -0.25, 3.52, ["brick", "#7f4738"], 0.09);
    for (let i = 0; i < 2; i++) f.door(1 + i * 1.3, 2.29 + i * 1.3, 2.33, coal);
    f.pane(1, 3.59, 2.35, 3.37, coal);
    f.box(0.93, 3.64, 3.48, 4.69, coal, 0.28);
    f.box(1.02, 3.55, 3.56, 4.61, paper, 0.31, 0.28);
    f.label("FAIRMOUNT", 2.28, 3.95, 0.279, blue, 0.319);
    f.blade(2.27, 0.58, (b) => {
      b.box(-0.58, 0.58, 4.77, 6.68, blue, 0.091);
      [..."FAIRMOUNT"].forEach((c, i) => b.label(c, 0, 6.39 - i * 0.185, 0.136, ivory, 0.096));
    });
    if (f.kit.fine)
      for (let i = 0; i < 6; i++) {
        const x = 1.13 + (i % 3) * 0.27;
        f.box(
          x,
          x + 0.235,
          0.95 + Math.floor(i / 3) * 0.39,
          1.3 + Math.floor(i / 3) * 0.39,
          [brass, "#c1aaba", ivory][i % 3],
          0.151,
          0.123,
        );
      }
  },
);

export const rialto = storefront(
  "Théâtre Rialto",
  [-1206.898, -575.272, -1197.64, -569.33],
  ["f6152c3f-e41c-454c-b9da-14be6d7046b5"],
  (f) => {
    const stone = ["limestone", "#d1c4ad"] as const,
      wood = "#562c28";
    const center = f.turn(-1.53, 0, 0);
    center.box(0, 15.72, -0.29, 11.66, stone, 0.105);
    for (const x of [3.5, 12.18]) center.pane(x - 2.62, x + 2.62, 0.44, 4.1, wood, 5, 2);
    center.door(6.85, 7.81, 3.57, wood);
    center.door(7.89, 8.85, 3.57, wood);
    center.box(-0.09, 15.8, 4.64, 4.96, stone, 0.38);
    center.box(-0.09, 15.8, 11, 11.42, stone, 0.38);
    for (let i = 0; i < 5; i++) {
      const x = 1.8 + i * 3.03;
      center.pane(x - 0.78, x + 0.78, 5.65, 8.41, wood, 2, 2);
      center.disk(x, 9.64, 0.65, "#aa9e8d", 0.201, 0.11);
      if (!f.kit.far) {
        center.disk(x, 9.64, 0.41, coal, 0.215);
        for (const side of [-1, 1])
          center.box(x + side * 1.11 - 0.09, x + side * 1.11 + 0.09, 5.22, 10.85, stone, 0.23);
      }
    }
    for (const [start, depth] of [
      [-8.4, 0.57],
      [14.51, 0.29],
    ]) {
      const end = f.turn(start, depth, 0);
      end.box(0, 6.83, -0.24, 11.89, stone, 0.11);
      end.box(-0.06, 6.87, 11.02, 11.33, stone, 0.45);
      end.kit.glazing(end.frame, arch(3.41, 5.41, 3.02, 5.21, "round", 12), 0.14, {
        columns: 3,
        rows: 3,
        frame: ["paint", wood],
      });
      if (!f.kit.far) {
        end.kit.slab(
          end.frame,
          [
            [0.04, 11.42],
            [6.8, 11.42],
            [3.42, 12.8],
          ],
          0,
          0.26,
          stone,
        );
        end.disk(3.42, 11.98, 0.36, wood, 0.29);
        for (const x of [0.3, 5.96]) end.box(x, x + 0.48, 0.1, 11, stone, 0.29);
      }
      for (let i = 0; i < 4; i++) end.door(1.05 + i * 1.18, 2.2 + i * 1.18, 3.1, wood);
    }
    const canopy = f.turn(-4.98, 0.58, 0);
    canopy.box(-3.21, 3.21, 3.18, 4.71, coal, 2.13);
    for (const face of [
      canopy.turn(0, 2.13, 0),
      canopy.turn(3.21, 1.07, 90),
      canopy.turn(-3.21, 1.07, -90),
    ]) {
      const half = Math.abs(face.frame.n[2]) > 0.5 ? 3.12 : 1;
      face.box(-half, half, 3.4, 4.48, ivory, 0.052);
      face.label("RIALTO", 0, 3.73, half > 2 ? 0.52 : 0.24, coal, 0.06);
      if (f.kit.fine)
        for (let i = -half + 0.12; i < half; i += 0.245)
          for (const y of [3.29, 4.61])
            face.kit.panel(face.frame, circle(i, y, 0.052, 8), ["paint", brass], 0.08);
    }
  },
  17,
);
