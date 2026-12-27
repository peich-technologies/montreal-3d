import type { Chore } from "./chores.ts";

/** A street lamp: where its pole stands, which way its arm points, tall or not, and its kind. */
export type Lamp = readonly [x: number, z: number, heading: number, tall: number, led?: number];
/** Something low that throws light on the sidewalk: where, which way, and how bright. */
export type Spill = readonly [x: number, z: number, heading: number, strength: number];

// The near map covers so many metres each way, a point for each, in tiles.
export const fieldSize = 512;
const tile = 64,
  across = fieldSize / tile;
/** How high lamps hang, for the height at which their light ends. */
export const headHeight = 8.6;
/** Metres from its pole at which nothing is left of a lamp. */
const reach = 30,
  spillReach = 9;
/** The map of all lamps lies below the near one: so many points each way, at least so many metres apart. */
export const wide = { size: fieldSize, steps: [8, 7] } as const;
/** Where the wide map lies and how far apart its points are, so that it holds all of these lamps. */
export function frameOf(lamps: Iterable<Lamp>): { middle: [number, number]; steps: [number, number] } {
  let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of lamps) {
    west = Math.min(west, x);
    east = Math.max(east, x);
    north = Math.min(north, z);
    south = Math.max(south, z);
  }
  if (west > east) return { middle: [0, 0], steps: [...wide.steps] };
  // The light of a lamp reaches beyond its pole.
  const room = 2 * (reach + 4);
  return {
    middle: [Math.round((west + east) / 2), Math.round((north + south) / 2)],
    steps: [Math.max(wide.steps[0], (east - west + room) / wide.size), Math.max(wide.steps[1], (south - north + room) / wide.size)],
  };
}

/** Where the light of a lamp comes from. */
export function headOf([x, z, heading, tall]: Lamp) {
  const out = tall ? 2.95 : 2.4;
  return { x: x + Math.cos(heading) * out, z: z - Math.sin(heading) * out, up: tall ? 9.15 : 7.55 };
}

/**
 * What falls on level ground some metres along the road and across it from a lamp, 1 right below a
 * low one. Street lenses throw their light along the road and little of it at the homes behind.
 */
export function poolOf(along: number, ahead: number, up: number) {
  const u = along / 1.75,
    v = ahead / (ahead < 0 ? 0.95 : 1.35),
    far = (along * along + ahead * ahead) / (reach * reach);
  if (far >= 1) return 0;
  const low = 7.55 / up;
  return low * low * (1 + (u * u + v * v) / (up * up)) ** -1.5 * (1 - far) ** 2;
}

/** Adds the flow of a lamp's light at a spot to `sum`: eastward, down and southward. */
function shed(lamp: Lamp, x: number, z: number, sum: Float64Array) {
  const { x: hx, z: hz, up } = headOf(lamp);
  const dx = hx - x,
    dz = hz - z;
  if (dx * dx + dz * dz > reach * reach) return;
  const c = Math.cos(lamp[2]),
    s = -Math.sin(lamp[2]);
  const pool = poolOf(dx * -s + dz * c, -(dx * c + dz * s), up);
  // The lower the light comes in, the more of it falls on whatever stands upright.
  sum[0] += (pool * dx) / (up - 1.5);
  sum[1] += pool;
  sum[2] += (pool * dz) / (up - 1.5);
}
function spread([x, z, heading, strength]: Spill, u: number, v: number, sum: Float64Array) {
  const dx = x - u,
    dz = z - v,
    far = Math.hypot(dx, dz);
  if (far > spillReach) return;
  const c = Math.cos(heading),
    s = -Math.sin(heading),
    ahead = -(dx * c + dz * s);
  if (ahead < -0.3) return;
  const pool = (strength * (1 - far / spillReach) ** 2) / (1 + (far * far) / 5);
  sum[0] += (pool * dx) / 2.2;
  sum[1] += pool;
  sum[2] += (pool * dz) / 2.2;
}

const float = new Float32Array(1),
  bits = new Uint32Array(float.buffer);
/** A number as the sixteen bits in which the chip keeps it. */
export function half(value: number) {
  float[0] = Math.max(-60000, Math.min(60000, value));
  const f = bits[0],
    sign = (f >>> 16) & 0x8000,
    e = ((f >>> 23) & 255) - 112;
  if (e <= 0) return e < -10 ? sign : sign | (((f & 0x7fffff) | 0x800000) >> (14 - e));
  return sign | (e << 10) | ((f >>> 13) & 0x3ff);
}

/**
 * The light of all street lamps on the ground, as a picture that every shader reads once for each
 * point, however many lamps there are. The near one follows the viewer a tile at a time.
 */
export function lampField(
  lamps: readonly Lamp[],
  ground: (x: number, z: number) => number,
  /** Other light that always burns at night. */
  fixed: readonly Spill[] = [],
) {
  const picture = new Uint16Array(fieldSize * fieldSize * 2 * 4);
  const cells = new Map<string, { lamps: Lamp[]; spills: Spill[]; fixed: Spill[] }>();
  const cell = (i: number, j: number) => {
    const key = `${i},${j}`;
    let found = cells.get(key);
    if (!found) cells.set(key, (found = { lamps: [], spills: [], fixed: [] }));
    return found;
  };
  const share = (row: Lamp | Spill, room: number, to: "lamps" | "spills" | "fixed") => {
    const [x, z] = row;
    for (let i = Math.floor((x - room) / tile); i * tile <= x + room; i++)
      for (let j = Math.floor((z - room) / tile); j * tile <= z + room; j++)
        (cell(i, j)[to] as (Lamp | Spill)[]).push(row);
  };
  const all = new Set(lamps);
  for (const lamp of lamps) share(lamp, reach + 3, "lamps");
  for (const row of fixed) share(row, spillReach, "fixed");
  // Which tile of the world lies in each place of the picture.
  const held = new Map<string, string>();
  // Lamps that are out, and the tiles whose light changed since they were worked out.
  const out = new Set<Lamp>(),
    stale = new Set<string>();
  const place = (n: number) => ((n % across) + across) % across;
  const sum = new Float64Array(3),
    flow = new Float32Array(tile * tile * 3);
  /** Works out one tile, a light at a time. */
  function* fill(i: number, j: number): Chore<readonly [left: number, top: number]> {
    const { lamps, spills, fixed } = cell(i, j),
      left = place(i) * tile,
      top = place(j) * tile;
    const spot = `${place(i)},${place(j)}`;
    if (held.get(spot) !== `${i},${j}`) held.delete(spot);
    stale.delete(`${i},${j}`);
    flow.fill(0);
    const all = [
      ...lamps.filter((lamp) => !out.has(lamp)).map((lamp) => ({ ...headOf(lamp), room: reach, add: (x: number, z: number) => shed(lamp, x, z, sum) })),
      ...[...fixed, ...spills].map((spill) => ({ x: spill[0], z: spill[1], room: spillReach, add: (x: number, z: number) => spread(spill, x, z, sum) })),
    ];
    for (const { x, z, room, add } of all) {
      const from = (at: number, start: number) => Math.max(0, Math.floor(at - room - start * tile)),
        to = (at: number, start: number) => Math.min(tile - 1, Math.ceil(at + room - start * tile));
      for (let v = from(z, j); v <= to(z, j); v++)
        for (let u = from(x, i); u <= to(x, i); u++) {
          sum[0] = sum[1] = sum[2] = 0;
          add(i * tile + u + 0.5, j * tile + v + 0.5);
          const at = (v * tile + u) * 3;
          flow[at] += sum[0];
          flow[at + 1] += sum[1];
          flow[at + 2] += sum[2];
        }
      yield;
    }
    // The ground is level enough to be asked for every eight metres.
    const steps = tile / 8 + 1,
      low = new Float64Array(steps * steps);
    for (let b = 0; b < steps; b++)
      for (let a = 0; a < steps; a++) low[b * steps + a] = ground(i * tile + a * 8, j * tile + b * 8);
    for (let v = 0; v < tile; v++) {
      if (v % 16 === 0) yield;
      for (let u = 0; u < tile; u++) {
        const p = (u % 8) / 8,
          q = (v % 8) / 8,
          at = (v >> 3) * steps + (u >> 3),
          from = (v * tile + u) * 3,
          to = ((top + v) * fieldSize + left + u) * 4;
        picture[to] = half(flow[from]);
        picture[to + 1] = half(flow[from + 1]);
        picture[to + 2] = half(flow[from + 2]);
        picture[to + 3] = half((low[at] * (1 - p) + low[at + 1] * p) * (1 - q) + (low[at + steps] * (1 - p) + low[at + steps + 1] * p) * q);
      }
    }
    held.set(spot, `${i},${j}`);
    return [left, top];
  }
  /** The nearest tile that is missing around a place, or else one whose lamps changed, which can wait. */
  function missing(x: number, z: number) {
    const [i0, j0] = [Math.round(x / tile) - across / 2, Math.round(z / tile) - across / 2];
    let best: [number, number] | undefined,
      least = Infinity;
    for (let i = i0; i < i0 + across; i++)
      for (let j = j0; j < j0 + across; j++) {
        if (held.get(`${place(i)},${place(j)}`) === `${i},${j}`) continue;
        const away = Math.max(Math.abs((i + 0.5) * tile - x), Math.abs((j + 0.5) * tile - z));
        if (away < least) [best, least] = [[i, j], away];
      }
    if (best) return { tile: best, away: least - tile / 2 };
    for (let i = i0; i < i0 + across; i++)
      for (let j = j0; j < j0 + across; j++) if (stale.has(`${i},${j}`)) return { tile: [i, j] as [number, number], away: Infinity };
  }
  /** The tiles that show some of these are worked out anew. */
  function renew(some: ReadonlySet<Lamp | Spill>) {
    for (const key of held.values()) {
      const c = cells.get(key);
      if (c && [...c.lamps, ...c.fixed].some((row) => some.has(row))) stale.add(key);
    }
  }
  return {
    /** The near map above the wide one: light flowing east, falling on the ground, flowing south, and the ground's height. */
    picture,
    tile,
    missing,
    /** Works out one tile, and says at last where in the picture it went. */
    fill,
    /** More lamps, and other light that always burns, of a part of the city that comes up. Those that only count `close` by stay out of the wide map. */
    join(lamps: readonly Lamp[], fixed: readonly Spill[] = [], close = false) {
      for (const lamp of lamps) {
        if (!close) all.add(lamp);
        share(lamp, reach + 3, "lamps");
      }
      for (const row of fixed) share(row, spillReach, "fixed");
      const own = new Set<Lamp | Spill>([...lamps, ...fixed]);
      renew(own);
    },
    /** They go with their part of the city. */
    leave(lamps: readonly Lamp[], fixed: readonly Spill[] = []) {
      const own = new Set<Lamp | Spill>([...lamps, ...fixed]);
      renew(own);
      for (const lamp of lamps) {
        all.delete(lamp);
        out.delete(lamp);
      }
      for (const [key, c] of cells) {
        c.lamps = c.lamps.filter((row) => !own.has(row));
        c.fixed = c.fixed.filter((row) => !own.has(row));
        if (!c.lamps.length && !c.fixed.length && !c.spills.length) cells.delete(key);
      }
    },
    /** Other light than that of the lamps. The tiles it falls on are worked out anew, and show what they had until then. */
    spill(rows: readonly Spill[]) {
      const old = [...cells].filter(([, { spills }]) => spills.length);
      for (const [, c] of old) c.spills = [];
      for (const row of rows) share(row, spillReach, "spills");
      const touched = new Set([...old.map(([key]) => key), ...[...cells].filter(([, { spills }]) => spills.length).map(([key]) => key)]);
      for (const key of held.values()) if (touched.has(key)) stale.add(key);
    },
    /**
     * Puts out these lamps, and lights all others. Their tiles are worked out anew. The map of the
     * whole district keeps them all: from that far nobody misses one.
     */
    darken(now: ReadonlySet<Lamp>) {
      const changed = [...new Set([...now, ...out])].filter((lamp) => now.has(lamp) !== out.has(lamp));
      for (const lamp of changed) {
        if (now.has(lamp)) out.add(lamp);
        else out.delete(lamp);
        for (const [key, c] of cells) if (c.lamps.includes(lamp)) stale.add(key);
      }
      return changed.length > 0;
    },
    /** The map of all lamps around a place, a few at a time. */
    *survey([mx, mz]: readonly [number, number] = [0, 0], [dx, dz]: readonly [number, number] = wide.steps): Chore {
      const { size } = wide,
        // Points that lie far apart would miss the middle of a pool, so each looks at more than one spot.
        [across, along] = [dx, dz].map((step) => Math.ceil(step / 8)),
        total = new Float32Array(size * size * 3);
      for (const [n, lamp] of [...all].entries()) {
        const { x, z } = headOf(lamp);
        const c = (x - mx) / dx + size / 2,
          r = (z - mz) / dz + size / 2;
        for (let j = Math.max(0, Math.floor(r - reach / dz)); j <= Math.min(size - 1, r + reach / dz); j++)
          for (let i = Math.max(0, Math.floor(c - reach / dx)); i <= Math.min(size - 1, c + reach / dx); i++) {
            sum.fill(0);
            for (let b = 0; b < along; b++)
              for (let a = 0; a < across; a++)
                shed(lamp, mx + (i + (a + 0.5) / across - size / 2) * dx, mz + (j + (b + 0.5) / along - size / 2) * dz, sum);
            for (let k = 0; k < 3; k++) total[(j * size + i) * 3 + k] += sum[k] / (across * along);
          }
        if (n % 60 === 59) yield;
      }
      for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
          const from = (j * size + i) * 3,
            to = ((fieldSize + j) * fieldSize + i) * 4;
          for (let k = 0; k < 3; k++) picture[to + k] = half(total[from + k]);
          picture[to + 3] = half(ground(mx + (i + 0.5 - size / 2) * dx, mz + (j + 0.5 - size / 2) * dz));
        }
        if (j % 16 === 15) yield;
      }
    },
  };
}
export type LampField = ReturnType<typeof lampField>;
