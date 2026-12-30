import type { Shop } from "./shops";
import type { Pole, Route } from "./curb";
import type { Drawing } from "./facades";
import { cellsOf, middleOf, step, type Heights } from "./grid.ts";
export type Point = [number, number];
// Metres along each side of one block of buildings.
export const block = 300;
export type Face = {
  // The wall a corner home shows to its other street.
  side?: boolean;
  projected?: boolean;
  /** A surveyed shop has its front before this wall. */
  shop?: boolean;
  a: Point;
  b: Point;
  address: string;
  year: number;
  floors: number;
  use: string;
  setback: number;
  // Its own height, where the mapped roof covers homes of unequal height.
  h?: number;
  // What the photos show of a home they mostly hide.
  seen?: {
    brick?: string;
    surface?: number;
    stair?: "left" | "right" | "none";
  };
};
export type Roof = {
  id: number;
  // Drawn by its own model.
  modelled?: boolean;
  // Where only a part of the roof has its own model, whether a spot lies on it.
  replaced?: (p: Point) => boolean;
  center: Point;
  rings: Point[][];
  front: number[];
  faces: Face[];
  h: number;
  // The same roof divided between homes of unequal height.
  homes?: { h: number; rings: Point[][] }[];
  stories: number;
  year: number;
  color: string;
  use: string;
  confidence: "low" | "medium" | "high";
  addresses: string[];
  sites: Point[];
  pitch?: {
    axis: Point;
    center: Point;
    ridge: number;
    eave: number;
    slope: number;
  };
};
export type District = {
  walk: Point[][][];
  road: Point[][][];
  junction: Point[][][];
  buildings: Roof[];
  trees: [number, number, number, number][];
  jarry: {
    pond: Point[][];
    paths: Point[][];
    items: Partial<Record<
      "BNC" | "TPN" | "FAB" | "SUV" | "POU",
      [number, number, number][]
    >>;
  };
  parks: [string, number, number, number][];
  heights: Heights;
  /** The middle of the grid of heights. */
  middle?: Point;
  stats: Record<string, number>;
  boundary: Point[][];
  /** The outlines of the back lanes. */
  lanes?: Point[][];
  /** Rear walls without room for a gallery beside a neighbouring front. */
  tightYards?: string[];
};
export type Place = {
  tree?: ReturnType<typeof import("./forest").treeInfo>;
  shop?: Shop;
  pole?: Pole;
  station?: import("./stationPlan").Station;
  works?: import("./works/tell").Told;
  route?: Route;
  name: string;
  x: number;
  z: number;
  roof?: Roof;
  face?: Face;
  scale?: number;
};
export function height(a: Heights, x: number, z: number) {
  const [columns, rows] = cellsOf(a),
    [east, south] = middleOf(a),
    wide = columns + 1;
  const u = Math.min(columns - 1e-6, Math.max(0, (x - east) / step + columns / 2)),
    v = Math.min(rows - 1e-6, Math.max(0, (z - south) / step + rows / 2));
  const i = Math.floor(u) + wide * Math.floor(v),
    s = u % 1,
    t = v % 1;
  return (
    ((a[i] * (1 - s) + a[i + 1] * s) * (1 - t) +
      (a[i + wide] * (1 - s) + a[i + wide + 1] * s) * t) /
    100
  );
}
export function ringBounds(rings: Point[][]): [number, number, number, number] {
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const ring of rings)
    for (const [x, z] of ring) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
  return [x0, z0, x1, z1];
}
/** Whether an edge crosses the ray to the east. */
function crosses(x: number, z: number, last: Point, next: Point) {
  const b = last[1], d = next[1];
  return b > z !== d > z && x < ((next[0] - last[0]) * (z - b)) / (d - b) + last[0];
}
export function inside([x, z]: Point, rings: Point[][]) {
  let hit = false;
  for (const ring of rings) {
    let last = ring[ring.length - 1];
    for (const next of ring) {
      if (crosses(x, z, last, next)) hit = !hit;
      last = next;
    }
  }
  return hit;
}

/** For repeated tests along a shore or path, only edges in the same eight metre strip can cross. */
export function footprint(rings: Point[][]) {
  const strips = new Map<number, Point[]>();
  for (const ring of rings) {
    let last = ring[ring.length - 1];
    for (const next of ring) {
      const low = Math.floor(Math.min(last[1], next[1]) / step);
      const high = Math.floor(Math.max(last[1], next[1]) / step);
      for (let row = low; row <= high; row++) {
        let edges = strips.get(row);
        if (!edges) strips.set(row, (edges = []));
        edges.push(last, next);
      }
      last = next;
    }
  }
  return (x: number, z: number) => {
    const edges = strips.get(Math.floor(z / step));
    if (!edges) return false;
    let hit = false;
    for (let i = 0; i < edges.length; i += 2)
      if (crosses(x, z, edges[i], edges[i + 1])) hit = !hit;
    return hit;
  };
}
export function parkOffset(
  [x, z, angle]: [number, number, number],
  u: number,
  v: number,
): Point {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [x + c * u + s * v, z - s * u + c * v];
}
export function atStreet([x, z]: Point, [u, v]: Point, d: number): Point {
  const r = d / Math.hypot(u - x, v - z);
  return [(x + u) / 2 + (v - z) * r, (z + v) / 2 - (u - x) * r];
}
// How high a front reaches, above the ground in the middle of its roof.
export function frontHeight(b: Roof, f?: Face) {
  return b.pitch?.eave ?? f?.h ?? b.h;
}
export function roofY(b: Roof, [x, z]: Point) {
  const p = b.pitch;
  return p
    ? Math.max(
        p.eave,
        p.ridge -
          p.slope *
            Math.abs(
              (x - p.center[0]) * p.axis[0] + (z - p.center[1]) * p.axis[1],
            ),
      )
    : b.h;
}
/** A name without what people write in different ways: accents, capitals, hyphens, short forms and the endings of numbers. */
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-’']/g, " ")
    .replace(/\b(av|boul|ch)(?:enue|evard|emin)\b\.?|\b(av|boul|ch)\./g, "$1$2")
    .replace(/\b1(?:ere|st)\b/g, "1re")
    .replace(/\b(\d+)(?:i?eme|nd|rd|th)\b/g, "$1e")
    .replace(/\bst(e?)\b\.? *(?=\S)/g, "saint$1 ");
}
/**
 * The rows that hold every word asked for, those that are just that first. A word counts from its
 * beginning ("est" is not in "Ouest"), and from its middle only where nothing else is found.
 */
export function search<T extends { name: string }>(rows: readonly T[], text: string, most = 8) {
  const query = normalize(text.trim());
  const keys = query.split(/\s+/);
  const numbers = keys.filter((k) => /^\d+$/.test(k));
  const exact: T[] = [];
  const results: T[] = [];
  const within: T[] = [];
  for (const row of rows) {
    const s = normalize(row.name);
    const range = s.match(/^(\d+)–(\d+)/);
    const covers = (k: string) => range && +k >= +range[1] && +k <= +range[2] && (+k - +range[1]) % 2 === 0;
    if (!keys.every((k) => s.includes(k) || covers(k))) continue;
    const civic = s.match(/^([0-9]+)/)?.[1];
    if (s === query || numbers.some((k) => civic === k || covers(k))) exact.push(row);
    else if (keys.every((k) => covers(k) || begins(s, k))) results.length < most && results.push(row);
    else if (within.length < most) within.push(row);
    if (exact.length === most) break;
  }
  return (exact.length || results.length ? [...exact, ...results] : within).slice(0, most);
}
/** Whether a word of a text begins with some letters. */
function begins(text: string, letters: string) {
  for (let at = text.indexOf(letters); at >= 0; at = text.indexOf(letters, at + 1)) if (!at || !/[a-z0-9]/.test(text[at - 1])) return true;
  return false;
}
export function facades(b: Roof): Face[] {
  if (b.faces?.length) return b.faces;
  const ring = b.rings[0];
  return b.front.flatMap((setback, i) =>
    setback < 0
      ? []
      : [
          {
            a: ring[i],
            b: ring[(i + 1) % ring.length],
            address: "",
            year: b.year,
            floors: b.stories,
            use: b.use,
            setback,
          },
        ],
  );
}
export function places(
  data: District,
  drawings?: ReadonlyMap<Face, unknown>,
  /** Names that the map itself does not have. */
  spots: readonly Place[] = [],
): Place[] {
  const rows: Place[] = data.parks
    .slice()
    .sort((a, b) => b[3] - a[3])
    .map(([name, x, z, area]) => ({
      name: "Parc " + name,
      x,
      z,
      scale: Math.sqrt(area) * 1.35,
    }));
  rows.push(...spots);
  for (const roof of data.buildings) {
    const faces = facades(roof);
    roof.addresses.forEach((name, i) => {
      const [x, z] = roof.sites?.[i] ?? roof.center;
      const face = faces
        .filter((f) => f.address === name)
        .sort(
          (f, g) =>
            Number(!!f.side) - Number(!!g.side) ||
            Number(!!drawings?.has(g)) - Number(!!drawings?.has(f)) ||
            distance(f, x, z) - distance(g, x, z),
        )[0];
      rows.push({ name, x, z, roof, face });
    });
  }
  return rows;
}
export function distance(f: Face, x: number, z: number) {
  return Math.hypot((f.a[0] + f.b[0]) / 2 - x, (f.a[1] + f.b[1]) / 2 - z);
}
export function pathHeight(start: number, end: number, t: number) {
  return start + (end - start) * t;
}
export function aerialUV([x, z]: Point): Point {
  return [x / 4096 + 0.5, 0.5 - z / 3584];
}
export function rear(a: Point, b: Point, faces: Face[]) {
  const x = b[0] - a[0],
    z = b[1] - a[1],
    width = Math.hypot(x, z);
  if (width < 2.8) return false;
  const [cx, cz] = atStreet(a, b, 0);
  return faces.some((f) => {
    const dx = f.b[0] - f.a[0],
      dz = f.b[1] - f.a[1],
      length = Math.hypot(dx, dz);
    if (x * dx + z * dz > -0.9 * width * length) return false;
    const depth = ((cx - f.a[0]) * -dz + (cz - f.a[1]) * dx) / length;
    const along = ((cx - f.a[0]) * dx + (cz - f.a[1]) * dz) / length;
    return (
      depth > 5 &&
      depth < 32 &&
      along > -width / 2 &&
      along < length + width / 2
    );
  });
}

const toSegment = ([x, z]: Point, a: Point, b: Point) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)),
  );
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};
/**
 * Whether a wall looks away from the street its homes front. A wall that starts at a front is the
 * flank of that home, unless the same home also has a front on the opposite side, as on a corner.
 */
export function backWall(a: Point, b: Point, out: Point, faces: Face[]) {
  // 1 where the wall looks the way of a front, -1 where it turns its back to it.
  const facing = (f: Face) => {
    const x = f.b[0] - f.a[0],
      z = f.b[1] - f.a[1];
    return (out[0] * z - out[1] * x) / Math.hypot(x, z);
  };
  const opposed = faces.filter((f) => facing(f) < -0.8);
  const touched = faces.filter(
    (f) =>
      !f.side &&
      Math.abs(facing(f)) < 0.5 &&
      Math.min(toSegment(a, f.a, f.b), toSegment(b, f.a, f.b)) < 3,
  );
  return touched.length
    ? opposed.some(
        (f) => !f.side && touched.some((t) => t.address === f.address),
      )
    : opposed.some((f) => distance(f, ...a) < 45);
}

export function entranceView({ a, b, setback }: Face) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    w = Math.hypot(dx, dz);
  function offset(d: number, u: number): Point {
    const [x, z] = atStreet(a, b, d);
    return [x + (u * dx) / w, z + (u * dz) / w];
  }
  return {
    eye: offset(setback + 1.1, Math.min(3, w * 0.42)),
    target: offset(
      Math.min(0.85, setback * 0.4),
      -Math.min(2.45, w * 0.35) * Math.min(1, 2.3 / Math.max(1, setback)),
    ),
  };
}
/** The outlines of homes are kept to a tenth of a metre, so a corner lies this far from its place at most. */
const rounding = 0.08;
/** Whether the segment ab lies on the longer wall pq. */
export function along(p: Point, q: Point, a: Point, b: Point) {
  const x = q[0] - p[0],
    z = q[1] - p[1],
    length = Math.hypot(x, z);
  return [a, b].every(([u, v]) => {
    const t = ((u - p[0]) * x + (v - p[1]) * z) / length;
    const off = ((u - p[0]) * z - (v - p[1]) * x) / length;
    return Math.abs(off) < rounding && t > -rounding && t < length + rounding;
  });
}

type Hole = [left: number, right: number, bottom: number, top: number];

// Openings that the recesses of the drawn fronts leave in the shell wall from a to b. The city's
// outline rarely ends where a front does and may step back there, so any wall that stands between
// the front and the back of a recess makes way for it.
export function shellHoles(
  a: Point,
  b: Point,
  drawings: Iterable<Pick<Drawing, "a" | "b" | "insets">>,
  height: (x: number, z: number) => number,
): Hole[] {
  const holes: Hole[] = [];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (const d of drawings) {
    if (!d.insets?.length) continue;
    const x = (d.a[0] + d.b[0]) / 2,
      z = (d.a[1] + d.b[1]) / 2;
    const width = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]);
    const ground = height(x, z);
    const ux = (d.a[0] - d.b[0]) / width,
      uz = (d.a[1] - d.b[1]) / width;
    if (Math.abs((b[0] - a[0]) * ux + (b[1] - a[1]) * uz) < 0.98 * length)
      continue;
    for (const [l, r, bottom, top, depth] of d.insets) {
      const middle = (l + r) / 2,
        // How far the wall stands behind the front at the middle of the recess.
        behind =
          ((z + uz * middle - a[1]) * (b[0] - a[0]) -
            (x + ux * middle - a[0]) * (b[1] - a[1])) /
          ((b[0] - a[0]) * ux + (b[1] - a[1]) * uz);
      if (behind < -0.1 || behind > depth + 0.02) continue;
      const [u, v] = [l, r]
        .map((s) => {
          const px = x + ux * s,
            pz = z + uz * s;
          return (
            ((px - a[0]) * (b[0] - a[0]) + (pz - a[1]) * (b[1] - a[1])) / length
          );
        })
        .sort((m, n) => m - n);
      if (v > 0 && u < length)
        holes.push([
          Math.max(0, u),
          Math.min(length, v),
          ground + bottom,
          ground + top,
        ]);
    }
  }
  return holes;
}

// The solid parts of a wall that slopes from top y1 to y2, as [from, to, bottom, top, top].
export function around(
  length: number,
  y0: number,
  y1: number,
  y2: number,
  holes: Hole[],
) {
  const edges = [0, length, ...holes.flatMap((h) => [h[0], h[1]])].sort(
    (a, b) => a - b,
  );
  const level = (u: number) => y1 + ((y2 - y1) * u) / length;
  const parts: [number, number, number, number, number][] = [];
  for (let i = 1; i < edges.length; i++) {
    const u = edges[i - 1],
      v = edges[i];
    if (v - u < 1e-6) continue;
    let from = y0;
    for (const [, , bottom, top] of holes
      .filter((h) => h[0] < v - 1e-6 && h[1] > u + 1e-6)
      .sort((a, b) => a[2] - b[2])) {
      if (bottom > from) parts.push([u, v, from, bottom, bottom]);
      from = Math.max(from, top);
    }
    parts.push([u, v, from, level(u), level(v)]);
  }
  return parts;
}
