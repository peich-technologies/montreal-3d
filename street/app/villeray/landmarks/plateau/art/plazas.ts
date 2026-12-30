import { type P2, type P3, type Finish, type Kit, Frame } from "../../kit.ts";
import { artwork, box, granite, dark } from "./materials.ts";

const water: Finish = ["paint", "#85acac"];
const jet: Finish = ["paint", "#cee3e2"];
const white: Finish = ["paint", "#ece9de"];
const blue: Finish = ["paint", "#255880"];

function terrace(k: Kit, y: number, outline: P2[], low: number, h: number, material: Finish) {
  const top = new Frame([0, y, 0], [1, 0, 0], [0, 1, 0], [0, 0, -1]);
  k.slab(
    top,
    outline.map(([x, z]) => [x, -z]),
    low,
    h,
    material,
    { back: false },
  );
}

export const devonshire = artwork("Cascade du parc Devonshire", [1014.85, 401.9], -12, 5.87, (k, y) => {
  // Surveyed outline of the cascade and its two asymmetric lobes.
  const outline: P2[] = [
    [2.5, -3],
    [-1.8, -3],
    [-2.6, -2.7],
    [-3.3, -2.1],
    [-3.7, -1.3],
    [-3.7, 3.3],
    [1.4, 3.3],
    [2.2, 3],
    [2.7, 2.6],
    [2.9, 2.1],
    [2.8, 1.1],
    [2.7, 0.4],
    [3.2, -0.2],
    [3.6, -0.7],
    [4.2, -1],
    [4.9, -1.7],
    [4.9, -2.4],
    [4.3, -2.8],
    [3.5, -3],
  ];
  terrace(k, y, outline, -0.53, 0.247, granite);
  terrace(
    k,
    y,
    outline.map(([x, z]) => [x * 0.94, z * 0.94]),
    0.246,
    0.266,
    water,
  );
  for (let j = 0; j < 3; j++) {
    const x = -3.47 + j * 1.476,
      h = 1.187 - j * 0.31;
    const ledge: P2[] = [
      [x, -1.303],
      [x + 0.734, -1.289],
      [x + 1.468, -0.87],
      [x + 1.739, 0.887],
      [x + 1.407, 2.607],
      [x + 1.149, 3.079],
      [x, 3.079],
    ];
    terrace(k, y, ledge, 0.265, h, granite);
    terrace(
      k,
      y,
      ledge.map(([u, z]) => [u + 0.004, z * 0.96]),
      h,
      h + 0.016,
      water,
    );
    for (const z of [0.087, 1.281]) {
      const a = x + (z > 1 ? 1.658 : 1.61);
      box(k, a, 0.139, y + h - 0.32, y + h + 0.022, z - 0.24, z + 0.24, water);
      if (k.fine)
        for (let i = -2; i <= 2; i++)
          k.tube(
            [
              [a - 0.17, y + h + 0.025, z + 0.103 * i],
              [a + 0.069, y + h + 0.027, z + 0.103 * i],
              [a + 0.122, y + h - 0.331, z + 0.103 * i],
            ],
            0.028,
            jet,
            5,
          );
    }
  }
  for (const [x, z, h, r] of [
    [-2.56, -0.62, 1.211, 0.4],
    [-2.644, 2.104, 1.18, 0.305],
    [-1.55, 1.58, 0.87, 0.463],
    [-1.192, -0.983, 0.71, 0.335],
    [0.37, 0.391, 0.571, 0.483],
    [0.293, 2.443, 0.495, 0.511],
    [0.983, -0.65, 0.276, 0.406],
    [1.862, 1.628, 0.323, 0.388],
    [2.864, -1.871, 0.29, 0.411],
    [2.089, -0.56, 0.29, 0.263],
  ]) {
    k.lathe(
      [x, y + h - 0.075, z],
      [
        [r * 0.73, 0],
        [r, r * 0.37],
        [0.783 * r, 0.918 * r],
        [0, r * 1.061],
      ],
      k.sides(11),
      ["limestone", z < 0 ? "#a59278" : "#716f65"],
      { flat: true, lobes: (t) => 1 + 0.15 * Math.cos(3 * t + x) },
    );
  }
});

export const lahaie = artwork("Fontaine du parc Lahaie", [-168.12, -521.95], 33, 10.43, (k, y) => {
  // The round head faces the church, the narrow rill runs away from it.
  const half: P2[] = [
    [0, -5],
    [1.117, -4.782],
    [1.94, -4.147],
    [2.32, -3.384],
    [3.181, -3.384],
    [3.181, -2.916],
    [3.927, -2.613],
    [4.214, -1.519],
    [3.974, -0.372],
    [3.181, 0.022],
    [3.181, 0.734],
    [1.76, 0.734],
    [1.76, 9.711],
    [0, 9.711],
  ];
  const rim: P2[] = [
    ...half,
    ...half
      .slice(1, -1)
      .reverse()
      .map(([x, z]): P2 => [-x, z]),
  ];
  terrace(k, y, rim, -0.67, 0.414, granite);
  terrace(
    k,
    y,
    rim.map(([x, z]) => [x * 0.895, z * 0.973]),
    0.41,
    0.427,
    water,
  );
  k.lathe(
    [0, y, -1.7],
    [
      [1.684, 0.401],
      [1.684, 1.037],
      [1.743, 1.064],
      [1.743, 1.157],
      [0, 1.157],
    ],
    k.sides(32),
    granite,
  );
  k.lathe(
    [0, y, -1.7],
    [
      [1.539, 1.157],
      [0, 1.159],
    ],
    k.sides(32),
    water,
  );
  for (let j = 0; j < 7; j++) {
    const a = j * 1.047198,
      x = j ? 0.657 * Math.cos(a) : 0,
      z = j ? 0.657 * Math.sin(a) : 0,
      h = j ? 2.74 : 3.815;
    k.lathe(
      [x, y, -1.7 + z],
      [
        [0.163, 1.156],
        [0.136, 1.573],
        [0.097, h - 0.24],
        [0, h],
      ],
      k.sides(9),
      jet,
      { lobes: (t) => 1 + 0.216 * Math.cos(3 * t) },
    );
    if (!k.far)
      k.tube(
        Array.from({ length: 13 }, (_, i): P3 => {
          const r = 1.03 + 0.155 * i;
          return [r * Math.cos(a), y + 1.138 + 0.417 * i - 0.0394 * i * i, -1.7 + r * Math.sin(a)];
        }),
        0.026,
        jet,
        4,
      );
  }
  for (let i = 0; i < 7; i++)
    k.lathe(
      [0, y, 1.436 + i * 1.226],
      [
        [0.121, 0.418],
        [0.069, 1.134],
        [0, 1.411],
      ],
      k.sides(9),
      jet,
    );
});

export const portugal = artwork("Fontaine du parc du Portugal", [463.87, -92], 33, 4.36, (k, y) => {
  const n = k.sides(60);
  k.lathe(
    [0, y, 0],
    [
      [3.7, -0.39],
      [3.7, 0.11],
      [3.534, 0.12],
      [3.534, 0.482],
      [3.665, 0.5],
      [3.665, 0.635],
      [0, 0.635],
    ],
    n,
    granite,
  );
  k.lathe(
    [0, y, 0],
    [
      [3.539, 0.138],
      [3.539, 0.461],
    ],
    n,
    white,
  );
  k.lathe(
    [0, y, 0],
    [
      [3.416, 0.635],
      [0, 0.639],
    ],
    n,
    ["paint", "#648448"],
  );
  box(k, 0, 0.437, y + 0.632, y + 2.42, -0.216, 0.22, white);
  box(k, 0, 0.575, y + 2.42, y + 2.733, -0.31, 0.311, white);
  if (!k.far)
    for (let i = 0; i < 112; i++) {
      const point = (u: number, h: number): P3 => [
        3.558 * Math.sin((u * Math.PI) / 56),
        y + h,
        3.558 * Math.cos((u * Math.PI) / 56),
      ];
      k.face([point(i - 0.45, 0.301), point(i, 0.168), point(i + 0.45, 0.301), point(i, 0.423)], blue);
    }
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.957,
      z = i === 1 ? -2.061 : -1.186,
      h = i === 1 ? 6.12 : 5.481;
    k.lathe(
      [x, y, z],
      [
        [0.049, 0.626],
        [0.037, h],
        [0, h],
      ],
      k.sides(11),
      granite,
    );
    const panel = (u: number, t: number): P3 => [
      x + u * 0.853,
      y + h - 0.128 - 0.81 * t - 0.303 * u,
      z + 0.099 * Math.sin(7 * u + 0.438 * t),
    ];
    const m = k.fine ? 9 : 3;
    for (let j = 0; j < m; j++) {
      const p = j / m,
        q = (j + 1) / m;
      const loop = [panel(p, 0), panel(p, 1), panel(q, 1), panel(q, 0)];
      const cloth: Finish =
        i === 1
          ? blue
          : i === 0 && p < 0.33
            ? ["paint", "#377a45"]
            : i === 2 && p >= 0.33 && p < 0.66
              ? white
              : ["paint", "#b6393b"];
      k.face(loop, cloth);
      k.face([...loop].reverse(), cloth);
    }
  }
});

function blossoms(k: Kit, x: number, y: number, z: number, r: number, flowers: Finish) {
  const leaves: Finish = ["paint", "#3a5940"];
  k.lathe(
    [x, y, z],
    [
      [r * 0.65, 0],
      [r * 0.92, r * 1.314],
      [0, r * 1.314],
    ],
    k.sides(10),
    dark,
  );
  k.lathe(
    [x, y, z],
    [
      [r * 0.624, r * 1.19],
      [r * 1.232, r * 1.453],
      [r * 0.91, r * 1.932],
      [0, r * 2.204],
    ],
    k.sides(11),
    leaves,
  );
  if (k.far) return;
  const n = k.fine ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    k.lathe(
      [x + r * 0.823 * Math.cos(a), y + 1.812 * r, z + r * 0.81 * Math.sin(a)],
      [
        [0, 0],
        [r * 0.42, 0.262 * r],
        [r * 0.378, 0.526 * r],
        [0, 0.544 * r],
      ],
      k.sides(6),
      flowers,
      { flat: true },
    );
  }
}

export const flowers = artwork("Présentoirs de Dragon Flowers", [-954.006, -980.165], 33, 3.18, (k, y) => {
  const colours: Finish[] = [
    ["paint", "#aa4369"],
    ["paint", "#704390"],
    white,
    ["paint", "#ead64f"],
    ["paint", "#b33738"],
  ];
  for (const s of [-1, 1]) {
    const cx = s * 1.741;
    for (const dx of [-0.833, 0.833]) {
      box(k, cx + dx, 0.046, y - 0.234, y + 1.357, 0.201, 0.255, dark);
      box(k, cx + dx, 0.046, y - 0.234, y + 0.592, 0.736, 0.785, dark);
    }
    for (let j = 0; j < 2; j++) {
      const h = y + 0.539 + j * 0.644;
      box(k, cx, 1.801, h, h + 0.05, 0.172, j ? 0.584 : 0.814, dark);
      for (let i = -1; i <= 1; i++)
        blossoms(k, cx + i * 0.537, h + 0.05, j ? 0.38 : 0.553, 0.203, colours[(i + 2 + j * 2 + s) % 5]);
    }
    for (const i of [-1, 1])
      blossoms(k, cx + 0.411 * i, k.ground(cx + 0.411 * i, 1.17) - 0.042, 1.17, 0.262, colours[(i + 3 + s) % 5]);
    box(k, cx, 0.048, y + 3.157, y + 3.216, -0.031, 0.708, dark);
    box(k, cx, 0.026, y + 2.818, y + 3.161, 0.656, 0.682, dark, 0);
    blossoms(k, cx, y + 2.659, 0.669, 0.198, white);
  }
});
