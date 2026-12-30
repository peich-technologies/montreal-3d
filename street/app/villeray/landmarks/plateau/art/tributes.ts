import { facing, rect, type Finish, type Kit, type P3 } from "../../kit.ts";
import { artwork, granite, dark, bronze, box, plinth } from "./materials.ts";
import { head, oval } from "./portraits.ts";

export const mance = artwork("Monument à Jeanne Mance", [999.53, 515.91], -147, 2.43, (k, y) => {
  const limestone: Finish = ["limestone", "#beb6a4"];
  plinth(k, y, 3.52, 3.04, 0.22);
  for (const [w, d, h, t] of [
    [3.27, 2.91, 0.22, 0.58],
    [3.06, 2.73, 0.58, 0.69],
    [2.78, 2.48, 0.69, 1.06],
    [2.43, 2.11, 1.06, 2.64],
    [2.51, 2.17, 2.64, 2.88],
    [2.28, 2, 2.88, 2.984],
  ])
    box(k, 0, w, y + h, y + t, -d / 2, d / 2, limestone, 0.028);
  if (k.fine)
    for (let i = -3; i <= 3; i++) {
      box(k, i * 0.332, 0.035, y + 2.683, y + 2.829, 1.083, 1.105, granite, 0);
      box(k, i * 0.332, 0.12, y + 2.733, y + 2.772, 1.083, 1.106, granite, 0);
    }
  const b = y + 2.984;
  oval(k, [0, b + 0.069, 0], 1.018, 0.104, 0.834, dark);
  // Mance leans over the patient's raised right hand.
  k.lathe(
    [0.196, b, -0.219],
    [
      [0.779, 0.1],
      [0.551, 0.619],
      [0.376, 1.108],
      [0.24, 1.34],
      [0.319, 1.68],
      [0.09, 1.823],
    ],
    k.sides(33),
    dark,
    { lobes: (t) => 0.943 + 0.076 * Math.cos(11 * t) },
  );
  oval(k, [0.003, b + 1.649, -0.015], 0.393, 0.247, 0.273, dark);
  head(k, [-0.161, b + 1.967, 0.121], 0.164, dark);
  oval(k, [-0.072, b + 2.015, -0.037], 0.151, 0.16, 0.123, dark);
  k.tube(
    [
      [-0.263, b + 1.686, 0],
      [-0.412, b + 1.31, 0.174],
      [-0.624, b + 1.003, 0.349],
    ],
    0.092,
    dark,
  );
  k.tube(
    [
      [0.299, b + 1.71, 0.08],
      [0.27, b + 1.367, 0.293],
      [0.034, b + 1.128, 0.478],
    ],
    0.106,
    dark,
  );
  oval(k, [-0.207, b + 0.436, 0.479], 0.382, 0.205, 0.264, bronze);
  oval(k, [-0.294, b + 0.793, 0.42], 0.284, 0.436, 0.184, bronze);
  head(k, [-0.149, b + 1.127, 0.39], 0.139, bronze);
  for (const s of [-1, 1]) {
    k.tube(
      [
        [-0.241, b + 0.53, 0.497],
        [0.251, b + 0.43 + s * 0.114, 0.548 + s * 0.101],
        [0.939, b + 0.187 + s * 0.092, 0.704 + s * 0.118],
      ],
      0.101,
      bronze,
    );
    k.tube(
      [
        [-0.321 + s * 0.198, b + 0.902, 0.5],
        [-0.416 + s * 0.255, b + 0.603, 0.65],
        [-0.267 + s * 0.376, b + 0.316, 0.621],
      ],
      0.079,
      bronze,
    );
  }
});

const white: Finish = ["paint", "#f3f2e9"];

function bicycleWheel(k: Kit, x: number, y: number) {
  const n = k.sides(32);
  const rim = (j: number, r: number, z: number): P3 => [
    x + r * Math.cos((j * 2 * Math.PI) / n),
    y + r * Math.sin((j * 2 * Math.PI) / n),
    z,
  ];
  for (let j = 0; j < n; j++) {
    for (const z of [-0.019, 0.019]) {
      const face = [rim(j, 0.314, z), rim(j, 0.348, z), rim(j + 1, 0.348, z), rim(j + 1, 0.314, z)];
      k.face(z > 0 ? face : face.reverse(), white);
    }
    k.face([rim(j, 0.348, 0.019), rim(j, 0.348, -0.019), rim(j + 1, 0.348, -0.019), rim(j + 1, 0.348, 0.019)], white);
    if (k.fine && j % 2 === 0) k.tube([[x, y, 0], rim(j, 0.314, 0)], 0.004, white, 4);
  }
}

export const bicycle = artwork("Vélo fantôme (Andrea Rovere)", [-8.68, 186.96], -59, 1.13, (k, y) => {
  for (const x of [-0.54, 0.54]) bicycleWheel(k, x, k.ground(x, 0) + 0.339);
  const rear: P3 = [0.54, k.ground(0.54, 0) + 0.339, 0],
    hub: P3 = [0.126, y + 0.311, 0],
    top: P3 = [0.245, y + 0.855, 0],
    stem: P3 = [-0.353, y + 0.829, 0];
  const edges: P3[][] = [
    [rear, hub, top, rear],
    [hub, stem, top],
    [[-0.54, k.ground(-0.54, 0) + 0.339, 0], stem, [-0.417, y + 1.126, 0]],
  ];
  for (const line of edges) {
    for (let j = 1; j < line.length; j++) {
      const [a, b] = line[j - 1],
        [c, d] = line[j];
      const l = Math.hypot(c - a, d - b),
        dx = ((d - b) * 0.016) / l,
        dy = ((a - c) * 0.016) / l;
      k.slab(
        facing(0, 0),
        [
          [a - dx, b - dy],
          [a + dx, b + dy],
          [c + dx, d + dy],
          [c - dx, d - dy],
        ],
        -0.015,
        0.015,
        white,
        { back: true },
      );
    }
  }
  box(k, 0.236, 0.232, y + 0.852, y + 0.911, -0.062, 0.062, white);
  k.tube(
    [
      [-0.47, y + 1.143, -0.269],
      [-0.427, y + 1.125, 0],
      [-0.47, y + 1.143, 0.269],
    ],
    0.021,
    white,
  );
  box(k, -0.13, 0.297, y + 0.628, y + 0.792, 0.015, 0.032, white);
  if (k.far) return;
  for (const h of [0.683, 0.735]) box(k, -0.131, 0.19, y + h, y + h + 0.013, 0.032, 0.034, dark, 0);
  const petals: Finish[] = [["paint", "#cb5255"], ["paint", "#e8b246"], white];
  for (let i = 0; i < 9; i++) {
    const flower: P3 = [
      0.024 + Math.sin(4 * i) * 0.108,
      y + 1.047 + Math.sin(2 * i) * 0.107,
      0.116 + 0.073 * Math.cos(i),
    ];
    k.tube([[0.095, y + 0.584, 0.038], flower], 0.012, bronze, 4);
    oval(k, flower, 0.049, 0.052, 0.041, petals[i % 3]);
  }
});

export const dion = artwork("Fontaines (Myriam Dion)", [-1062.27, -253.86], -56.6, 15.65, (k) => {
  for (const x of [-14.3, 0, 14.3]) {
    const h = x ? 6.8 : 8.25,
      r = x ? 1 : 1.25,
      y = k.ground(x, 0);
    k.lathe(
      [x, y, 0],
      [
        [0.111, -0.312],
        [0.111, h],
        [0, h],
      ],
      k.sides(10),
      white,
    );
    for (let i = 0; i < 8; i++) {
      const f = facing(x, 0, i * 45, y);
      k.slab(
        f,
        [
          [0, -0.24],
          [r * 0.17, -0.24],
          [r * 0.17, h * 0.281],
          [r * 0.968, h * 0.415],
          [r * 0.971, h * 0.462],
          [r * 0.689, h * 0.462],
          [r * 0.287, h * 0.362],
          [r * 0.162, h * 0.362],
          [r * 0.162, h * 0.98],
          [0, h],
        ],
        -0.014,
        0.014,
        white,
        { back: true },
      );
      const ribs = k.fine ? 4 : k.far ? 2 : 3;
      for (let q = 1; q <= ribs; q++) {
        const a = q / ribs,
          u = r * a,
          top = h * (1 - 0.289 * a * a);
        k.slab(f, rect(u - 0.036, h * 0.412, u, top), -0.014, 0.014, white, { back: true });
        if (k.far) continue;
        const n = k.fine ? 4 : 2;
        for (let j = 0; j < n; j++) {
          const v = h * 0.452 + (j * (top - 0.467 * h)) / n;
          k.tube(
            [f.at(u - r / ribs, v - 0.051, 0), f.at(u - 0.09, v + 0.094, 0), f.at(u - 0.012, v, 0)],
            k.fine ? 0.033 : 0.041,
            white,
            4,
          );
        }
      }
    }
  }
});
