/** Shapes for the graphics chip from the lists of a tile. Pure: it runs in a worker and in Node. */
import { ShapeUtils, Vector2 } from "three";
import { ownerOf, type Tile } from "./tiles.ts";

/** What a building looks like. `buildings.py` has the same list. */
export const kinds = ["row", "house", "walkup", "tower", "offices", "shop", "works", "school", "church", "shed", "old", "part"] as const; // prettier-ignore
/** What a face is: a wall against a neighbour, to the yard, to the street, or a roof. */
export const side = { blank: 0, yard: 1, street: 2, roof: 3 } as const;
const hip = 1;
/** The flag of a building with a shop on the street. */
export const trade = 4;

/** A stretch of the index whose triangles come and go together. */
export type Part = {
  /** Column and row of the finer tile that replaces it, counted within this one. */
  square: number;
  home: number;
  touch: number;
  start: number;
  count: number;
};
export type Shape = {
  /** Whole steps from the tile's corner. The mesh multiplies them with `scale`. */
  position: Int16Array;
  normal: Int8Array;
  /** Kind and side, wall colour, roof colour, storeys. */
  look?: Uint8Array;
  /** Along the wall, its length, above the floor (and a hundred), and up to the eaves, in decimetres. */
  run?: Uint16Array;
  index: Uint16Array | Uint32Array;
  scale: [number, number, number];
  parts: Part[];
  low: number;
  high: number;
};

export const keyOf = (square: number, home: number, touch: number) =>
  square * 65536 + home * 256 + touch;
export const partOf = (key: number, start: number, count: number): Part => ({
  square: Math.floor(key / 65536),
  home: (key >> 8) & 255,
  touch: key & 255,
  start,
  count,
});
export const indexOf = (list: number[] | Uint32Array, points: number) =>
  points > 65535 ? Uint32Array.from(list) : Uint16Array.from(list);

/** The stretches to draw, joined where they follow each other. */
export function shownParts(
  parts: readonly Part[],
  detailed: ReadonlySet<number>,
  /** The finer tiles that stand already. */
  replaced?: ReadonlySet<number>,
) {
  const shown: [start: number, count: number][] = [];
  for (const { square, home, touch, start, count } of parts) {
    if (replaced?.has(square) || ownerOf(home, touch, detailed)) continue;
    const last = shown.at(-1);
    if (last && last[0] + last[1] === start) last[1] += count;
    else shown.push([start, count]);
  }
  return shown;
}

/** How a kind of tile is laid out. */
export type Plan = {
  /** Metres along its side, or along both sides, and metres of a cell of its relief. */
  size: [number, number];
  cell: number;
  /** Metres of a step of its places. */
  unit: number;
  /** Metres of the finer tile that replaces a part of it. */
  finer?: number;
  /** How far its edges hang down, where a tile of another kind may lie beside it. */
  skirt: number;
};
export const plans = {
  near: { size: [512, 512], cell: 8, unit: 0.1, skirt: 2 },
  middle: { size: [2048, 2048], cell: 32, unit: 0.1, finer: 512, skirt: 8 },
  far: { size: [45056, 38912], cell: 128, unit: 2, finer: 2048, skirt: 0 },
} satisfies Record<string, Plan>;

/** The middle of the surface that an outline encloses, from one corner to before another. */
function middle({ x, z }: Pick<Tile, "x" | "z">, from: number, to: number) {
  let [twice, u, v] = [0, 0, 0];
  for (let k = from; k < to; k++) {
    const n = k + 1 < to ? k + 1 : from;
    const cross = (x[k] - x[from]) * (z[n] - z[from]) - (x[n] - x[from]) * (z[k] - z[from]);
    twice += cross;
    u += cross * (x[k] + x[n] - 2 * x[from]);
    v += cross * (z[k] + z[n] - 2 * z[from]);
  }
  return twice ? [x[from] + u / twice / 3, z[from] + v / twice / 3] : [x[from], z[from]];
}

/** Walls and roofs of all the buildings of a tile. */
export function bodies(tile: Tile, { size, unit, finer }: Plan, omit?: ReadonlySet<number>): Shape {
  const many = tile.floor.length;
  const [across, down] = finer ? size.map((v) => Math.ceil(v / finer)) : [1, 1];
  const firstRing = new Uint32Array(many + 1),
    firstCorner = new Uint32Array(tile.corners.length + 1);
  for (let i = 0; i < many; i++)
    firstRing[i + 1] = firstRing[i] + tile.rings[i];
  for (let r = 0; r < tile.corners.length; r++)
    firstCorner[r + 1] = firstCorner[r] + tile.corners[r];
  // Decimetres in a step.
  const tenths = unit * 10;
  const keys = new Float64Array(many);
  for (let i = 0; i < many; i++) {
    let square = 0;
    if (finer) {
      // The finer tile that has it is the one with the middle of its surface.
      const [x, z] = middle(tile, firstCorner[firstRing[i]], firstCorner[firstRing[i] + 1]);
      const at = (v: number, most: number) => Math.max(0, Math.min(most - 1, Math.floor((v * unit) / finer)));
      square = at(x, across) + across * at(z, down);
    }
    keys[i] = keyOf(square, tile.home[i], tile.touch[i]);
  }
  const order = Uint32Array.from({ length: many }, (_, i) => i).sort(
    (a, b) => keys[a] - keys[b] || a - b,
  );

  // Four points for each wall, and as many for the slope above it or one for the flat roof.
  const room = tile.x.length * 8;
  const position = new Int16Array(room * 4),
    normal = new Int8Array(room * 4),
    look = new Uint8Array(room * 4),
    run = new Uint16Array(room * 4);
  const index = new Uint32Array(tile.x.length * 12);
  let points = 0,
    corners = 0,
    low = Infinity,
    high = -Infinity;
  const parts: Part[] = [];
  let seed = 0,
    paint = [0, 0, 0],
    tall = 0;
  const point = (
    x: number,
    y: number,
    z: number,
    n: readonly number[],
    facing: number,
    along: number,
    long: number,
    up: number,
  ) => {
    const at = points * 4;
    position[at] = x;
    position[at + 1] = y;
    position[at + 2] = z;
    normal[at] = Math.round(n[0] * 127);
    normal[at + 1] = Math.round(n[1] * 127);
    normal[at + 2] = Math.round(n[2] * 127);
    normal[at + 3] = seed;
    look[at] = paint[0] | (facing << 4);
    look[at + 1] = paint[1];
    look[at + 2] = paint[2];
    look[at + 3] = paint[3];
    run[at] = along;
    run[at + 1] = long;
    run[at + 2] = Math.max(0, up + 100);
    run[at + 3] = tall;
    if (y < low) low = y;
    if (y > high) high = y;
    return points++;
  };
  const triangle = (a: number, b: number, c: number) => {
    index[corners++] = a;
    index[corners++] = b;
    index[corners++] = c;
  };
  const upwards = [0, 1, 0];
  for (const i of order) {
    if (omit?.has(i)) continue;
    const key = keys[i];
    if (
      !parts.length ||
      keyOf(parts.at(-1)!.square, parts.at(-1)!.home, parts.at(-1)!.touch) !==
        key
    )
      parts.push(partOf(key, corners, 0));
    const floor = tile.floor[i],
      foot = floor + tile.low[i],
      eaves = floor + tile.tall[i],
      rise = tile.rise[i];
    tall = tile.tall[i];
    paint = [
      tile.kind[i] + (tile.flags[i] & trade ? 64 : 0),
      tile.wall[i],
      tile.roof[i],
      tile.storeys[i],
    ];
    const from = firstCorner[firstRing[i]],
      to = firstCorner[firstRing[i] + 1],
      until = firstCorner[firstRing[i + 1]];
    // The same building has the same number in every tile.
    seed =
      (((tile.x[from] * 31 + tile.z[from] * 17 + i * 7) % 127) + 127) % 127;
    for (let r = firstRing[i]; r < firstRing[i + 1]; r++)
      for (let c = firstCorner[r]; c < firstCorner[r + 1]; c++) {
        const d = c + 1 < firstCorner[r + 1] ? c + 1 : firstCorner[r];
        const [ax, az, bx, bz] = [tile.x[c], tile.z[c], tile.x[d], tile.z[d]];
        const long = Math.hypot(bx - ax, bz - az);
        if (!long) continue;
        // Outlines turn against the clock on the map, so what lies outside is on the right.
        const n = [-(bz - az) / long, 0, (bx - ax) / long];
        const wide = Math.min(65535, Math.round(long * tenths)),
          facing = tile.faces[c];
        const p = point(ax, foot, az, n, facing, 0, wide, tile.low[i]);
        point(bx, foot, bz, n, facing, wide, wide, tile.low[i]);
        point(bx, eaves, bz, n, facing, wide, wide, tall);
        point(ax, eaves, az, n, facing, 0, wide, tall);
        triangle(p, p + 1, p + 2);
        triangle(p, p + 2, p + 3);
      }
    if (rise) {
      const angle = (tile.angle[i] / 256) * Math.PI,
        ux = Math.cos(angle),
        uz = Math.sin(angle);
      let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let c = from; c < to; c++) {
        const a = tile.x[c] * ux + tile.z[c] * uz,
          b = tile.z[c] * ux - tile.x[c] * uz;
        a0 = Math.min(a0, a);
        a1 = Math.max(a1, a);
        b0 = Math.min(b0, b);
        b1 = Math.max(b1, b);
      }
      const inward =
          tile.flags[i] & hip ? Math.min((b1 - b0) / 2, (a1 - a0) / 2) : 0,
        middle = (b0 + b1) / 2;
      const ridge = (c: number) => {
        const a = Math.max(
          a0 + inward,
          Math.min(a1 - inward, tile.x[c] * ux + tile.z[c] * uz),
        );
        return [a * ux - middle * uz, a * uz + middle * ux];
      };
      for (let c = from; c < to; c++) {
        const d = c + 1 < to ? c + 1 : from;
        const [ax, az, bx, bz] = [tile.x[c], tile.z[c], tile.x[d], tile.z[d]];
        const p = ridge(c),
          q = ridge(d);
        const long = Math.hypot(bx - ax, bz - az);
        if (!long) continue;
        const nx = -(bz - az) / long,
          nz = (bx - ax) / long;
        // How far the ridge lies behind the eaves decides how the slope looks up.
        const back =
          Math.abs(
            ((p[0] + q[0] - ax - bx) * nx + (p[1] + q[1] - az - bz) * nz) / 2,
          ) * tenths;
        const slope = Math.hypot(back, rise);
        const gable = back < 0.35 * rise;
        const n = gable
          ? [nx, 0, nz]
          : [(nx * rise) / slope, back / slope, (nz * rise) / slope];
        const facing = gable ? side.blank : side.roof;
        const wide = Math.round(long * tenths);
        const at = point(ax, eaves, az, n, facing, 0, wide, tall);
        point(bx, eaves, bz, n, facing, wide, wide, tall);
        point(q[0], eaves + rise, q[1], n, facing, wide, wide, tall + rise);
        triangle(at, at + 1, at + 2);
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1) {
          point(p[0], eaves + rise, p[1], n, facing, 0, wide, tall + rise);
          triangle(at, at + 2, at + 3);
        }
      }
    } else {
      const at = points;
      const outer: Vector2[] = [],
        holes: Vector2[][] = [];
      for (let r = firstRing[i]; r < firstRing[i + 1]; r++) {
        const ring: Vector2[] = [];
        for (let c = firstCorner[r]; c < firstCorner[r + 1]; c++)
          ring.push(new Vector2(tile.x[c], tile.z[c]));
        if (r === firstRing[i]) outer.push(...ring);
        else holes.push(ring);
      }
      for (let c = from; c < until; c++)
        point(tile.x[c], eaves, tile.z[c], upwards, side.roof, 0, 0, tall);
      for (const [a, b, c] of ShapeUtils.triangulateShape(outer, holes)) {
        const [p, q, r] = [a, b, c].map((k) =>
          k < outer.length ? outer[k] : holes.flat()[k - outer.length],
        );
        // Seen from above, whichever way the outline goes round.
        if ((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) < 0)
          triangle(at + a, at + b, at + c);
        else triangle(at + a, at + c, at + b);
      }
    }
    parts.at(-1)!.count = corners - parts.at(-1)!.start;
  }
  return {
    position: position.slice(0, points * 4),
    normal: normal.slice(0, points * 4),
    look: look.slice(0, points * 4),
    run: run.slice(0, points * 4),
    index: indexOf(index.subarray(0, corners), points),
    scale: [unit, 0.1, unit],
    parts,
    low: low / 10,
    high: high / 10,
  };
}

/** The relief of a tile. Its cells are sorted by who else may draw them. */
export function ground(
  tile: Tile,
  { size, cell, unit, finer, skirt }: Plan,
): Shape {
  const wide = size[0] / cell,
    deep = size[1] / cell;
  // A row of nodes beyond every edge gives both sides of it the same slope.
  const rim = tile.heights.length === (wide + 3) * (deep + 3) ? 1 : 0;
  const stride = wide + 1 + 2 * rim;
  const level = (i: number, j: number) =>
    tile.heights[
      Math.max(0, Math.min(deep + 2 * rim, j + rim)) * stride +
        Math.max(0, Math.min(stride - 1, i + rim))
    ];
  const edge = skirt ? 2 * (wide + deep) : 0;
  const many = (wide + 1) * (deep + 1);
  const position = new Int16Array((many + edge) * 4),
    normal = new Int8Array((many + edge) * 4);
  let low = Infinity,
    high = -Infinity;
  const place = (k: number, i: number, j: number, down = 0) => {
    const y = level(i, j);
    position.set(
      [(i * cell) / unit, y - down * 100, (j * cell) / unit, 0],
      k * 4,
    );
    const dx = (level(i - 1, j) - level(i + 1, j)) / 200 / cell,
      dz = (level(i, j - 1) - level(i, j + 1)) / 200 / cell;
    const long = Math.hypot(dx, 1, dz) / 127;
    normal.set([dx / long, 1 / long, dz / long, 0].map(Math.round), k * 4);
    if (y < low) low = y;
    if (y > high) high = y;
  };
  for (let j = 0; j <= deep; j++)
    for (let i = 0; i <= wide; i++) place(j * (wide + 1) + i, i, j);
  const cells = new Map<number, number[]>();
  const ratio = finer ? finer / cell : 0,
    across = finer ? size[0] / finer : 1;
  const listOf = (i: number, j: number) => {
    const square = ratio
      ? Math.floor(i / ratio) + across * Math.floor(j / ratio)
      : 0;
    const key = keyOf(square, tile.quarter[j * wide + i], 0);
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    return list;
  };
  for (let j = 0; j < deep; j++)
    for (let i = 0; i < wide; i++) {
      const a = j * (wide + 1) + i,
        b = a + wide + 1;
      listOf(i, j).push(a, b, a + 1, b, b + 1, a + 1);
    }
  if (skirt) {
    // Around the tile with its inside on the left.
    const round: [number, number][] = [];
    for (let i = 0; i < wide; i++) round.push([i, 0]);
    for (let j = 0; j < deep; j++) round.push([wide, j]);
    for (let i = wide; i > 0; i--) round.push([i, deep]);
    for (let j = deep; j > 0; j--) round.push([0, j]);
    round.forEach(([i, j], k) => place(many + k, i, j, skirt));
    round.forEach(([i, j], k) => {
      const next = (k + 1) % round.length,
        [u, v] = round[next];
      const a = j * (wide + 1) + i,
        b = v * (wide + 1) + u;
      const list = listOf(Math.min(i, u, wide - 1), Math.min(j, v, deep - 1));
      list.push(a, b, many + k, b, many + next, many + k);
    });
  }
  const parts: Part[] = [];
  const index: number[] = [];
  for (const [key, list] of [...cells].sort((a, b) => a[0] - b[0])) {
    parts.push(partOf(key, index.length, list.length));
    for (const v of list) index.push(v);
  }
  return {
    position,
    normal,
    index: indexOf(index, many + edge),
    scale: [unit, 0.01, unit],
    parts,
    low: low / 100 - skirt,
    high: high / 100,
  };
}

/** The height of the ground at a place, in metres from the tile's corner, on the same two triangles that are drawn. */
export function levelAt(
  tile: Tile,
  { size, cell }: Plan,
  x: number,
  z: number,
) {
  const wide = size[0] / cell;
  const rim = tile.heights.length === (wide + 3) * (size[1] / cell + 3) ? 1 : 0;
  const stride = wide + 1 + 2 * rim;
  const u = Math.max(0, Math.min(wide - 1e-6, x / cell)),
    v = Math.max(0, Math.min(size[1] / cell - 1e-6, z / cell));
  const i = Math.floor(u),
    j = Math.floor(v),
    s = u - i,
    t = v - j;
  const at = (a: number, b: number) =>
    tile.heights[(b + rim) * stride + a + rim] / 100;
  return s + t <= 1
    ? at(i, j) * (1 - s - t) + at(i + 1, j) * s + at(i, j + 1) * t
    : at(i + 1, j + 1) * (s + t - 1) +
        at(i + 1, j) * (1 - t) +
        at(i, j + 1) * (1 - s);
}

/** The place half way along a line. */
function halfway(x: ArrayLike<number>, z: ArrayLike<number>): [number, number] {
  const long = (i: number) => Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
  let left = 0;
  for (let i = 1; i < x.length; i++) left += long(i) / 2;
  for (let i = 1; i < x.length; i++) {
    const step = long(i);
    if (step && left <= step) {
      const t = left / step;
      return [x[i - 1] + (x[i] - x[i - 1]) * t, z[i - 1] + (z[i] - z[i - 1]) * t];
    }
    left -= step;
  }
  return [x[0], z[0]];
}

/**
 * Decks of bridges and viaducts: a slab with sides, and a pillar wherever it is high above the ground.
 * The detailed areas have none of their own, so no quarter owns them.
 */
export function decks(tile: Tile, { size, unit, finer }: Plan): Shape {
  const position: number[] = [],
    normal: number[] = [],
    look: number[] = [],
    run: number[] = [],
    index: number[] = [],
    parts: Part[] = [];
  let low = Infinity,
    high = -Infinity;
  const point = (
    x: number,
    y: number,
    z: number,
    n: number[],
    tone: number,
  ) => {
    position.push(x, y, z, 0);
    normal.push(...n.map((v) => Math.round(v * 127)), 0);
    look.push(tone, 0, 0, 0);
    run.push(0, 0, 100, 0);
    low = Math.min(low, y);
    high = Math.max(high, y);
    return position.length / 4 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number) =>
    index.push(a, b, c, a, c, d);
  const first = new Uint32Array(tile.deckPoints.length + 1);
  tile.deckPoints.forEach((n, i) => (first[i + 1] = first[i] + n));
  const across = finer ? Math.ceil(size[0] / finer) : 1;
  /** The finer tile that has the deck too: the one around its middle. */
  const squareOf = (k: number) => {
    if (!finer) return 0;
    const [x, z] = halfway(
      tile.deckX.subarray(first[k], first[k + 1]),
      tile.deckZ.subarray(first[k], first[k + 1]),
    ).map((v) => Math.max(0, Math.floor((v * unit) / finer)));
    return Math.min(across - 1, x) + across * z;
  };
  const keys = Array.from(tile.deckPoints.keys(), (k) =>
    keyOf(squareOf(k), 0, 0),
  );
  const order = Array.from(keys.keys()).sort((a, b) => keys[a] - keys[b]);
  for (const k of order) {
    const start = index.length;
    const from = first[k],
      many = tile.deckPoints[k],
      half = tile.deckWidth[k] / 10 / unit,
      thick = tile.deckKind[k] === 3 ? 4 : 11;
    let since = 20;
    let last: number[] | undefined;
    for (let i = 0; i < many; i++) {
      const c = from + i,
        a = from + Math.max(0, i - 1),
        b = from + Math.min(many - 1, i + 1);
      const dx = tile.deckX[b] - tile.deckX[a],
        dz = tile.deckZ[b] - tile.deckZ[a],
        long = Math.hypot(dx, dz) || 1;
      const sx = -dz / long,
        sz = dx / long;
      const [x, y, z] = [tile.deckX[c], tile.deckY[c] + 1, tile.deckZ[c]];
      const l = [x - sx * half, z - sz * half],
        r = [x + sx * half, z + sz * half];
      const tone = tile.deckKind[k];
      const now = [
        point(l[0], y, l[1], [0, 1, 0], tone), point(r[0], y, r[1], [0, 1, 0], tone),
        point(l[0], y + 7, l[1], [-sx, 0, -sz], 8), point(l[0], y - thick, l[1], [-sx, 0, -sz], 8),
        point(r[0], y + 7, r[1], [sx, 0, sz], 8), point(r[0], y - thick, r[1], [sx, 0, sz], 8),
        point(l[0], y - thick, l[1], [0, -1, 0], 9), point(r[0], y - thick, r[1], [0, -1, 0], 9),
      ]; // prettier-ignore
      if (last) {
        quad(last[0], last[1], now[1], now[0]);
        quad(last[3], last[2], now[2], now[3]);
        quad(last[4], last[5], now[5], now[4]);
        quad(last[7], last[6], now[6], now[7]);
      }
      last = now;
      since += i
        ? Math.hypot(
            tile.deckX[c] - tile.deckX[c - 1],
            tile.deckZ[c] - tile.deckZ[c - 1],
          ) * unit
        : 0;
      const up = tile.deckRise[c] * 2;
      if (up > 32 && since > 26 && i && i < many - 1) {
        since = 0;
        // Two pillars under a wide deck, one under a narrow one.
        for (const off of half * unit > 4.5 ? [-0.55, 0.55] : [0]) {
          const [cx, cz] = [x + sx * half * off, z + sz * half * off],
            w = 0.55 / unit;
          const corner = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ];
          corner.forEach(([u, v], q) => {
            const [s, t] = corner[(q + 1) % 4];
            const n = [(u + s) / 2, 0, (v + t) / 2];
            quad(
              point(cx + s * w, y - thick - up - 6, cz + t * w, n, 9), point(cx + u * w, y - thick - up - 6, cz + v * w, n, 9),
              point(cx + u * w, y - thick, cz + v * w, n, 9), point(cx + s * w, y - thick, cz + t * w, n, 9),
            ); // prettier-ignore
          });
        }
      }
    }
    const key = keys[k],
      before = parts.at(-1);
    if (before && keyOf(before.square, 0, 0) === key)
      before.count += index.length - start;
    else parts.push(partOf(key, start, index.length - start));
  }
  return {
    position: Int16Array.from(position),
    normal: Int8Array.from(normal),
    look: Uint8Array.from(look),
    run: Uint16Array.from(run),
    index: indexOf(index, position.length / 4),
    scale: [unit, 0.1, unit],
    parts,
    low: low / 10,
    high: high / 10,
  };
}
