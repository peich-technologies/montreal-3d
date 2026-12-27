import type { Point } from "./geo";

/** Points of an axis, then its widths and clear parts, whether it is arterial, and one-way along its points. */
type Axis = readonly [Point[], number, number, number | null, number | null, number, number, ...unknown[]];
/** An arm of a crossing: the heading away from its middle, and which way it lets traffic go. */
type Arm = { away: number; enters: boolean; leaves: boolean };
type Crossing = { at: Point; arms: Arm[] };

export const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Numbers the places where streets end. Those of two maps meet to a few centimetres, which may lie
 * on both sides of a rounded number.
 */
export function meetings() {
  const known = new Map<string, number>();
  return ([x, z]: Point) => {
    for (const u of [x, x - 0.04, x + 0.04])
      for (const v of [z, z - 0.04, z + 0.04]) {
        const found = known.get(u.toFixed(1) + "," + v.toFixed(1));
        if (found !== undefined) return found;
      }
    const number = known.size;
    known.set(x.toFixed(1) + "," + z.toFixed(1), number);
    return number;
  };
}

/** The places where axes meet, with what each of their arms allows. */
export function crossingsOf(axes: readonly Axis[]): Crossing[] {
  const found = new Map<number, Crossing>(),
    numberOf = meetings();
  for (const [points, , , , , , oneway] of axes)
    for (const last of [false, true]) {
      const at = points[last ? points.length - 1 : 0],
        next = points[last ? points.length - 2 : 1];
      const key = numberOf(at);
      if (!found.has(key)) found.set(key, { at, arms: [] });
      found.get(key)!.arms.push({
        away: Math.atan2(at[1] - next[1], next[0] - at[0]),
        enters: last || !oneway,
        leaves: !last || !oneway,
      });
    }
  return [...found.values()].filter(({ arms }) => arms.length > 2);
}

export function nearestCrossing(crossings: Crossing[], [x, z]: Point, reach: number) {
  let best: Crossing | undefined;
  for (const c of crossings) {
    const d = Math.hypot(c.at[0] - x, c.at[1] - z);
    if (d < reach) [best, reach] = [c, d];
  }
  return best;
}

/** What a driver finds on the left, ahead and on the right: `s` a stop, `o` a road without one, `-` no road. */
export type AllWay = string;

/**
 * The tab below a stop sign where every road into the crossing has to stop, for each stop. Its
 * picture shows the crossing as the driver before it sees it.
 */
export function allWayStops(
  stops: readonly (readonly [number, number, number])[],
  crossings: Crossing[],
): (AllWay | undefined)[] {
  const held = new Map<Arm, true>();
  const places = stops.map(([x, z, heading]) => {
    const crossing = nearestCrossing(crossings, [x, z], 18);
    // A stop faces the traffic it halts, which comes along the arm it looks down.
    const arm = crossing?.arms
      .filter((a) => a.enters && Math.abs(turnTo(heading, a.away)) < 0.6)
      .sort((a, b) => Math.abs(turnTo(heading, a.away)) - Math.abs(turnTo(heading, b.away)))[0];
    if (arm) held.set(arm, true);
    return arm && { crossing: crossing!, arm };
  });
  return places.map((place) => {
    if (!place) return;
    const { crossing, arm } = place;
    if (!crossing.arms.every((a) => !a.enters || held.has(a))) return;
    const seen = ["-", "-", "-"];
    for (const a of crossing.arms) {
      if (a === arm) continue;
      const turn = turnTo(arm.away, a.away);
      // Headings grow against the clock, so the road to the driver's left lies at a right angle below.
      const side = Math.abs(turn) > 2.4 ? 1 : turn < 0 ? 0 : 2;
      seen[side] = a.enters ? "s" : "o";
    }
    // Where only one road has to stop, the sign says enough by itself.
    return seen.includes("s") ? seen.join("") : undefined;
  });
}

/** The way traffic goes on a one-way street that passes a place with one of two headings, if it is one. */
export function oneWayAt(crossing: Crossing, street: number) {
  const arms = crossing.arms.filter(
    ({ away }) => Math.abs(Math.sin(turnTo(street, away))) < 0.35,
  );
  if (!arms.length || arms.some((a) => a.enters && a.leaves)) return;
  const ways = arms.map((a) => (a.leaves ? a.away : a.away + Math.PI));
  // Two halves of a street that lead apart or together have no single way.
  return ways.every((w) => Math.cos(w - ways[0]) > 0.5) ? ways[0] : undefined;
}
