import type { Post } from "./driving/obstacles.ts";
import type { Frail } from "./driving/strength.ts";
import type { Point } from "./geo.ts";

/** A BIXI station: the middle of its row of docks, and the way its bicycles back out. */
export type Station = {
  id: string;
  name: string;
  docks: number;
  x: number;
  z: number;
  heading: number;
  /** The end of the row with the poster: 1 to the right of the heading, -1 to its left. */
  panel: number;
  /** On a sidewalk or a square, not on the road. */
  raised: boolean;
  summer: boolean;
  winter: boolean;
};
/** The stations of every area that is up. */
export let stations: readonly Station[] = [];
const docked = new Map<string, readonly Station[]>();
/** Notes the stations of an area beside those of the others. Without a list it has none any more. */
export function dock(area: string, rows: readonly Station[] = []) {
  docked.set(area, rows);
  stations = [...docked.values()].flat();
}

/** Metres along the row for a dock, the pay station and the poster, as neighbourhood/bixi.py has them. */
export const pitch = 0.76,
  posterRoom = 0.9;
/** How far a station reaches behind its docks, and before them with bicycles. */
export const back = 0.35,
  front = 1.55;
export const halfOf = (s: Station) => ((s.docks + 1) * pitch + posterRoom) / 2;

const luck = (a: number, b: number) =>
  Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;

/** How far a place is before the docks of a station, and to the right along its row. */
export function within(s: Station, x: number, z: number): Point {
  const c = Math.cos(s.heading),
    d = Math.sin(s.heading),
    u = x - s.x,
    v = z - s.z;
  return [u * c - v * d, u * d + v * c];
}
const at = (s: Station, ahead: number, along: number): Point => [
  s.x + Math.cos(s.heading) * ahead + Math.sin(s.heading) * along,
  s.z - Math.sin(s.heading) * ahead + Math.cos(s.heading) * along,
];

export type Dock = [x: number, z: number, bike: "" | "grey" | "electric"];
/** Where everything of a station stands: the poster at the corner, two docks, the pay station, the rest. */
export function layout(s: Station) {
  const half = halfOf(s);
  const step = (metres: number) => at(s, 0, s.panel * (half - metres));
  const share = 0.3 + 0.55 * luck(s.x, s.z);
  const docks = Array.from({ length: s.docks }, (_, i): Dock => {
    const [x, z] = step(posterRoom + (i + (i < 2 ? 0.5 : 1.5)) * pitch);
    // One dock always waits for a bicycle, and one bicycle for a rider.
    const full = i === 3 || (i !== 4 && luck(x, z) < share);
    return [x, z, !full ? "" : luck(z, x) < 0.27 ? "electric" : "grey"];
  });
  return { panel: step(posterRoom / 2), kiosk: step(posterRoom + 2.5 * pitch), docks };
}

/** The corners of the ground that a station and its bicycles cover. */
export const footprint = (s: Station, room = 0): Point[] => {
  const half = halfOf(s) + room;
  return [
    at(s, -back - room, -half),
    at(s, front + room, -half),
    at(s, front + room, half),
    at(s, -back - room, half),
  ];
};

/** One of the things of a station, by its number, which a car can knock off its feet. */
export type StationPart = { kind: "kiosk" | "panel" | "dock" | "bicycle"; station: number; dock?: number };

type Among = (s: Station) => boolean;
/** Whether a place lies within so many metres of a station of any season. */
export function onGround(x: number, z: number, room: number, among: Among = () => true, of = stations) {
  return of.some((s) => {
    if (Math.abs(x - s.x) > 24 || Math.abs(z - s.z) > 24 || !among(s)) return false;
    const [ahead, along] = within(s, x, z);
    return ahead > -back - room && ahead < front + room && Math.abs(along) < halfOf(s) + room;
  });
}
/** Whether a car that is parked there would stand in a station. */
export function crowds(x: number, z: number, heading: number) {
  const c = Math.cos(heading),
    s = -Math.sin(heading);
  const near = stations.filter((one) => Math.abs(x - one.x) < 27 && Math.abs(z - one.z) < 27);
  return near.length > 0 && [-2.6, -1.3, 0, 1.3, 2.6].some((u) => onGround(x + c * u, z + s * u, 1, undefined, near));
}

/** Points along every row, for whoever keeps the view of a station open. */
export const stationPoints = (among: readonly Station[] = stations) =>
  among.flatMap((s) => layout(s).docks.filter((_, i) => !(i % 3) || i === s.docks - 1).map(([x, z]) => [x, z]));

/** What stops a car, while the station is there. */
export function* stationPosts(
  winter: () => boolean,
  frail: (part: StationPart) => Frail | undefined = () => undefined,
  among: readonly Station[] = stations,
): Generator<Post> {
  for (const [n, s] of among.entries()) {
    const here = s.summer && s.winter ? undefined : () => winter() === s.winter;
    const { panel, kiosk, docks } = layout(s);
    const post = ([x, z]: readonly [number, number, ...unknown[]], ahead: number, radius: number, gives?: Frail): Post => [
      x + Math.cos(s.heading) * ahead,
      z - Math.sin(s.heading) * ahead,
      radius,
      undefined,
      here,
      gives,
    ];
    yield post(kiosk, 0, 0.3, frail({ kind: "kiosk", station: n }));
    const poster = frail({ kind: "panel", station: n });
    yield post(panel, 0, 0.3, poster);
    yield post(panel, 0.5, 0.3, poster);
    for (const [i, dock] of docks.entries()) {
      yield post(dock, 0, 0.3, frail({ kind: "dock", station: n, dock: i }));
      if (dock[2]) yield post(dock, 0.9, 0.38, frail({ kind: "bicycle", station: n, dock: i }));
    }
  }
}
