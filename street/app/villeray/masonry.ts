import * as T from "three";
import { stagger } from "./apart.ts";
import { wallRing, type Drawing, type Drawings } from "./facades.ts";
import {
  along,
  around,
  atStreet,
  backWall,
  block,
  distance,
  facades,
  frontHeight,
  height,
  inside,
  roofY,
  shellHoles,
  type District,
  type Face,
  type Point,
  type Roof,
} from "./geo.ts";
import type { Elevations } from "./observations.ts";
import { Panels, sunk, Walls } from "./panels.ts";
import { coverOf } from "./skyline.ts";
import {
  area,
  heights,
  layRoof,
  numbers,
  parapet,
  region,
  overhung,
  roomRings,
  Sheets,
  unitRing,
  type RoofRecords,
  type Thing,
  type Volume,
} from "./roofs.ts";
import { pavementHeight, sidewalkRise } from "./slabs.ts";
import { typicalDrawings, type Typicals } from "./typical.ts";
import {
  Dresser,
  onRoof,
  rearTone,
  useOf,
  wallTone,
  weathered,
  type Door,
  type Wall,
} from "./walls.ts";

// The walls that carry a ridge turn where the roof does.
function split(b: Roof, a: Point, d: Point): Point[] {
  const p = b.pitch;
  if (!p) return [a];
  const offset = ([x, z]: Point) =>
    (x - p.center[0]) * p.axis[0] + (z - p.center[1]) * p.axis[1];
  const s = offset(a),
    e = offset(d);
  if (s * e >= 0) return [a];
  const t = s / (s - e);
  return [a, [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]];
}

type Set = { walls: Walls; roofs: Sheets; panels: Panels; far: Panels };
const fresh = (): Set => ({
  walls: new Walls(),
  roofs: new Sheets(),
  panels: new Panels(),
  far: new Panels(),
});

type Line = { a: Point; b: Point };
/** Finds how far from a wall the nearest street front of any home stands before it: 10 m where there is none. */
export const frontsBefore = (buildings: Roof[]) => linesBefore(buildings.flatMap((b) => (b.modelled ? [] : facades(b))));

/** The same for back lanes, on which nothing stands that hangs on a home. A wall may reach into one, and then there is no room at all. */
export function lanesBefore(lanes: Point[][]) {
  // Short pieces, since a line is looked up by its middle.
  const before = linesBefore(
    lanes.flatMap((ring) =>
      ring.flatMap((a, i): Line[] => {
        const b = ring[(i + 1) % ring.length],
          n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)),
          at = (k: number): Point => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        return Array.from({ length: n }, (_, k) => ({ a: at(k), b: at(k + 1) }));
      }),
    ),
    true,
  );
  const boxes = lanes.map((ring) => [0, 1].flatMap((k) => [Math.min(...ring.map((p) => p[k])), Math.max(...ring.map((p) => p[k]))]));
  return (p: Point, q: Point, out: Point) => {
    for (const t of [0.05, 0.5, 0.95]) {
      const [x, z] = [0, 1].map((k) => p[k] + (q[k] - p[k]) * t + out[k] * 0.06);
      if (lanes.some((ring, i) => x > boxes[i][0] && x < boxes[i][1] && z > boxes[i][2] && z < boxes[i][3] && inside([x, z], [ring]))) return 0;
    }
    return before(p, q, out);
  };
}

/** `corners` also counts a line that only comes up beside the end of the wall. */
function linesBefore(lines: Line[], corners = false) {
  const cell = 16,
    far = 10,
    squares = new Map<number, Line[]>();
  const key = (x: number, z: number) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  for (const f of lines) {
    const at = key((f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2);
    const known = squares.get(at);
    if (known) known.push(f);
    else squares.set(at, [f]);
  }
  return (p: Point, q: Point, out: Point) => {
    const run = Math.hypot(q[0] - p[0], q[1] - p[1]),
      way = [(q[0] - p[0]) / run, (q[1] - p[1]) / run];
    const [mx, mz] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let least = far;
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        for (const f of squares.get(key(mx + i * cell, mz + j * cell)) ?? []) {
          // Along the wall and away from it, for both ends of the front.
          const [[u1, v1], [u2, v2]] = [f.a, f.b].map(([x, z]) => [
            (x - p[0]) * way[0] + (z - p[1]) * way[1],
            (x - p[0]) * out[0] + (z - p[1]) * out[1],
          ]);
          // A front around the corner looks away from what stands before this wall.
          if (!corners && Math.max(v1, v2) < 0.3 && (Math.min(u1, u2) < 0.15 || Math.max(u1, u2) > run - 0.15)) continue;
          const at = (u: number) => (u2 === u1 ? undefined : (u - u1) / (u2 - u1));
          // Where it goes through the line of the wall itself, there is no room at all.
          const through = v1 < 0 !== v2 < 0 ? v1 / (v1 - v2) : undefined;
          const cuts = [0, 1, at(0), at(run), through].filter((t): t is number => t !== undefined && t >= 0 && t <= 1);
          for (const t of cuts) {
            const u = u1 + (u2 - u1) * t,
              v = v1 + (v2 - v1) * t;
            if (u > -0.05 && u < run + 0.05 && v > -0.05) least = Math.min(least, Math.max(0, v));
          }
        }
    return least;
  };
}

/** Builds the walls, roofs and openings of buildings, by their place in the district. */
export function masonry(
  data: District,
  records: RoofRecords,
  elevations: Elevations,
  drawings: Drawings,
  borrowed: Typicals,
  phone: boolean,
  inspectGallery?: (wall: string, parts: Thing[]) => void,
) {
  const tightYards = new Set(data.tightYards);
  const step = (x: number, z: number) =>
    pavementHeight(data.heights, x, z) + sidewalkRise;
  const known: Volume[][] = [];
  /** What the shell of a building is made of. Asked once the drawings of its homes are here. */
  const volumes = (owner: number) => (known[owner] ??= volumesOf(data.buildings[owner], owner));
  function volumesOf(b: Roof, owner: number): Volume[] {
    if (b.modelled) return [];
    const base = height(data.heights, ...b.center);
    const at = (
      h: number,
      rings: Point[][],
      layer: Volume["layer"],
    ): Volume => ({
      roof: b,
      owner,
      base,
      h,
      rings,
      layer,
    });
    const sectioned = b.faces.some((f) => drawings.get(f)?.remaining);
    if (!sectioned) {
      if (b.homes) return b.homes.map(({ h, rings }) => at(h, rings, "always"));
      const ring = wallRing(b, drawings);
      return [
        at(
          b.h,
          ring === b.rings[0] ? b.rings : [ring, ...b.rings.slice(1)],
          "always",
        ),
      ];
    }
    // The municipal shell can represent several homes of unequal height.
    const list = [
      at(b.h, [wallRing(b, drawings), ...b.rings.slice(1)], "plain"),
    ];
    for (const fit of new Set(b.faces.flatMap((f) => drawings.get(f) ?? []))) {
      if (!fit.upper || b.pitch) continue;
      const top = step(...atStreet(fit.a, fit.b, 0)) + fit.height - 0.14;
      list.push(at(top - base, fit.upper, "read"));
      for (const [k, rings] of (fit.remaining ?? []).entries())
        list.push(at(fit.levels?.[k] ?? b.h, rings, "read"));
    }
    return list;
  }
  let above: ReturnType<typeof heights> | undefined;
  const modelled = overhung(data.buildings.filter((b) => b.modelled));

  /** The brick of the front nearest to a place. */
  const brickOf = (b: Roof) => {
    const bricks = facades(b).flatMap((f): [Face, T.Color][] => {
      const own = drawings.get(f)?.brick ?? borrowed.get(f)?.brick;
      return own ? [[f, weathered(own, 0.6)]] : [];
    });
    const usual = wallTone(b, 0).color;
    return (x: number, z: number) => {
      let least = Infinity,
        found = usual;
      for (const [f, own] of bricks) {
        const away = distance(f, x, z);
        if (away < least) [least, found] = [away, own];
      }
      return found;
    };
  };
  type Edge = { a: Point; d: Point; run: number; out: Point };
  const edges = (b: Roof, rings: Point[][]) =>
    rings.flatMap((ring, hole) => {
      const turn = Math.sign(area(ring)) * (hole ? -1 : 1);
      const points = b.pitch
        ? ring.flatMap((a, j) => split(b, a, ring[(j + 1) % ring.length]))
        : ring;
      return points.flatMap((a, j): Edge[] => {
        const d = points[(j + 1) % points.length];
        const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
        if (run < 0.01) return [];
        return [
          {
            a,
            d,
            run,
            out: [((d[1] - a[1]) / run) * turn, (-(d[0] - a[0]) / run) * turn],
          },
        ];
      });
    });
  /** Places along an edge of a volume, on the face of its wall. Walls meet at the corners. */
  const wallOf = ({ proud = 0 }: Volume, { a, d, run, out }: Edge) => (t: number): Point => {
    const along = t <= 0 ? -proud : t >= run ? run + proud : t;
    return [0, 1].map((i) => a[i] + ((d[i] - a[i]) * along) / run + out[i] * proud) as Point;
  };
  const top = (v: Volume, p: Point) =>
    v.base + (v.roof.pitch ? roofY(v.roof, p) : v.h);

  function plainly(i: number, set: Set, v: Volume) {
    const b = v.roof,
      home = useOf(b) === "home";
    const beside = brickOf(b);
    const usual = wallTone(b, 0);
    const looks = facades(b).length
      ? undefined
      : home
        ? rearTone(usual.color, b.id * 101)
        : usual;
    for (const edge of edges(b, v.rings)) {
      const { a, d, run, out } = edge,
        at = wallOf(v, edge);
      const { color, surface } = looks ?? {
        color: beside((a[0] + d[0]) / 2, (a[1] + d[1]) / 2),
        surface: usual.surface,
      };
      const foot =
        Math.min(
          v.base,
          height(data.heights, ...a),
          height(data.heights, ...d),
        ) - sunk;
      set.walls.add(at(0), at(run), foot, top(v, a), top(v, d), out, color, surface, true);
    }
    layRoof(v, records[b.id], set.roofs);
  }

  /** How far open ground goes before a wall until the first street front that a home shows there. */
  let nearFronts: ReturnType<typeof frontsBefore> | undefined,
    nearLanes: ReturnType<typeof lanesBefore> | undefined;
  /** How far a gallery can come out from a wall: up to the front of another home, or the lane that others drive through. */
  const toLane = (p: Point, q: Point, out: Point) => (nearLanes ??= lanesBefore(data.lanes ?? []))(p, q, out),
    openGround = (p: Point, q: Point, out: Point) => Math.min((nearFronts ??= frontsBefore(data.buildings))(p, q, out), toLane(p, q, out));

  function dress(i: number, set: Set, things: Thing[], doors: Door[]) {
    const b = data.buildings[i];
    const y = height(data.heights, ...b.center);
    const use = useOf(b),
      usual = wallTone(b, 0),
      faces = facades(b),
      beside = brickOf(b);
    const make = new Dresser(set.panels, things, doors);
    const units = (records[b.id]?.u ?? []).map((u) =>
      region([unitRing(u, b.center)]),
    );
    // The stretches of a wall that belong to different homes.
    const homes = ({
      a,
      d,
      run,
      out,
    }: Edge): [from: number, to: number, unit: number][] => {
      const unitAt = (t: number) =>
        units.findIndex((holds) =>
          holds(
            a[0] + (d[0] - a[0]) * t - out[0] * 0.4,
            a[1] + (d[1] - a[1]) * t - out[1] * 0.4,
          ),
        );
      if (units.length < 2 || run < 4)
        return [[0, run, Math.max(0, units.length > 1 ? unitAt(0.5) : 0)]];
      const spans: [number, number, number][] = [];
      const n = Math.ceil(run / 0.6);
      for (let k = 0; k < n; k++) {
        const unit = unitAt((k + 0.5) / n);
        const last = spans.at(-1);
        if (last && (unit === last[2] || unit < 0 || last[1] - last[0] < 1.6))
          last[1] = ((k + 1) * run) / n;
        else
          spans.push([(k * run) / n, ((k + 1) * run) / n, Math.max(0, unit)]);
      }
      return spans;
    };
    const recessed = faces.flatMap((f) => {
      const d = drawings.get(f);
      return d?.insets?.length ? [d] : [];
    });
    const gate = Math.floor(numbers(b.id)() * 4);
    for (const v of volumes(i)) {
      if (v.layer === "plain") continue;
      layRoof(v, records[b.id], set.roofs, {
        above: above!,
        things,
        closed: modelled,
      });
      for (const [j, edge] of edges(b, v.rings).entries()) {
        const { a, d, run, out } = edge;
        const front = faces.some(
          (f) => along(f.a, f.b, a, d) || along(a, d, f.a, f.b),
        );
        const back = use === "home" && run > 1.3 && backWall(a, d, out, faces);
        const at = wallOf(v, edge);
        for (const [from, to, unit] of front ? [[0, run, 0]] : homes(edge)) {
          const p = at(from),
            q = at(to),
            [mx, mz] = at((from + to) / 2);
          const seed = b.id * 101 + unit;
          const { color, surface } = front
            ? { color: beside(mx, mz), surface: usual.surface }
            : use === "home"
              ? rearTone(beside(mx, mz), seed)
              : usual;
          const y1 = top(v, p),
            y2 = top(v, q);
          const low =
            Math.min(
              y,
              height(data.heights, ...p),
              height(data.heights, ...q),
            ) - sunk;
          // A recess in a drawn front needs the same opening in the solid building behind it.
          const holes = recessed.length ? shellHoles(p, q, recessed, step) : [];
          if (!holes.length)
            set.walls.add(p, q, low, y1, y2, out, color, surface, true);
          else
            for (const [u, w, bottom, left, right] of around(
              to - from,
              low,
              y1,
              y2,
              holes,
            ))
              set.walls.add(
                at(from + u),
                at(from + w),
                bottom,
                left,
                right,
                out,
                color,
                surface,
                bottom === low,
              );
          if (front || run < 0.7) continue;
          const beyond = (n: number) =>
            above!(mx + out[0] * n, mz + out[1] * n, v.layer);
          const foot = height(
            data.heights,
            mx + out[0] * 0.6,
            mz + out[1] * 0.6,
          );
          const next = beyond(0.35);
          if (next > Math.min(y1, y2) - 1.2) continue;
          const wall: Wall = {
            a: p,
            b: q,
            out,
            foot,
            color,
            surface,
            top: Math.min(y1, y2),
            clear: next > foot ? next + 0.4 : -Infinity,
            seed: seed * 7 + j,
            room: Math.min(
              [0.7, 1.3, 1.9, 2.6, 3.5, 5, 7].find(
                (n) => beyond(n) > foot + 1.4,
              ) ?? 10,
              back || use === "tower" ? openGround(p, q, out) : 10,
            ),
            lane: use === "works" ? toLane(p, q, out) : undefined,
          };
          if (use === "shed") {
            // Garages open on the lane behind them.
            const lane = records[b.id]?.g;
            make.shed(
              wall,
              lane === undefined
                ? j === gate && wall.room > 3
                : out[0] * Math.cos(lane) + out[1] * Math.sin(lane) > 0.8,
            );
          } else if (use === "school") make.school(wall, false);
          else if (use === "works") make.works(wall, false);
          else if (use === "shop") make.shop(wall, false);
          else if (use === "tower") make.tower(wall);
          else if (back) {
            const id = [b.id, v.layer, j, unit, from.toFixed(2)].join("/");
            const start = things.length;
            make.rear(wall, wall.clear < foot && !tightYards.has(id));
            if (inspectGallery && things.length > start) inspectGallery(id, things.slice(start));
          } else make.side(wall);
        }
      }
    }
    const rooms = records[b.id]?.rooms ?? [];
    for (const [k, ring] of roomRings(b, records[b.id]).entries()) {
      const [x, z, , , , rise, level] = rooms[k];
      // The roof that the survey saw around the room; without it there is nothing to stand on.
      const under = volumes(i).find(
        (v) =>
          v.layer !== "plain" &&
          Math.abs(v.h - level) < 1.6 &&
          ring.every((p) => region(v.rings)(...p)),
      );
      if (!under || b.pitch) continue;
      const deck = under.base + under.h - parapet(b, under.h),
        high = under.h + rise;
      const look =
        use === "home"
          ? rearTone(beside(b.center[0] + x, b.center[1] + z), b.id * 101 + k)
          : usual;
      const room: Volume = { ...under, h: high, rings: [ring], rim: 0.08 };
      layRoof(room, undefined, set.roofs, { above: above!, things: [] });
      const sides = edges(b, [ring]);
      const ways = sides.map(({ a, d, out }) => {
        const p: Point = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
        return [1, 2, 3, 4.5, 6].findIndex(
          (n) => !region(under.rings)(p[0] + out[0] * n, p[1] + out[1] * n),
        );
      });
      const widest = ways.reduce(
        (best, n, j) =>
          (n < 0 ? 9 : n) > (ways[best] < 0 ? 9 : ways[best]) ? j : best,
        0,
      );
      for (const [j, { a, d, out }] of sides.entries()) {
        const roofline = under.base + high;
        set.walls.add(
          a,
          d,
          deck - 0.05,
          roofline,
          roofline,
          out,
          look.color,
          look.surface,
        );
        make.rooftop(
          {
            a,
            b: d,
            out,
            foot: deck,
            top: roofline,
            clear: -Infinity,
            ...look,
            seed: b.id * 131 + k * 7 + j,
            room: onRoof,
          },
          j === widest,
          use === "home",
        );
      }
    }
    const met = new Set<Drawing>();
    for (const f of faces) {
      const mid = atStreet(f.a, f.b, 0),
        before = atStreet(f.a, f.b, 1);
      const out: Point = [before[0] - mid[0], before[1] - mid[1]];
      const h = frontHeight(b, f);
      const plan = borrowed.get(f),
        drawing = drawings.get(f);
      const shift = (p: Point): Point => [
        p[0] + out[0] * 0.07,
        p[1] + out[1] * 0.07,
      ];
      const wall: Wall = {
        a: shift(f.a),
        b: shift(f.b),
        out,
        foot: step(...atStreet(f.a, f.b, 0.3)),
        top: y + h,
        clear: -Infinity,
        color: plan
          ? weathered(plan.brick, 0.6)
          : f.use === b.use
            ? usual.color
            : wallTone({ ...b, use: f.use }, 1).color,
        surface: plan ? 1 : usual.surface,
        seed: b.id * 7 + Math.round(f.a[0] * 3 + f.a[1]),
        room: Math.max(0, Math.min(f.setback, toLane(f.a, f.b, out))),
      };
      if (drawing) {
        if (met.has(drawing)) continue;
        met.add(drawing);
        new Dresser(set.far, []).drawn(
          drawing,
          {
            ...wall,
            color: weathered(drawing.brick, 0.6),
            surface: Math.min(11, drawing.surface ?? 1),
            foot: step(...atStreet(drawing.a, drawing.b, 0)),
          },
          false,
        );
        continue;
      }
      if (elevations.has(f)) continue;
      set.walls.add(
        wall.a,
        wall.b,
        y - sunk,
        y + h - 0.15,
        y + h - 0.15,
        out,
        wall.color,
        wall.surface,
        true,
      );
      if (plan) {
        for (const home of typicalDrawings(f, plan, y + h - wall.foot))
          make.drawn(
            home,
            { ...wall, foot: step(...atStreet(home.a, home.b, 0)) },
            true,
          );
        continue;
      }
      const kind = useOf({ ...b, use: f.use });
      if (kind === "school") make.school(wall, true);
      else if (kind === "works") make.works(wall, true, !f.shop);
      else if (kind === "shop") make.shop(wall, true);
      else if (kind === "tower") make.tower(wall);
      else if (kind === "shed") make.shed(wall, true);
      else make.street(wall);
    }
  }

  // The shapes travel to the page, which knows its materials by these names.
  const named = (name: string) => Object.assign(new T.Material(), { name });
  const materials = {
    walls: named("walls"),
    roofs: named("roofs"),
    panels: named("panels"),
  };
  function meshes(set: Set) {
    const group = new T.Group();
    const add = (meshes: T.Mesh[], name: string, group: T.Group) => {
      for (const mesh of meshes) {
        mesh.name = name;
        mesh.receiveShadow = true;
        mesh.castShadow = name === "walls" || name === "roofs";
        group.add(mesh);
      }
    };
    if (set.walls.count) add(set.walls.meshes(materials.walls), "walls", group);
    if (set.roofs.owners.length)
      add(
        set.roofs.meshes(materials.roofs, block / (phone ? 2 : 1)),
        "roofs",
        group,
      );
    if (set.panels.count)
      add(set.panels.meshes(materials.panels), "panels", group);
    if (set.far.count) {
      // A group of its own, since the meshes show themselves whenever they come into view.
      const far = new T.Group();
      far.name = "far";
      add(set.far.meshes(materials.panels), "far", far);
      group.add(far);
    }
    return group;
  }
  /** The buildings of each block. */
  const places = new Map<string, number[]>();
  data.buildings.forEach((b, i) => {
    if (b.modelled) return;
    const key = b.center.map((n) => Math.floor(n / block)).join(" ");
    if (!places.has(key)) places.set(key, []);
    places.get(key)!.push(i);
  });
  /** The buildings of a block and those around it, which its walls and roofs may meet. */
  const beside = (key: string) => {
    const [x, z] = key.split(" ").map(Number);
    return [-1, 0, 1].flatMap((i) =>
      [-1, 0, 1].flatMap((j) => places.get(`${x + i} ${z + j}`) ?? []),
    );
  };
  /** What stands in and around a block. */
  function* solidsNear(key: string) {
    for (const v of beside(key).flatMap(volumes))
      if (v.layer !== "plain") yield { rings: v.rings, top: (x: number, z: number) => top(v, [x, z]) };
  }
  function dressed(key: string) {
    const solids = beside(key).flatMap(volumes);
    above = heights(solids);
    stagger(solids);
    const set = fresh(),
      things: Thing[] = [],
      doors: Door[] = [];
    for (const i of places.get(key)!) dress(i, set, things, doors);
    return { set, things, doors };
  }
  return {
    places: [...places.keys()],
    /** Plain walls under their true roofs. */
    plain(key: string) {
      const set = fresh();
      stagger(places.get(key)!.flatMap(volumes));
      for (const i of places.get(key)!)
        for (const v of volumes(i)) if (v.layer !== "plain") plainly(i, set, v);
      return meshes(set);
    },
    /** With parapets, windows, galleries and what stands on the roofs. */
    full(key: string) {
      const { set, things } = dressed(key),
        [i, j] = key.split(" ").map(Number);
      return { group: meshes(set), things, cover: coverOf(i, j, solidsNear(key)) };
    },
    /** Only what hangs on the walls and stands on the roofs, for those who draw nothing. */
    things: (key: string) => dressed(key).things,
    /** The same with the doors in the walls, which something has to lead to. */
    backs(key: string) {
      const { things, doors } = dressed(key);
      return { things, doors };
    },
    /** The city's own records, without anything read from photographs. */
    municipal() {
      const set = fresh();
      stagger(data.buildings.flatMap((_, i) => volumes(i)));
      data.buildings.forEach((_, i) =>
        volumes(i).forEach((v) => v.layer !== "read" && plainly(i, set, v)),
      );
      return meshes(set);
    },
  };
}
