import type * as T from "three";
import { block, type Point } from "./geo.ts";

// Metres along each side of a square of the map below, and how many make up a block of buildings.
const cell = 2;
export const across = block / cell;
/** How far someone may move before what was hidden from them has to be asked again. */
export const slack = 1.5;
/** Where nothing solid stands. */
const open = -32768;

/** A building seen from above, and how high its roof is at a place. */
export type Solid = { rings: Point[][]; top: (x: number, z: number) => number };
// Houses in a row leave cracks between their outlines.
const crack = 0.3;
/**
 * How high the solid middle of the buildings of one block reaches at least, in decimetres above
 * sea level. A square counts when everything within `slack` metres of it is built upon, so that
 * whatever it hides stays hidden from every place that close by.
 */
export type Cover = Int16Array;
export function coverOf(i: number, j: number, solids: Iterable<Solid>): Cover {
  // Places a metre apart, with a margin all around.
  const rim = Math.ceil(slack),
    wide = block + 2 * rim + 1,
    x0 = i * block - rim,
    z0 = j * block - rim;
  const tops = new Int16Array(wide * wide).fill(open);
  for (const { rings, top } of solids) {
    let low = Infinity,
      high = -Infinity;
    for (const [, z] of rings[0]) [low, high] = [Math.min(low, z), Math.max(high, z)];
    const last = Math.min(wide - 1, Math.floor(high - z0));
    for (let b = Math.max(0, Math.ceil(low - z0)); b <= last; b++) {
      const z = z0 + b,
        met: number[] = [];
      for (const ring of rings)
        ring.forEach(([x, from], k) => {
          const [u, to] = ring[(k + 1) % ring.length];
          if (from > z !== to > z) met.push(x + ((u - x) * (z - from)) / (to - from));
        });
      met.sort((p, q) => p - q);
      for (let k = 0; k + 1 < met.length; k += 2) {
        const end = Math.min(wide - 1, Math.floor(met[k + 1] + crack - x0));
        for (let a = Math.max(0, Math.ceil(met[k] - crack - x0)); a <= end; a++) {
          const at = a * wide + b;
          tops[at] = Math.max(tops[at], Math.floor(top(x0 + a, z) * 10));
        }
      }
    }
  }
  // The lowest of every place in and around a square, first along one side and then the other.
  const span = cell + 2 * rim;
  const lowest = (from: Int16Array, row: number, step: number) => {
    let low = 32767;
    for (let k = 0; k <= span; k++) low = Math.min(low, from[row + k * step]);
    return low;
  };
  const strips = new Int16Array(across * wide);
  for (let a = 0; a < across; a++)
    for (let b = 0; b < wide; b++) strips[a * wide + b] = lowest(tops, a * cell * wide + b, wide);
  const cover = new Int16Array(across * across);
  for (let a = 0; a < across; a++)
    for (let b = 0; b < across; b++) cover[a * across + b] = lowest(strips, a * wide + b * cell, 1);
  return cover;
}

// Directions around the viewer, and how far apart the distances are at which the horizon is known.
const ways = 1024,
  stride = 8,
  reach = 256,
  rings = reach / stride;
const turnOf = ways / (2 * Math.PI);

/** The rooflines around a place: what stands behind them and no higher cannot be seen. */
export class Skyline {
  private readonly covers = new Map<number, Cover>();
  /** What each part of the city has on a block, where several share one. */
  private readonly shares = new Map<number, Map<string, Cover>>();
  /** For each distance and direction, the steepest slope that a building nearer than that covers. */
  private readonly slopes = new Float32Array(rings * ways).fill(-Infinity);
  private readonly eye = [0, 0, 0];
  /** Whether anything can be hidden at all. */
  on = false;
  /** Changes with the buildings that are known. */
  version = 0;

  private readonly key = (i: number, j: number) => i * 4096 + j;
  /** Takes in the solid part that a part of the city has on a block, or forgets it. */
  keep(i: number, j: number, cover?: Cover, of = "") {
    const key = this.key(i, j),
      shares = this.shares.get(key) ?? new Map<string, Cover>();
    this.version++;
    if (cover) shares.set(of, cover);
    else shares.delete(of);
    this.shares.set(key, shares);
    const [first, ...more] = shares.values();
    if (!first) {
      this.covers.delete(key);
      this.shares.delete(key);
    } else this.covers.set(key, more.length ? first.map((top, n) => Math.max(top, ...more.map((other) => other[n]))) : first);
  }
  /** Forgets all that a part of the city had. */
  forget(of: string) {
    for (const [key, shares] of [...this.shares]) if (shares.has(of)) this.keep(Math.round(key / 4096), key - Math.round(key / 4096) * 4096, undefined, of);
  }
  /** Looks around from a place, `half` radians to each side of the direction `middle`. */
  look(x: number, y: number, z: number, middle = 0, half = Math.PI) {
    const { slopes, covers, eye } = this;
    [eye[0], eye[1], eye[2]] = [x, y, z];
    slopes.fill(-Infinity);
    this.on = covers.size > 0;
    if (!this.on) return;
    const first = Math.floor((middle - half) * turnOf),
      many = Math.min(ways, Math.ceil(2 * half * turnOf) + 2);
    for (let n = 0; n < many; n++) {
      const way = (first + n) & (ways - 1),
        angle = (way + 0.5) / turnOf,
        dx = Math.cos(angle),
        dz = Math.sin(angle);
      let steepest = -Infinity,
        known = NaN,
        cover: Cover | undefined;
      for (let away = cell; away < reach; away += cell) {
        const u = x + dx * away,
          v = z + dz * away,
          i = Math.floor(u / block),
          j = Math.floor(v / block);
        const key = this.key(i, j);
        if (key !== known) cover = covers.get((known = key));
        if (cover) {
          const top =
            cover[Math.floor((u - i * block) / cell) * across + Math.floor((v - j * block) / cell)];
          if (top !== open) {
            const slope = (top / 10 - y) / away;
            if (slope > steepest) steepest = slope;
          }
        }
        // What was found so far hides things from the next known distance on.
        if ((away + cell) % stride === 0) slopes[((away + cell) / stride - 1) * ways + way] = steepest;
      }
    }
  }
  /** Whether everything between two directions, from a distance on and up to a slope, is hidden. */
  private behind(near: number, from: number, to: number, slope: number) {
    const ring = Math.min(rings, Math.floor(near / stride)) - 1;
    if (ring < 0) return false;
    const { slopes } = this,
      row = ring * ways;
    const last = Math.floor(to * turnOf);
    for (let n = Math.floor(from * turnOf); n <= last; n++)
      if (slopes[row + (n & (ways - 1))] < slope) return false;
    return true;
  }
  /** Whether no part of a ball can be seen. */
  hides(x: number, y: number, z: number, radius: number) {
    if (!this.on) return false;
    const [ex, ey, ez] = this.eye,
      dx = x - ex,
      dz = z - ez,
      away = Math.sqrt(dx * dx + dz * dz),
      r = radius + slack;
    if (away - r < stride) return false;
    const rise = y + r - ey,
      side = Math.asin(r / away),
      way = Math.atan2(dz, dx);
    return this.behind(away - r, way - side, way + side, rise / (rise > 0 ? away - r : away + r));
  }
  /** Whether no part of an upright box can be seen. */
  hidesBox({ min, max }: T.Box3) {
    if (!this.on) return false;
    const [ex, ey, ez] = this.eye;
    const x0 = min.x - slack - ex,
      x1 = max.x + slack - ex,
      z0 = min.z - slack - ez,
      z1 = max.z + slack - ez;
    const gx = Math.max(0, x0, -x1),
      gz = Math.max(0, z0, -z1),
      near = Math.sqrt(gx * gx + gz * gz);
    if (near < stride) return false;
    const middle = Math.atan2((z0 + z1) / 2, (x0 + x1) / 2);
    let from = 0,
      to = 0,
      far = 0;
    for (let k = 0; k < 4; k++) {
      const x = k & 1 ? x1 : x0,
        z = k & 2 ? z1 : z0;
      let off = Math.atan2(z, x) - middle;
      if (off > Math.PI) off -= 2 * Math.PI;
      else if (off < -Math.PI) off += 2 * Math.PI;
      from = Math.min(from, off);
      to = Math.max(to, off);
      far = Math.max(far, x * x + z * z);
    }
    const rise = max.y + slack - ey;
    return this.behind(near, middle + from, middle + to, rise / (rise > 0 ? near : Math.sqrt(far)));
  }
}
