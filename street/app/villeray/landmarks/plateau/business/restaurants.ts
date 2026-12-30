import { storefront, brass, coal, ivory } from "./front.ts";

export const entrepot = storefront(
  "L’Entrepôt Mont-Royal",
  [-248.502, 297.599, -244.595, 291.719],
  ["535570-00-120"],
  (f, w) => {
    const steel = "#424545";
    f.box(0.02, w - 0.01, -0.22, 3.87, ["brick", "#994331"], 0.086);
    for (const x of [0.32, 2.89]) {
      f.pane(x, x + 2.37, 0.32, 2.86, steel, 2, 4);
      f.box(x - 0.037, x + 2.41, 2.73, 2.89, steel, 0.31);
      f.box(x - 0.047, x + 2.4, 0.24, 0.372, ["boards", "#98603d"], 0.335);
    }
    f.door(5.55, 6.81, 2.84, steel);
    f.box(0.08, w - 0.13, 3.01, 3.72, coal, 0.48);
    f.label("L'ENTREPÔT", w / 2, 3.128, 0.41, ivory, 0.485);
    if (f.kit.fine) for (let i = 0; i < 20; i++) f.disk(0.29 + i * 0.34, 3.02, 0.04, brass, 0.513, 0.49);
  },
);

export const tri = storefront(
  "Tri Express",
  [-411.024, -568.82, -414.712, -563.878],
  ["d27f469b-f7c4-4468-92e2-f5568b6d3cc3"],
  (f, w) => {
    const red = "#8f3127",
      oak = "#845439";
    f.box(0.02, w, -0.25, 3.56, ["boards", oak], 0.067);
    for (let i = 0; i < 2; i++) {
      const x = 0.27 + i * 2.83;
      f.pane(x, x + 2.64, 0.67, 2.46, ivory);
      f.pane(x, x + 2.64, 2.48, 3.29, oak, 3);
      f.box(x, x + 2.64, 0.61, 0.72, oak, 0.24);
      if (f.kit.fine) for (const a of [0.62, 2.11]) f.disk(x + a, 2.151, 0.15, ivory, 0.144);
    }
    const side = f.turn(w, 0, 50.1);
    side.box(0, 2.61, -0.27, 3.56, oak, 0.063);
    side.door(0.69, 1.88, 2.54, oak, 0.39);
    side.pane(0.55, 2.05, 2.54, 3.1, oak, 2);
    f.box(0.085, w - 0.04, 3.16, 3.807, red, 0.46);
    f.label("TRI EXPRESS", 3, 3.294, 0.347, ivory, 0.468);
    for (const x of [0.61, 5.37]) {
      f.disk(x, 3.48, 0.204, ivory, 0.475, 0.46);
      f.disk(x, 3.48, 0.122, red, 0.488);
    }
  },
);

export const toni = storefront(
  "Pizza Toni",
  [-826.942, -670.481, -831.746, -663.103],
  ["93fbd3d0-b5f0-4bb6-ab69-e1e4b8046d81"],
  (f, w) => {
    const red = "#ca4024",
      trim = "#252a2a";
    f.box(0.04, w - 0.02, -0.25, 3.62, ["tile", "#dfd2b4"], 0.074);
    f.pane(0.35, 3.2, 0.48, 2.82, trim, 2);
    f.door(3.39, 4.58, 2.81, trim);
    f.pane(4.81, 8.49, 0.5, 2.81, trim, 3);
    f.box(0.22, w - 0.2, 2.81, 3.62, red, 0.32);
    f.label("PIZZA", 3.17, 3.077, 0.31, coal, 0.328);
    f.label("TONI", 5.14, 2.98, 0.442, ivory, 0.328);
    f.box(0.97, 1.04, 3.52, 3.59, trim, 1.12);
    f.blade(1, 0.749, (b) => {
      b.disk(0, 3.058, 0.525, red, 0.068, 0);
      b.disk(0, 3.058, 0.434, ivory, 0.084, 0.067);
      b.label("TONI", 0, 2.959, 0.203, red, 0.093);
    });
    if (f.kit.fine) {
      f.box(4.97, 8.39, 0.7, 0.76, ivory, 0.19);
      for (let i = 0; i < 4; i++) {
        const x = 5.42 + 0.83 * i;
        f.disk(x, 1.08, 0.307, brass, 0.14);
        f.disk(x, 1.08, 0.25, red, 0.151);
        for (let j = 0; j < 4; j++)
          f.disk(x + 0.14 * Math.sin(j * 1.57), 1.08 + 0.14 * Math.cos(j * 1.57), 0.055, ivory, 0.165);
      }
    }
  },
);

export const bishop = storefront(
  "Bishop & Bagg",
  [-776.93, -747.85, -782.45, -739.324],
  ["b77c6b57-d5a3-4a4b-888f-4bd41e08019b"],
  (f, w) => {
    const pine = "#263d34";
    f.box(0, w - 0.07, -0.21, 3.86, ["boards", pine], 0.067);
    for (let i = 0; i < 3; i++) {
      const x = 0.33 + i * 3.21;
      f.pane(x, x + 3, 0.62, 3.07, "#dedac7", 3, 3);
      f.box(x - 0.07, x + 3.06, 0.54, 0.679, ["boards", "#644633"], 0.263);
      if (f.kit.fine) f.disk(x + 1.23, 2.26, 0.116, brass, 0.145);
    }
    const end = f.turn(0, 0, -45.8);
    end.box(-2.41, 0, -0.25, 3.85, pine, 0.071);
    end.door(-2, -0.48, 2.68, "#55402c", 0.86);
    end.pane(-2, -0.48, 2.68, 3.09, ivory, 3);
    end.box(-2.4, 0, 3.11, 3.81, pine, 0.435);
    f.box(0.01, w - 0.04, 3.11, 3.81, pine, 0.436);
    f.label("BISHOP AND BAGG", 4.99, 3.308, 0.365, brass, 0.451);
    for (const x of [0.71, 9.33]) {
      f.disk(x, 3.46, 0.214, brass, 0.459, 0.44);
      f.label("B", x, 3.36, 0.179, pine, 0.466);
    }
  },
);
