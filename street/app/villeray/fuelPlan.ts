import type { Post, Wall } from "./driving/obstacles.ts";
import type { Frail, Stuff } from "./driving/strength.ts";
import { inside, ringBounds, type District, type Point } from "./geo.ts";
import type { Spill } from "./lampField.ts";
import type { Store } from "./shops.ts";

/** A place and the way it faces: forward is (cos, -sin). */
type Spot = readonly [x: number, z: number, heading: number];
/** What a surveyed roof keeps once the station is taken out of it. */
type Remains = { id: number; rings: Point[][]; front: number[]; homes: { h: number; rings: Point[][] }[] };
/** A fuel station, as neighbourhood/fuel.py puts it together. All rings are open. */
export type FuelStation = {
  brand: string;
  address: string;
  /** Cents a litre for regular, super and diesel. */
  prices: [number, number | null, number | null];
  x: number;
  z: number;
  /** The roof over the pumps, or the slab they stand on where they are `open`. */
  canopy: Point[];
  /** No canopy: lamps on posts light the pumps. */
  open?: boolean;
  /** Metres from the ground to the top of the canopy, and of the shop. */
  top: number;
  eaves: number;
  /** Cars stop on both sides of an island, along its heading. */
  islands: Spot[];
  shop: Point[];
  /** The edge of the shop with its door. */
  front: number;
  /** The shop is a booth under the canopy. */
  booth: boolean;
  /** The edge of the shop with the door of a car wash. */
  bay: number | null;
  /** A car wash that stands by itself. */
  wash: Point[] | null;
  ground: Point[];
  /** The price sign, which shows its faces ahead and behind. */
  sign: Spot | null;
  /** Entrances: the way out, their width, and the metres of sidewalk that cars cross. */
  mouths: [x: number, z: number, heading: number, wide: number, over: number][];
  roofs: Remains[];
};
export type FuelList = {
  /** The day of the prices. */
  day: string;
  stations: FuelStation[];
};
/** The stations of every area that is up. */
export let fuelStations: readonly FuelStation[] = [];
/** The stations that a part of the city in detail has drawn by now. It is another set whenever one comes or goes. */
export let drawnStations: ReadonlySet<FuelStation> = new Set();
export function noteDrawn(list: readonly FuelStation[], there: boolean) {
  const now = new Set(drawnStations);
  for (const s of list) now[there ? "add" : "delete"](s);
  drawnStations = now;
}
/** Whether no part of the city in detail draws a station yet, which is also so while one of them is still on its way. */
export function undrawn(station: FuelStation, theirs: readonly FuelStation[], free: (x: number, z: number) => boolean) {
  const same = theirs.find((o) => o.address === station.address && Math.hypot(o.x - station.x, o.z - station.z) < 60);
  return same ? !drawnStations.has(same) : free(station.x, station.z);
}
const bounds = new Map<FuelStation, ReturnType<typeof ringBounds>>();
const made = new Map<FuelStation, { things: FuelThing[]; columns: Point[] }>();
const open = new Map<string, readonly FuelStation[]>();
/** Notes the stations of an area beside those of the others. Without a list it has none any more. */
export function openFuel(area: string, list?: Pick<FuelList, "stations">) {
  for (const s of open.get(area) ?? []) {
    bounds.delete(s);
    made.delete(s);
  }
  open.set(area, list?.stations ?? []);
  fuelStations = [...open.values()].flat();
  for (const s of open.get(area)!) bounds.set(s, ringBounds([s.ground]));
}

/** Half the length and half the width of a pump island. */
export const halfIsland = 2.2,
  halfAcross = 0.55;
/** From the middle of an island to the middle of a car that is being filled. */
const beside = 2.05;

const luck = (a: number, b: number) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;
/** The place so far ahead of a spot and to its right. */
export const placeAt = ([x, z, heading]: Spot, ahead: number, right: number): Point => [
  x + Math.cos(heading) * ahead + Math.sin(heading) * right,
  z - Math.sin(heading) * ahead + Math.cos(heading) * right,
];
export const middleOf = (ring: Point[]): Point => [
  ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
  ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
];
/** The surface of a ring in square metres. */
const surface = (ring: Point[]) =>
  Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2;
/** How far a place is from the edge of a ring. */
export function fromEdge([x, z]: Point, ring: Point[]) {
  let least = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length],
      long = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long));
    least = Math.min(least, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
  });
  return least;
}

/** An edge of a ring as a wall: its ends as seen from outside, left to right, and the way it faces. */
export function wallOf(ring: Point[], edge: number) {
  let a = ring[edge],
    b = ring[(edge + 1) % ring.length];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const right = (): Point => [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  // Whoever looks at the wall has its right hand to the right, so the wall faces them.
  let [u, v] = right();
  const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (inside([mid[0] - v * 0.05, mid[1] + u * 0.05], [ring])) {
    [a, b] = [b, a];
    [u, v] = right();
  }
  // Ahead of the wall is (-v, u); a heading runs from east to north.
  return { a, b, long, heading: Math.atan2(-u, -v) };
}
export type ShopWall = ReturnType<typeof wallOf>;
/** A place so far along a wall and before it. */
export const before = ({ a, b, long }: ShopWall, along: number, out: number): Point => {
  const u = (b[0] - a[0]) / long,
    v = (b[1] - a[1]) / long;
  return [a[0] + u * along - v * out, a[1] + v * along + u * out];
};
/** Metres along the front of the shop where the middle of its door is. */
export const doorOf = (long: number) => (long < 5 ? long / 2 : Math.min(long - 1.6, long * 0.62));

export type FuelThing = {
  kind: "pump" | "bin" | "bollard" | "ice" | "cage" | "air" | "sign";
  x: number;
  z: number;
  heading: number;
};
function laid(s: FuelStation) {
  let found = made.get(s);
  if (found) return found;
  const things: FuelThing[] = [],
    columns: Point[] = [];
  const put = (kind: FuelThing["kind"], [x, z]: Point, heading: number) => things.push({ kind, x, z, heading });
  const roofed = (p: Point) => inside(p, [s.canopy]) && fromEdge(p, s.canopy) > 0.35;
  const entrance = (p: Point, room = 0) =>
    s.mouths.some((m) => {
      const [u, v] = [p[0] - m[0], p[1] - m[1]];
      return (
        Math.abs(u * Math.cos(m[2]) - v * Math.sin(m[2])) < 2.2 + room &&
        Math.abs(u * Math.sin(m[2]) + v * Math.cos(m[2])) < m[3] / 2 + 0.3 + room
      );
    });
  const clear = (p: Point, room: number) =>
    !inside(p, [s.shop]) && !(s.wash && inside(p, [s.wash])) && !entrance(p) && things.every((t) => Math.hypot(t.x - p[0], t.z - p[1]) > room);
  for (const [n, island] of s.islands.entries()) {
    const heading = island[2];
    put("pump", [island[0], island[1]], heading);
    // The ends of an island where a column holds up the canopy, or a lamp.
    const free = [1.45, -1.45].filter((u) => roofed(placeAt(island, u, 0)));
    const held = s.islands.length === 1 && !s.open ? free : free.slice(0, 1);
    for (const u of held) columns.push(placeAt(island, u, 0));
    for (const u of [1.45, -1.45]) if (!held.includes(u) && (n % 2 === 0 || s.islands.length < 3)) put("bin", placeAt(island, u * 0.8, 0), heading);
    for (const end of [1, -1]) {
      const at = placeAt(island, end * (halfIsland - 0.12), 0);
      if (clear(at, 0.56)) put("bollard", at, heading);
    }
  }
  if (columns.length < 2 && !s.open) {
    // A small canopy stands on its corners.
    const mid = middleOf(s.canopy);
    for (const [x, z] of s.canopy.slice(0, 4)) {
      const long = Math.hypot(mid[0] - x, mid[1] - z),
        at: Point = [x + ((mid[0] - x) / long) * 0.9, z + ((mid[1] - z) / long) * 0.9];
      if (roofed(at) && !inside(at, [s.shop])) columns.push(at);
    }
  }
  const front = wallOf(s.shop, s.front),
    door = doorOf(front.long);
  const against = (kind: "ice" | "cage", along: number) => {
    const at = before(front, along, 0.55);
    if (along > 0.9 && along < front.long - 0.7 && Math.abs(along - door) > 1.9 && clear(at, 1.2) && columns.every((c) => Math.hypot(c[0] - at[0], c[1] - at[1]) > 0.6)) put(kind, at, front.heading);
  };
  against("ice", door - 2.6);
  against("cage", front.long - 1.1);
  if (!things.some((t) => t.kind === "cage")) against("cage", 1.1);
  if (s.sign) put("sign", [s.sign[0], s.sign[1]], s.sign[2]);
  // The air pump waits at the edge of the lot, away from the pumps.
  const mid = middleOf(s.ground);
  const corners = s.ground
    .map(([x, z]): Point => {
      const long = Math.hypot(mid[0] - x, mid[1] - z) || 1;
      return [x + ((mid[0] - x) / long) * 1.8, z + ((mid[1] - z) / long) * 1.8];
    })
    .filter((p) => inside(p, [s.ground]) && fromEdge(p, s.ground) > 0.7 && fromEdge(p, s.canopy) > 2.5 && !inside(p, [s.canopy]) && fromEdge(p, s.shop) > 0.6 && clear(p, 3));
  const at = corners.sort((p, q) => fromEdge(q, s.canopy) - fromEdge(p, s.canopy))[0];
  if (at) put("air", at, Math.atan2(at[1] - s.z, s.x - at[0]));
  made.set(s, (found = { things, columns }));
  return found;
}
/** The way that cars stand at the pumps, or along the canopy where no pump found room. */
export function headingOf({ islands, canopy }: Pick<FuelStation, "islands" | "canopy">) {
  if (islands.length) return islands[0][2];
  const sides = canopy.map((a, i): Point => {
    const b = canopy[(i + 1) % canopy.length];
    return [b[0] - a[0], b[1] - a[1]];
  });
  const [x, z] = sides.sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0];
  return Math.atan2(-z, x);
}
/** What stands on a forecourt and gives way to a car. */
export const thingsOf = (s: FuelStation): readonly FuelThing[] => laid(s).things;
/** The feet of the canopy, or of the lamps over open pumps. */
export const columnsOf = (s: FuelStation): readonly Point[] => laid(s).columns;

/** The station on whose lot a place lies, or that lies within so many metres of it. */
export function forecourtAt(x: number, z: number, room = 0) {
  return fuelStations.find((s) => {
    const [x0, z0, x1, z1] = bounds.get(s)!;
    if (x < x0 - room || x > x1 + room || z < z0 - room || z > z1 + room) return false;
    return inside([x, z], [s.ground]) || (room > 0 && fromEdge([x, z], s.ground) < room);
  });
}
export const onForecourt = (x: number, z: number, room = 0) => forecourtAt(x, z, room) !== undefined;

/** Whether cars cross a place on their way in or out, over the sidewalk and the edge of the street. */
export const crossed = ({ x: sx, z: sz, mouths }: Pick<FuelStation, "x" | "z" | "mouths">, x: number, z: number) =>
  Math.abs(x - sx) < 90 &&
  Math.abs(z - sz) < 90 &&
  mouths.some(([u, v, heading, wide, over]) => {
    const ahead = (x - u) * Math.cos(heading) - (z - v) * Math.sin(heading),
      aside = (x - u) * Math.sin(heading) + (z - v) * Math.cos(heading);
    return ahead > -3 && ahead < over + 3.5 && Math.abs(aside) < wide / 2 + 0.3;
  });
export const onEntrance = (x: number, z: number) => fuelStations.some((s) => crossed(s, x, z));

/** Whether a building of the plain city stands for a part of a station, which has its own drawing. */
export function standsAsStation(ring: Point[]) {
  const mid = middleOf(ring),
    [x0, z0, x1, z1] = ringBounds([ring]);
  return fuelStations.some((s) => {
    if (Math.abs(mid[0] - s.x) > 70 || Math.abs(mid[1] - s.z) > 70) return false;
    return [s.canopy, s.shop, s.wash].some((own) => {
      if (!own) return false;
      const [x, z] = middleOf(own);
      if (inside(mid, [own])) return surface(ring) < surface(own) * 2.5;
      return x > x0 && x < x1 && z > z0 && z < z1 && inside([x, z], [ring]) && surface(ring) < surface(own) * 2.5;
    });
  });
}

/**
 * Takes the stations out of the surveyed roofs, which have a canopy as a house like any other, and
 * gives their lots the ground of a street. Returns the stores that still have a wall.
 */
export function clearStations(data: Pick<District, "buildings" | "road">, stores: Store[], own: readonly FuelStation[] = fuelStations) {
  const remains = new Map(own.flatMap((s) => s.roofs.map((r) => [r.id, { r, s }] as const)));
  /** Whether a wall is one of those that stay. */
  const stays = (rings: Point[][], a: Point, b: Point) => {
    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return rings.some((ring) => fromEdge(mid, ring) < 1);
  };
  data.buildings = data.buildings.filter((b) => {
    const found = remains.get(b.id);
    if (!found) return true;
    const { r, s } = found;
    if (!r.rings.length) return false;
    b.rings = r.rings;
    b.front = r.front;
    if (b.homes) b.homes = r.homes.length ? r.homes : undefined;
    b.replaced = (p) => [s.canopy, s.shop, s.wash].some((ring) => ring && (inside(p, [ring]) || fromEdge(p, ring) < 0.4));
    b.faces = b.faces.filter((f) => stays(r.rings, f.a, f.b));
    return true;
  });
  data.road.push(...own.map((s) => [s.ground]));
  return stores.filter((s) => {
    const found = remains.get(s.roof);
    return !found || stays(found.r.rings, s.faceA, s.faceB);
  });
}

/** Leaves the stations out of the roof parts that a neighbour's drawing carries. */
export function clearRoofParts(drawings: { roof: number; remaining?: Point[][][]; levels?: number[] }[]) {
  const cut = new Set(fuelStations.flatMap((s) => s.roofs.map((r) => r.id)));
  for (const d of drawings) {
    if (!cut.has(d.roof) || !d.remaining) continue;
    const kept = d.remaining.map((rings) => !standsAsStation(rings[0]));
    d.remaining = d.remaining.filter((_, i) => kept[i]);
    d.levels &&= d.levels.filter((_, i) => kept[i]);
  }
}

/** Cars that are being filled: place, heading, kind, paint, and that they stand. */
export function carsAtPumps(among: readonly FuelStation[] = fuelStations) {
  const cars: [number, number, number, number, number, number][] = [];
  for (const s of among)
    for (const island of s.islands)
      for (const side of [-1, 1]) {
        const [x, z] = placeAt(island, 0.3, side * beside);
        const odds = luck(x, z);
        if (odds > 0.42 || !onForecourt(x, z) || inside([x, z], [s.shop]) || fromEdge([x, z], s.shop) < 2.6) continue;
        // Two that wait one behind the other need room between them.
        const close = cars.some(([u, v]) => {
          const ahead = (u - x) * Math.cos(island[2]) - (v - z) * Math.sin(island[2]);
          return Math.abs(ahead) < 5.2 && Math.hypot(u - x, v - z) < Math.hypot(ahead, 1.9);
        });
        if (close) continue;
        const kind = [0, 1, 2, 3, 1, 2, 5, 0][Math.floor(luck(z, x) * 8)];
        cars.push([x, z, side > 0 ? island[2] : island[2] + Math.PI, kind, Math.floor(luck(x + 3, z) * 11), 0]);
      }
  return cars;
}

const gives: Record<FuelThing["kind"], { stuff: Stuff; tall: number; radius: number; apart?: number }> = {
  pump: { stuff: "pump", tall: 2, radius: 0.34, apart: 0.32 },
  bin: { stuff: "bin", tall: 1.1, radius: 0.24 },
  bollard: { stuff: "bollard", tall: 0.95, radius: 0.1, apart: -0.32 },
  ice: { stuff: "kiosk", tall: 1.9, radius: 0.4, apart: -0.5 },
  cage: { stuff: "rack", tall: 1.7, radius: 0.35, apart: -0.45 },
  air: { stuff: "mailbox", tall: 1.5, radius: 0.28 },
  sign: { stuff: "mast", tall: 6.5, radius: 0.16, apart: -0.95 },
};
/** What stops a car at the stations. `fell` hears of what gives way. */
export function fuelSolids(fell: (s: FuelStation, thing: FuelThing) => Frail["fell"] | undefined, among: readonly FuelStation[] = fuelStations) {
  const posts: Post[] = [],
    walls: Wall[] = [];
  for (const s of among) {
    for (const thing of thingsOf(s)) {
      const { stuff, tall, radius, apart } = gives[thing.kind],
        own = fell(s, thing);
      const frail: Frail | undefined = own && { stuff, tall, whole: true, fell: own };
      const spot: Spot = [thing.x, thing.z, thing.heading];
      // Two feet, one behind the other or side by side.
      const feet = apart === undefined ? [placeAt(spot, 0, 0)] : [-1, 1].map((k) => (apart > 0 ? placeAt(spot, k * apart, 0) : placeAt(spot, 0, k * apart)));
      for (const [x, z] of feet) posts.push([x, z, radius, undefined, undefined, frail]);
    }
    for (const [x, z] of columnsOf(s)) posts.push([x, z, 0.2]);
    for (const ring of [s.shop, s.wash])
      ring?.forEach((a, i) => walls.push([...a, ...ring[(i + 1) % ring.length]]));
  }
  return { posts, walls };
}

/** The light that a station throws on its ground at night. */
export function lightsOf(s: FuelStation): Spill[] {
  const front = wallOf(s.shop, s.front);
  const [x, z] = before(front, front.long / 2, 0.2);
  return [
    ...s.islands.flatMap((island) =>
      [1, -1].map((side): Spill => [island[0], island[1], island[2] + (side * Math.PI) / 2, 2.4]),
    ),
    [x, z, front.heading, 1.1],
  ];
}
