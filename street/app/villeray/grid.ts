import type { Point } from "./geo.ts";

/** Metres between two heights of the ground. */
export const step = 8;
/**
 * Heights of the ground in centimetres, row after row from the north-west. Without a `middle` the
 * grid lies around the origin, and without `cells` it is as wide and as deep as an area.
 */
export type Heights = number[] & {
  middle?: Point;
  cells?: Point;
  /** For each cell whether this map draws it. Without it, the map has all of its ground to itself. */
  own?: Uint8Array;
  /** The outline of the part of the city that it belongs to. */
  rings?: Point[][];
};
const origin: Point = [0, 0],
  area: Point = [512, 448];
export const middleOf = (heights: Heights) => heights.middle ?? origin;
/** How many cells there are from west to east, and from north to south. */
export const cellsOf = (heights: Heights) => heights.cells ?? area;
/** The middle of the ground that a grid covers and its size, in metres. */
export const boxOf = (heights: Heights): [x: number, z: number, wide: number, deep: number] => {
  const [x, z] = middleOf(heights),
    [columns, rows] = cellsOf(heights);
  return [x, z, columns * step, rows * step];
};
/** Whether a place lies on that ground, at least `margin` metres from its edge. */
export function covers(heights: Heights, x: number, z: number, margin = 0) {
  const [u, v, wide, deep] = boxOf(heights);
  return Math.abs(x - u) < wide / 2 - margin && Math.abs(z - v) < deep / 2 - margin;
}

/** The cells whose middle lies inside an outline: those of the ground that belong to a map. */
export function cellsInside(heights: Heights, rings: readonly (readonly (readonly number[])[])[]) {
  const [columns, rows] = cellsOf(heights),
    [x, z, wide, deep] = boxOf(heights);
  const found = new Uint8Array(columns * rows);
  for (let j = 0; j < rows; j++) {
    const v = z - deep / 2 + (j + 0.5) * step,
      met: number[] = [];
    for (const ring of rings)
      ring.forEach(([a, from], k) => {
        const [b, to] = ring[(k + 1) % ring.length];
        if (from > v !== to > v) met.push(a + ((b - a) * (v - from)) / (to - from));
      });
    met.sort((p, q) => p - q);
    const cell = (at: number) => Math.max(0, Math.min(columns, Math.ceil((at - x + wide / 2) / step - 0.5)));
    for (let k = 0; k + 1 < met.length; k += 2) found.fill(1, j * columns + cell(met[k]), j * columns + cell(met[k + 1]));
  }
  return found;
}
/** Whether the ground at a place belongs to a map, and not to the city around it. */
export function owns(heights: Heights, x: number, z: number) {
  if (!covers(heights, x, z)) return false;
  if (!heights.own) return true;
  const [u, v, wide, deep] = boxOf(heights);
  return heights.own[Math.floor((z - v + deep / 2) / step) * cellsOf(heights)[0] + Math.floor((x - u + wide / 2) / step)] === 1;
}
