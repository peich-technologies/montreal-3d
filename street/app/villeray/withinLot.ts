import type { Drawing } from "./facades.ts";

/** The sides of a home that give way to a neighbour, as its own drawing sees them: a sum of these. */
export const left = 1,
  right = 2;
/** Metres kept from the line between two homes, how far over it a part can be drawn back, and what it is drawn into. */
const gap = 0.04,
  most = 1,
  room = 2;
/** What stands before a wall and not in it starts this far out. */
const out = 0.3;

/** Draws the stairs, balconies and porches of a home back over the line to its neighbours, on the given sides. */
export function withinLot(d: Drawing, sides: number): Drawing {
  if (!sides) return d;
  const half = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]) / 2;
  const kinds = new Map<number, string>();
  for (const [kind, from, to] of d.parts ?? []) for (let i = from; i < to; i++) kinds.set(i, kind);
  const outside = (box: Drawing["boxes"][number], i: number) =>
    ["deck", "rail", "post"].includes(kinds.get(i) ?? "") || (!kinds.has(i) && box[2] + box[5] / 2 > out);
  const reaches = [
    ...d.flight.flatMap((step) => step.map((p) => p[0])),
    ...d.boxes.flatMap((box, i) => (outside(box, i) ? [box[0] - box[3] / 2, box[0] + box[3] / 2] : [])),
    ...(d.parts ?? []).flatMap(([kind, , , , , ...v]) =>
      kind === "rail" || kind === "post" ? [+v[0], +v[3]] : kind === "deck" ? [+v[0] - +v[3] / 2, +v[0] + +v[3] / 2] : [],
    ),
  ];
  const ends = ([-1, 1] as const).map((side) => {
    const far = Math.max(...reaches.map((x) => side * x)),
      line = half - gap;
    return sides & (side < 0 ? left : right) && far > line && far < half + most ? far : undefined;
  });
  if (ends.every((far) => far === undefined)) return d;
  /** Leaves the middle of the home alone and draws the rest together, evenly. */
  const at = (x: number) => {
    const far = ends[x < 0 ? 0 : 1],
      from = half - gap - room,
      away = Math.abs(x);
    return far === undefined || away <= from ? x : Math.sign(x) * (from + ((away - from) * room) / (far - from));
  };
  const point = <P extends readonly number[]>(p: P) => p.map((v, k) => (k ? v : at(v))) as unknown as P;
  const across = (x: number, w: number): [number, number] => {
    const [l, r] = [at(x - w / 2), at(x + w / 2)];
    return [(l + r) / 2, r - l];
  };
  const wide = <B extends (number | string | undefined)[]>(row: B, x: number) => {
    const [middle, w] = across(row[x] as number, row[x + 3] as number);
    return row.map((v, k) => (k === x ? middle : k === x + 3 ? w : v)) as B;
  };
  return {
    ...d,
    flight: d.flight.map(([p, q]) => [point(p), point(q)]),
    boxes: d.boxes.map((box, i) => (outside(box, i) ? wide(box, 0) : box)),
    rods: d.rods.map(([p, q, ...look]) => (Math.max(p[2], q[2]) > out ? [point(p), point(q), ...look] : [p, q, ...look])),
    parts: d.parts?.map((part) => {
      if (part[0] === "deck") return wide(part, 5);
      if (part[0] !== "rail" && part[0] !== "post") return part;
      return part.map((v, k) => (k === 5 || k === 8 ? at(+v) : v)) as typeof part;
    }),
    yard: d.yard?.map(([kind, l, r, ...look]) => [kind, Math.max(l, ends[0] ? gap - half : l), Math.min(r, ends[1] ? half - gap : r), ...look]),
  };
}

/** Ends the edge of the roof at the ends of the wall, where that of the next home begins at the same height. */
export function roofWithinLot(d: Drawing, insetLeft = 0, insetRight = insetLeft): Drawing {
  const half = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]) / 2;
  const edges = new Set(["cap", "cornice"]),
    over = (x: number, w: number) => w > 0.2 && Math.abs(x) < half && (x - w / 2 < -half + insetLeft - 0.002 || x + w / 2 > half - insetRight + 0.002);
  let { boxes } = d,
    changed = false;
  const ending = <B extends (number | string | undefined)[]>(row: B, x: number) => {
    const [middle, w] = [row[x] as number, row[x + 3] as number];
    if (!over(middle, w)) return row;
    const [l, r] = [Math.max(-half + insetLeft, middle - w / 2), Math.min(half - insetRight, middle + w / 2)];
    if (r <= l) return row;
    changed = true;
    return row.map((v, k) => (k === x ? (l + r) / 2 : k === x + 3 ? r - l : v)) as B;
  };
  const parts = d.parts?.map((part) => {
    if (!edges.has(part[0]) || Math.abs(+(part[10] ?? 0)) > 0.01) return part;
    boxes = boxes.map((box, i) => (i < part[1] || i >= part[2] || box[8] ? box : ending(box, 0)));
    return ending(part, 5);
  });
  return changed ? { ...d, boxes, parts } : d;
}
