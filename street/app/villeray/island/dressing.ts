/**
 * What stands along the streets of a near tile: kerbs, lines on the roadway, parked cars, lamps, and
 * the stairs and balconies of Montréal's fronts. No record says where each of them is. They follow
 * from the mapped roadway, the kind of building and chance, and the same tile always gets the same.
 */
import { Area } from "./area.ts";
import {
  indexOf,
  keyOf,
  kinds,
  levelAt,
  partOf,
  side,
  trade,
  type Part,
  type Plan,
  type Shape,
} from "./shapes.ts";
import type { Served as Tile } from "./fuelTile.ts";

/** How the material treats a surface: the fourth number of `look`. */
export const stuffs = {
  plain: 0,
  lamp: 1,
  line: 2,
  rail: 3,
  kerb: 4,
  glass: 5,
  beacon: 6,
  fieldstone: 7,
  paving: 8,
} as const;
/** Added to the class of a street whose middle lies in another tile. */
const guest = 128;
const [row, house, walkup, old] = [
  kinds.indexOf("row"),
  kinds.indexOf("house"),
  kinds.indexOf("walkup"),
  kinds.indexOf("old"),
];

/** A colour as roots of light, which spreads 256 steps better over the dark ones. */
export const tone = (hex: number): [number, number, number] =>
  [16, 8, 0].map((shift) =>
    Math.round(255 * Math.sqrt((((hex >> shift) & 255) / 255) ** 2.2)),
  ) as [number, number, number];
const colours = {
  concrete: tone(0x959189), yellow: tone(0xc69a2c), white: tone(0xc9c9c4), steel: tone(0x6b6f70), wood: tone(0x5f574e),
  iron: tone(0x1d1e20), slab: tone(0x8b867d), tyre: tone(0x17181a), glass: tone(0x1a2127), lens: tone(0xd8dadb), red: tone(0x8c1512),
  lit: tone(0xffe2b0), tread: tone(0x6d5f52),
}; // prettier-ignore
/** As they stand along a street in Québec: mostly white, black and grey. */
const paints = [
  0xd9dadb, 0x17181b, 0x5d6165, 0xa9adb0, 0xe4e4e2, 0x202329, 0x3c4147,
  0x632c2d, 0x2d3a4d, 0x8d9195, 0x43525e, 0x5a554d,
].map(tone);

/** A number from 0 to 1 that belongs to a place. */
const chance = (x: number, z: number, salt = 0) => {
  const s =
    Math.sin(
      Math.round(x * 10) * 12.9898 +
        Math.round(z * 10) * 78.233 +
        salt * 37.719,
    ) * 43758.5453;
  return s - Math.floor(s);
};

export type Tone = readonly [number, number, number];
export type Spot = readonly [forward: number, up: number, right: number];

/** Collects flat pieces, each in the list of who else may draw what they belong to. */
export class Pieces {
  private readonly step: number;
  constructor(step = 0.02) {
    this.step = step;
  }
  private room = 1 << 14;
  private points = 0;
  private position = new Int16Array(this.room * 4);
  private normal = new Int8Array(this.room * 4);
  private look = new Uint8Array(this.room * 4);
  private readonly lists = new Map<number, number[]>();
  private list: number[] = [];
  private from: [number, number, number] = [0, 0, 0];
  private way: [number, number] = [1, 0];

  /** What follows belongs to this pair of quarters. */
  of(home: number, touch: number, square = 0) {
    const key = keyOf(square, home, touch);
    this.list = this.lists.get(key) ?? [];
    this.lists.set(key, this.list);
  }
  /** What follows is measured from here: along `ux, uz`, up, and to the right of it. */
  stand(x: number, y: number, z: number, ux: number, uz: number) {
    this.from = [x, y, z];
    this.way = [ux, uz];
  }
  private grow() {
    this.room *= 2;
    const larger = <L extends Int16Array | Int8Array | Uint8Array>(
      list: L,
      wider: L,
    ) => (wider.set(list), wider);
    this.position = larger(this.position, new Int16Array(this.room * 4));
    this.normal = larger(this.normal, new Int8Array(this.room * 4));
    this.look = larger(this.look, new Uint8Array(this.room * 4));
  }
  /** A flat piece whose corners turn against the clock for those who see its front. */
  face(corners: readonly Spot[], colour: Tone, stuff: number = stuffs.plain) {
    const step = this.step;
    const [ux, uz] = this.way,
      [x, y, z] = this.from;
    const many = corners.length,
      first = this.points;
    if (first + many > this.room) this.grow();
    const [p, q, r] = [corners[0], corners[1], corners[many - 1]];
    const [a, b, c] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const [d, e, f] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const [n, up, m] = [b * f - c * e, c * d - a * f, a * e - b * d];
    const long = Math.hypot(n, up, m) / 127 || 1;
    const nx = Math.round((n * ux - m * uz) / long),
      ny = Math.round(up / long),
      nz = Math.round((n * uz + m * ux) / long);
    for (let k = 0, at = first * 4; k < many; k++, at += 4) {
      const s = corners[k];
      this.position[at] = Math.round((x + s[0] * ux - s[2] * uz) / step);
      this.position[at + 1] = Math.round((y + s[1]) / step);
      this.position[at + 2] = Math.round((z + s[0] * uz + s[2] * ux) / step);
      this.normal[at] = nx;
      this.normal[at + 1] = ny;
      this.normal[at + 2] = nz;
      this.look[at] = colour[0];
      this.look[at + 1] = colour[1];
      this.look[at + 2] = colour[2];
      this.look[at + 3] = stuff;
      if (k > 1) this.list.push(first, first + k - 1, first + k);
    }
    this.points += many;
  }
  /** A box without its underside. */
  box(a0: number, a1: number, b0: number, b1: number, c0: number, c1: number, colour: Tone, stuff: number = stuffs.plain) {
    this.face([[a0, b1, c1], [a1, b1, c1], [a1, b1, c0], [a0, b1, c0]], colour, stuff);
    this.face([[a1, b0, c0], [a1, b1, c0], [a1, b1, c1], [a1, b0, c1]], colour, stuff);
    this.face([[a0, b0, c0], [a0, b0, c1], [a0, b1, c1], [a0, b1, c0]], colour, stuff);
    this.face([[a0, b0, c1], [a1, b0, c1], [a1, b1, c1], [a0, b1, c1]], colour, stuff);
    this.face([[a0, b0, c0], [a0, b1, c0], [a1, b1, c0], [a1, b0, c0]], colour, stuff);
  } // prettier-ignore

  shape(): Shape {
    const step = this.step;
    const index: number[] = [],
      parts: Part[] = [];
    for (const [key, list] of [...this.lists].sort((a, b) => a[0] - b[0])) {
      if (!list.length) continue;
      parts.push(partOf(key, index.length, list.length));
      for (const v of list) index.push(v);
    }
    let low = Infinity,
      high = -Infinity;
    for (let k = 1; k < this.points * 4; k += 4) {
      low = Math.min(low, this.position[k]);
      high = Math.max(high, this.position[k]);
    }
    return {
      position: this.position.slice(0, this.points * 4),
      normal: this.normal.slice(0, this.points * 4),
      look: this.look.slice(0, this.points * 4),
      index: indexOf(index, this.points),
      scale: [step, step, step],
      parts,
      low: parts.length ? low * step : 0,
      high: parts.length ? high * step : 0,
    };
  }
}

/** A parked car of some 50 triangles, its nose forward: a body, a glass house on it, wheels and lamps. */
function car(pieces: Pieces, luck: number) {
  const paint = paints[Math.floor(luck * 997) % paints.length];
  const high = luck < 0.55;
  const [long, half, belt, roof] = high
    ? [2.3, 0.92, 1.04, 1.66]
    : [2.28, 0.89, 0.92, 1.44];
  const [nose, scuttle, back] = [belt - 0.24, 0.92, high ? -long + 0.1 : -1.62];
  const outline: [number, number][] = [
    [-long, 0.3], [long, 0.3], [long, nose - 0.02], [long - 0.25, nose + 0.08], [scuttle, belt], [-long + 0.05, belt - (high ? 0 : 0.02)],
  ]; // prettier-ignore
  pieces.face(
    outline.map(([a, b]) => [a, b, half]),
    paint,
  );
  pieces.face(
    outline.toReversed().map(([a, b]) => [a, b, -half]),
    paint,
  );
  for (let k = 1; k < outline.length; k++) {
    const [[a, b], [c, d]] = [outline[k], outline[(k + 1) % outline.length]];
    pieces.face([[a, b, half], [a, b, -half], [c, d, -half], [c, d, half]], paint);
  } // prettier-ignore
  const [front, rear, inner] = [0.16, high ? -long + 0.55 : -1.0, half - 0.2];
  const glass = colours.glass;
  const pane = (corners: Spot[]) => pieces.face(corners, glass, stuffs.glass);
  const out = half - 0.04;
  pane([
    [scuttle, belt, -out],
    [front, roof, -inner],
    [front, roof, inner],
    [scuttle, belt, out],
  ]);
  pane([
    [back, belt, -out],
    [back, belt, out],
    [rear, roof, inner],
    [rear, roof, -inner],
  ]);
  pane([
    [back, belt, out],
    [scuttle, belt, out],
    [front, roof, inner],
    [rear, roof, inner],
  ]);
  pane([
    [back, belt, -out],
    [rear, roof, -inner],
    [front, roof, -inner],
    [scuttle, belt, -out],
  ]);
  pieces.face(
    [
      [rear, roof, inner],
      [front, roof, inner],
      [front, roof, -inner],
      [rear, roof, -inner],
    ],
    paint,
  );
  for (const a of [-1.38, 1.4])
    for (const c of [-1, 1]) {
      const wheel = Array.from({ length: 8 }, (_, k): Spot => {
        const turn = (c * (k + 0.5) * Math.PI) / 4;
        return [a + 0.34 * Math.cos(turn), 0.34 + 0.34 * Math.sin(turn), c * (half + 0.012)];
      });
      pieces.face(wheel, colours.tyre);
      pieces.face(wheel.map(([x, y]) => [a + (x - a) * 0.55, 0.34 + (y - 0.34) * 0.55, c * (half + 0.024)]), colours.steel);
    } // prettier-ignore
  for (const c of [-half + 0.3, half - 0.3]) {
    const [l, r] = [c - 0.2, c + 0.2];
    pieces.face([[long + 0.01, nose - 0.2, l], [long + 0.01, nose - 0.05, l], [long + 0.01, nose - 0.05, r], [long + 0.01, nose - 0.2, r]], colours.lens);
    pieces.face([[-long - 0.01, belt - 0.3, l], [-long - 0.01, belt - 0.3, r], [-long + 0.02, belt - 0.12, r], [-long + 0.02, belt - 0.12, l]], colours.red);
  } // prettier-ignore
}

/** A lamp whose arm reaches forward over the street, on a pole of steel or on one of wood that carries wires. */
function lamp(pieces: Pieces, wooden: boolean) {
  const w = wooden ? 0.14 : 0.08,
    tall = wooden ? 10.5 : 8.2;
  pieces.box(-w, w, -0.3, tall, -w, w, wooden ? colours.wood : colours.steel);
  if (wooden) pieces.box(-0.06, 0.06, 9.5, 9.62, -1.2, 1.2, colours.wood);
  pieces.box(w, 2.4, 7.72, 7.8, -0.035, 0.035, colours.steel);
  // Its lens hangs where `lampField.ts` has the light come from.
  pieces.box(2.05, 2.75, 7.7, 7.84, -0.14, 0.14, colours.steel);
  pieces.face([[2.1, 7.69, -0.12], [2.7, 7.69, -0.12], [2.7, 7.69, 0.12], [2.1, 7.69, 0.12]], colours.lit, stuffs.lamp);
} // prettier-ignore

/** The rail round a balcony: forward is away from the wall. */
function balcony(pieces: Pieces, up: number, deep: number, left: number, right: number, solid: boolean) {
  pieces.box(0, deep, up - 0.14, up, left, right, colours.slab);
  pieces.face([[0, up - 0.14, left], [deep, up - 0.14, left], [deep, up - 0.14, right], [0, up - 0.14, right]], colours.slab);
  const [colour, stuff] = solid ? [colours.slab, stuffs.plain] : [colours.iron, stuffs.rail];
  const top = up + 1.02,
    out = deep - 0.05;
  pieces.face([[out, up, left], [out, top, left], [out, top, right], [out, up, right]], colour, stuff);
  pieces.face([[0, up, left], [0, top, left], [out, top, left], [out, up, left]], colour, stuff);
  pieces.face([[0, up, right], [out, up, right], [out, top, right], [0, top, right]], colour, stuff);
  if (solid) return;
  // The bars are cut out of the surface, so what they hold up is its own piece.
  const under = top - 0.06;
  pieces.face([[out, under, left], [out, top, left], [out, top, right], [out, under, right]], colour);
  pieces.face([[0, under, left], [0, top, left], [out, top, left], [out, under, left]], colour);
  pieces.face([[0, under, right], [out, under, right], [out, top, right], [0, top, right]], colour);
} // prettier-ignore

/** Steps that go up `rise` metres while they go forward `run`, between the sides `left` and `right`. */
function stairs(pieces: Pieces, foot: number, rise: number, run: number, left: number, right: number) {
  const many = Math.max(3, Math.round(rise / 0.38));
  for (let k = 0; k < many; k++) {
    const [a, c] = [foot + (run * k) / many, foot + (run * (k + 1)) / many];
    const [b, d] = [(rise * k) / many, (rise * (k + 1)) / many];
    pieces.face([[a, d - 0.09, left], [a, d - 0.09, right], [a, d, right], [a, d, left]], colours.tread);
    pieces.face([[a, d, right], [c, d, right], [c, d, left], [a, d, left]], colours.tread);
    if (!k) pieces.face([[a, b, left], [a, b, right], [a, d, right], [a, d, left]], colours.tread);
  }
  for (const c of [left, right]) {
    pieces.face([[foot, 0, c], [foot + run, rise - 0.12, c], [foot + run, rise + 0.08, c], [foot, 0.25, c]], colours.iron);
    pieces.face([[foot, 0.25, c], [foot + run, rise + 0.05, c], [foot + run, rise + 0.98, c], [foot, 1.05, c]], colours.iron, stuffs.rail);
  }
} // prettier-ignore

/** Places along a line of points, each with its direction. */
function* stations(
  x: ArrayLike<number>,
  z: ArrayLike<number>,
  from: number,
  many: number,
  unit: number,
  first: number,
  gap: number,
  last: number,
) {
  let next = first,
    done = 0;
  for (let i = from + 1; i < from + many; i++) {
    const [ax, az] = [x[i - 1] * unit, z[i - 1] * unit];
    const [dx, dz] = [x[i] * unit - ax, z[i] * unit - az];
    const long = Math.hypot(dx, dz);
    while (next <= done + long && next <= last && long) {
      const t = (next - done) / long;
      yield {
        at: next,
        x: ax + dx * t,
        z: az + dz * t,
        ux: dx / long,
        uz: dz / long,
      };
      next += gap;
    }
    done += long;
  }
}

/** Models of cars by the numbers that `cars.ts` gives them, with their share of what is parked. */
const models = [0.22, 0.25, 0.25, 0.12, 0.05, 0.035, 0.025, 0.05];
/** The share of each paint, by the numbers of `cars.ts`. */
const painted = [0.27, 0.2, 0.13, 0.115, 0.09, 0.065, 0.06, 0.035, 0.012, 0.018, 0.005];
const pick = (shares: number[], luck: number) => {
  let left = luck;
  const found = shares.findIndex((share) => (left -= share) < 0);
  return found < 0 ? 0 : found;
};
/** The way that a heading turns someone: `cos` east and `-sin` south, as all cars and lamps count it. */
const headingOf = (ux: number, uz: number) => Math.atan2(-uz, ux);

/** A parked car as the fleet takes it, and a lamp as the light does. `wooden` ones carry wires. */
export type Parked = [x: number, z: number, heading: number, model: number, paint: number, moving: number];
export type Standing = { cars: Parked[]; lamps: [x: number, z: number, heading: number, tall: number][]; wooden: boolean[] };

/** What the streets of a tile are like: its roadway, and how to walk along each of its streets. */
function streetsOf(tile: Tile, { size, unit }: Plan) {
  const wide = size[0],
    road = new Area(tile.roadRings, tile.roadX, tile.roadZ, unit, wide);
  const here = (x: number, z: number) => x >= 0 && z >= 0 && x < wide && z < wide;
  let [rows, houses] = [0, 0];
  for (const kind of tile.kind) {
    if (kind === row || kind === walkup || kind === old) rows++;
    if (kind === house) houses++;
  }
  let from = 0;
  const all = Array.from(tile.axisPoints, (many, k) => {
    const start = from;
    from += many;
    let long = 0;
    for (let i = start + 1; i < from; i++)
      long += Math.hypot(tile.axisX[i] - tile.axisX[i - 1], tile.axisZ[i] - tile.axisZ[i - 1]) * unit;
    return {
      k,
      start,
      end: from - 1,
      long,
      rank: tile.axisClass[k] % guest,
      both: tile.axisWay[k] === 1,
      along: (first: number, gap: number, last = long) => stations(tile.axisX, tile.axisZ, start, many, unit, first, gap, last),
    };
  });
  /** Metres to the kerbs on the left and the right. */
  const banks = (p: { x: number; z: number; ux: number; uz: number }) =>
    [road.reach(p.x, p.z, p.uz, -p.ux, 14), road.reach(p.x, p.z, -p.uz, p.ux, 14)] as const;
  /** The sides on which cars may stand. */
  const parked = (width: number, both: boolean) => {
    const least = both ? 4.5 : 3.2;
    return width - 4.4 >= least ? [1, 1] : width - 2.2 >= least ? [0, 1] : [0, 0];
  };
  return {
    road,
    here,
    banks,
    parked,
    // Where every house has a drive of its own, few cars stand in the street.
    taken: 0.16 + 0.6 * (rows / Math.max(1, rows + houses)),
    suburb: houses > rows,
    // Neither paths nor motorways, on which nobody parks and nothing is marked.
    streets: all.filter(({ rank }) => rank === 0 || (rank > 3 && rank < 8)),
  };
}
type Streets = ReturnType<typeof streetsOf>;

/** Whether a car stands about level at a place: its ends and sides differ by less than a steep street makes them. */
function level(tile: Tile, plan: Plan, x: number, z: number, { ux, uz }: { ux: number; uz: number }) {
  const heights = [-2.3, 2.3].flatMap((a) => [-0.9, 0.9].map((b) => levelAt(tile, plan, x + ux * a - uz * b, z + uz * a + ux * b)));
  return Math.max(...heights) - Math.min(...heights) < 0.9;
}

/** The cars parked along the streets of a tile and the lamps that light them, in metres from its corner. */
export function standing(tile: Tile, plan: Plan, { road, here, banks, parked, taken, suburb, streets }: Streets = streetsOf(tile, plan)): Standing {
  const found: Standing = { cars: [], lamps: [], wooden: [] };
  for (const { start, long, rank, both, along } of streets) {
    for (const p of along(10, 6.1, long - 10)) {
      if (!here(p.x, p.z)) continue;
      const kerb = banks(p),
        width = kerb[0] + kerb[1];
      if (width > 22) continue;
      const free = parked(width, both);
      for (const s of [0, 1]) {
        const luck = chance(p.x, p.z, s);
        if (!free[s] || luck > taken) continue;
        const sign = s ? 1 : -1;
        const off = kerb[s] - 1.12;
        // The kerb has to run straight past the whole car: corners and bays end the row.
        const [cx, cz] = [p.x - sign * p.uz * off, p.z + sign * p.ux * off];
        const ends = [-2.7, 2.7].map((d) => road.reach(p.x + p.ux * d, p.z + p.uz * d, -sign * p.uz, sign * p.ux, 14));
        if (!here(cx, cz) || tile.lots?.on(cx, cz, 1) || [-2.3, 0, 2.3].some((d) => tile.lots?.entrance(cx + p.ux * d, cz + p.uz * d)) || ends.some((d) => Math.abs(d - kerb[s]) > 0.35) || !level(tile, plan, cx, cz, p)) continue;
        // On a street with traffic both ways the cars on the left look the other way.
        const turn = both && !s ? -1 : 1;
        found.cars.push([cx, cz, headingOf(p.ux * turn, p.uz * turn), pick(models, luck / taken), pick(painted, chance(cx, cz, 3)), 0]);
      }
    }
    let turn = Math.floor(chance(tile.axisX[start], tile.axisZ[start]) * 2);
    for (const p of along(14, suburb ? 38 : 30, long - 8)) {
      if (!here(p.x, p.z)) continue;
      // Poles of wood stand in one row, lamps of steel on both sides in turn.
      const wooden = suburb && rank < 6;
      const s = wooden ? Number(chance(tile.axisX[start], tile.axisZ[start]) > 0.5) : turn++ % 2;
      const kerb = banks(p)[s];
      if (kerb === Infinity) continue;
      const sign = s ? 1 : -1,
        off = kerb + 0.6;
      const [cx, cz] = [p.x - sign * p.uz * off, p.z + sign * p.ux * off];
      if (!here(cx, cz) || road.holds(cx, cz) || tile.lots?.on(cx, cz) || tile.lots?.entrance(cx, cz)) continue;
      found.lamps.push([cx, cz, headingOf(sign * p.uz, -sign * p.ux), 0]);
      found.wooden.push(wooden);
    }
  }
  return found;
}

/** Everything along the streets of a tile as one shape. The page may draw the cars by itself. */
export function dressing(tile: Tile, plan: Plan, { cars = true } = {}): Shape {
  const { size, unit, cell } = plan;
  const wide = size[0];
  const pieces = new Pieces();
  const ways = streetsOf(tile, plan),
    { road, here, banks, parked } = ways;
  const walk = new Area(tile.walkRings, tile.walkX, tile.walkZ, unit, wide);
  const level = (x: number, z: number) => levelAt(tile, plan, x, z);
  const quarter = (x: number, z: number) =>
    tile.quarter[
      Math.min(wide / cell - 1, Math.floor(z / cell)) * (wide / cell) +
        Math.min(wide / cell - 1, Math.floor(x / cell))
    ];
  kerbs(pieces, road, walk, level, quarter, here, tile.lots?.entrance);

  const stood = standing(tile, plan, ways);
  if (cars)
    for (const [x, z, heading] of stood.cars) {
      const [ux, uz] = [Math.cos(heading), -Math.sin(heading)];
      pieces.of(quarter(x, z), 0);
      pieces.stand(x, (level(x - 1.4 * ux, z - 1.4 * uz) + level(x + 1.4 * ux, z + 1.4 * uz)) / 2, z, ux, uz);
      car(pieces, chance(x, z, 4));
    }
  stood.lamps.forEach(([x, z, heading], n) => {
    pieces.of(quarter(x, z), 0);
    pieces.stand(x, level(x, z), z, Math.cos(heading), -Math.sin(heading));
    lamp(pieces, stood.wooden[n]);
  });

  // How many streets meet at a place, and the largest of them.
  const meets = new Map<number, [number, number]>();
  const placeOf = (i: number) => tile.axisX[i] * 100000 + tile.axisZ[i];
  let from = 0;
  tile.axisPoints.forEach((many, k) => {
    for (const end of [from, from + many - 1]) {
      const [n, top] = meets.get(placeOf(end)) ?? [0, 0];
      meets.set(placeOf(end), [
        n + 1,
        Math.max(top, tile.axisClass[k] % guest),
      ]);
    }
    from += many;
  });

  for (const { k, start, end: last, long, rank, both, along } of ways.streets) {
    /** A painted strip from one end to the other, `right` of the middle. */
    const strip = (p: { x: number; z: number; ux: number; uz: number }, a0: number, a1: number, right: number, thick: number, colour: Tone) => {
      if (!here(p.x, p.z)) return;
      const y = (a: number, c: number) => level(p.x + a * p.ux - c * p.uz, p.z + a * p.uz + c * p.ux) + 0.035;
      const [l, r] = [right - thick / 2, right + thick / 2];
      pieces.of(quarter(p.x, p.z), 0);
      pieces.stand(p.x, 0, p.z, p.ux, p.uz);
      pieces.face([[a0, y(a0, r), r], [a1, y(a1, r), r], [a1, y(a1, l), l], [a0, y(a0, l), l]], colour, stuffs.line);
    }; // prettier-ignore
    if (rank >= 5)
      for (const p of along(13, 9, long - 13)) {
        const kerb = banks(p),
          width = kerb[0] + kerb[1];
        if (width > 24 || width < 6.4) continue;
        // Where the street widens or splits, nobody knows how its lanes run.
        const later = banks({ ...p, x: p.x + 4 * p.ux, z: p.z + 4 * p.uz });
        if (Math.abs(later[0] - kerb[0]) + Math.abs(later[1] - kerb[1]) > 0.8)
          continue;
        const free = parked(width, both);
        const [left, right] = [
          -kerb[0] + 2.2 * free[0],
          kerb[1] - 2.2 * free[1],
        ];
        const lanes = Math.max(both ? 2 : 1, Math.floor((right - left) / 3));
        for (let n = 1; n < lanes; n++) {
          const at = left + ((right - left) * n) / lanes;
          const middle = both && n === Math.floor(lanes / 2);
          if (middle && lanes > 2)
            for (const a of [0, 4.5])
              for (const c of [-0.13, 0.13])
                strip(p, a, a + 4.5, at + c, 0.11, colours.yellow);
          else
            strip(p, 0, 3, at, 0.12, middle ? colours.yellow : colours.white);
        }
      }

    // Crossings, where a street that carries traffic meets others.
    for (const end of [0, 1]) {
      const [n, top] = meets.get(placeOf(end ? last : start))!;
      if (n < 3 || top < 5 || long < 34) continue;
      const width = tile.axisWidth[k] / 5;
      if (width < 5) continue;
      // The mouth of the street lies where both kerbs have come as close as they stay.
      for (const p of along(end ? long - 16 : 4, 1, end ? long - 4 : 16)) {
        const kerb = banks(p);
        const before = end
          ? { ...p, x: p.x + p.ux, z: p.z + p.uz }
          : { ...p, x: p.x - p.ux, z: p.z - p.uz };
        const open = (q: readonly [number, number]) =>
          q[0] + q[1] > width + 1.2;
        if (open(kerb) || !open(banks(before))) continue;
        for (let c = -kerb[0] + 0.5; c < kerb[1] - 0.3; c += 0.95)
          strip(
            p,
            end ? -2.4 : 0,
            end ? 0 : 2.4,
            c,
            0.42,
            top > 5 ? colours.white : colours.yellow,
          );
        break;
      }
    }
  }

  fronts(pieces, tile, plan, road, walk, level, here);
  return pieces.shape();
}

/** A step of concrete along both sides of the roadway. */
function kerbs(
  pieces: Pieces,
  road: Area,
  walk: Area,
  level: (x: number, z: number) => number,
  quarter: (x: number, z: number) => number,
  here: (x: number, z: number) => boolean,
  /** Where cars cross the sidewalk, and the kerb is down. */
  lowered?: (x: number, z: number) => boolean,
) {
  for (const [px, pz, qx, qz, cut] of road.edges) {
    const long = Math.hypot(qx - px, qz - pz);
    if (cut || long < 0.05) continue;
    let [ax, az, bx, bz] = [px, pz, qx, qz];
    let [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    // With the roadway on its left the kerb looks at it.
    const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
    if (road.holds(mx - uz * 0.1, mz + ux * 0.1))
      [ax, az, bx, bz, ux, uz] = [bx, bz, ax, az, -ux, -uz];
    const down = (s: number) => lowered?.(ax + ux * s, az + uz * s);
    const crossed = lowered && Array.from({ length: Math.ceil(long) + 1 }, (_, s) => Math.min(s, long)).some(down);
    const many = Math.ceil(long / (crossed ? 0.5 : 8));
    for (let k = 0; k < many; k++) {
      if (crossed && down((long * (k + 0.5)) / many)) continue;
      // A little longer than the edge, so that no gap opens where it turns.
      const [s, t] = [(long * k) / many - 0.06, (long * (k + 1)) / many + 0.06];
      const [x, z] = [ax + (ux * (s + t)) / 2, az + (uz * (s + t)) / 2];
      if (!here(x, z)) continue;
      const [y0, y1] = [level(ax + ux * s, az + uz * s), level(ax + ux * t, az + uz * t)];
      pieces.of(quarter(x, z), 0);
      pieces.stand(ax + uz * 0.08, 0, az - ux * 0.08, ux, uz);
      const up = 0.13;
      pieces.face([[s, y0 - 0.1, 0], [s, y0 + up, 0], [t, y1 + up, 0], [t, y1 - 0.1, 0]], colours.concrete, stuffs.kerb);
      pieces.face([[s, y0 + up, 0.17], [t, y1 + up, 0.17], [t, y1 + up, 0], [s, y0 + up, 0]], colours.concrete, stuffs.kerb);
      // The sidewalk behind it falls to the ground that is painted there.
      if (walk.holds(x - uz * 0.8, z + ux * 0.8))
        pieces.face([[s, y0 + 0.02, 1.3], [t, y1 + 0.02, 1.3], [t, y1 + up, 0.17], [s, y0 + up, 0.17]], colours.concrete, stuffs.kerb);
    } // prettier-ignore
  }
}

/** Stairs to the second storey and balconies, as rows and small apartment houses have them. */
function fronts(
  pieces: Pieces,
  tile: Tile,
  { unit }: Plan,
  road: Area,
  walk: Area,
  level: (x: number, z: number) => number,
  here: (x: number, z: number) => boolean,
) {
  let ring = 0,
    corner = 0;
  tile.floor.forEach((_, i) => {
    const first = corner,
      many = tile.corners[ring];
    for (let r = 0; r < tile.rings[i]; r++) corner += tile.corners[ring++];
    const kind = tile.kind[i],
      storeys = tile.storeys[i];
    if (
      (kind !== row && kind !== walkup) ||
      storeys < 2 ||
      storeys > 6 ||
      tile.low[i] > 0
    )
      return;
    const floor = tile.floor[i] / 10,
      storey = (tile.tall[i] / 10 - 0.7) / storeys;
    for (let c = first; c < first + many; c++) {
      if (tile.faces[c] !== side.street) continue;
      const d = c + 1 < first + many ? c + 1 : first;
      const [ax, az, bx, bz] = [
        tile.x[c] * unit,
        tile.z[c] * unit,
        tile.x[d] * unit,
        tile.z[d] * unit,
      ];
      const long = Math.hypot(bx - ax, bz - az);
      if (long < 5) continue;
      const luck = chance(ax, az, 5);
      // Out of the wall, and along it to the right of who comes out.
      const [ox, oz] = [-(bz - az) / long, (bx - ax) / long];
      const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
      /** Whether neither a sidewalk nor a roadway lies so far before the wall, and so far to the right of its middle.
       * Nobody knows beyond the edge of the tile. */
      const free = (out: number, right = 0) => {
        const [x, z] = [mx + ox * out - oz * right, mz + oz * out + ox * right];
        return here(x, z) && !road.holds(x, z) && !walk.holds(x, z);
      };
      pieces.of(tile.home[i], tile.touch[i]);
      if (!free(1)) continue;
      const ground = level(mx + ox, mz + oz);
      if (kind === row) {
        if (luck < 0.15) continue;
        pieces.stand(mx, ground, mz, ox, oz);
        const up = floor + storey + 0.1 - ground;
        const end = long / 2 - 0.5;
        const s = luck > 0.55 ? 1 : -1;
        const deep = free(4.4) ? 1.4 : 1.15;
        const [l, r] = s > 0 ? [end - 2.9, end] : [-end, -end + 2.9];
        // Nothing hangs over a sidewalk.
        if (!free(deep, l) || !free(deep, r)) continue;
        balcony(pieces, up, deep, l, r, false);
        for (let n = 2; n < storeys; n++)
          balcony(pieces, up + storey * (n - 1), deep, l, r, false);
        if (tile.flags[i] & trade || up < 1.6 || up > 4.6) continue;
        const run = Math.min(3, up * 0.95);
        if (free(4.4)) {
          // Down to the street in one flight, beside the way to the ground floor.
          const [x, z] = [mx + ox * (deep + run), mz + oz * (deep + run)];
          pieces.stand(x, ground, z, -ox, -oz);
          stairs(
            pieces,
            0,
            up,
            run,
            s > 0 ? -end : end - 0.95,
            s > 0 ? -end + 0.95 : end,
          );
        } else if (end * 2 > run + 2.9) {
          // Along the wall, where the sidewalk is close.
          const [x, z] = [
            mx - oz * s * (end - 2.9 - run),
            mz + ox * s * (end - 2.9 - run),
          ];
          pieces.stand(x, ground, z, -oz * s, ox * s);
          stairs(pieces, 0, up, run, s > 0 ? -1.05 : 0.1, s > 0 ? -0.1 : 1.05);
        }
      } else if (luck > 0.25) {
        pieces.stand(mx, ground, mz, ox, oz);
        const across = Math.min(6, Math.floor(long / 6.5));
        for (let b = 0; b < across; b++) {
          const at = ((b + 0.5) / across - 0.5) * long;
          // Houses that stand at the sidewalk have none, as in the old town.
          if ([at - 1.5, at + 1.5].some((side) => !free(1.35, side) || !free(2.35, side))) continue;
          for (let n = 1; n < storeys; n++)
            balcony(
              pieces,
              floor + storey * n + 0.1 - ground,
              1.35,
              at - 1.5,
              at + 1.5,
              luck > 0.8,
            );
        }
      }
    }
  });
}
