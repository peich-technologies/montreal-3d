/** What the streets of a near tile are called, for the letters on the map. */
import type { NamedStreet } from "../streetNames.ts";
import type { Point } from "../geo.ts";
import { namesOf, type Tile } from "./tiles.ts";
import type { Plan } from "./shapes.ts";

/** Added to the class of a street whose middle lies in another tile, which names it. */
const guest = 128;
const short: Record<string, string> = { Avenue: "Av.", Boulevard: "Boul." };

/** A street's name as the city writes it on its signs, or nothing for one without a name. */
export function signName(name: string) {
  if (!name || /non-nomm/i.test(name)) return;
  const [kind, ...rest] = name.split(" ");
  return [short[kind] ?? kind, ...rest].join(" ");
}

/** The streets whose middle lies in a tile, each as few lines as its stretches join to. Places count in metres from the tile's corner. */
export function namedStreets(tile: Tile, { unit }: Pick<Plan, "unit">): NamedStreet[] {
  const names = namesOf(tile),
    found = new Map<string, NamedStreet>();
  let from = 0;
  tile.axisPoints.forEach((many, k) => {
    const start = from;
    from += many;
    const kind = tile.axisClass[k],
      name = kind < guest && signName(names[tile.axisName[k]]);
    if (!name || many < 2) return;
    const line = Array.from({ length: many }, (_, n): Point => [tile.axisX[start + n] * unit, tile.axisZ[start + n] * unit]);
    let one = found.get(name);
    if (!one) found.set(name, (one = { name, rank: 0, lines: [] }));
    // The largest class of its stretches tells how large its letters are.
    one.rank = Math.max(one.rank, kind === 6 || kind === 7 ? 2 : kind === 5 ? 1 : 0);
    one.lines.push(line);
  });
  return [...found.values()].map(({ name, rank, lines }) => ({ name, rank, lines: joined(lines) }));
}

/** Lines that share an end become one. */
function joined(lines: Point[][]) {
  const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  const left = [...lines],
    done: Point[][] = [];
  while (left.length) {
    let line = left.pop()!;
    for (let k = 0; k < left.length; k++) {
      const other = left[k],
        [head, tail, first, last] = [line[0], line.at(-1)!, other[0], other.at(-1)!];
      const next = same(tail, first)
        ? [...line, ...other.slice(1)]
        : same(tail, last)
          ? [...line, ...other.toReversed().slice(1)]
          : same(head, last)
            ? [...other, ...line.slice(1)]
            : same(head, first)
              ? [...other.toReversed(), ...line.slice(1)]
              : undefined;
      if (!next) continue;
      line = next;
      left.splice(k, 1);
      k = -1;
    }
    done.push(line);
  }
  return done;
}
