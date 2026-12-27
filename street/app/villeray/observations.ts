import { frontHeight, type Face, type Roof, type District } from "./geo.ts";
import type { Pole } from "./curb";

type Opening = {
  kind: "window" | "door" | "balcony";
  x: number;
  y: number;
  w: number;
  h: number;
  support?: number;
};

export type Observation = {
  address: string;
  color: string | null;
  confidence: number;
  trimColor?: string | null;
  ironColor?: string | null;
  doorColor?: string | null;
  openings: Opening[];
};

export type Panel = Omit<Opening, "x" | "support"> & {
  u: number;
  inferred?: boolean;
};
export type Elevation = {
  color: string | null;
  openings: Panel[];
  trimColor: string | null;
  doorColor: string | null;
  ironColor: string | null;
};
export type Elevations = Map<Face, Elevation>;

function width(f: Face) {
  return Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
}

// The municipal projection uses the longest continuous edge of each civic range.
export function mainFace(roof: Roof, address: string) {
  let face: Face | undefined;
  for (const f of roof.faces)
    if (f.address === address && !f.side && (!face || width(f) > width(face)))
      face = f;
  return face;
}

function panels(shapes: Opening[], w: number, h: number) {
  const result: Panel[] = [];
  for (const shape of [...shapes].sort(
    (a, b) => (b.support ?? 1) - (a.support ?? 1),
  )) {
    const { x, y, kind } = shape;
    if (!(
      x >= 0 &&
      y >= 0 &&
      shape.w > 0 &&
      shape.h > 0 &&
      x + shape.w <= 1.001 &&
      y + shape.h <= 1.001
    ))
      continue;
    // A photo's left edge is B. Positive u points from the wall midpoint to B.
    const rect = {
      kind,
      u: w * (0.5 - x - shape.w / 2),
      y: h * (1 - y - shape.h / 2),
      w: shape.w * w,
      h: shape.h * h,
    };
    if (kind === "balcony") {
      if (rect.w >= 1 && rect.h > 0.15 && rect.y > 1) result.push(rect);
      continue;
    }
    if (rect.h < 0.45 || rect.w < 0.36 || rect.h > 4.5 || rect.w > 5.8)
      continue;
    if (
      result.some(
        (p) =>
          p.kind !== "balcony" &&
          Math.abs(rect.u - p.u) < (rect.w + p.w) / 2 &&
          Math.abs(rect.y - p.y) < (rect.h + p.h) / 2,
      )
    )
      continue;
    result.push(rect);
  }
  // A line at a cornice or on a blank wall can look like an iron railing.
  // Check the photographed openings before filling any unseen storeys.
  const visible = result.filter((p) => {
    if (p.kind !== "balcony") return true;
    const slab = p.y - p.h / 2;
    if (slab + Math.max(0.85, p.h) > h - 0.35) return false;
    return result.some((o) => {
      if (o.kind === "balcony") return false;
      const sill = o.y - o.h / 2;
      return (
        Math.abs(p.u - o.u) <= p.w / 2 &&
        Math.abs(sill - slab) < 0.8 &&
        (o.kind === "door" || sill >= slab - 0.35)
      );
    });
  });
  // The segmentation can split a continuous rail where an upper door meets its slab.
  for (const door of visible.filter((p) => p.kind === "door")) {
    const sill = door.y - door.h / 2;
    if (sill < 2.12) continue;
    const rails = visible.filter(
      (p) => p.kind === "balcony" && Math.abs(p.y - p.h / 2 - sill) < 0.65,
    );
    if (rails.some((p) => Math.abs(p.u - door.u) < p.w / 2)) continue;
    const sides = rails
      .filter((p) => Math.abs(p.u - door.u) - (p.w + door.w) / 2 <= 0.32)
      .sort((a, b) => a.u - b.u);
    if (sides.length !== 2) continue;
    const [left, right] = sides;
    if (
      left.u >= door.u ||
      right.u <= door.u ||
      Math.abs(left.y - left.h / 2 - (right.y - right.h / 2)) > 0.35
    )
      continue;
    const start = left.u - left.w / 2,
      end = right.u + right.w / 2;
    const railHeight = (left.h + right.h) / 2;
    visible.splice(visible.indexOf(right), 1);
    visible[visible.indexOf(left)] = {
      kind: "balcony",
      u: (start + end) / 2,
      w: end - start,
      y: sill + railHeight / 2,
      h: railHeight,
      inferred: true,
    };
  }
  return visible;
}

export function storeys(b: Roof, f: Face) {
  const h = frontHeight(b, f);
  const n = f.floors || b.stories;
  return h / n > 2.15 && h / n < 5.4 ? n : Math.max(1, Math.round(h / 3.2));
}

function fillEmptyStoreys(shapes: Panel[], h: number, n: number) {
  const measured = shapes.filter((p) => p.kind !== "balcony");
  if (!measured.length || n < 2 || n > 5) return;
  const pitch = h / n;
  const levels = Array.from({ length: n }, (_, i) =>
    measured.filter((p) => Math.floor(p.y / pitch) === i),
  );
  for (let i = 0; i < n; i++) {
    if (levels[i].length) continue;
    const closest = levels
      .map((row, j) => ({ row, distance: Math.abs(i - j) }))
      .filter((v) => v.row.length)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!closest) continue;
    const edge = closest.row.reduce((best, p) =>
      Math.abs(p.u) > Math.abs(best.u) ? p : best,
    );
    for (const bay of closest.row) {
      const entry = i === 0 && bay === edge && bay.w >= 0.68;
      const tall = entry
        ? Math.min(2.14, pitch * 0.76)
        : Math.min(bay.h, 1.76, pitch * 0.58);
      const panel: Panel = {
        kind: entry ? "door" : "window",
        u: bay.u,
        y: entry ? Math.min(0.38, pitch * 0.1) + tall / 2 : (i + 0.51) * pitch,
        h: tall,
        w: entry ? Math.min(bay.w, 1.15) : bay.w,
        inferred: true,
      };
      if (
        !shapes.some(
          (p) =>
            p.kind !== "balcony" &&
            Math.abs(p.y - panel.y) < (p.h + panel.h) / 2 + 0.23 &&
            Math.abs(p.u - panel.u) < (p.w + panel.w) / 2 + 0.13,
        )
      )
        shapes.push(panel);
    }
  }
}

function swatch(value?: string | null) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}

export function observations(buildings: Roof[], rows: Observation[]) {
  const index = new Map(rows.map((r) => [r.address, r]));
  const result: Elevations = new Map();
  if (!index.size) return result;
  for (const roof of buildings) {
    for (const face of roof.faces) {
      const row = index.get(face.address);
      if (!row || !(row.confidence > 0) || mainFace(roof, row.address) !== face)
        continue;
      const color = swatch(row.color);
      const openings = panels(
        row.openings,
        width(face),
        frontHeight(roof, face),
      );
      fillEmptyStoreys(openings, frontHeight(roof, face), storeys(roof, face));
      if (color || openings.length)
        result.set(face, {
          color,
          openings,
          trimColor: swatch(row.trimColor),
          ironColor: swatch(row.ironColor),
          doorColor: swatch(row.doorColor),
        });
    }
  }
  return result;
}

export function streetEye(
  f: Face,
  h: number,
  aspect: number,
  trees: District["trees"],
  poles: Pole[],
  outside: (x: number, z: number) => boolean,
) {
  const cx = (f.a[0] + f.b[0]) / 2,
    cz = (f.a[1] + f.b[1]) / 2,
    w = width(f),
    dx = (f.b[0] - f.a[0]) / w,
    dz = (f.b[1] - f.a[1]) / w;
  const desired = Math.min(
    14,
    Math.max(10, h * 1.1, f.setback + 5, (w * 0.64) / aspect),
  );
  const blockers: [number, number, number][] = [];
  function obstacle(x: number, z: number, r: number) {
    const u = (x - cx) * dx + (z - cz) * dz,
      v = (x - cx) * dz - (z - cz) * dx;
    if (v > 0 && v < desired + 2 && Math.abs(u) < 8) blockers.push([u, v, r]);
  }
  // Every tree of the map, for every home that is visited.
  for (let i = 0; i < trees.length; i++) {
    const tree = trees[i],
      far = Math.abs(tree[0] - cx) + Math.abs(tree[1] - cz);
    if (far < 40) obstacle(tree[0], tree[1], Math.min(2.2, tree[2] * 0.15));
  }
  for (const p of poles) obstacle(p.x, p.z, 0.75);
  let best,
    cost = Infinity;
  for (let depth = desired; depth >= 3; depth -= 1) {
    if (desired - depth > cost) break;
    for (const side of [1.6, -1.6, 0, 3, -3, 4.5, -4.5]) {
      let penalty = desired - depth + Math.abs(Math.abs(side) - 1.6) * 0.18;
      for (const [u, v, r] of blockers)
        if (v <= depth + r)
          penalty += Math.max(0, r - Math.abs(u - (side * v) / depth)) * 3;
      if (penalty >= cost) continue;
      const x = cx + depth * dz + side * dx,
        z = cz - depth * dx + side * dz;
      if (!outside(x, z)) continue;
      if (
        [0.25, 0.5, 0.75].some(
          (t) => !outside(cx + (x - cx) * t, cz + (z - cz) * t),
        )
      )
        continue;
      best = {
        x,
        z,
        range: Math.hypot(depth, side),
        yaw: Math.atan2(x - cx, z - cz),
      };
      cost = penalty;
    }
  }
  return best;
}

// The vertical angle, in degrees, that lets a front fill the picture with a little
// sky and pavement around it. `usual` is the widest it may get.
export function framing(
  above: number,
  below: number,
  wide: number,
  range: number,
  aspect: number,
  usual: number,
) {
  const tall = (above + below) / 0.68,
    across = 2 * Math.atan(((wide / 2) * 0.86) / range / aspect),
    degrees = (Math.max(tall, across) * 180) / Math.PI;
  return Math.min(usual, Math.max(44, degrees));
}

// Bucket wall segments by the area their tree canopies could overlap.
export function nearWalls(faces: Iterable<Face>, radius: number) {
  const tiles = new Map<string, Face[]>();
  const cell = (x: number) => Math.floor(x / (radius * 2));
  for (const face of faces) {
    const { a, b } = face;
    for (
      let i = cell(Math.min(a[0], b[0]) - radius);
      i <= cell(Math.max(a[0], b[0]) + radius);
      i++
    )
      for (
        let j = cell(Math.min(a[1], b[1]) - radius);
        j <= cell(Math.max(a[1], b[1]) + radius);
        j++
      ) {
        const key = i + " " + j;
        if (!tiles.has(key)) tiles.set(key, []);
        tiles.get(key)!.push(face);
      }
  }
  return (x: number, z: number) =>
    tiles.get(cell(x) + " " + cell(z))?.some(({ a, b }) => {
      const dx = b[0] - a[0],
        dz = b[1] - a[1];
      const u = x - a[0],
        v = z - a[1];
      const along = Math.min(
        1,
        Math.max(0, (u * dx + v * dz) / (dx * dx + dz * dz)),
      );
      return Math.hypot(u - dx * along, v - dz * along) <= radius;
    }) ?? false;
}
