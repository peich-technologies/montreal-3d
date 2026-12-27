/** The boroughs and towns of the island, and its streets with their house numbers. `places.py` writes both files. */
import { cornersOf } from "../corners.ts";
import { normalize, search, type Place, type Point } from "../geo.ts";
import type { NamedStreet } from "../streetNames.ts";

/** What `places.json` says: the name of every square, as runs of squares row by row. */
export type Boroughs = { names: string[]; corner: Point; step: number; wide: number; runs: number[] };
/** Tells the borough or town of a place, or nothing for one on the water. */
export function boroughs({ names, corner, step, wide, runs }: Boroughs) {
  const cells = new Uint8Array(runs.reduce((sum, v, k) => sum + (k % 2 ? 0 : v), 0));
  for (let k = 0, at = 0; k < runs.length; k += 2) cells.fill(runs[k + 1], at, (at += runs[k]));
  const at = (x: number, z: number): string | undefined => {
    const i = Math.floor((x - corner[0]) / step),
      j = Math.floor((z - corner[1]) / step);
    return i >= 0 && i < wide ? names[cells[j * wide + i] - 1] : undefined;
  };
  return Object.assign(at, { all: names });
}

/** A row of `streets.bin`: name, number of its borough, class, lines and house numbers, in steps from one to the next. */
export type StreetRow = [name: string, place: number, kind: number, lines: number[][], numbers: number[]];
type Street = NamedStreet & { place: number; numbers: number[] };
/** A place that was asked for, the borough it is in, and whether it is the street of that very name. */
export type Found = Place & { where: string; asked: boolean };

const summed = (steps: number[], many: number) => {
  const out = steps.slice();
  for (let k = many; k < out.length; k++) out[k] += out[k - many];
  return out;
};
/** Where a house number of a street is, between those that are known. Nothing far beyond its ends. */
export function houseAt(numbers: number[], wanted: number): Point | undefined {
  const last = numbers.length - 3;
  if (last < 0 || wanted < numbers[0] - 20 || wanted > numbers[last] + 20) return;
  let k = 0;
  while (k < last - 3 && numbers[k + 3] < wanted) k += 3;
  const [n, x, z, m = n, u = x, v = z] = numbers.slice(k, k + 6);
  const t = Math.min(1, Math.max(0, (wanted - n) / (m - n || 1)));
  return [x + (u - x) * t, z + (v - z) * t];
}
/** The place of a line that is nearest to another one. */
function nearest(lines: Point[][], [x, z]: Point): Point {
  let best = lines[0][0],
    least = Infinity;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i - 1], line[i]],
        [u, v] = [bx - ax, bz - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * u + (z - az) * v) / (u * u + v * v || 1)));
      const at: Point = [ax + u * t, az + v * t],
        away = Math.hypot(at[0] - x, at[1] - z);
      if (away < least) [best, least] = [at, away];
    }
  return best;
}

/** What a street is called without its kind and its direction: "saint denis" for "Rue Saint-Denis Est". */
const core = (name: string) =>
  normalize(name)
    .replace(/^(?:rue|av|boul|ch|place|cote|rang|montee|terrasse|croissant|square|impasse) +(?:(?:de la|de l|des|du|de|d) +)?/, "")
    .replace(/ +(?:est|ouest|nord|sud)$/, "");
/** The words of someone who asks in English, or shortens a direction, as the city writes them. */
const french = (words: string) =>
  words
    .replace(/\s+(?:street|road)\b/i, "")
    .replace(/\s+(?:e|east)\.?$/i, " Est")
    .replace(/\s+(?:w|west|o)\.?$/i, " Ouest");

/** Finds streets, house numbers and corners anywhere on the island. */
export function gazetteer(rows: StreetRow[], names: string[]) {
  const all = rows.map(([name, place, kind, lines, numbers]): Street => ({
    name,
    place,
    rank: kind === 6 || kind === 7 ? 2 : kind === 5 ? 1 : 0,
    lines: lines.map((line) => {
      const flat = summed(line, 2);
      return Array.from({ length: flat.length / 2 }, (_, k): Point => [flat[k * 2], flat[k * 2 + 1]]);
    }),
    numbers: summed(numbers, 3),
  }));
  /** The streets of each borough, since two boroughs may use a name twice. */
  const places = names.map((_, n) => all.filter(({ place }) => place === n + 1));
  /**
   * What some words ask for, those close to `at` first. Houses and corners where `skips` says so are
   * left out, since the detailed maps know them better.
   */
  return (words: string, at: Point, skips: (x: number, z: number) => boolean = () => false, most = 8): Found[] => {
    // The "100e Avenue" is a street, "100a rue X" a house.
    const [, number, street] = words.trim().match(/^(\d+)[a-df-z]?\s+(.+)$/i) ?? [];
    const away = ({ x, z }: { x: number; z: number }) => Math.hypot(x - at[0], z - at[1]);
    const near = <T extends Place>(found: T[]) => found.sort((a, b) => away(a) - away(b));
    const unknown = ({ x, z }: Place) => !skips(x, z);
    const corners = places.flatMap((streets, n) => cornersOf(streets, words).slice(0, 1).map((one): Found => ({ ...one, where: names[n], asked: false })));
    if (corners.length) return near(corners.filter(unknown)).slice(0, most);
    const asked = french(street ?? words.trim());
    if (asked.length < 3) return [];
    const wanted = core(asked);
    const found = search(all, asked, Infinity).flatMap((one) => {
      const where = names[one.place - 1];
      if (number) {
        const house = houseAt(one.numbers, Number(number));
        if (!house) return [];
        const [x, z] = nearest(one.lines, house);
        const place = { name: `${number} ${one.name}`, x, z, where, same: core(one.name) === wanted };
        return unknown(place) ? [place] : [];
      }
      const points = one.lines.flat();
      const middle = points.reduce(([u, v], [x, z]) => [u + x / points.length, v + z / points.length], [0, 0]);
      const [x, z] = nearest(one.lines, middle as Point);
      return [{ name: one.name, x, z, where, same: core(one.name) === wanted }];
    });
    const seen = new Map<string, number>();
    // The street of that very name first, and of each name the nearest one before a second.
    const turns = near(found).map((one) => {
      const again = seen.get(one.name) ?? 0;
      seen.set(one.name, again + 1);
      return { one, again };
    });
    return turns
      .sort((a, b) => Number(b.one.same) - Number(a.one.same) || a.again - b.again)
      .slice(0, most)
      .map(({ one: { same, ...one } }): Found => ({ ...one, asked: same && !number }));
  };
}
