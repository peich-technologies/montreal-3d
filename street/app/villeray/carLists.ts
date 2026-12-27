import { levelAt } from "./crossings.ts";
import type { Sight } from "./sight.ts";

// Metres along each side of the squares in which parked cars are looked at together.
const side = 64;
// How far a car reaches around its middle, and one on its way until the lists are sorted again.
const reach = 6,
  roaming = 12;
// Whoever moved so many metres at once came from elsewhere, and has not seen the cars before.
const jump = 30;
/** Up to this level the size of the picture decides how far each one reaches. */
export const sized = 4;

/**
 * The most cars that can stand within each distance of anyone, or a little more: those in the
 * squares around, and some that drive by.
 */
export function crowded(cars: readonly (readonly number[])[], limits: number[]) {
  const squares = new Map<number, number>();
  const row = 4096;
  for (const [x, z] of cars) {
    const key = Math.floor(x / side) * row + Math.floor(z / side);
    squares.set(key, (squares.get(key) ?? 0) + 1);
  }
  return limits.map((limit) => {
    const steps = Math.ceil(limit / side);
    if (steps * 2 + 1 > 20) return cars.length;
    let most = 0;
    for (const key of squares.keys()) {
      let here = 0;
      for (let a = -steps; a <= steps; a++)
        for (let b = -steps; b <= steps; b++) here += squares.get(key + a * row + b) ?? 0;
      most = Math.max(most, here);
    }
    return Math.min(cars.length, most + 100);
  });
}

type Awake = { has(car: number): boolean };
type List = { cars: Int32Array; count: number };
const put = (list: List, car: number) => void (list.cars[list.count++] = car);

/**
 * Sorts cars into levels by their distance from the eye, and in each level into those on their
 * way, the resting ones in sight, and the others, which only cast shadows: those `beside` the
 * viewer, and the `rest`. `rows` holds eight numbers for each car, of which the first four are its
 * place and heading. One in sight keeps its level until it is told to `cross`.
 */
export function carLists(
  rows: Float32Array,
  limits: number[],
  /** The cars that are there from the start. The others are filed when they are parked. */
  first: Iterable<number> = Array(rows.length / 8).keys(),
) {
  const many = rows.length / 8;
  const list = (): List => ({ cars: new Int32Array(many), count: 0 });
  const levels = limits.map(() => ({ going: list(), seen: list(), beside: list(), rest: list() }));
  // The level at which each car was drawn last.
  const shown = new Int8Array(many).fill(-1),
    due = new Int8Array(many),
    turning: number[] = [];
  let reaches = limits,
    last = { x: Infinity, z: 0 };
  // Cars that left their place are looked at one by one from then on.
  const strayed = new Uint8Array(many),
    strays: number[] = [];
  type Ball = { cars: number[]; x: number; y: number; z: number; around: number };
  let balls: Ball[] = [];
  /** Files cars by the square in which they stand, with the middle of each square and how far they reach from there. */
  function park(cars: Iterable<number>) {
    const squares = new Map<string, number[]>();
    for (const n of cars) {
      const key = Math.floor(rows[n * 8] / side) + "," + Math.floor(rows[n * 8 + 2] / side);
      const own = squares.get(key);
      if (own) own.push(n);
      else squares.set(key, [n]);
    }
    for (const cars of squares.values()) {
      const [x, y, z] = [0, 1, 2].map((k) => {
        const at = cars.map((n) => rows[n * 8 + k]);
        return (Math.min(...at) + Math.max(...at)) / 2;
      });
      const around = Math.max(...cars.map((n) => Math.hypot(rows[n * 8] - x, rows[n * 8 + 1] - y, rows[n * 8 + 2] - z)));
      balls.push({ cars, x, y, z, around });
    }
  }
  park(first);
  return {
    levels,
    /** Those in sight that are due for another level, in the order they were found. */
    turning,
    /** Gives a car the level it is due for. Says which it had, and which it has. */
    cross(car: number): [from: number, to: number] {
      const from = shown[car];
      return [from, (shown[car] = due[car])];
    },
    park,
    /** Forgets cars that are gone, whose numbers others may get. */
    remove(cars: ReadonlySet<number>) {
      balls = balls.flatMap((ball) => {
        const kept = ball.cars.filter((n) => !cars.has(n));
        return kept.length ? [kept.length < ball.cars.length ? { ...ball, cars: kept } : ball] : [];
      });
      for (const n of cars) {
        strayed[n] = 0;
        shown[n] = -1;
      }
      const left = strays.filter((n) => !cars.has(n));
      strays.splice(0, strays.length, ...left);
    },
    /** A car leaves the place where it was parked. */
    stray(car: number) {
      if (strayed[car]) return;
      strayed[car] = 1;
      strays.push(car);
    },
    /**
     * Those out of sight are kept as far as `casting` metres, and count as beside the viewer up to
     * `close` metres. The `driven` car always counts as close. The one drawn `apart` is never in sight,
     * nor are those `crossing` from one level to another. The nearer levels reach `scale` times as far.
     */
    sort(
      eye: { x: number; y: number; z: number },
      sight: Pick<Sight, "sees">,
      awake: Awake,
      driven: number,
      hidden: ((x: number, z: number, heading: number) => boolean) | undefined,
      casting: number,
      close: number,
      apart = -1,
      scale = 1,
      crossing?: Awake,
    ) {
      for (const { going, seen, beside, rest } of levels)
        going.count = seen.count = beside.count = rest.count = 0;
      const { x: ex, y: ey, z: ez } = eye;
      const cast = casting * casting,
        near = close * close;
      reaches = limits.map((l, level) => (level < sized ? l * scale : l));
      const furthest = reaches[reaches.length - 1];
      if (Math.hypot(ex - last.x, ez - last.z) > jump) shown.fill(-1);
      last = { x: ex, z: ez };
      turning.length = 0;
      // `known` says that the whole square is out of sight.
      const one = (n: number, known: boolean) => {
        const i = n * 8,
          x = rows[i],
          y = rows[i + 1],
          z = rows[i + 2];
        const d = (x - ex) * (x - ex) + (y - ey) * (y - ey) + (z - ez) * (z - ez);
        // The driver looks at their own car all the time, from wherever the camera hangs.
        const had = shown[n];
        let level = n === driven ? 0 : levelAt(Math.sqrt(d), reaches, had < 0 ? undefined : had);
        if (level === reaches.length || (d < 900 && hidden?.(x, z, rows[i + 3]))) {
          shown[n] = -1;
          return;
        }
        const going = awake.has(n),
          seen = n === driven || (!known && sight.sees(x, y, z, going ? roaming : reach));
        if (seen && had >= 0 && level !== had && Math.min(level, had) < sized - 1 && n !== driven && n !== apart) {
          due[n] = level;
          level = had;
          if (!crossing?.has(n)) turning.push(n);
        }
        shown[n] = level;
        if (n === apart || crossing?.has(n)) put(levels[level].beside, n);
        // Those on their way cast no shadow into the maps, and may soon come into sight.
        else if (going) {
          if (seen) put(levels[level].going, n);
        } else if (seen) put(levels[level].seen, n);
        else if (d < cast) put(d < near ? levels[level].beside : levels[level].rest, n);
      };
      for (const n of strays) one(n, false);
      for (const { cars, x, y, z, around } of balls) {
        const away = Math.sqrt((x - ex) * (x - ex) + (z - ez) * (z - ez)) - around;
        if (away > furthest) continue;
        const known = !sight.sees(x, y, z, around + reach);
        if (known && away > casting) continue;
        for (const n of cars) if (!strayed[n]) one(n, known);
      }
    },
  };
}
