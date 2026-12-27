import { apart, type Slab } from "./apart.ts";
import { directions, paired, tints } from "./snug.ts";
import { glazed, marks } from "./tiles.ts";
import * as T from "three";
import { craft, stone } from "./craft.ts";
import {
  driveSpecs,
  frontages,
  frontageFrame,
  strides,
  walkways,
  type Cut,
  type Drawing,
  type Drive,
  type Note,
  type Patch,
  type Plane,
} from "./facades.ts";
import type { District, Point } from "./geo";
import { pieces } from "./pieces.ts";
import { arrange } from "./planting.ts";
import { trimKey, trimmed, trimsOf, within, type Trims } from "./trims.ts";
import { fenceBars, runKey, sorted, type Rows, type YardRun } from "./yardBars.ts";

type XYZ = [number, number, number];
export type Streets = Pick<District, "walk" | "road"> & Partial<Pick<District, "trees">>;
type Height = (x: number, z: number) => number;

const slats = 8;
/**
 * Clay is never bluer or greener than it is red, so a narrow cool piece of a
 * brick wall is a window shutter: slats a little in front of the brick.
 */
export const isShutter = (
  [l, r, b, t, tint]: Drawing["wall"][number],
  surface: number,
) => {
  if (!tint || surface > 4 || r - l > 0.8 || t - b > 2.6) return false;
  const [red, green, blue] = [1, 3, 5].map((i) =>
    parseInt(tint.slice(i, i + 2), 16),
  );
  return Math.max(green, blue) > red + 12;
};

// A sidewalk or road farther than this never meets a front path.
const reach = 40;
type Polygons = Point[][][];
const nearby = new WeakMap<Polygons, Map<string, Polygons>>();
/** The polygons within reach of a place, by squares as wide as that reach. */
function around(polygons: Polygons, x: number, z: number) {
  let squares = nearby.get(polygons);
  if (!squares) {
    nearby.set(polygons, (squares = new Map()));
    const tile = (v: number) => Math.floor(v / reach);
    for (const rings of polygons) {
      const xs = rings[0].map((p) => p[0]),
        zs = rings[0].map((p) => p[1]);
      for (let i = tile(Math.min(...xs)) - 1; i <= tile(Math.max(...xs)) + 1; i++)
        for (let j = tile(Math.min(...zs)) - 1; j <= tile(Math.max(...zs)) + 1; j++) {
          const key = i + "/" + j;
          if (!squares.has(key)) squares.set(key, []);
          squares.get(key)!.push(rings);
        }
    }
  }
  return (
    squares.get(Math.floor(x / reach) + "/" + Math.floor(z / reach)) ?? []
  );
}

// Project the polygon boundaries into the façade frame. A ray beginning
// inside the sidewalk has no yard, even if it next hits the opposite curb.
export function firstContact(polygons: Polygons, frame: T.Matrix4, u: number) {
  const [ux, , uz, , , , , , vx, , vz, , ox, , oz] = frame.elements;
  let first = Infinity;
  const px = ox + u * ux,
    pz = oz + u * uz;
  for (const rings of around(polygons, px, pz)) {
    let inside = false;
    for (const ring of rings) {
      let [a, b] = ring[ring.length - 1];
      let left = (a - ox) * ux + (b - oz) * uz - u;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0],
          z = ring[i][1];
        const right = (x - ox) * ux + (z - oz) * uz - u;
        if (left > 0 !== right > 0) {
          const t = left / (left - right);
          const depth =
            (a + t * (x - a) - ox) * vx + (b + t * (z - b) - oz) * vz;
          if (depth < 0) inside = !inside;
          else first = Math.min(first, depth);
        }
        left = right;
        a = x;
        b = z;
      }
    }
    if (inside) return 0;
  }
  return first;
}

function approach(
  box: Drawing["boxes"][number],
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  positions: number[],
  colors: number[],
  walks: Patch[],
) {
  const [x, y, z, w, h, depth, color] = box;
  const start = z - depth / 2;
  const near: T.Vector3[] = [],
    far: T.Vector3[] = [];
  const edges: Point[] = [];
  for (const u of [x - w / 2, x, x + w / 2]) {
    const end = firstContact(streets.walk, frame, u);
    // Match the district's 14 m setback search and never cross the road.
    if (end <= start || end > 14 || end >= firstContact(streets.road, frame, u))
      return;
    const contact = new T.Vector3(u, 0, end).applyMatrix4(frame);
    contact.y = height(contact.x, contact.z) + 0.007;
    // On a cross slope the yard can be higher than the wall datum.
    const foot = new T.Vector3(u, y + h / 2, start).applyMatrix4(frame);
    foot.y = Math.max(foot.y, height(foot.x, foot.z) + 0.007);
    near.push(foot);
    far.push(contact);
    edges.push([end, contact.y - frame.elements[13]]);
  }
  // The three sidewalk contacts define the same sloping edge as the mesh.
  const [ux, , uz, , , , , , vx, , vz, , ox, , oz] = frame.elements;
  walks.push({
    origin: [ox, oz],
    u: [ux, uz],
    v: [vx, vz],
    middle: x,
    wide: w / 2 + 0.32,
    run: w / 2,
    from: start - 0.32,
    ends: edges.map(([end]) => end + 0.32) as Patch["ends"],
  });
  const paint = new T.Color(color);
  function quad(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    for (const p of [a, b, c, a, c, d]) {
      positions.push(p.x, p.y, p.z);
      colors.push(paint.r, paint.g, paint.b);
    }
  }
  function side(a: T.Vector3, b: T.Vector3) {
    const drop = new T.Vector3(0, -0.22, 0);
    quad(a, a.clone().add(drop), b.clone().add(drop), b);
  }
  // A yard can bulge between the foot and the sidewalk. The slab rises with it.
  let bulges = false;
  const slabs = Math.max(1, Math.ceil((edges[1][0] - start) / 0.7));
  const between = Array.from({ length: slabs - 1 }, (_, i) =>
    near.map((foot, j) => {
      const p = foot.clone().lerp(far[j], (i + 1) / slabs);
      const ground = height(p.x, p.z) + 0.007;
      if (ground > p.y) bulges = true;
      p.y = Math.max(p.y, ground);
      return p;
    }),
  );
  const rows = [near, ...(bulges ? between : []), far];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i];
    for (let j = 0; j < 2; j++) quad(a[j], b[j], b[j + 1], a[j + 1]);
    side(a[0], b[0]);
    side(b[2], a[2]);
  }
  for (let j = 0; j < 2; j++) {
    side(far[j], far[j + 1]);
    side(near[j + 1], near[j]);
  }
  return ([u, v, d]: XYZ): XYZ => {
    const [end, rise] = edges[u < x ? 0 : 2];
    const t = (d - start) / depth;
    return [u, v + rise * t, start + (end - start) * t];
  };
}

const paints = new Map<string, T.Color>();
/** Reads each colour once: a block names a few dozen, thousands of times over. */
function paint(color: string) {
  let known = paints.get(color);
  if (!known) paints.set(color, (known = new T.Color(color)));
  return known;
}

function driveway(
  drive: Drive,
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  cuts: Cut[],
  walks: Patch[],
  vertices: number[],
  colors: number[],
) {
  const [x, width, floor, run] = drive;
  const half = width / 2;
  const edges = [x - half, x + half].map(
    (u) => run ?? firstContact(streets.walk, frame, u),
  );
  if (
    edges.some(
      (v, i) =>
        v < 0.6 ||
        v > 14 ||
        v >= firstContact(streets.road, frame, i ? x + half : x - half),
    )
  )
    return;
  const pt = (u: number, v: number, h = 0) =>
    new T.Vector3(x + u, h, v).applyMatrix4(frame);
  const origin = pt(0, 0);
  const [ux, , uz] = frame.elements;
  cuts.push({
    axis: new T.Vector4(origin.x, origin.z, ux, uz),
    span: new T.Vector4(half + 0.026, -0.09, ...edges),
  });
  const long = Math.max(...edges);
  // No path leads to a well, but nothing grows over it either.
  walks.push({
    origin: [origin.x, origin.z],
    u: [ux, uz],
    v: [-uz, ux],
    middle: 0,
    wide: half + 0.24,
    run: half,
    from: 0,
    ends: [long, long, long],
  });
  function quad(
    a: T.Vector3,
    b: T.Vector3,
    c: T.Vector3,
    d: T.Vector3,
    tint: string,
  ) {
    const color = new T.Color(tint);
    for (const p of [a, b, c, a, c, d]) {
      vertices.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  const far = (u: number, z: number, h = 0) => {
    const p = pt(u, z);
    p.y = height(p.x, p.z) + 0.008 + h;
    return p;
  };
  const start = -0.115;
  if (run) {
    well(run);
    return;
  }
  const ends = [-half, half].map((u, i) => {
    const v = edges[i],
      outer = u + Math.sign(u) * 0.095;
    const low = pt(u, start, floor + 0.006),
      high = far(u, v);
    const a = far(u, start, 0.055),
      b = far(u, v, 0.015);
    const c = far(outer, v, 0.015),
      d = far(outer, start, 0.055);
    quad(low, high, b, a, "#91877a");
    quad(a, b, c, d, "#c2b7a3");
    quad(d, c, far(outer, v, -0.21), far(outer, start, -0.21), "#807870");
    return { low, high };
  });
  quad(ends[0].low, ends[0].high, ends[1].high, ends[1].low, "#726f69");

  /** Walls around a landing before the door, and the steps that lead down to it. */
  function well(run: number) {
    for (const side of [-1, 1]) {
      const u = side * half,
        outer = u + side * 0.12;
      const [near, away] = [start, run].map((v) => ({
        low: pt(u, v, floor),
        inner: far(u, v, 0.1),
        outer: far(outer, v, 0.1),
        foot: far(outer, v, -0.2),
      }));
      quad(near.low, away.low, away.inner, near.inner, "#91877a");
      quad(near.inner, away.inner, away.outer, near.outer, "#c2b7a3");
      quad(near.outer, away.outer, away.foot, near.foot, "#807870");
    }
    const across = (v: number, h: number) =>
      [-half, half].map((u) => pt(u, v, h)) as [T.Vector3, T.Vector3];
    const landing = 0.75,
      risers = Math.max(2, Math.round(-floor / 0.19));
    const deep = (run - landing) / risers;
    let [a, b] = across(start, floor),
      [c, d] = across(landing, floor);
    quad(a, c, d, b, "#7d7a73");
    for (let i = 1; i <= risers; i++) {
      const v = landing + (i - 1) * deep,
        h = i === risers ? 0.012 : floor * (1 - i / risers);
      [a, b] = across(v, h);
      quad(c, a, b, d, "#827c72");
      [c, d] = across(v + deep, h);
      quad(a, c, d, b, "#a39b8d");
    }
  }
}

// Triangles of a flat outline in space, seen along its main axis.
export function flatTriangles(points: T.Vector3[]) {
  const normal = new T.Vector3();
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    normal.x += (p.y - q.y) * (p.z + q.z);
    normal.y += (p.z - q.z) * (p.x + q.x);
    normal.z += (p.x - q.x) * (p.y + q.y);
  });
  const [x, y, z] = normal.toArray().map(Math.abs);
  const flat = points.map((p) =>
    y >= x && y >= z
      ? new T.Vector2(p.x, p.z)
      : x >= z
        ? new T.Vector2(p.y, p.z)
        : new T.Vector2(p.x, p.y),
  );
  return T.ShapeUtils.triangulateShape(flat, []).map((t) =>
    t.map((i) => points[i]),
  );
}

type Rod = (a: XYZ, b: XYZ, size: number, color: string, tall?: number) => void;
// Open the front of the yard where a path, a driveway or one of the `ways` crosses it.
export function yardSpans(left: number, right: number, d: Drawing, ways: Point[] = []) {
  const gaps: Point[] = [d.path ?? [], d.paths ?? []]
    .flat()
    .map((i) => d.boxes[i])
    .map(([x, , , w]) => [x - w / 2 - 0.12, x + w / 2 + 0.12]);
  for (const [x, w] of driveSpecs(d))
    gaps.push([x - w / 2 - 0.2, x + w / 2 + 0.2]);
  gaps.push(...ways);
  let spans: Point[] = [[left, right]];
  for (const [l, r] of gaps)
    spans = spans.flatMap(([a, b]): Point[] =>
      r <= a || l >= b
        ? [[a, b]]
        : [
            [a, l],
            [r, b],
          ],
    );
  // A shorter piece reads as a stray object on the lawn.
  return spans.filter(([a, b]) => b - a > 1);
}

type YardPart = NonNullable<Drawing["yard"]>[number];
/** Where the steps of a stair come down through the line of a fence so high that stands at `out(u)`. */
function stairways(d: Drawing, out: (u: number) => number, foot: (u: number) => number, tall: number, deep: number) {
  return strides(d).flatMap(({ a, b }): Point[] => {
    const corners = [...a, ...b],
      [xs, ys, zs] = [0, 1, 2].map((k) => corners.map((p) => p[k]));
    const [l, r] = [Math.min(...xs), Math.max(...xs)],
      u = (l + r) / 2,
      line = out(u);
    if (Math.max(...zs) < line - deep || Math.min(...zs) > line + 0.1 || Math.min(...ys) > foot(u) + tall) return [];
    return [[l - 0.1, r + 0.1]];
  });
}

/** How far a fence ends from the middle of a trunk, and how near one has to stand to be in its way: a thick trunk is a metre wide. */
const pastTrunk = 0.4,
  byTrunk = 0.55;
/** Where a tree of the city grows in the line of a fence that stands at `out(u)`. */
function trunks(trees: District["trees"], frame: T.Matrix4, half: number, out: (u: number) => number) {
  const e = frame.elements,
    found: Point[] = [];
  // Thousands of trees for every fence, so nothing is made for those that stand elsewhere.
  for (const tree of trees) {
    const dx = tree[0] - e[12],
      dz = tree[1] - e[14],
      u = e[0] * dx + e[2] * dz;
    if (!(Math.abs(u) < half + pastTrunk)) continue;
    const v = e[8] * dx + e[10] * dz;
    if (v > 0 && v < 14 && Math.abs(v - out(u)) < byTrunk) found.push([u - pastTrunk, u + pastTrunk]);
  }
  return found;
}

/** Both ends of each piece of a fence, wall or hedge along the sidewalk, on the ground. */
export function yardRuns(
  [kind, left, right, tall]: YardPart,
  d: Drawing,
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
) {
  const base = frame.elements[13];
  // It stands on the yard side of the sidewalk and follows both slopes.
  const out = (u: number) => firstContact(streets.walk, frame, u) - 0.16;
  const foot = (u: number) => {
    const p = new T.Vector3(u, 0, out(u)).applyMatrix4(frame);
    return height(p.x, p.z) - base;
  };
  const ways = stairways(d, out, foot, tall, kind === "hedge" ? 0.7 : 0.15);
  // A hedge grows around a trunk, a fence stops before it.
  if (kind !== "hedge") ways.push(...trunks(streets.trees ?? [], frame, Math.max(-left, right), out));
  return yardSpans(left, right, d, ways).flatMap(([a, b]): [XYZ, XYZ][] => {
    const [p, q] = [a, b].map((u) => [u, foot(u), out(u)] as XYZ);
    return [p, q].some(([, , out]) => !(out > 0.7 && out < 14)) ? [] : [[p, q]];
  });
}

function yardFront(
  part: YardPart,
  d: Drawing,
  frame: T.Matrix4,
  streets: Streets,
  height: Height,
  fence: (run: YardRun) => void,
  hedges: XYZ[],
) {
  const [kind, , , tall] = part;
  for (const [p, q] of yardRuns(part, d, frame, streets, height)) {
    const at = (t: number, h: number): XYZ => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t + h,
      p[2] + (q[2] - p[2]) * t,
    ];
    const run = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (kind === "hedge") {
      const n = Math.max(1, Math.round(run / 0.42));
      for (let i = 0; i <= n; i++) {
        const v = new T.Vector3(...at(i / n, 0));
        v.z -= 0.3;
        v.applyMatrix4(frame);
        hedges.push([v.x, v.z, tall]);
      }
      continue;
    }
    fence(yardRun(part, frame, p, q));
  }
}
/** A fence of a yard where it stands in the world. */
export function yardRun([kind, , , tall, color]: YardPart, frame: T.Matrix4, p: XYZ, q: XYZ): YardRun {
  const [a, b] = [p, q].map((v) => new T.Vector3(...v).applyMatrix4(frame).toArray() as XYZ);
  return { p: a, q: b, kind, tall, color };
}

// The corners of one face of a box, and of all but its foot, which never shows from afar.
const face = 6,
  aboveFoot = 30;
function footLast(box: T.BufferGeometry) {
  const i = [...box.index!.array];
  const side = (n: number) => i.slice(n * face, (n + 1) * face);
  // Three builds a box from its right, left, top, bottom, front and back. Here the front comes
  // first, then the top and the sides, the back and the foot.
  return box.setIndex([4, 2, 0, 1, 5, 3].flatMap(side));
}
// The same box, with the surface of every wall it is drawn for.
function surfaced(
  unit: T.BufferGeometry,
  walls: [place: T.Matrix4, color: string, surface: number, ...rest: unknown[]][],
) {
  const geometry = new T.BufferGeometry().setIndex(unit.index);
  for (const name of ["position", "normal", "uv"])
    geometry.setAttribute(name, unit.attributes[name]);
  return geometry.setAttribute(
    "surface",
    new T.InstancedBufferAttribute(
      new Float32Array(walls.map(([, , tile]) => tile)),
      1,
    ),
  );
}


// Metres of homes drawn in one call.
export const size = 80;
// Metres of neighbours that are drawn together close by.
const stretch = 40;
// Squares along each side of a region, whose outlines are made together.
export const span = 4;
const named = (name: string) => Object.assign(new T.Material(), { name });

/** Makes the shapes of the fronts, by squares of `size` metres. */
export function joinery(
  drawings: Drawing[],
  height: Height,
  streets: Streets,
  // Homes that only appear close by, for one square.
  others: (x: number, z: number, size: number) => Drawing[] = () => [],
  textured = true,
) {
  // The page knows its materials by these names.
  const looks = {
    solid: named("solid"),
    masonry: named("masonry"),
    paths: named("paths"),
    treads: named("treads"),
    both: named("both"),
    leaf: named("leaf"),
  };
  const unit = footLast(new T.BoxGeometry());
  const up = new T.Vector3(0, 1, 0);
  type Fit = ReturnType<typeof approach>;
  // The lowest ground under a piece `w` wide, measured from the foot of its house.
  function lowest(frame: T.Matrix4, x: number, w: number, z: number) {
    const ends = [-0.5, 0, 0.5].map((t) => {
      const p = new T.Vector3(x + w * t, 0, z).applyMatrix4(frame);
      return height(p.x, p.z) - frame.elements[13];
    });
    return Math.max(-1.2, Math.min(...ends));
  }
  // Everything that repeats a unit box: walls name a surface, the rest only a colour.
  type Part = [place: T.Matrix4, color: string, surface: number, bar?: string];
  function collect(rows: [Drawing, T.Matrix4, Fit][], planted: XYZ[]) {
    const objects: Part[] = [];
    const walls: Part[] = [];
    for (const [d, frame, fit] of rows) {
      const boxKeys: (string | undefined)[] = [],
        rodKeys: (string | undefined)[] = [];
      for (const one of d.loose ?? []) {
        if (!within(d, one)) continue;
        const [, , b0, b1, r0, r1] = one,
          key = trimKey(frame, one);
        boxKeys.length = Math.max(boxKeys.length, b1);
        rodKeys.length = Math.max(rodKeys.length, r1);
        boxKeys.fill(key, b0, b1);
        rodKeys.fill(key, r0, r1);
      }
      const slabs: (Slab & { color: string; tilt: number; roll: number; surface?: number; key?: string })[] = [];
      function box(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        depth: number,
        color: string,
        tilt = 0,
        turn = 0,
        surface?: number,
        roll = 0,
        key?: string,
      ) {
        // What stands on the ground reaches down to it where the street slopes.
        const foot = y - h / 2;
        if (!tilt && !roll && Math.abs(foot) < 0.09) {
          const drop = foot - lowest(frame, x, w, z) + 0.06;
          if (drop > 0) {
            h += drop;
            y -= drop / 2;
          }
          // Walls are splashed where they meet the ground, and know how deep they reach into it.
          if (surface !== undefined && surface < glazed)
            surface += marks.footing + Math.min(0.99, Math.max(0, drop) / 4);
        }
        // The glass of a window goes with its thin bars, and the leaf of a door. Deep frames and sills are part of the wall.
        if (key && (surface === undefined ? depth > 0.09 && /^[wd]/.test(key) : surface < glazed || surface >= marks.washed)) key = undefined;
        slabs.push({
          x, y, z, w, h, depth, turn, color, tilt, roll, surface, key,
          leans: Boolean(tilt || roll),
          // Dressed stones and planks each begin their pattern at an edge of their own.
          look: surface !== undefined && surface >= marks.dressed ? undefined : color + "/" + Math.floor(surface ?? -1),
        });
      }
      for (const piece of d.wall) {
        const [
          l,
          r,
          b,
          t,
          tint,
          front = 0,
          back = -0.29,
          turn = 0,
          surface = d.surface ?? 0,
        ] = piece;
        if (isShutter(piece, surface))
          box(
            (l + r) / 2,
            (b + t) / 2,
            front + 0.02,
            r - l,
            t - b,
            0.045,
            tint!,
            0,
            turn,
            slats,
          );
        box(
          (l + r) / 2,
          (b + t) / 2,
          (front + back) / 2,
          r - l,
          t - b,
          front - back,
          tint ?? d.brick,
          0,
          turn,
          surface,
        );
      }
      for (const [i, b] of d.boxes.entries())
        if (i !== d.path && !d.paths?.includes(i)) box(b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], boxKeys[i]);
      function rod(a: XYZ, b: XYZ, size: number, color: string, tall?: number, key?: string) {
        const p = new T.Vector3(...a),
          q = new T.Vector3(...b);
        // An upright bar on the ground reaches down to it where the street slopes.
        if (Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) < 0.01) {
          const foot = p.y < q.y ? p : q;
          if (Math.abs(foot.y) < 0.09) foot.y = Math.min(foot.y, lowest(frame, foot.x, 0, foot.z) - 0.06);
        }
        const axis = q.clone().sub(p),
          length = axis.length();
        if (length < 0.0001) return;
        axis.normalize();
        // Most stand upright or run level, as boxes do.
        const way = axis.toArray().findIndex((v) => Math.abs(v) > 0.999999);
        if (way >= 0) {
          const [w, h, depth] = [0, 1, 2].map((k) => (k === way ? length : k === 1 ? (tall ?? size) : size));
          p.lerp(q, 0.5);
          slabs.push({ x: p.x, y: p.y, z: p.z, w, h, depth, turn: 0, color, tilt: 0, roll: 0, key, look: color + "/-1" });
          return;
        }
        const turn = new T.Quaternion();
        if (tall === undefined) turn.setFromUnitVectors(up, axis);
        else {
          // A flat bar keeps its narrow side level.
          const level = new T.Vector3().crossVectors(axis, up).normalize();
          const rise = new T.Vector3().crossVectors(level, axis);
          turn.setFromRotationMatrix(
            new T.Matrix4().makeBasis(level, axis, rise),
          );
        }
        const local = new T.Matrix4().compose(
          p.lerp(q, 0.5),
          turn,
          new T.Vector3(size, length, tall ?? size),
        );
        objects.push([local.premultiply(frame), color, 0, key]);
      }
      for (const [i, r] of d.rods.entries()) {
        if (d.rampRails && i >= d.rampRails[0] && i < d.rampRails[1]) {
          if (fit) rod(fit(r[0]), fit(r[1]), r[2], r[3]);
        } else rod(r[0], r[1], r[2], r[3], r[4], rodKeys[i]);
      }
      const fence = (run: YardRun) => {
        const key = runKey(run.p, run.q);
        for (const [place, color] of fenceBars(run)) objects.push([place, color, 0, key]);
      };
      for (const part of d.yard ?? [])
        yardFront(part, d, frame, streets, height, fence, planted);
      /** Where the street falls away under a stair, it ends on stones that lead down to the ground. */
      function footing({ a, b }: { a: XYZ[]; b: XYZ[] }) {
        const [x, y, z] = b[0].map((v, k) => (v + b[1][k]) / 2),
          wide = Math.hypot(b[1][0] - b[0][0], b[1][2] - b[0][2]);
        const [dx, dz] = [0, 2].map((k) => (b[0][k] + b[1][k] - a[0][k] - a[1][k]) / 2),
          long = Math.hypot(dx, dz);
        if (long < 0.05 || wide < 0.3) return;
        const [ux, uz] = [dx / long, dz / long];
        const gap = y - lowest(frame, x, wide * Math.abs(uz), z);
        if (gap < 0.06 || gap > 0.9) return;
        const stones = Math.ceil(gap / 0.24);
        for (let i = 0; i < stones; i++) {
          // None lies on the sidewalk, unless the stair itself ends there.
          const back = -Math.min(0.12, long / 2);
          let front = 0.08 + 0.28 * (i + 1);
          const [u, v] = [x + ux * front, z + uz * front],
            over = v - firstContact(streets.walk, frame, u);
          if (uz > 0.3 && over > 0) front = Math.max(0.08 + 0.03 * i, front - over / uz);
          const top = y - 0.005 - (gap * i) / stones,
            low = y - gap - 0.08,
            middle = (back + front) / 2;
          box(x + ux * middle, (top + low) / 2, z + uz * middle, wide + 0.12 + 0.04 * i, top - low, front - back, "#a39d90", 0, Math.atan2(ux, uz), stone);
        }
      }
      const lift = ([x, y, z]: XYZ, h: number): XYZ => [x, y + h, z];
      const iron = d.stair?.[2] ?? d.iron;
      for (const step of strides(d)) if (step.last) footing(step);
      for (const { a, b, first, last } of d.full ? [] : strides(d)) {
        for (const side of [0, 1]) {
          const p = a[side],
            q = b[side];
          for (const [h, size] of [
            [-0.075, 0.107],
            [0.14, 0.029],
            [0.98, 0.051],
          ])
            rod(lift(p, h), lift(q, h), size, iron);
          const mid: XYZ = [
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            (p[2] + q[2]) / 2,
          ];
          rod(lift(p, -0.09), lift(p, 0.98), first ? 0.052 : 0.032, iron);
          rod(lift(mid, -0.09), lift(mid, 0.98), 0.021, iron);
          if (last) rod(q, lift(q, 0.98), 0.052, iron);
        }
      }
      for (const { x, y, z, w, h, depth, turn, color, tilt, roll, surface, key } of apart(slabs)) {
        const local = new T.Matrix4().makeScale(w, h, depth);
        if (roll) local.premultiply(new T.Matrix4().makeRotationZ(roll));
        if (tilt) local.premultiply(new T.Matrix4().makeRotationX(-tilt));
        if (turn) local.premultiply(new T.Matrix4().makeRotationY(turn));
        local.setPosition(x, y, z);
        local.premultiply(frame);
        if (surface === undefined) objects.push([local, color, 0, key]);
        else walls.push([local, color, surface, key]);
      }
    }
    return { objects, walls };
  }
  function boxes(parts: Part[], textured: boolean) {
    const mesh = new T.InstancedMesh(
      textured ? surfaced(unit, parts) : unit,
      textured ? looks.masonry : looks.solid,
      parts.length,
    );
    parts.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, paint(color));
    });
    mesh.computeBoundingSphere();
    return mesh;
  }
  function byThickness(parts: Part[], textured: boolean) {
    // The thickest first, so that thin bars can be left out from afar.
    const order = sorted(parts);
    const mesh = boxes(
      order.map(({ bar }) => bar),
      textured,
    );
    const bars: Rows = {};
    order.forEach(({ bar: [, , , key] }, i) => {
      if (key === undefined) return;
      const rows = (bars[key] ??= []);
      if (rows.length && rows[rows.length - 2] + rows[rows.length - 1] === i) rows[rows.length - 1]++;
      else rows.push(i, 1);
    });
    mesh.userData.note = {
      thick: Float32Array.from(order, (o) => o.thick),
      bars,
    } satisfies Note;
    return mesh;
  }
  type Row = [Drawing, T.Matrix4, Fit];
  /** Neighbours on one side of a street, so that those out of sight or behind other houses are left out. */
  function sideBySide(rows: Row[], cell: number) {
    const places = new Map<string, Row[]>();
    for (const row of rows) {
      const { elements: e } = row[1];
      const facing = Math.round(Math.atan2(e[10], e[8]) / (Math.PI / 2)) & 3;
      const key = [e[12], e[14]].map((v) => Math.floor(v / cell)).join() + "/" + facing;
      if (!places.has(key)) places.set(key, []);
      places.get(key)!.push(row);
    }
    return places.values();
  }
  /** Fronts in full. */
  function instances(rows: Row[], cell: number) {
    const made = new T.Group();
    for (const neighbours of sideBySide(rows, cell)) {
      const objects: Part[] = [],
        walls: Part[] = [];
      for (const row of neighbours) {
        const parts = collect([row], []);
        objects.push(...parts.objects);
        walls.push(...parts.walls);
        }
      if (objects.length) made.add(byThickness(objects, false));
      if (walls.length) made.add(byThickness(walls, textured));
    }
    return made;
  }
  /**
   * Fronts at a distance. What lies flat on them is sorted by the way they face: from behind,
   * only what reaches the roof can show.
   */
  function afar(rows: Row[], planted: XYZ[]) {
    const made = new T.Group();
    type Side = { crest: Part[]; flat: Part[]; planes: Plane[] };
    const sides = new Map<string, Side>();
    const loose = { objects: [] as Part[], walls: [] as Part[] };
    const out = new T.Vector3();
    // Houses of a square stand along one or two streets.
    let along: number | undefined;
    for (const row of rows) {
      const [d, frame] = row;
      const parts = collect([row], planted);
      const [ox, oy, oz] = frame.elements.slice(12);
      out.setFromMatrixColumn(frame, 2);
      const plane: Plane = [out.x, out.z, out.x * ox + out.z * oz];
      const heading = Math.atan2(out.z, out.x);
      along ??= heading;
      const quarter = Math.round((heading - along) / (Math.PI / 2)) & 3;
      for (const kind of ["objects", "walls"] as const) {
        const key = kind + quarter;
        for (const part of parts[kind]) {
          const e = part[0].elements;
          const deep = Math.hypot(e[8], e[9], e[10]),
            tall = Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]);
          const straight = out.x * e[8] + out.z * e[10] > 0.999 * deep;
          const reach = out.x * e[12] + out.z * e[14] - plane[2] + deep / 2;
          if (!straight || reach > 0.16) {
            loose[kind].push(part);
            continue;
          }
          let side = sides.get(key);
          if (!side)
            sides.set(key, (side = { crest: [], flat: [], planes: [] }));
          const high = e[13] + tall / 2 > oy + d.height - 0.6;
          side[high ? "crest" : "flat"].push(part);
        }
        sides.get(key)?.planes.push(plane);
      }
    }
    for (const [key, { crest, flat, planes }] of sides) {
      const mesh = boxes(
        [...crest, ...flat],
        key.startsWith("walls") && textured,
      );
      mesh.userData.note = {
        side: { planes, crest: crest.length, all: mesh.count },
      } satisfies Note;
      made.add(mesh);
    }
    for (const kind of ["objects", "walls"] as const) {
      if (!loose[kind].length) continue;
      const mesh = byThickness(
        loose[kind],
        kind === "walls" && textured,
      );
      mesh.userData.note.footless = true;
      made.add(mesh);
    }
    return made;
  }
  function painted(
    vertices: number[],
    colors: number[],
    material: T.Material,
    name: string,
  ) {
    const loose = new T.BufferGeometry();
    loose.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    loose.computeVertexNormals();
    const { index, columns } = paired(
      { position: vertices, color: colors, normal: loose.attributes.normal.array },
      vertices.length / 3,
    );
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(columns.position, 3));
    if (colors.length) g.setAttribute("color", tints(columns.color));
    g.setAttribute("normal", directions(columns.normal));
    g.setIndex(new T.BufferAttribute(index, 1));
    const mesh = new T.Mesh(g, material);
    mesh.name = name;
    return mesh;
  }
  // What a home keeps at any distance: its paths, driveways, slopes and treads.
  const yards = () => ({
    steps: [] as number[],
    stepColors: [] as number[],
    stepWidths: [] as number[],
    drives: [] as number[],
    driveColors: [] as number[],
    sheets: [] as number[],
    sheetColors: [] as number[],
    pathVertices: [] as number[],
    pathColors: [] as number[],
  });
  type Yards = ReturnType<typeof yards>;
  function settle(rows: Drawing[], walks: Patch[], into: Yards, cuts: Cut[]) {
    const fitted: Row[] = [];
    const { steps, stepColors, stepWidths, drives, driveColors } = into;
    const { sheets, sheetColors, pathVertices, pathColors } = into;
    for (const d of rows) {
      const frame = frontageFrame(
        d,
        height((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2),
      );
      for (const drive of driveSpecs(d))
        driveway(
          drive,
          frame,
          streets,
          height,
          cuts,
          walks,
          drives,
          driveColors,
        );
      let fit: Fit;
      // Keep the top flush with the foot of the stair and slope towards the sidewalk.
      for (const i of [d.path ?? [], d.paths ?? []].flat())
        fit = approach(
          d.boxes[i],
          frame,
          streets,
          height,
          pathVertices,
          pathColors,
          walks,
        );
      fitted.push([d, frame, fit]);
      for (const [color, points] of d.sheets ?? []) {
        const paint = new T.Color(color);
        const outline = points.map((p) => new T.Vector3(...p));
        for (const triangle of flatTriangles(outline))
          for (const p of triangle) {
            const q = p.clone().applyMatrix4(frame);
            sheets.push(q.x, q.y, q.z);
            sheetColors.push(paint.r, paint.g, paint.b);
          }
      }
      for (const { a, b } of strides(d)) {
        const top = b[0][1] + (a[0][1] - b[0][1]) * 0.52;
        const outline = [a[0], a[1], b[1], b[0]];
        const vertices = [top, top - 0.048].flatMap((h) =>
          outline.map(([x, , z]) =>
            new T.Vector3(x, h, z).applyMatrix4(frame).toArray(),
          ),
        );
        if (d.stair?.[1])
          vertices.push(
            ...[a[0], a[1]].map(([x, , z]) =>
              new T.Vector3(x, 2 * top - a[0][1], z)
                .applyMatrix4(frame)
                .toArray(),
            ),
            ...[a[1], a[0]].map(([x, y, z]) =>
              new T.Vector3(x, y, z).applyMatrix4(frame).toArray(),
            ),
          );
        const paint = new T.Color(d.stair?.[0] ?? "#58544d");
        for (const [p, q, r, s] of [
          [0, 1, 2, 3],
          [7, 6, 5, 4],
          [0, 4, 5, 1],
          [1, 5, 6, 2],
          [2, 6, 7, 3],
          [3, 7, 4, 0],
          ...(d.stair?.[1] ? [[8, 9, 10, 11]] : []),
        ])
          for (const j of [p, q, r, p, r, s]) {
            steps.push(...vertices[j]);
            stepColors.push(paint.r, paint.g, paint.b);
          }
        // The tread itself, its thin edges and underside, then the riser.
        stepWidths.push(0.25, ...Array<number>(5).fill(0.05));
        if (d.stair?.[1]) stepWidths.push(0.18);
      }
    }
    return fitted;
  }
  function pave({
    steps,
    stepColors,
    stepWidths,
    drives,
    driveColors,
    sheets,
    sheetColors,
    pathVertices,
    pathColors,
  }: Yards) {
    const made: T.Mesh[] = [];
    if (pathVertices.length)
      made.push(painted(pathVertices, pathColors, looks.paths, "approaches"));
    if (drives.length)
      made.push(painted(drives, driveColors, looks.both, "driveways"));
    if (sheets.length) made.push(painted(sheets, sheetColors, looks.both, "slopes"));
    if (steps.length) {
      const { geometry } = painted(steps, stepColors, looks.treads, "treads");
      for (const mesh of pieces(geometry, looks.treads, {
        cell: 2 * size,
        size: (t) => stepWidths[t >> 1],
      })) {
        mesh.name = "treads";
        made.push(mesh);
      }
    }
    return made;
  }
  function garden(rows: Row[]) {
    const plants = new T.Group();
    plants.name = "plants";
    for (const neighbours of sideBySide(rows, stretch)) plantBefore(neighbours, plants);
    return plants;
  }
  function plantBefore(rows: Row[], plants: T.Group) {
    const leafy: [T.Matrix4, string][] = [],
      plain: [T.Matrix4, string][] = [];
    for (const [d, frame] of rows) {
      if (!d.plants?.length) continue;
      const base = frame.elements[13];
      const clumps = arrange(
        d,
        (u) => firstContact(streets.walk, frame, u),
        (u, v) => {
          const p = new T.Vector3(u, 0, v).applyMatrix4(frame);
          return height(p.x, p.z) - base;
        },
      );
      for (const { at, w, h, color, shape, turn } of clumps) {
        const [x, y, z] = at;
        // A crown starts well above its own foot.
        const [middle, tall] =
          shape === "leaf"
            ? [y - h * 0.47, h * 1.52]
            : shape === "blade"
              ? [y + h / 2, h]
              : [y + h * (shape === "box" ? 0.5 : 0.2), h];
        const m = new T.Matrix4().makeRotationY(turn);
        if (shape === "blade") {
          const lean = new T.Matrix4().makeRotationX(0.22);
          m.multiply(lean);
        }
        m.scale(new T.Vector3(w, tall, w)).setPosition(x, middle, z);
        (shape === "leaf" ? leafy : plain).push([m.premultiply(frame), color]);
      }
    }
    const add = (
      parts: [T.Matrix4, string][],
      shape: T.BufferGeometry,
      material: T.Material,
    ) => {
      if (!parts.length) return;
      const mesh = new T.InstancedMesh(shape, material, parts.length);
      parts.forEach(([m, color], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, paint(color));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      plants.add(mesh);
    };
    add(plain, unit, looks.solid);
    // The page has the shape of the leaves.
    add(leafy, unit, looks.leaf);
  }

  const tiles = new Map<string, Drawing[]>();
  for (const d of drawings) {
    const key = d.a.map((n) => Math.floor(n / size)).join("/");
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key)!.push(d);
  }
  const squares = new Map<string, Row[]>();
  /** The fronts of a square, each in its place. */
  function fronts(x: number, z: number) {
    const key = x + "/" + z;
    if (!squares.has(key))
      squares.set(key, settle(tiles.get(key) ?? [], [], yards(), []));
    return squares.get(key)!;
  }
  // Four by four squares share their paths and stairs.
  const regions = new Map<string, Point[]>();
  for (const key of tiles.keys()) {
    const place = key.split("/").map(Number) as Point;
    const region = place.map((n) => Math.floor(n / span)).join("/");
    if (!regions.has(region)) regions.set(region, []);
    regions.get(region)!.push(place);
  }
  /** The fronts of a region in outline, with their paths, stairs and driveways. */
  function outline(region: string) {
    const group = new T.Group();
    const cuts: Cut[] = [],
      hedges: XYZ[] = [],
      walks: Patch[] = [],
      own = yards();
    for (const place of regions.get(region) ?? []) {
      const key = place.join("/");
      const fitted = settle(tiles.get(key)!, walks, own, cuts);
      const outline = afar(fitted, hedges);
      outline.name = "outline";
      outline.userData.note = { place } satisfies Note;
      group.add(outline);
      squares.set(key, fitted);
    }
    for (const mesh of pave(own)) group.add(mesh);
    return { group, cuts, hedges, walks };
  }
  /** Every front in outline. */
  function outlines() {
    const all = [...regions.keys()].map(outline);
    const group = new T.Group();
    for (const made of all) group.add(...made.group.children);
    return {
      group,
      cuts: all.flatMap((made) => made.cuts),
      hedges: all.flatMap((made) => made.hedges),
      walks: all.flatMap((made) => made.walks),
    };
  }
  return {
    outline,
    outlines,
    /** What a blow can take off the fronts of a square: the same bars, in the order of `full`. */
    trims(x: number, z: number): Trims {
      const rows = [...fronts(x, z), ...settle(others(x, z, size), [], yards(), [])];
      return trimsOf(
        rows.flatMap(([d, frame, fit]) => {
          const full = craft(d),
            { objects, walls } = collect([[full, frame, fit]], []);
          return trimmed(full, frame, objects, walls);
        }),
        rows,
      );
    },
    /** The fronts of a square in full, and what grows before them. */
    full(x: number, z: number) {
      const own = yards();
      const guests = settle(others(x, z, size), [], own, []);
      const rows = [...fronts(x, z), ...guests].map(
        ([d, frame, fit]): Row => [craft(d), frame, fit],
      );
      const full = instances(rows, stretch);
      const made = pave(own);
      if (made.length) full.add(...made);
      for (const o of full.children) o.castShadow = o.receiveShadow = true;
      return { full, plants: garden(rows) };
    },
    /** The fronts of a square with every piece, as they were read. */
    plain(x: number, z: number) {
      const plain = instances(fronts(x, z), size);
      for (const o of plain.children) o.castShadow = o.receiveShadow = true;
      return plain;
    },
  };
}
export type Joinery = ReturnType<typeof joinery>;

/** The fronts made and drawn on one thread. */
export function facadeMeshes(
  drawings: Drawing[],
  height: Height,
  masonry: T.Material | undefined,
  streets: Streets,
  others?: Parameters<typeof joinery>[3],
  ready?: (x: number, z: number, near: number) => boolean,
) {
  const join = joinery(drawings, height, streets, others, Boolean(masonry));
  const { group, cuts, hedges, walks } = join.outlines();
  const { full, plain } = join;
  return Object.assign(frontages(group, { full, plain }, walks, masonry, ready), {
    cuts,
    hedges,
  });
}
