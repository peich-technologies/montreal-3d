import type { Point } from "./geo";

export type NamedStreet = { name: string; rank: number; lines: Point[][] };
type Anchor = { line: Point[]; reach: number[]; at: number };
export type Candidates = { name: string; rank: number; anchors: Anchor[] };
export type Label = {
  name: string;
  rank: number;
  x: number;
  y: number;
  angle: number;
  at: Point;
  anchor: Anchor;
};
export type View = {
  width: number;
  height: number;
  // Screen position in pixels, or nothing when the ground point is out of range.
  project: (x: number, z: number) => Point | undefined;
  measure: (name: string, rank: number) => number;
  hidden: (x: number, z: number) => boolean;
};

const spacing = 40;
const apart = 340;
const clearance = 13;

function along({ line, reach }: Anchor, distance: number): Point | undefined {
  if (distance < 0 || distance > reach[reach.length - 1]) return;
  let i = 1;
  while (i < reach.length - 1 && reach[i] < distance) i++;
  const t = (distance - reach[i - 1]) / (reach[i] - reach[i - 1] || 1);
  const [a, b] = [line[i - 1], line[i]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The place that a label at an anchor is written around. */
export const middleOf = (anchor: Anchor) => along(anchor, anchor.at)!;

/** The streets of several maps as those of one, so that a street that runs through more of them is named as often as any other. */
export function merged(lists: readonly (readonly Candidates[])[]): Candidates[] {
  const found = new Map<string, Candidates>();
  for (const { name, rank, anchors } of lists.flat()) {
    const one = found.get(name);
    if (one) found.set(name, { name, rank: Math.max(rank, one.rank), anchors: [...one.anchors, ...anchors] });
    else found.set(name, { name, rank, anchors });
  }
  return [...found.values()].filter(({ anchors }) => anchors.length);
}

// Visit the middle first, then the quarters, so labels keep their place on zoom.
function spread(count: number) {
  const order: number[] = [];
  let spans: Point[] = [[0, count - 1]];
  while (spans.length) {
    const next: Point[] = [];
    for (const [a, b] of spans) {
      if (a > b) continue;
      const middle = (a + b) >> 1;
      order.push(middle);
      next.push([a, middle - 1], [middle + 1, b]);
    }
    spans = next;
  }
  return order;
}

export function labelAnchors(streets: NamedStreet[]): Candidates[] {
  return streets
    .map(({ name, rank, lines }) => ({
      name,
      rank,
      anchors: lines.flatMap((line) => {
        const reach = [0];
        for (let i = 1; i < line.length; i++)
          reach.push(
            reach[i - 1] +
              Math.hypot(
                line[i][0] - line[i - 1][0],
                line[i][1] - line[i - 1][1],
              ),
          );
        const total = reach[reach.length - 1];
        const count = Math.max(1, Math.floor(total / spacing));
        return spread(count).map((i) => ({
          line,
          reach,
          at: ((i + 0.5) * total) / count,
        }));
      }),
    }))
    .sort((a, b) => b.rank - a.rank);
}

export function placeLabels(
  streets: Candidates[],
  view: View,
  previous: Label[] = [],
): Label[] {
  const placed: Label[] = [];
  const taken: Point[] = [];
  const shown = new Map<string, Anchor[]>();
  for (const { name, anchor } of previous)
    shown.set(name, [...(shown.get(name) ?? []), anchor]);
  const ordered = [...streets].sort(
    (a, b) =>
      b.rank - a.rank || Number(shown.has(b.name)) - Number(shown.has(a.name)),
  );
  for (const { name, rank, anchors } of ordered) {
    const width = view.measure(name, rank);
    const mine: Point[] = [];
    for (const anchor of [...(shown.get(name) ?? []), ...anchors]) {
      const here = along(anchor, anchor.at)!;
      const p = view.project(...here);
      if (
        !p ||
        p[0] < 0 ||
        p[1] < 0 ||
        p[0] > view.width ||
        p[1] > view.height ||
        mine.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < apart)
      )
        continue;
      const back = along(anchor, anchor.at - 5),
        ahead = along(anchor, anchor.at + 5);
      const u = back && view.project(...back),
        v = ahead && view.project(...ahead);
      if (!u || !v) continue;
      const density = Math.hypot(v[0] - u[0], v[1] - u[1]) / 10;
      const half = width / 2 / density;
      const start = along(anchor, anchor.at - half),
        end = along(anchor, anchor.at + half);
      const a = start && view.project(...start),
        b = end && view.project(...end);
      if (!a || !b) continue;
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        length = Math.hypot(dx, dy);
      const x = (a[0] + b[0]) / 2,
        y = (a[1] + b[1]) / 2;
      // Skip bends and steep foreshortening, where straight text leaves the road.
      if (
        length < width * 0.8 ||
        length > width * 1.5 ||
        Math.hypot(x - p[0], y - p[1]) > Math.max(6, width * 0.12)
      )
        continue;
      const steps = Math.ceil(width / clearance);
      const dots = Array.from({ length: steps + 1 }, (_, i): Point => {
        const t = (i / steps - 0.5) * (width / length);
        return [x + dx * t, y + dy * t];
      });
      if (
        dots.some(
          ([s, t]) =>
            s < 4 || t < 4 || s > view.width - 4 || t > view.height - 4,
        ) ||
        dots.some((d) =>
          taken.some(
            (q) => Math.hypot(d[0] - q[0], d[1] - q[1]) < clearance * 1.7,
          ),
        ) ||
        [-1, -0.5, 0, 0.5, 1].some((t) =>
          view.hidden(...along(anchor, anchor.at + t * half)!),
        )
      )
        continue;
      let angle = Math.atan2(dy, dx);
      if (angle > Math.PI / 2) angle -= Math.PI;
      else if (angle <= -Math.PI / 2) angle += Math.PI;
      taken.push(...dots);
      mine.push([x, y]);
      placed.push({ name, rank, x, y, angle, at: here, anchor });
    }
  }
  return placed;
}
