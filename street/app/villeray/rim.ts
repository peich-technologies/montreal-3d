import { inside, type Point } from "./geo.ts";
import { boxOf, cellsOf, owns, step, type Heights } from "./grid.ts";

/**
 * Metres inside the outline of a detailed part over which its ground gives way to the plain city.
 * Closer than the first number a cell of the grid may be missing, as each belongs to one side whole.
 */
export const fade = [5.7, 6.5] as const;
/** How many steps of a rim's numbers make a metre, and which number is the outline. */
export const fine = 8,
  outline = 128;
const most = 127;
// The outline is followed in pieces of so many metres at the most.
const piece = 8;

/** The name of a cell so many metres wide. */
export const keyOf = (size: number, x: number, z: number) => `${size}:${Math.floor(x / size)},${Math.floor(z / size)}`;
/** The sizes of cells that the plain city is drawn in. */
const sizes = [step, 32, 128];

/**
 * How far inside its outline every corner of a detailed ground lies, in eighths of a metre above 128,
 * and as much as fits where that is far. The outline does not count where another detailed part goes
 * on. With it come the cells in which the ground gives way.
 */
export function rimOf(heights: Heights, others: readonly Heights[] = []) {
  const [east, south, wide, deep] = boxOf(heights),
    [columns, rows] = cellsOf(heights),
    stride = columns + 1;
  const all = [heights, ...others],
    away = new Int8Array(stride * (rows + 1)).fill(most),
    touched = new Set<string>();
  const [west, north] = [east - wide / 2, south - deep / 2];
  const held = (x: number, z: number) => all.some((one) => owns(one, x, z));
  const within = (x: number, z: number) => all.some((one) => one.rings && inside([x, z], one.rings));
  const far = most / fine;
  for (const ring of heights.rings ?? [])
    ring.forEach(([ax, az], n) => {
      const [bx, bz] = ring[(n + 1) % ring.length],
        long = Math.hypot(bx - ax, bz - az),
        many = Math.ceil(long / piece);
      for (let k = 0; k < many; k++) {
        const at = (t: number): Point => [ax + ((bx - ax) * t) / many, az + ((bz - az) * t) / many];
        const [px, pz] = at(k),
          [qx, qz] = at(k + 1),
          [mx, mz] = at(k + 0.5);
        const u = ((bz - az) / long) * step * 1.5,
          v = ((ax - bx) / long) * step * 1.5;
        if (held(mx + u, mz + v) && held(mx - u, mz - v)) continue;
        const square = (qx - px) ** 2 + (qz - pz) ** 2;
        for (let j = Math.max(0, Math.ceil((Math.min(pz, qz) - far - north) / step)); j <= Math.min(rows, (Math.max(pz, qz) + far - north) / step); j++)
          for (let i = Math.max(0, Math.ceil((Math.min(px, qx) - far - west) / step)); i <= Math.min(columns, (Math.max(px, qx) + far - west) / step); i++) {
            const x = west + i * step,
              z = north + j * step;
            const t = Math.max(0, Math.min(1, ((x - px) * (qx - px) + (z - pz) * (qz - pz)) / square));
            const here = Math.round(Math.hypot(px + (qx - px) * t - x, pz + (qz - pz) * t - z) * fine),
              spot = j * stride + i;
            if (here < away[spot]) away[spot] = here;
          }
      }
    });
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const spot = j * stride + i;
      if (away[spot] === most) continue;
      const x = west + i * step,
        z = north + j * step;
      if (!within(x, z)) away[spot] = -away[spot];
      if (away[spot] >= fade[1] * fine) continue;
      // Every cell of which this is a corner.
      for (const size of sizes) for (const a of [-1, 1]) for (const b of [-1, 1]) touched.add(keyOf(size, x + a, z + b));
    }
  return { rim: Uint8Array.from(away, (v) => outline + v), touched };
}
