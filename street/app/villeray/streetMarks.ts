import * as T from "three";
import { axisPoint, lanesOf } from "./axes.ts";
import { symbolCells } from "./cycleSigns.ts";
import { standsOut, type Step } from "./folds.ts";
import type { Point } from "./geo.ts";
import { laneWear } from "./laneWear.ts";
import { pieces } from "./pieces.ts";
import { Column } from "./roofs.ts";
import type { Surface } from "./roadworks.ts";
import { subdivide, type Vertex } from "./slabs.ts";
import { paints } from "./strokes.ts";

/** The kinds of marks, as the shader knows them. */
export const kinds = {
  white: 0,
  yellow: 1,
  sharrow: 2,
  tar: 3,
  patch: 4,
  wear: 5,
  hole: 6,
  drain: 7,
  concrete: 8,
  asphalt: 9,
  verge: 10,
  stain: 11,
  crack: 12,
  blue: 13,
  green: 14,
  surface: 15,
  bicycle: 16,
  diamond: 17,
  arrow: 18,
  turn: 19,
  ground: 20,
};
export type Kind = keyof typeof kinds;
/** How much each kind stands out from the asphalt, next to its width. */
const contrast: Partial<Record<Kind, number>> = {
  white: 3,
  yellow: 3,
  bicycle: 3,
  patch: 0.6,
  wear: 0.5,
  stain: 0.3,
  hole: 0.6,
  drain: 0.6,
  concrete: Infinity,
  asphalt: Infinity,
};
// From this many metres on, bands take the shortest way over dips this deep.
const relaxed = 120,
  dip = 0.08;
// A band is cut into parts of about this length, each drawn as a whole.
const stretch = 60;

export function random(seed: number) {
  let s = Math.floor(seed * 7919) >>> 0 || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

const half = T.DataUtils.toHalfFloat;
/** Marks on the ground, as triangles that lie a little above it. */
export class Marks {
  positions = new Column(Float32Array);
  /** How far along the mark each point lies, and its length. */
  marks = new Column(Float32Array);
  /** Kind, place across, seed and width, as half floats. */
  traits = new Column(Uint16Array);
  indices = new Column(Uint32Array);
  /** The same marks with fewer steps over the ground. */
  coarse = new Column(Uint32Array);
  // The mark each triangle belongs to, and whether others cover it.
  parts: { width: number; place: Point; under: boolean }[] = [];
  coarseParts: Marks["parts"] = [];
  private ground: (x: number, z: number) => number;
  private lift: number;
  // Marks near the viewer are never seen from afar.
  private far: boolean;
  constructor(ground: (x: number, z: number) => number, lift: number, far = false) {
    this.ground = ground;
    this.lift = lift;
    this.far = far;
  }
  point(
    x: number,
    z: number,
    kind: Kind,
    u: number,
    v: number,
    seed: number,
    l: number,
    w: number,
  ) {
    this.positions.add(x, this.ground(x, z) + this.lift, z);
    this.marks.add(u, l);
    this.traits.add(half(kinds[kind]), half(v), half(seed), half(w));
    return this.positions.length / 3 - 1;
  }
  /** Raises a step of a band to where no fold of the ground stands out of it. */
  private raise(a: number, b: number) {
    const p = this.positions.data;
    const corners = [a, a + 1, b, b + 1].map((i) => 3 * i);
    const rise = standsOut(corners.map((c) => [p[c], p[c + 1] - this.lift, p[c + 2]]) as Step, this.ground);
    if (rise > 0.001) for (const c of corners) p[c + 1] += rise;
  }
  /** Tells of the last triangles which mark they belong to. */
  private tell(width: number, kind: Kind, x: number, z: number, under: boolean) {
    const part = {
      width: width * (contrast[kind] ?? 1),
      place: [x, z] as Point,
      under,
    };
    while (this.parts.length < this.indices.length / 3) this.parts.push(part);
    while (this.coarseParts.length < this.coarse.length / 3)
      this.coarseParts.push(part);
  }
  /**
   * Joins the steps of a band, given as its pairs of points, wherever the ground and the band
   * bend less than so many metres. Tells how far the ground stands out above each part.
   */
  private *joined(pairs: number[], dip: number, sway: number) {
    const p = this.positions.data,
      u = (i: number) => this.marks.data[2 * i];
    let from = 0;
    while (from < pairs.length - 1) {
      let to = from + 1,
        rise = 0;
      for (let next = to + 1; next < pairs.length; next++) {
        let low = 0,
          high = 0,
          bent = false;
        for (let k = from + 1; k < next && !bent; k++)
          for (let side = 0; side < 2; side++) {
            const i = pairs[from] + side,
              j = pairs[next] + side,
              m = pairs[k] + side;
            const t = (u(m) - u(i)) / (u(j) - u(i));
            const off = (n: number) =>
              p[3 * m + n] - p[3 * i + n] * (1 - t) - p[3 * j + n] * t;
            const y = off(1);
            low = Math.min(low, y);
            high = Math.max(high, y);
            bent ||= off(0) ** 2 + off(2) ** 2 > sway ** 2;
          }
        if (bent || high - low > dip) break;
        to = next;
        rise = high;
      }
      yield [pairs[from], pairs[to], rise];
      from = to;
    }
  }
  /** The band as seen from near and from afar. */
  private draw(pairs: number[]) {
    const quad = (list: Column<Uint32Array>, a: number, b: number) => {
      list.add(a, b + 1, a + 1);
      list.add(a, b, b + 1);
    };
    if (!this.far) {
      for (let i = 1; i < pairs.length; i++) quad(this.indices, pairs[i - 1], pairs[i]);
      return;
    }
    for (const [a, b] of this.joined(pairs, 0.005, 0.01)) quad(this.indices, a, b);
    for (const [a, b, rise] of this.joined(pairs, dip, 0.05)) {
      if (rise < 0.01) {
        quad(this.coarse, a, b);
        continue;
      }
      // It never passes below the ground.
      const { positions: p, marks, traits } = this,
        first = p.length / 3;
      for (const i of [a, a + 1, b, b + 1]) {
        p.add(p.data[3 * i], p.data[3 * i + 1] + rise, p.data[3 * i + 2]);
        marks.add(marks.data[2 * i], marks.data[2 * i + 1]);
        const [kind, v, seed, w] = traits.data.subarray(4 * i, 4 * i + 4);
        traits.add(kind, v, seed, w);
      }
      quad(this.coarse, first, first + 2);
    }
  }
  /** A band that follows points. u runs along it in metres, v from -1 to 1 across. */
  band(
    path: Point[],
    width: number | ((t: number) => number),
    kind: Kind,
    seed: number,
    step = 2.5,
    under = false,
  ) {
    let total = 0;
    let pairs: number[] = [];
    const wide = typeof width === "number" ? width : width(0.5);
    const finish = () => {
      if (pairs.length < 2) return;
      const x = this.positions.data[3 * pairs[0]],
        z = this.positions.data[3 * pairs[0] + 2];
      this.draw(pairs);
      this.tell(wide, kind, x, z, under);
      pairs = [pairs[pairs.length - 1]];
    };
    const lengths = path.map((p, i) => {
      if (i) total += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
      return total;
    });
    let before = -1;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        l = lengths[i] - lengths[i - 1];
      if (l < 1e-3) continue;
      const n = Math.max(1, Math.ceil(l / step));
      for (let k = before < 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        // Corners are mitred between the two directions that meet there.
        const c = k === n && i + 1 < path.length ? path[i + 1] : b;
        const o = k === 0 && i > 1 ? path[i - 2] : a;
        const dx = c[0] - o[0],
          dz = c[1] - o[1],
          d = Math.hypot(dx, dz) || 1;
        const x = a[0] + (b[0] - a[0]) * t,
          z = a[1] + (b[1] - a[1]) * t,
          u = lengths[i - 1] + l * t;
        const w = (typeof width === "number" ? width : width(u / total)) / 2;
        const at = this.point(
          x - (dz / d) * w,
          z + (dx / d) * w,
          kind,
          u,
          1,
          seed,
          total,
          w * 2,
        );
        this.point(
          x + (dz / d) * w,
          z - (dx / d) * w,
          kind,
          u,
          -1,
          seed,
          total,
          w * 2,
        );
        if (pairs.length) this.raise(pairs[pairs.length - 1], at);
        before = at;
        pairs.push(at);
        if (u - this.marks.data[2 * pairs[0]] > stretch) finish();
      }
    }
    finish();
  }
  /** A flat cover, turned to a heading. */
  square(
    x: number,
    z: number,
    heading: number,
    l: number,
    w: number,
    kind: Kind,
    seed: number,
  ) {
    const c = Math.cos(heading),
      s = -Math.sin(heading);
    const [a, b, d, e] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) =>
      this.point(
        x + (c * u * l - s * v * w) / 2,
        z + (s * u * l + c * v * w) / 2,
        kind,
        u,
        v,
        seed,
        l,
        w,
      ),
    );
    for (const list of [this.indices, this.coarse]) {
      list.add(a, d, b);
      list.add(a, e, d);
    }
    this.tell(Math.min(l, w), kind, x, z, false);
  }
  area(ring: Point[], kind: Kind, seed: number) {
    // Counted from nearby, in whole waves of the snow that lies on it.
    const across = (x: number, z: number) => z * dx - x * dz;
    const contour = ring.map((p) => new T.Vector2(...p));
    let long = 0,
      dx = 1,
      dz = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > long) [long, dx, dz] = [l, (q[0] - p[0]) / l, (q[1] - p[1]) / l];
    });
    const shift = 4 * Math.round(across(...ring[0]) / 4);
    for (const tri of T.ShapeUtils.triangulateShape(contour, []))
      subdivide(
        tri.map((i): Vertex => [ring[i][0], ring[i][1], 0, 0]),
        0,
        (part) => {
          const ids = part.map(([x, z]) =>
            this.point(
              x,
              z,
              kind,
              x * dx + z * dz,
              across(x, z) - shift,
              seed,
              1,
              1,
            ),
          );
          for (let i = 2; i < ids.length; i++) {
            const [a, b, c] = [part[0], part[i - 1], part[i]];
            const up =
              (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
            for (const list of [this.indices, this.coarse])
              if (up > 0) list.add(ids[0], ids[i - 1], ids[i]);
              else list.add(ids[0], ids[i], ids[i - 1]);
          }
          this.tell(1, kind, part[0][0], part[0][1], true);
        },
      );
  }
  /** Lets go of the points that no triangle uses. */
  private prune() {
    const count = this.positions.length / 3,
      to = new Uint32Array(count);
    const lists = [this.indices, this.coarse];
    for (const { data, length } of lists) for (let i = 0; i < length; i++) to[data[i]] = 1;
    let kept = 0;
    for (let i = 0; i < count; i++) {
      if (!to[i]) continue;
      for (const [{ data }, size] of [
        [this.positions, 3],
        [this.marks, 2],
        [this.traits, 4],
      ] as const)
        data.copyWithin(kept * size, i * size, (i + 1) * size);
      to[i] = kept++;
    }
    for (const { data, length } of lists)
      for (let i = 0; i < length; i++) data[i] = to[data[i]];
    this.positions.length = 3 * kept;
    this.marks.length = 2 * kept;
    this.traits.length = 4 * kept;
  }
  geometry() {
    if (this.far) this.prune();
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(this.positions.whole(), 3));
    g.setAttribute("mark", new T.BufferAttribute(this.marks.whole(), 2));
    g.setAttribute("trait", new T.Float16BufferAttribute(this.traits.whole(), 4));
    g.setIndex(new T.BufferAttribute(this.indices.whole(), 1));
    return g;
  }
  meshes(material: T.Material, cell: number) {
    const known = (parts: Marks["parts"]) => ({
      size: (t: number) => parts[t].width,
      place: (t: number) => parts[t].place,
      first: (t: number) => parts[t].under,
    });
    return pieces(this.geometry(), material, {
      cell,
      ...known(this.parts),
      afar: { from: relaxed, index: this.coarse.whole(), ...known(this.coarseParts) },
    });
  }
}

/** Metres along the side of the squares in which the marks of an area are laid. */
export const block = 450;
/** The square that something at a place belongs to. */
export const squareOf = ([x, z]: readonly number[]) => Math.floor(x / block) + "," + Math.floor(z / block);
/** What the marks of an area are made from. */
export type Marked = Pick<Surface, "alleys" | "axes" | "paint" | "holes" | "drains">;

/**
 * Lanes, wear, patches, paint and covers of some squares of an area. Each mesh has the name of its
 * square, and notes whether it lies above the others.
 */
export function marksIn(data: Marked, ground: (x: number, z: number) => number, chosen: ReadonlySet<string>) {
  const squares = new Map<string, Marks[]>();
  const layer = (x: number, z: number, order: number) => {
    const key = squareOf([x, z]);
    let row = squares.get(key);
    if (!row) squares.set(key, (row = [0, 1].map((i) => new Marks(ground, 0.006 + i * 0.004, true))));
    return row[order];
  };
  for (const [asphalt, poor, leafy, ring] of data.alleys) {
    if (!chosen.has(squareOf(ring[0]))) continue;
    const under = layer(...ring[0], 0);
    under.area(ring, asphalt ? "asphalt" : "concrete", 0.3 + poor * 0.23);
    const over = layer(...ring[0], 1);
    const { bands, drains } = laneWear(ring, poor, leafy > 0);
    for (const { path, width, kind, seed } of bands)
      (kind === "patch" || kind === "wear" ? under : over).band(
        path,
        width,
        kind,
        seed,
      );
    for (const [x, z, heading] of drains) {
      under.square(x, z, heading, 2.6, 2, "stain", 0.7);
      over.square(x, z, heading, 0.62, 0.62, "drain", 0.5);
    }
  }
  for (const [
    i,
    [points, right, left, a, b, main, oneway, middles],
  ] of data.axes.entries()) {
    if (a === null || b === null || b - a < 12 || !chosen.has(squareOf(points[0]))) continue;
    const dice = random(i + 11);
    const under = layer(...points[0], 0);
    const lanes = lanesOf(right, left, main, oneway, middles);
    const run = (off: number, from: number, to: number): Point[] => {
      const n = Math.max(1, Math.ceil((to - from) / 14));
      return Array.from({ length: n + 1 }, (_, k) =>
        axisPoint(points, from + ((to - from) * k) / n, off),
      );
    };
    for (const lane of lanes)
      for (const track of [-0.78, 0.78, 0])
        under.band(
          run(lane + track, a - 4, b + 4),
          track ? 1.05 : 0.7,
          "wear",
          (track ? 0.62 : 0.34) * (main ? 1.1 : 0.85),
          5,
          true,
        );
    // Trenches cut for pipes: long ones along a lane, short ones to a house.
    let s = a + dice() * 14;
    while (s < b - 5) {
      const pick = dice();
      if (pick < 0.16) {
        const l = Math.min(b - s, 12 + dice() * 38);
        under.band(
          run((dice() - 0.5) * (right + left - 5), s, s + l),
          1 + dice() * 1.1,
          "patch",
          dice(),
        );
      } else if (pick < 0.62) {
        const side = dice() < 0.5 ? right - 0.05 : -left + 0.05;
        under.band(
          [
            axisPoint(points, s, (dice() - 0.6) * 2 * Math.sign(side)),
            axisPoint(points, s, side),
          ],
          0.8 + dice() * 0.9,
          "patch",
          dice(),
        );
      } else {
        const off = (dice() - 0.5) * (right + left - 3);
        const l = 1 + dice() * 3.4;
        under.band(
          [axisPoint(points, s, off), axisPoint(points, s + l, off)],
          0.8 + dice() * 1.8,
          "patch",
          dice(),
        );
      }
      s += 6 + dice() * 24;
    }
  }
  for (const [i, [x, z, u, v, w, kind]] of data.paint.entries()) {
    if (!chosen.has(squareOf([x, z]))) continue;
    const over = layer(x, z, 1);
    const paint = paints[kind];
    if (paint === "path" || paint === "ground")
      layer(x, z, 0).band(
        [
          [x, z],
          [u, v],
        ],
        w,
        paint === "path" ? "asphalt" : "ground",
        0.2,
      );
    else if (paint in symbolCells)
      over.square(x, z, u, v || 2.7, w || 1.15, paint, 0.6);
    else
      over.band(
        [
          [x, z],
          [u, v],
        ],
        w,
        paint as Kind,
        (Math.floor(i / 9) * 0.377) % 1,
        3,
      );
  }
  for (const [x, z] of data.holes) {
    if (!chosen.has(squareOf([x, z]))) continue;
    const over = layer(x, z, 1);
    if (Math.abs(x * 3.7) % 1 < 0.4)
      over.square(
        x,
        z,
        (x * 7) % 3,
        1.15,
        1.15,
        "patch",
        0.9 * Math.abs(Math.sin(x)),
      );
    over.square(x, z, (x * 7) % 3, 0.76, 0.76, "hole", 0);
  }
  for (const [x, z, h] of data.drains)
    if (chosen.has(squareOf([x, z]))) layer(x, z, 1).square(x, z, h, 0.62, 0.42, "drain", 0);
  const group = new T.Group(),
    look = new T.Material();
  for (const [key, row] of squares)
    row.forEach((marks, above) => {
      if (marks.indices.length)
        for (const mesh of marks.meshes(look, block)) {
          mesh.name = key;
          mesh.userData.note = above;
          group.add(mesh);
        }
    });
  return group;
}
