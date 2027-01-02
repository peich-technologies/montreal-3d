import type { Drawing, Drawings } from "./facades";
import {
  facades,
  frontHeight,
  type District,
  type Face,
  type Roof,
} from "./geo.ts";
import { narrow, type Narrow } from "./narrow.ts";
import { lentFronts } from "./shopFronts.ts";
import { asWindow } from "./upperDoors.ts";
import { roofWithinLot, withinLot } from "./withinLot.ts";

type XYZ = [number, number, number];
/** How a drawing that somebody borrows came about. */
type Origin = { of: Drawing; flush?: true; seen?: Face["seen"] };
const origins = new WeakMap<Drawing, Origin>();
const from = (origin: Origin, made: Drawing) => (origins.set(made, origin), made);
export type Model = {
  drawing: Drawing;
  width: number;
  year: number;
  // How far its steps, stairs and balconies reach towards the street.
  reach: number;
  // The end of the front its stair to an upper floor starts from.
  stair: "left" | "right" | "none";
  middle: [number, number];
};
// Without a model the section is a narrow stretch of wall beside a wider front.
type Section = { model?: Model; mirror: boolean };
// A home nobody has read yet borrows the drawing of a similar home that was.
export type Typical = {
  sections: Section[];
  brick: string;
  narrow?: Narrow;
  /** On which sides each section keeps clear of what stands before the neighbours. */
  sides?: number[];
  returns?: [boolean, boolean];
  /** The stretch of the wall it is drawn on, as shares of its length. The rest stands behind another front. */
  stretch?: [number, number];
};
export type Typicals = Map<Face, Typical>;

const span = (f: { a: number[]; b: number[] }) =>
  Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]);
const middle = (f: { a: number[]; b: number[] }): [number, number] => [
  (f.a[0] + f.b[0]) / 2,
  (f.a[1] + f.b[1]) / 2,
];

function reach(d: Drawing) {
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]);
  return Math.max(
    0,
    ...d.boxes.map(([, y, z, , , depth], i) =>
      paths.has(i) || y < -0.2 ? 0 : z + depth / 2,
    ),
    ...d.flight.flat().map(([, , z]) => z),
  );
}

export function stairSide(d: Pick<Drawing, "flight">): Model["stair"] {
  const steps = d.flight.flat();
  if (!steps.some(([, y]) => y > 2)) return "none";
  // The middle of the bottom step, which mirrors with the stair.
  const low = Math.min(...steps.map(([, y]) => y)) + 0.01;
  const foot = steps.filter(([, y]) => y < low);
  return foot.reduce((n, [x]) => n + x, 0) < 0 ? "left" : "right";
}

// The same drawing in the brick the photos show on another home.
export function painted(d: Drawing, seen: Face["seen"]): Drawing {
  const brick = seen?.brick;
  if (!brick) return d;
  return from({ of: d, seen }, {
    ...d,
    brick,
    surface: seen.surface ?? d.surface,
    wall: d.wall.map((cell) =>
      cell[4] === d.brick
        ? (cell.with(4, brick) as Drawing["wall"][number])
        : cell,
    ),
    boxes: d.boxes.map((box) =>
      box[6] === d.brick
        ? (box.with(6, brick) as Drawing["boxes"][number])
        : box,
    ),
  });
}

// The same home standing right on the sidewalk: no balconies, stairs or steps,
// and windows where its upper doors were.
export function flush(m: Model): Model | undefined {
  const d = m.drawing;
  if (d.wall.some(([, , , , , front]) => (front ?? 0) > 0.3)) return;
  const drop = new Set<number>(),
    parts: NonNullable<Drawing["parts"]> = [],
    fill: Drawing["boxes"] = [];
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]);
  for (const part of d.parts ?? []) {
    const [kind, b0, b1, , , ...rest] = part;
    if (["rail", "post", "deck"].includes(kind)) {
      for (let i = b0; i < b1; i++) drop.add(i);
      continue;
    }
    const [, y, z, , h] = rest as number[];
    const sill = y - h / 2;
    if (z > 0.3) return;
    if (kind !== "door" || sill < 0.45) {
      parts.push(part);
      continue;
    }
    if (sill < 1.8) return;
    for (let i = b0; i < b1; i++) drop.add(i);
    const { window, wall } = asWindow(part, d);
    fill.push(wall);
    parts.push(window);
  }
  const boxes = d.boxes.map((box, i) => {
    const [, , z, , , depth] = box;
    return drop.has(i) || paths.has(i) || z + depth / 2 > 0.3 ? undefined : box;
  });
  const place: number[] = [];
  let count = 0;
  for (const box of boxes) {
    place.push(count);
    if (box) count++;
  }
  place.push(count);
  return {
    ...m,
    reach: 0.3,
    stair: "none",
    drawing: from({ of: d, flush: true }, {
      ...d,
      path: undefined,
      paths: undefined,
      rampRails: undefined,
      yard: undefined,
      flight: [],
      rods: [],
      boxes: [...boxes.flatMap((b) => (b ? [b] : [])), ...fill],
      parts: parts.map(([kind, b0, b1, , , ...rest]) => [
        kind,
        place[b0],
        place[b1],
        0,
        0,
        ...rest,
      ]),
    }),
  };
}

// A porch or vestibule built of brick or stone is particular to its home.
const porch = (d: Drawing) =>
  d.boxes.some(
    ([, y, z, w, h, depth, , , , surface]) =>
      surface !== undefined &&
      surface !== null &&
      surface < 7 &&
      z + depth / 2 > 1 &&
      y + h / 2 > 2 &&
      h > 1.5 &&
      Math.max(w, depth) > 0.7,
  );

// Homes whose drawing stands alone: no porch, lane wall, recess, shop sign or sunken garage.
// `whole` gives the complete drawing of homes known only in outline.
export function models(
  roofs: Roof[],
  drawings: Drawings,
  whole?: Map<Drawing, Drawing>,
) {
  const result: Model[] = [];
  const seen = new Set<Drawing>();
  for (const roof of roofs)
    for (const face of roof.faces) {
      const bound = drawings.get(face);
      const d = (bound && whole?.get(bound)) ?? bound;
      if (!d || seen.has(d)) continue;
      seen.add(d);
      const width = span(d);
      if (
        !d.parts?.length ||
        d.side ||
        d.piece ||
        d.projection ||
        d.insets ||
        d.signs ||
        d.drive ||
        d.drives ||
        d.sheets ||
        porch(d) ||
        roof.pitch ||
        width < 4.4 ||
        face.use !== "residential" ||
        d.parts.filter((p) => p[0] === "window" || p[0] === "door").length <
          (2 * d.height) / 3.6
      )
        continue;
      result.push({
        drawing: d,
        width,
        year: face.year,
        reach: reach(d),
        stair: stairSide(d),
        middle: middle(d),
      });
    }
  return result;
}

/** Homes of another area whose map lies `shift` metres from this one. They lend, and stand on no wall here. */
export function abroad(lenders: Model[], [dx, dz]: readonly [number, number]): Model[] {
  const at = ([x, z]: [number, number]): [number, number] => [x + dx, z + dz];
  return lenders.map(({ drawing: d, ...m }) => ({
    ...m,
    middle: at(m.middle),
    drawing: { ...d, a: at(d.a), b: at(d.b), roof: -1, survey: undefined },
  }));
}

function numbers(text: string) {
  let state = 11;
  for (const c of text) state = (state * 31 + c.charCodeAt(0)) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

// Match width, height, age and room before the door, and prefer homes nearby.
export function match(
  options: Model[],
  face: Face,
  width: number,
  height: number,
  random: () => number,
  recent: Model[] = [],
  uses: Map<Model, number> = new Map(),
) {
  const [x, z] = middle(face);
  let best: Model | undefined,
    least = Infinity;
  for (const m of options) {
    // Nearly all are left out below for their width or height, which the plain ratio tells sooner than its logarithm.
    const across = width / m.width,
      up = height / m.drawing.height;
    if (across < 0.83 || across > 1.2 || up < 0.81 || up > 1.23) continue;
    const wide = Math.abs(Math.log(width / m.width)),
      tall = Math.abs(Math.log(height / m.drawing.height));
    if (wide > 0.18 || tall > 0.2 || m.reach > face.setback - 0.1) continue;
    const cost =
      wide * 7 +
      tall * 10 +
      Math.min(1.5, Math.abs((face.year || 1930) - (m.year || 1930)) / 25) +
      Math.min(0.8, Math.hypot(x - m.middle[0], z - m.middle[1]) / 1500) +
      // Keep any one home from filling the neighbourhood.
      (recent.includes(m) ? 1.6 : 0) +
      Math.min(3, (uses.get(m) ?? 0) / 25) +
      (face.seen?.stair && (face.seen.stair === "none") !== (m.stair === "none")
        ? 4
        : 0) +
      // A home on its own yard rarely lost its balconies and steps.
      (m.reach === 0.3 && face.setback > 1.5 ? 2.5 : 0) +
      random() * 1.3;
    if (cost < least) [best, least] = [m, cost];
  }
  return best;
}

// The materials of a home of about the same age and height, preferably nearby.
function akin(
  options: Model[],
  face: Face,
  height: number,
  random: () => number,
) {
  const [x, z] = middle(face);
  const cost = (m: Model) =>
    Math.abs(Math.log(height / m.drawing.height)) * 4 +
    Math.min(1.5, Math.abs((face.year || 1930) - (m.year || 1930)) / 25) +
    Math.min(0.8, Math.hypot(x - m.middle[0], z - m.middle[1]) / 1500) +
    random() * 1.3;
  let best: Drawing | undefined,
    least = Infinity;
  for (const m of options) {
    const c = cost(m);
    if (c < least) [best, least] = [m.drawing, c];
  }
  return best;
}

export function typicals(
  data: District,
  drawings: Drawings,
  // Fronts that already show a shop.
  taken: (face: Face) => boolean = () => false,
  whole?: Map<Drawing, Drawing>,
  /** Homes of another area that lend too, as `abroad` gives them. */
  more: Model[] = [],
): Typicals {
  const open = [...models(data.buildings, drawings, whole), ...more];
  const options = [...open, ...open.flatMap((m) => flush(m) ?? [])];
  const result: Typicals = new Map();
  if (!options.length) return result;
  const recent: Model[] = [];
  const uses = new Map<Model, number>();
  for (const roof of data.buildings) {
    if (roof.pitch) continue;
    for (const face of facades(roof)) {
      const width = span(face);
      if (
        drawings.has(face) ||
        face.side ||
        width < 4.4 ||
        !["residential", "other", "commercial"].includes(face.use) ||
        taken(face)
      )
        continue;
      const random = numbers(face.address || String(roof.id));
      const pick = (across: number) =>
        match(
          options,
          face,
          across,
          frontHeight(roof, face),
          random,
          recent,
          uses,
        );
      let sections: Section[] | undefined;
      const single = pick(width);
      if (single) {
        const { stair } = face.seen ?? {};
        const turned = random() < 0.5;
        const known = stair && stair !== "none" && single.stair !== "none";
        sections = [
          { model: single, mirror: known ? single.stair !== stair : turned },
        ];
      }
      // A long front is a row of the same home, every second one turned around.
      for (let n = 2; !sections && n <= 6 && width / n >= 5.2; n++) {
        const model = pick(width / n);
        const first = random() < 0.5;
        if (model)
          sections = Array.from({ length: n }, (_, i) => ({
            model,
            mirror: (i % 2 === 0) === first,
          }));
      }
      if (!sections) continue;
      const model = sections[0].model!;
      uses.set(model, (uses.get(model) ?? 0) + 1);
      recent.unshift(model);
      recent.length = Math.min(recent.length, 6);
      const drawing = painted(model.drawing, face.seen);
      result.set(face, {
        sections: sections.map(({ mirror }) => ({
          model: { ...model, drawing },
          mirror,
        })),
        brick: drawing.brick,
      });
    }
    // The narrow parts of a front take their materials from the home they belong to.
    const known = roof.faces.flatMap((f): [Face, Drawing][] => {
      const d = drawings.get(f) ?? result.get(f)?.sections[0].model?.drawing;
      return d ? [[f, d]] : [];
    });
    const parts = roof.faces.filter(
      (f) =>
        !drawings.has(f) &&
        !result.has(f) &&
        !f.side &&
        !taken(f) &&
        f.use === "residential" &&
        span(f) >= 0.6 &&
        span(f) <= 7,
    );
    const lots = new Map<string, Face[]>();
    for (const f of parts)
      lots.set(f.address, [...(lots.get(f.address) ?? []), f]);
    // A row of narrow homes under one roof was built together, so it shares its brick.
    const row =
      known[0]?.[1] ??
      (parts.length
        ? akin(
            open,
            parts[0],
            frontHeight(roof, parts[0]),
            numbers(String(roof.id)),
          )
        : undefined);
    for (const [address, faces] of lots) {
      const wide = known.find(([f]) => f.address === address);
      const near = wide?.[1] ?? row;
      if (!near) continue;
      const seen = wide ? undefined : faces[0].seen;
      // People enter where the front stands back, unless a wider part already has the doors.
      const entry = wide
        ? undefined
        : faces
            .filter((f) => span(f) >= 1.25)
            .sort((f, g) => g.setback - f.setback || span(f) - span(g))[0];
      for (const face of faces)
        result.set(face, {
          sections: [{ mirror: false }],
          brick: seen?.brick ?? near.brick,
          narrow: {
            like: near,
            seen,
            role: face === entry ? "doors" : "windows",
            room: face.setback,
          },
        });
    }
    // The side of a corner home gets a few plain windows in the materials of its front.
    for (const face of roof.faces) {
      if (!face.side || drawings.has(face) || result.has(face) || taken(face))
        continue;
      const own = (f: Face) => !f.side && f.address === face.address;
      const plans = roof.faces.filter(own).flatMap((f) => result.get(f) ?? []);
      const like =
        known.find(([f]) => own(f))?.[1] ??
        plans[0]?.narrow?.like ??
        known[0]?.[1] ??
        akin(open, face, frontHeight(roof, face), numbers(String(roof.id)));
      if (!like) continue;
      const count = Math.max(1, Math.round(span(face) / 3.6));
      result.set(face, {
        sections: Array.from({ length: count }, () => ({ mirror: false })),
        brick: like.brick,
        narrow: { like, role: "side", room: face.setback },
      });
    }
  }
  for (const roof of data.buildings) {
    for (const face of roof.faces ?? []) {
      const plan = result.get(face);
      if (plan) plan.returns = returnsAt(face, roof.faces);
    }
    shareWalls(roof.faces ?? [], drawings, result);
  }
  return result;
}

/** What `other` covers of a wall it stands in line with, in metres from its end `a`. */
function covered(face: Face, other: Face): [number, number] | undefined {
  const run = span(face),
    [x, z] = [0, 1].map((k) => (face.b[k] - face.a[k]) / run);
  const [p, q] = [other.a, other.b].map(([u, v]) => [
    (u - face.a[0]) * x + (v - face.a[1]) * z,
    (u - face.a[0]) * z - (v - face.a[1]) * x,
  ]);
  const inLine = Math.abs(p[1]) < 0.3 && Math.abs(q[1]) < 0.3 && q[0] > p[0];
  return inLine && Math.min(run, q[0]) - Math.max(0, p[0]) > 0.05 ? [p[0], q[0]] : undefined;
}

/** Two addresses can share a stretch of wall. It shows the home drawn from photos, or else the wider front. */
function shareWalls(faces: Face[], drawings: Drawings, plans: Typicals) {
  const rank = (f: Face) => (drawings.has(f) ? Infinity : span(f));
  const shown = faces.filter((f) => drawings.has(f) || plans.has(f)).sort((f, g) => rank(g) > rank(f) ? 1 : rank(g) < rank(f) ? -1 : 0);
  shown.forEach((face, i) => {
    const plan = plans.get(face);
    if (!plan) return;
    const run = span(face);
    let free: [number, number][] = [[0, run]];
    for (const other of shown.slice(0, i)) {
      const cut = covered(face, other);
      if (cut) free = free.flatMap(([l, r]): [number, number][] => [[l, Math.min(r, cut[0])], [Math.max(l, cut[1]), r]]).filter(([l, r]) => r > l);
    }
    const [l, r] = free.sort((p, q) => q[1] - q[0] - p[1] + p[0])[0] ?? [0, 0],
      left = r - l;
    if (left === run) return;
    if (left < 0.6) return void plans.delete(face);
    plan.stretch = [l / run, r / run];
    const count = Math.max(1, Math.round((plan.sections.length * left) / run)),
      { model } = plan.sections[0];
    plan.sections = plan.sections.slice(0, count);
    // A home squeezed into the corner of its wall would have slits for windows.
    if (model && left / count < 0.75 * model.width && left <= 7) {
      plan.sections = [{ mirror: false }];
      plan.narrow = { like: model.drawing, role: "windows", room: face.setback };
    }
  });
}

/** Ends where the wall folds in on another front of this roof. */
function returnsAt(face: Face, faces: Face[]): [boolean, boolean] {
  const dx = face.b[0] - face.a[0], dz = face.b[1] - face.a[1];
  const inside = ([x, z]: number[], [u, v]: number[], [a, b]: number[]) =>
    Math.hypot(x - u, z - v) < 0.05 && (a - u) * dz - (b - v) * dx > 0.3 * span(face);
  return [
    faces.some((f) => inside(face.a, f.b, f.a)),
    faces.some((f) => inside(face.b, f.a, f.b)),
  ];
}

/** A home that lends: complete from the start or as far as it is known, by itself or changed. */
type Lender = [home: number, complete: 0 | 1, flush: 0 | 1, brick: string, surface: number];
/** What one wall borrows, in numbers. */
export type Plan = [
  building: number,
  face: number,
  brick: string,
  mirrors: (0 | 1)[],
  lender: Lender,
  narrow: [role: string, room: number, brick: string, surface: number] | null,
  sides?: number[] | null,
  stretch?: [number, number],
];
const colours = (seen: Face["seen"]): [string, number] => [seen?.brick ?? "", seen?.surface ?? -1];
const seenAs = (brick: string, surface: number): Face["seen"] =>
  brick ? { brick, ...(surface < 0 ? {} : { surface }) } : undefined;

/** Writes down who borrows what, so that nobody has to compare the homes again. */
export function writePlans(
  data: District,
  plans: Typicals,
  homes: Drawing[],
  whole: Map<Drawing, Drawing>,
): Plan[] {
  const known = new Map<Drawing, [number, 0 | 1]>();
  homes.forEach((d, i) => {
    known.set(d, [i, 0]);
    const complete = whole.get(d);
    if (complete) known.set(complete, [i, 1]);
  });
  function lender(d: Drawing): Lender {
    const home = known.get(d);
    if (home) return [...home, 0, "", -1];
    const { of, flush, seen } = origins.get(d)!;
    const [i, complete, flat, ...paint] = lender(of);
    return [i, complete, flush ? 1 : flat, ...(seen ? colours(seen) : paint)];
  }
  return data.buildings.flatMap((roof, b) =>
    roof.faces.flatMap((face, k): Plan[] => {
      const plan = plans.get(face);
      if (!plan) return [];
      const { sections, brick, narrow: thin, sides, stretch } = plan;
      const lent = lender(thin?.like ?? sections[0].model!.drawing);
      return [[
        b,
        k,
        brick,
        sections.map(({ mirror }) => (mirror ? 1 : 0)),
        lent,
        thin ? [thin.role, thin.room, ...colours(thin.seen)] : null,
        ...(stretch ? [sides ?? null, stretch] : sides ? [sides] : []),
      ] as Plan];
    }),
  );
}

/** Reads the plans back. The drawings are looked up when a wall is drawn, and may come later. */
export function readPlans(
  data: District,
  plans: Plan[],
  homes: Drawing[],
  whole: Map<Drawing, Drawing>,
): Typicals {
  const made = new Map<string, Model>();
  function model([i, complete, flat, ...paint]: Lender): Model {
    const home = homes[i];
    if (!complete) return { ...plain, width: span(home), drawing: painted(home, seenAs(...paint)) };
    const key = [i, flat, ...paint].join();
    let found = made.get(key);
    if (!found) {
      const drawing = whole.get(home);
      if (!drawing) throw Error("Borrowed home unavailable: " + home.name);
      const own: Model = { ...plain, width: span(home), drawing };
      const stood = flat ? flush(own)! : own;
      found = { ...stood, drawing: painted(stood.drawing, seenAs(...paint)) };
      made.set(key, found);
    }
    return found;
  }
  return new Map(
    plans.map(([b, k, brick, mirrors, lender, thin, sides, stretch]): [Face, Typical] => [
      data.buildings[b].faces[k],
      {
        brick,
        returns: returnsAt(data.buildings[b].faces[k], data.buildings[b].faces),
        sections: mirrors.map((mirror) => ({
          mirror: mirror > 0,
          get model() {
            return thin ? undefined : model(lender);
          },
        })),
        ...(thin
          ? {
              narrow: {
                get like() {
                  return model(lender).drawing;
                },
                role: thin[0] as Narrow["role"],
                room: thin[1],
                seen: seenAs(thin[2], thin[3]),
              },
            }
          : {}),
        ...(sides ? { sides } : {}),
        ...(stretch ? { stretch } : {}),
      },
    ]),
  );
}
// What only matters while homes are compared.
const plain = { year: 0, reach: 0, stair: "none", middle: [0, 0] } satisfies Partial<Model>;

const swapped: Record<string, number | string> = {
  left: "right",
  right: "left",
};

// Stretch a drawing onto another wall, from `from` to `to` along the face.
export function fitted(
  { drawing: d, width }: Model,
  mirror: boolean,
  name: string,
  a: [number, number],
  b: [number, number],
  height: number,
): Drawing {
  const wide = Math.hypot(a[0] - b[0], a[1] - b[1]) / width,
    tall = height / d.height,
    side = mirror ? -1 : 1;
  const point = ([x, y, z]: XYZ): XYZ => [x * wide * side, y * tall, z];
  const ends = (l: number, r: number): [number, number] =>
    mirror ? [-r * wide, -l * wide] : [l * wide, r * wide];
  return {
    ...lentFronts(d, name, wide, tall, mirror),
    name,
    roof: d.roof,
    a,
    b,
    height,
    brick: d.brick,
    iron: d.iron,
    surface: d.surface,
    path: d.path,
    paths: d.paths,
    rampRails: d.rampRails,
    wall: d.wall.map(([l, r, y0, y1, tint, front, back, turn, surface]) => [
      ...ends(l, r),
      y0 * tall,
      y1 * tall,
      tint,
      front ?? undefined,
      back ?? undefined,
      turn ? turn * side : undefined,
      surface ?? undefined,
    ]),
    boxes: d.boxes.map(([x, y, z, w, h, depth, color, tilt, turn, surface]) => [
      x * wide * side,
      y * tall,
      z,
      w * wide,
      h * tall,
      depth,
      color,
      tilt,
      turn ? turn * side : turn,
      surface,
    ]),
    rods: d.rods.map(([p, q, ...look]) => [point(p), point(q), ...look]),
    flight: d.flight.map(([p, q]) =>
      mirror ? [point(q), point(p)] : [point(p), point(q)],
    ),
    yard: d.yard?.map(([kind, l, r, ...look]) => [
      kind,
      ...ends(l, r),
      ...look,
    ]),
    parts: d.parts?.map(([kind, b0, b1, r0, r1, ...rest]) => {
      if (kind === "rail" || kind === "post") {
        const v = rest as number[];
        return [
          kind,
          b0,
          b1,
          r0,
          r1,
          ...point([v[0], v[1], v[2]]),
          ...point([v[3], v[4], v[5]]),
          ...rest.slice(6),
        ];
      }
      const [x, y, z, w, h, turn] = rest as number[];
      const look = rest.slice(6);
      // A sidelight changes sides with its home.
      if (mirror && kind === "door" && look.length > 9)
        look.splice(9, 1, swapped[look[9]] ?? look[9]);
      const tallness = ["deck", "cap", "plant"].includes(kind) ? h : h * tall;
      return [
        kind,
        b0,
        b1,
        r0,
        r1,
        x * wide * side,
        y * tall,
        z,
        w * wide,
        tallness,
        turn * side,
        ...look,
      ];
    }),
  };
}

export function typicalDrawings(face: Face, plan: Typical, height: number) {
  const n = plan.sections.length;
  const dx = face.b[0] - face.a[0],
    dz = face.b[1] - face.a[1];
  // Deep windows need room before the plain front that the city keeps for the distance.
  const out = 0.13 / Math.hypot(dx, dz);
  const [from, to] = plan.stretch ?? [0, 1];
  const at = (share: number): [number, number] => {
    const f = from + (to - from) * share;
    return [face.a[0] + dx * f + dz * out, face.a[1] + dz * f - dx * out];
  };
  return plan.sections.map(({ model, mirror }, i) => {
    const place = [
      `${face.address} ${i}`,
      at(i / n),
      at((i + 1) / n),
      height,
    ] as const;
    const drawing = model
      ? fitted(model, mirror, ...place)
      : narrow(
          {
            ...plan.narrow!,
            like: painted(plan.narrow!.like, plan.narrow!.seen),
          },
          ...place,
        );
    // A borrowed wall sits 13 cm forward, then its glazing and trim project another 21 cm plus a 10 cm lip.
    const a = i === 0 && plan.returns?.[0], b = i === n - 1 && plan.returns?.[1];
    const fittedRoof = a || b ? roofWithinLot(drawing, b ? 0.45 : 0, a ? 0.45 : 0) : drawing;
    return withinLot(fittedRoof, plan.sides?.[i] ?? 0);
  });
}

type Level = (x: number, z: number) => number;
/** A front stops at the roof the city measured, wherever the street slopes. */
const rise = (roof: Roof, face: Face, ground: Level, base: Level) =>
  base(...roof.center) + frontHeight(roof, face) - ground(...middle(face));

/** The borrowed drawings that have a shop at street level. */
export function borrowedShops(
  data: District,
  plans: Typicals,
  ground: Level,
  base: Level,
) {
  return data.buildings.flatMap((roof) =>
    facades(roof).flatMap((face) => {
      const plan = plans.get(face);
      return plan?.sections.some((s) => s.model?.drawing.fronts?.length)
        ? typicalDrawings(face, plan, rise(roof, face, ground, base))
        : [];
    }),
  );
}

// The borrowed homes of one square, ready for `facadeMeshes`.
export function borrowed(
  data: District,
  plans: Typicals,
  ground: Level,
  base: Level,
) {
  const squares = new Map<string, [Face, Typical, number][]>();
  let across = 0;
  return (x: number, z: number, size: number) => {
    if (across !== size) {
      across = size;
      squares.clear();
      for (const roof of data.buildings)
        for (const face of facades(roof)) {
          const plan = plans.get(face);
          if (!plan) continue;
          const at = middle(face);
          const key = at.map((v) => Math.floor(v / size)).join("/");
          if (!squares.has(key)) squares.set(key, []);
          squares.get(key)!.push([face, plan, rise(roof, face, ground, base)]);
        }
    }
    return (squares.get(x + "/" + z) ?? []).flatMap((row) =>
      typicalDrawings(...row),
    );
  };
}
