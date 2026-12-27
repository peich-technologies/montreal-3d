import { search, type Place, type Point } from "./geo.ts";
import type { NamedStreet } from "./streetNames.ts";

/** Lines of two streets that come this close to each other meet. A side street may end at the kerb. */
const meeting = 20;
const both = /\s+(?:et|and|coin|at)\s+|\s*[&/@]\s*/i;

function closest([x, z]: Point, a: Point, b: Point): Point {
  const [u, v] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)));
  return [a[0] + u * t, a[1] + v * t];
}
function crossing(a: Point, b: Point, c: Point, d: Point): Point | undefined {
  const [u, v, p, q] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const turn = u * q - v * p;
  if (!turn) return;
  const s = ((c[0] - a[0]) * q - (c[1] - a[1]) * p) / turn,
    t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / turn;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1 ? [a[0] + u * s, a[1] + v * s] : undefined;
}
/** Where two lines meet, or the middle between their nearest points, and how far those are apart. */
function meet(one: Point[], other: Point[]) {
  let best: { at: Point; apart: number } | undefined;
  const between = (p: Point, q: Point) => {
    const apart = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || apart < best.apart) best = { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], apart };
  };
  for (let i = 1; i < one.length; i++)
    for (let j = 1; j < other.length; j++) {
      const [a, b, c, d] = [one[i - 1], one[i], other[j - 1], other[j]];
      const at = crossing(a, b, c, d);
      if (at) return { at, apart: 0 };
      between(a, closest(a, c, d));
      between(b, closest(b, c, d));
      between(c, closest(c, a, b));
      between(d, closest(d, a, b));
    }
  return best;
}

/** The corners that words like "Saint-Denis et Beaubien" ask for, the surest first. */
export function cornersOf(streets: readonly NamedStreet[], words: string): Place[] {
  const parts = words.replace(/^\s*(?:au\s+)?coin\s+(?:de\s+)?/i, "").split(both).map((part) => part.trim());
  if (parts.length !== 2 || parts.some((part) => part.length < 2)) return [];
  const [ones, others] = parts.map((part) => search(streets, part));
  const found: { place: Place; apart: number }[] = [];
  for (const one of ones)
    for (const other of others) {
      if (one === other) continue;
      const [best] = one.lines
        .flatMap((a) => other.lines.flatMap((b) => meet(a, b) ?? []))
        .sort((a, b) => a.apart - b.apart);
      if (best && best.apart < meeting)
        found.push({ apart: best.apart, place: { name: `${one.name} et ${other.name}`, x: best.at[0], z: best.at[1] } });
    }
  return found.sort((a, b) => a.apart - b.apart).map(({ place }) => place);
}
