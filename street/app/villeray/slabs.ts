import * as T from "three";
import type { Point } from "./geo";
import { cellsOf, middleOf, step, type Heights } from "./grid.ts";

export const sidewalkRise = 0.105;

// Terrain triangles share the diagonal between the north-east and south-west corners.
export function pavementHeight(heights: Heights, x: number, z: number) {
  const [columns, rows] = cellsOf(heights),
    [east, south] = middleOf(heights),
    wide = columns + 1;
  const u = Math.max(0, Math.min(columns - 1e-5, columns / 2 + (x - east) / step)),
    v = Math.max(0, Math.min(rows - 1e-5, rows / 2 + (z - south) / step));
  const i = Math.floor(u) + wide * Math.floor(v),
    s = u % 1,
    t = v % 1;
  return (
    (s + t <= 1
      ? heights[i] * (1 - s - t) + heights[i + 1] * s + heights[i + wide] * t
      : heights[i + wide + 1] * (s + t - 1) +
        heights[i + 1] * (1 - t) +
        heights[i + wide] * (1 - s)) / 100
  );
}

export type Vertex = [number, number, number, number];

// Cut a face at grid lines so a long sidewalk never bridges a dip in the street.
export function subdivide(
  poly: Vertex[],
  axis: number,
  emit: (points: Vertex[]) => void,
) {
  if (axis === 3) {
    emit(poly);
    return;
  }
  const coord = ([x, z]: Vertex) => (axis === 0 ? x : axis === 1 ? z : x + z);
  const values = poly.map(coord);
  const last = Math.max(...values) - 1e-7;
  for (
    let edge = (Math.floor((Math.min(...values) + 1e-7) / 8) + 1) * 8;
    edge < last;
    edge += 8
  ) {
    const low: Vertex[] = [],
      high: Vertex[] = [];
    let p = poly[poly.length - 1];
    for (const q of poly) {
      const a = coord(p) - edge,
        b = coord(q) - edge;
      if (a * b < 0) {
        const t = a / (a - b);
        const mid = p.map((v, i) => v + (q[i] - v) * t) as Vertex;
        low.push(mid);
        high.push(mid);
      }
      if (b <= 0) low.push(q);
      if (b >= 0) high.push(q);
      p = q;
    }
    subdivide(low, axis + 1, emit);
    poly = high;
  }
  subdivide(poly, axis + 1, emit);
}

function direction(outer: Point[]): Point {
  let longest = 0,
    dx = 1,
    dz = 0;
  for (const [i, p] of outer.entries()) {
    const q = outer[(i + 1) % outer.length],
      length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length > longest) {
      dx = (q[0] - p[0]) / length;
      dz = (q[1] - p[1]) / length;
      longest = length;
    }
  }

  return [dx, dz];
}

export function treeBeds(
  walks: Point[][][],
  trees: number[][],
  inside: (pt: Point, outline: Point[][]) => boolean,
  cx: number,
  cz: number,
) {
  const nearby = trees.filter(
    ([x, z]) => Math.abs(x - cx) < 80 && Math.abs(z - cz) < 80,
  );
  const beds = [];
  for (const outline of walks) {
    const outer = outline[0];
    if (
      outer.every(([x]) => x < cx - 81) ||
      outer.every(([x]) => x > cx + 81) ||
      outer.every(([, z]) => z < cz - 81) ||
      outer.every(([, z]) => z > cz + 81)
    )
      continue;
    for (const [x, z] of nearby) {
      if (inside([x, z], outline)) beds.push({ x, z, outline });
    }
  }
  return beds;
}

/** How far a slab reaches from a point of its outline, up to a metre. */
function across(contours: T.Vector2[][], p: T.Vector2, m: T.Vector2) {
  let nearest = 1;
  for (const ring of contours)
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length];
      if (a === p || b === p) continue;
      const ex = b.x - a.x,
        ey = b.y - a.y,
        det = m.x * ey - m.y * ex;
      if (Math.abs(det) < 1e-9) continue;
      const dx = a.x - p.x,
        dy = a.y - p.y;
      const t = (dx * ey - dy * ex) / det,
        s = (dx * m.y - dy * m.x) / det;
      if (t > 1e-3 && t < nearest && s >= 0 && s <= 1) nearest = t;
    }
  return nearest;
}

/** The height of the ground at a place. */
export type Level = (x: number, z: number) => number;

type Paved = { box: [x0: number, x1: number, z0: number, z1: number]; parts?: Float32Array[] };
/**
 * The sidewalks around a place, with their kerbs. What is already `known` of a sidewalk is used
 * again, so that a small step takes little time.
 */
export function sidewalkGeometry(
  walks: Point[][][],
  heights: number[],
  cx: number,
  cz: number,
  known = new Map<Point[][], Paved>(),
  level?: Level,
) {
  return joined([...sidewalksAround(walks, heights, cx, cz, known, level)], {
    position: 3,
    uv: 2,
    normal: 3,
  });
}
/** The sidewalks around a place, one by one. Those made before come from `known`. */
export function* sidewalksAround(
  walks: Point[][][],
  heights: number[],
  cx: number,
  cz: number,
  known: Map<Point[][], Paved>,
  level: Level = (x, z) => pavementHeight(heights, x, z),
) {
  for (const rings of walks) {
    let walk = known.get(rings);
    if (!walk) {
      const xs = rings[0].map(([x]) => x),
        zs = rings[0].map(([, z]) => z);
      const box: Paved["box"] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      known.set(rings, (walk = { box }));
    }
    const [x0, x1, z0, z1] = walk.box;
    if (x1 < cx - 90 || x0 > cx + 90 || z1 < cz - 90 || z0 > cz + 90) {
      walk.parts = undefined;
      continue;
    }
    yield (walk.parts ??= sidewalk(rings, level));
  }
}
/** The points of one sidewalk, their place along it and the way they face. */
function sidewalk(rings: Point[][], level: Level) {
  const positions: number[] = [],
    uv: number[] = [];
  const outer = rings[0];
  const contours = rings.map((r) => r.map((p) => new T.Vector2(...p)));
  const triangles = T.ShapeUtils.triangulateShape(
    contours[0],
    contours.slice(1),
  );
  const points = contours.flat();
  const [dx, dz] = direction(outer);
  function vertex([x, z, rise, kind]: Vertex) {
    positions.push(x, level(x, z) + rise, z);
    uv.push(x * dx + z * dz, kind);
  }
  function face(poly: Vertex[]) {
    subdivide(poly, 0, (part) => {
      for (let j = 2; j < part.length; j++) {
        vertex(part[0]);
        vertex(part[j]);
        vertex(part[j - 1]);
      }
    });
  }
  for (const tri of triangles)
    face(tri.map((i) => [points[i].x, points[i].y, sidewalkRise, 0]));
  for (const [index, ring] of contours.entries()) {
    const sign = T.ShapeUtils.isClockWise(ring) === (index === 0) ? -1 : 1;
    const normals = ring.map((p, i) => {
      const q = ring[(i + 1) % ring.length];
      return new T.Vector2(p.y - q.y, q.x - p.x)
        .normalize()
        .multiplyScalar(sign);
    });
    const inner = ring.map((p, i) => {
      const m = normals[i]
        .clone()
        .add(normals[(i + ring.length - 1) % ring.length])
        .normalize();
      const wide = 0.165 / Math.max(0.55, m.dot(normals[i]));
      // On a strip thinner than two kerbs, each takes less than half.
      return p
        .clone()
        .addScaledVector(m, Math.min(wide, 0.45 * across(contours, p, m)));
    });
    for (const [i, a] of ring.entries()) {
      const j = (i + 1) % ring.length,
        b = ring[j],
        c = inner[j],
        d = inner[i];
      face([
        [a.x, a.y, -0.025, 1],
        [b.x, b.y, -0.025, 1],
        [b.x, b.y, 0.111, 1],
        [a.x, a.y, 0.111, 1],
      ]);
      face([
        [a.x, a.y, 0.111, 2],
        [b.x, b.y, 0.111, 2],
        [c.x, c.y, 0.111, 3],
        [d.x, d.y, 0.111, 3],
      ]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return ["position", "uv", "normal"].map((name) => g.attributes[name].array as Float32Array);
}

// Finish, bearing, façade centre, mapped setback and clipped rings in metres.
export type Yard = [number, number, number, number, number, Point[][]];

export type Approach = {
  x: number;
  z: number;
  u: number;
  width: number;
  start: number;
};

function clip(poly: T.Vector2[], distance: (p: T.Vector2) => number) {
  const result: T.Vector2[] = [];
  let prev = poly[poly.length - 1];
  for (const p of poly) {
    const a = distance(prev),
      b = distance(p);
    if (a * b < 0) result.push(prev.clone().lerp(p, a / (a - b)));
    if (b >= 0) result.push(p);
    prev = p;
  }
  return result;
}

/** The surface of one forecourt, with the approaches that cross it. */
type Laid = { crossed: string; parts: Float32Array[] };

/** The forecourts around a place. What is already `known` of a forecourt is used again. */
export function forecourtGeometry(
  yards: Yard[],
  heights: number[],
  cx: number,
  cz: number,
  range = 110,
  approaches: Approach[] = [],
  known = new Map<Yard, Laid>(),
) {
  return joined(
    [...forecourtsAround(yards, heights, cx, cz, range, approaches, known)],
    { position: 3, uv: 2, finish: 1, normal: 3 },
  );
}
/** The forecourts around a place, one by one. Those made before come from `known`. */
export function* forecourtsAround(
  yards: Yard[],
  heights: number[],
  cx: number,
  cz: number,
  range: number,
  approaches: Approach[],
  known: Map<Yard, Laid>,
) {
  for (const yard of yards) {
    const [, , x, z] = yard;
    if (Math.abs(x - cx) > range || Math.abs(z - cz) > range) {
      known.delete(yard);
      continue;
    }
    const own = approaches.filter(
      (path) => Math.abs(x - path.x) <= 0.012 && Math.abs(z - path.z) <= 0.012,
    );
    const crossed = JSON.stringify(own);
    let laid = known.get(yard);
    if (laid?.crossed !== crossed)
      known.set(yard, (laid = { crossed, parts: forecourt(yard, heights, own) }));
    yield laid!.parts;
  }
}
/** One geometry of many pieces, which list their attributes in the order of `sizes`. */
function joined(pieces: Float32Array[][], sizes: Record<string, number>) {
  const g = new T.BufferGeometry();
  Object.entries(sizes).forEach(([name, size], k) => {
    const whole = new Float32Array(pieces.reduce((n, parts) => n + parts[k].length, 0));
    let at = 0;
    for (const parts of pieces) {
      whole.set(parts[k], at);
      at += parts[k].length;
    }
    g.setAttribute(name, new T.BufferAttribute(whole, size));
  });
  return g;
}
function forecourt(
  [id, angle, x, z, depth, rings]: Yard,
  heights: number[],
  approaches: Approach[],
) {
  const positions: number[] = [],
    uv: number[] = [],
    finish: number[] = [];
  const dx = Math.cos(angle),
    dz = Math.sin(angle);
  const contours = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
  const triangles = T.ShapeUtils.triangulateShape(
    contours[0],
    contours.slice(1),
  );
  const coords = contours.flat();
  let material = id;
  function vertex([a, b, y]: Vertex) {
    positions.push(a, pavementHeight(heights, a, b) + y, b);
    uv.push((a - x) * dx + (b - z) * dz, (a - x) * dz - (b - z) * dx);
    finish.push(material);
  }
  function face(poly: Vertex[]) {
    subdivide(poly, 0, (part) => {
      for (let i = 2; i < part.length; i++) {
        vertex(part[0]);
        vertex(part[i]);
        vertex(part[i - 1]);
      }
    });
  }
  function top(p: T.Vector2): Vertex {
    const v = (p.x - x) * dz - (p.y - z) * dx;
    return [p.x, p.y, v > depth * 0.5 ? sidewalkRise - 0.009 : 0.019, 0];
  }
  for (const tri of triangles) face(tri.map((i) => top(coords[i])));
  for (const loop of contours)
    for (const [i, p] of loop.entries()) {
      const q = loop[(i + 1) % loop.length];
      face([top(p), top(q), [q.x, q.y, -0.015, 0], [p.x, p.y, -0.015, 0]]);
    }
  material = 9;
  for (const path of approaches) {
    const offset = (p: T.Vector2) => (p.x - x) * dx + (p.y - z) * dz - path.u;
    const from = (p: T.Vector2) =>
      (p.x - x) * dz - (p.y - z) * dx - path.start;
    for (const tri of triangles) {
      let poly = clip(
        tri.map((i) => coords[i]),
        from,
      );
      poly = clip(poly, (p) => path.width * 0.5 - offset(p));
      poly = clip(poly, (p) => path.width * 0.5 + offset(p));
      if (poly.length < 3) continue;
      const surface = (p: T.Vector2): Vertex => [
        p.x,
        p.y,
        sidewalkRise + 0.007,
        0,
      ];
      face(poly.map(surface));
      for (const [i, p] of poly.entries()) {
        const q = poly[(i + 1) % poly.length];
        if (
          Math.abs(Math.abs(offset(p) + offset(q)) - path.width) < 0.001 ||
          Math.abs(from(p) + from(q)) < 0.001
        )
          face([surface(p), surface(q), [q.x, q.y, 0, 0], [p.x, p.y, 0, 0]]);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("finish", new T.Float32BufferAttribute(finish, 1));
  g.computeVertexNormals();
  return ["position", "uv", "finish", "normal"].map(
    (name) => g.attributes[name].array as Float32Array,
  );
}
