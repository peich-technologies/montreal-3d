import type { Point } from "./geo";
/** A box of a front: its middle, its size, and how it is turned about the vertical, in metres. */
export type Slab = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  depth: number;
  turn: number;
  /** Leaning or rolled boxes have no faces in common with others. */
  leans?: boolean;
  /** Boxes that look the same may share a face, as nobody can tell which one is drawn. */
  look?: string;
};

// Faces closer than this share the depths of a picture, and flicker as the eye moves.
const touching = 0.0008;
/** How far one comes out before the other. */
export const lifted = 0.0016;
// Faces further apart than this never meet, however far they come out.
const reach = 0.005;
// Overlaps narrower than this never fill a pixel.
const sliver = 0.002;

/**
 * Brings faces apart that lie in one plane and look the same way, where two boxes overlap and show
 * something different. The smaller of two faces comes out by a millimetre or two, so a part always
 * shows on what carries it. The other faces of a box stay where they are.
 */
export function apart<S extends Slab>(slabs: S[]) {
  const many = slabs.length;
  // From and to along the three ways each slab is turned to.
  const box = new Float64Array(many * 6),
    size = new Float64Array(many * 3),
    looks = new Int32Array(many),
    moved = new Uint8Array(many);
  const known = new Map<string, number>(),
    // Only boxes that are turned alike have parallel faces to share.
    turns = new Map<number, number[]>();
  for (let i = 0; i < many; i++) {
    const { x, y, z, w, h, depth, turn, leans, look } = slabs[i];
    if (leans) continue;
    const c = Math.cos(turn),
      s = Math.sin(turn),
      u = x * c - z * s,
      v = x * s + z * c;
    box.set([u - w / 2, y - h / 2, v - depth / 2, u + w / 2, y + h / 2, v + depth / 2], 6 * i);
    size.set([h * depth, depth * w, w * h], 3 * i);
    if (look === undefined) looks[i] = -1 - i;
    else {
      const last = known.get(look);
      if (last === undefined) known.set(look, (looks[i] = known.size + 1));
      else looks[i] = last;
    }
    const key = Math.round(turn * 2000),
      alike = turns.get(key);
    if (alike) alike.push(i);
    else turns.set(key, [i]);
  }
  /** Settles faces that lie within a few millimetres, given from the largest to the smallest. */
  function settle(faces: number[], axis: number, side: number) {
    const a = (axis + 1) % 3,
      b = (axis + 2) % 3,
      edge = side > 0 ? axis + 3 : axis;
    for (let n = 1; n < faces.length; n++) {
      const i = 6 * faces[n],
        look = looks[faces[n]];
      const [a0, a1, b0, b1] = [box[i + a] + sliver, box[i + a + 3] - sliver, box[i + b] + sliver, box[i + b + 3] - sliver];
      let at = box[i + edge];
      for (let turn = 0; turn < 8; turn++) {
        // The outermost face that this one would fight with.
        let most = -Infinity;
        for (let m = 0; m < n; m++) {
          const j = 6 * faces[m],
            other = box[j + edge];
          if (
            other - at < touching &&
            at - other < touching &&
            side * other > most &&
            box[j + a] < a1 &&
            box[j + a + 3] > a0 &&
            box[j + b] < b1 &&
            box[j + b + 3] > b0 &&
            looks[faces[m]] !== look
          )
            most = side * other;
        }
        if (most === -Infinity) break;
        at = side * (most + lifted);
        moved[faces[n]] = 1;
      }
      box[i + edge] = at;
    }
  }
  for (const alike of turns.values()) {
    if (alike.length < 2) continue;
    for (let axis = 0; axis < 3; axis++)
      for (const edge of [axis, axis + 3]) {
        const order = Int32Array.from(alike).sort((i, j) => box[6 * i + edge] - box[6 * j + edge]);
        for (let from = 0, to = 1; from < order.length; from = to++) {
          while (to < order.length && box[6 * order[to] + edge] - box[6 * order[to - 1] + edge] < reach) to++;
          if (to - from < 2) continue;
          const faces = [...order.subarray(from, to)].sort((i, j) => size[3 * j + axis] - size[3 * i + axis] || j - i);
          settle(faces, axis, edge === axis ? -1 : 1);
        }
      }
  }
  for (let i = 0; i < many; i++) {
    if (!moved[i]) continue;
    const slab = slabs[i],
      c = Math.cos(slab.turn),
      s = Math.sin(slab.turn);
    const [u, y, v] = [0, 1, 2].map((k) => (box[6 * i + k] + box[6 * i + k + 3]) / 2);
    const [w, h, depth] = [0, 1, 2].map((k) => box[6 * i + k + 3] - box[6 * i + k]);
    Object.assign(slab, { x: u * c + v * s, y, z: v * c - u * s, w, h, depth });
  }
  return slabs;
}

/** Metres between two walls that the city drew in one plane. */
const parting = 0.0012;
type House = { rings: Point[][]; proud?: number };
/** Whether a corner of one outline lies within the other or on its edge. */
const meets = (one: Point[], other: Point[]) => {
  for (let k = 0; k < one.length; k++) {
    const x = one[k][0],
      z = one[k][1];
    let within = false;
    for (let i = 0; i < other.length; i++) {
      const from = other[i],
        to = other[i + 1 < other.length ? i + 1 : 0],
        ax = from[0],
        az = from[1],
        dx = to[0] - ax,
        dz = to[1] - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.08) return true;
      if (az > z !== to[1] > z && x < ax + (dx * (z - az)) / dz) within = !within;
    }
    if (within) return true;
  }
  return false;
};
/**
 * Says of every house how far its walls stand out of the outline the city drew, and its roof above
 * its height: a little more or less than those of the houses it touches. Those that already know keep to it.
 */
export function stagger(houses: House[]) {
  const reach = houses.map(({ rings }) => {
    const xs = rings[0].map((p) => p[0]),
      zs = rings[0].map((p) => p[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  houses.forEach((house, i) => {
    if (house.proud !== undefined) return;
    const [x0, z0, x1, z1] = reach[i];
    const taken = new Set<number>();
    houses.forEach((other, j) => {
      const [u0, v0, u1, v1] = reach[j];
      if (other.proud === undefined || u0 > x1 + 0.1 || x0 > u1 + 0.1 || v0 > z1 + 0.1 || z0 > v1 + 0.1) return;
      if (house.rings.some((a) => other.rings.some((b) => meets(a, b) || meets(b, a)))) taken.add(other.proud);
    });
    let k = 1;
    while (taken.has(k * parting)) k++;
    house.proud = k * parting;
  });
}
