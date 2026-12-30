import { type P2, type P3, type Finish, type Kit } from "../../kit.ts";
import { artwork, granite, dark } from "./materials.ts";

const water: Finish = ["paint", "#91babb"];

function basin(k: Kit, y: number) {
  // One quarter of the basin in its own axes. Straight corners separate the two arcs.
  const q: P2[] = [
    [9.22, 0],
    [9.05, 2.9],
    [8.5, 4.9],
    [7.2, 6.6],
    [7.2, 9.2],
    [5, 9.2],
    [3.8, 11.25],
    [1.75, 12.3],
    [0, 12.53],
  ];
  const half: P2[] = [
    ...q,
    ...q
      .slice(0, -1)
      .reverse()
      .map(([x, z]): P2 => [-x, z]),
  ];
  const loop = [
    ...half,
    ...half
      .slice(1, -1)
      .reverse()
      .map(([x, z]): P2 => [x, -z]),
  ];
  const point = ([x, z]: P2, h: number, scale = 1): P3 => [x * scale, y + h, z * scale];
  k.face(loop.map((p) => point(p, 0.31)).reverse(), water);
  loop.forEach((p, i) => {
    const b = loop[(i + 1) % loop.length];
    k.face([point(p, -0.26), point(p, 0.39), point(b, 0.39), point(b, -0.26)], granite);
    k.face([point(p, 0.39), point(p, 0.39, 0.967), point(b, 0.39, 0.967), point(b, 0.39)], granite);
    k.face([point(p, 0.39, 0.967), point(p, 0.29, 0.967), point(b, 0.29, 0.967), point(b, 0.39, 0.967)], granite);
  });
}

export const fountain = artwork("Fontaine du square Saint-Louis", [1521.25, 161.06], 34, 13, (k, y) => {
  basin(k, y);
  k.lathe(
    [0, y, 0],
    [
      [0.59, 0.28],
      [0.59, 0.86],
      [0, 0.86],
    ],
    8,
    granite,
    { flat: true },
  );
  const centre: P3 = [0, y, 0];
  k.lathe(
    centre,
    [
      [0.52, 0.86],
      [0.52, 1.03],
      [0.4, 1.08],
      [0.4, 1.25],
      [0.28, 1.37],
      [0.18, 1.6],
      [0.15, 1.89],
      [0.25, 2.12],
      [0.65, 2.35],
      [1.2, 2.49],
      [1.2, 2.56],
      [0.26, 2.54],
      [0.28, 2.71],
      [0.18, 2.79],
      [0.13, 3.4],
      [0.23, 3.64],
      [0.68, 3.91],
      [0.68, 3.99],
      [0.12, 3.99],
      [0.1, 4.17],
      [0, 4.17],
    ],
    k.sides(28),
    dark,
    { lobes: (a, h) => 1 + (h > 1.23 ? 0.037 : 0) * Math.cos(12 * a) },
  );
  k.lathe(
    centre,
    [
      [0.055, 4.15],
      [0.025, 4.57],
      [0, 4.58],
    ],
    k.sides(8),
    water,
  );
  if (k.far) return;
  const n = k.fine ? 29 : 12;
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    for (const [r, start, end] of [
      [1.2, 2.53, 0.31],
      [0.68, 3.98, 2.56],
    ]) {
      const jet = (d: number, h: number): P3 => [Math.sin(a) * d, y + h, Math.cos(a) * d];
      k.tube([jet(r, start), jet(r + 0.05, start - 0.09), jet(r + 0.07, end)], 0.013, water, 4);
    }
  }
});
