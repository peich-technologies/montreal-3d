// Turns the map into solid boxes, each with its kind and whose it is.
import { files } from "../here.mjs";
import * as T from "three";
import { readFileSync } from "node:fs";
import { edgesOf, sunkIn } from "./outline.mjs";
import { shared, code, read } from "./world.mjs";

const { frontageFrame, strides, yardRuns, yardRun, firstContact } = code;
/** A colour that stands for glass or a mark on a wall is no thing of its own. */
const thin = 0.03;

/** The parts of one front, drawn or borrowed. */
export function front(solids, d, owner, { data, ground, step }) {
  const at = frontageFrame(d, step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2));
  const e = at.elements,
    across = Math.atan2(-e[2], e[0]);
  const world = ([x, y, z]) => [e[0] * x + e[8] * z + e[12], y + e[13], e[2] * x + e[10] * z + e[14]];
  const name = (what) => `${d.name} ${what}`;
  const box = (kind, x, y, z, w, h, deep, yaw = 0, what = kind) => {
    const [a, b, c] = world([x, y, z]);
    solids.upright(kind, owner, [a, b - h / 2, c], [w, h, deep], across + yaw, name(what));
  };
  const bar = (kind, p, q, thick, tall, what = kind) => solids.bar(kind, owner, world(p), world(q), thick, tall, name(what));
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]);
  const spent = new Set();
  for (const [n, [kind, b0, b1, , , ...rest]] of (d.parts ?? []).entries()) {
    for (let i = b0; i < b1; i++) spent.add(i);
    const what = `${kind} ${n}`;
    if (kind === "rail") {
      const [x, y, z, u, v, w, tall] = rest;
      bar("rail", [x, y + tall / 2 + 0.04, z], [u, v + tall / 2 + 0.04, w], 0.04, tall - 0.06, what);
    } else if (kind === "post") {
      const [x, y, z, u, v, w] = rest;
      bar("post", [x, y - 0.06, z], [u, v + 0.05, w], 0.07, 0.07, what);
    } else {
      const [x, y, z, w, h, yaw] = rest,
        c = Math.cos(yaw || 0),
        s = Math.sin(yaw || 0);
      /** A part whose back is at `from` and whose front is at `to`, before the wall. */
      const deep = (as, from, to, low = y - h / 2, high = y + h / 2) =>
        box(as, x + (s * (from + to)) / 2, (low + high) / 2, z + (c * (from + to)) / 2, w, high - low, to - from, yaw || 0, what);
      if (kind === "window") deep("window", -0.02, 0.06);
      else if (kind === "door") deep("door", -0.02, 0.06);
      else if (kind === "deck") deep("deck", 0.02, rest[6], y - Math.max(0.16, h), y);
      else if (kind === "cornice") deep("cornice", 0, 0.3, y - 0.6, y);
      else if (kind === "cap") deep("cap", -0.3, 0.1, y - 0.1, y + 0.03);
      else if (kind === "fixture" && rest[6] === "air_conditioner") deep("cooler", 0, 0.41);
    }
  }
  d.boxes.forEach(([x, y, z, w, h, deep, , tilt, turn], i) => {
    if (spent.has(i) || paths.has(i) || Math.min(w, deep) < thin || z + deep / 2 < 0.25) return;
    if (tilt) {
      // The cloth over a shop falls to the street, from as high as its back is to as low as its front.
      const [c, k] = [Math.cos(tilt), Math.abs(Math.sin(tilt))];
      for (const end of [-0.25, 0.25]) box("awning", x, y - Math.sin(tilt) * end * deep, z + c * end * deep, w, h * c + (deep * k) / 2, (deep * c) / 2, turn || 0, `awning ${i}`);
      return;
    }
    if (h < thin) return;
    box("porch", x, y, z, w, h, deep, turn || 0, `box ${i}`);
  });
  for (const [l, r, b, t, , far, back, turn] of d.wall)
    if (far > 0.1 && !turn) box("bay", (l + r) / 2, (b + t) / 2, (far + Math.max(0, back ?? 0)) / 2, r - l, t - b, far - Math.max(0, back ?? 0));
  for (const [n, { a, b }] of strides(d).entries()) {
    const mid = (p, q) => p.map((v, k) => (v + q[k]) / 2);
    const wide = Math.hypot(...a[0].map((v, k) => v - a[1][k])) + Math.hypot(...b[0].map((v, k) => v - b[1][k]));
    bar("tread", mid(...a), mid(...b), wide / 2 - 0.02, 0.05, `step ${n}`);
    for (const k of [0, 1]) {
      const lift = ([x, y, z]) => [x, y + 0.55, z];
      bar("hand", lift(a[k]), lift(b[k]), 0.03, 0.8, `hand ${n}`);
    }
  }
  for (const part of d.yard ?? [])
    for (const [p, q] of yardRuns(part, d, at, data, ground)) {
      const run = yardRun(part, at, p, q),
        up = ([x, y, z]) => [x, y + run.tall / 2 + 0.05, z];
      if (run.kind === "hedge") {
        const back = ([x, y, z]) => [x - 0.3 * e[8], y, z - 0.3 * e[10]];
        solids.bar("yard hedge", owner, up(back(run.p)), up(back(run.q)), 0.5, run.tall - 0.05, name("hedge"));
      } else solids.bar("yard fence", owner, up(run.p), up(run.q), run.kind === "low_wall" ? 0.2 : 0.05, run.tall - 0.05, name(run.kind));
    }
  // Close by, a front brings the plants that its photo showed.
  const plants = (d.parts ?? []).flatMap(([kind, , , , , x, , , w, h, , what, color, depth]) => (kind === "plant" ? [[what, x, w, h, color, depth]] : []));
  const contact = (u) => firstContact(data.walk, at, u);
  for (const { at: [u, y, v], w, h, shape } of code.arrange({ ...d, plants }, contact, (u, v) => {
    const [x, , z] = world([u, 0, v]);
    return ground(x, z) - e[13];
  }))
    if (shape === "leaf" || shape === "box") box("shrub", u, y + h / 2, v, w * 0.8, h * 0.9, w * 0.8);
}

/** The galleries and stairs behind the homes, and whatever else hangs on their walls or stands on their roofs. */
export function rears(solids, { data, bound, plans }) {
  const { places, full } = code.masonry(data, read("district/roofs"), new Map(), bound, plans, false);
  for (const key of places) {
    const { group, things } = full(key);
    group.traverse((mesh) => mesh.geometry?.dispose());
    for (const { kind, x, y, z, turn, size, street } of things) {
      if (street || !["deck", "rail", "post", "flight"].includes(kind)) continue;
      const [w, h, d] = size,
        [c, s] = [Math.cos(turn), Math.sin(turn)];
      const name = `rear ${kind} ${x.toFixed(1)},${z.toFixed(1)}`;
      if (kind === "deck") solids.upright("gallery", "rear", [x, y, z], [w, h, d], turn, name);
      else if (kind === "rail") solids.upright("gallery", "rear", [x, y + 0.08, z], [w, 0.95, 0.05], turn, name);
      else if (kind === "post") solids.upright("gallery", "rear", [x, y, z], [0.11, h, 0.11], turn, name);
      else {
        const end = (side) => [x + (side * s * d) / 2, y + (side < 0 ? h : 0), z + (side * c * d) / 2];
        for (const [up, tall] of [[0.05, 0.2], [0.7, 0.6]]) solids.bar("gallery", "rear", end(-1).with(1, y + h + up), end(1).with(1, y + up), w, tall, name);
      }
    }
  }
}

export const turned = (x, z, heading, u, v) => [x + Math.cos(heading) * u + Math.sin(heading) * v, z - Math.sin(heading) * u + Math.cos(heading) * v];
/** A round foot, as a square of the same area. */
const round = (solids, kind, owner, x, z, y, radius, tall, more = "") =>
  solids.upright(kind, owner, [x, y, z], [radius * 1.77, tall, radius * 1.77], 0, `${owner}${more}`);

const thingSizes = {
  chair: [0.6, 0.9, 0.6],
  bicycle: [1.6, 0.95, 0.2],
  planter: [0.7, 0.4, 0.3],
  barbecue: [0.5, 1, 0.9],
  table: [1.1, 0.75, 1.1],
  tyres: [0.6, 0.6, 0.6],
  hoop: [0.1, 3, 0.1],
  clothesline: [0.12, 6, 0.12],
  timber: [0.5, 0.3, 1.6],
};
// Fences that are seen through still have posts.
const fenceDepths = [0.04, 0.03, 0.05, 0.05, 0.2, 0.75, 0.03, 0.03];
export const isHedge = (kind) => code.lanes.fenceKinds[kind] === "hedge";

/** What a row of the published lists fills, for those that the map itself has placed. */
export const shapes = ({ ground, road, step }) => {
  const cars = carsOf();
  return {
    car(solids, [x, z, heading, model, , moving], owner) {
      const { name, long, wide, tall } = cars[Math.floor(model)];
      solids.upright(moving ? "car on the road" : "car", owner, [x, road(x, z) + 0.2, z], [long - 0.15, tall * 0.6, wide - 0.05], heading, `${name} ${x},${z}`);
    },
    shelter(solids, [x, z, heading, along], owner) {
      const [u, v] = turned(x, z, heading, -0.55 - 0.72, along);
      solids.upright("shelter", owner, [u, step(u, v), v], [1.5, 2.45, 3.65], heading, `shelter ${x},${z}`);
    },
    bin(solids, [x, z, heading, kind], owner) {
      solids.upright("bin", owner, [x, road(x, z) + 0.05, z], kind === 2 ? [0.44, 0.6, 0.4] : [0.68, 1, 0.6], heading, `bin ${x},${z}`);
    },
    pole(solids, [x, z], owner) {
      round(solids, "pole", owner, x, z, road(x, z), 0.16, 10.4, ` ${x},${z}`);
    },
    /** Tenths of a metre, as the file keeps them. */
    yardTree(solids, [x, z, tall], owner) {
      round(solids, "yard tree", owner, x / 10, z / 10, ground(x / 10, z / 10), Math.max(0.04, (tall / 10) * 0.012), Math.min(3, tall / 20));
    },
    fence(solids, [ax, az, bx, bz, kind, tall], owner) {
      const up = (x, z) => [x, ground(x, z) + tall / 2 + 0.05, z];
      solids.bar(isHedge(kind) ? "lane hedge" : "lane fence", owner, up(ax, az), up(bx, bz), fenceDepths[kind], tall - 0.05, `${code.lanes.fenceKinds[kind]} ${ax},${az}`);
    },
    laneThing(solids, [x, z, heading, kind], owner) {
      const what = code.lanes.yardThings[kind],
        // The post of a hoop stands behind its board.
        [u, v] = what === "hoop" ? turned(x, z, heading, -0.48, 0) : [x, z];
      solids.upright("lane thing", owner, [u, ground(u, v) + 0.03, v], thingSizes[what], heading, `${what} ${x},${z}`);
    },
    bed(solids, [x, z, angle, w], owner) {
      solids.upright("bed", owner, [x, ground(x, z), z], [w * 0.9, 0.4, 0.4], -angle, `bed ${x},${z}`);
    },
    wire(solids, p, q, owner) {
      const high = ([x, z]) => [x, road(x, z) + 8.3, z],
        [a, b] = [high(p), high(q)],
        // The poles hold its ends.
        share = 0.4 / Math.hypot(a[0] - b[0], a[2] - b[2]),
        at = (t) => a.map((v, k) => v + (b[k] - v) * t);
      solids.bar("wire", owner, at(share), at(1 - share), 0.03, 0.03, `wire ${p[0]},${p[1]}`);
    },
  };
};

/** The lists of what the map places by itself, which others make way for. */
export const placed = () => ({
  life: read("district/streetlife"),
  lanes: read("district/lanes"),
  yardTrees: read("greenery/yard-trees"),
  beds: read("greenery/forest").beds,
});

export function drawPlaced(solids, { life, lanes, yardTrees, beds }, world, whose = "") {
  const draw = shapes(world),
    { cuts } = read("district/homes");
  const each = (rows, kind, how) => rows.forEach((row, i) => how(solids, row, `${kind} ${whose}${i}`));
  each(yardTrees, "yard tree", draw.yardTree);
  each(life.cars.filter(([x, z, h]) => !code.stations.crowds(x, z, h) && !blocks(cuts, x, z)), "car", draw.car);
  each(life.buses.filter((stop) => stop[3]), "shelter", draw.shelter);
  each(life.poles, "pole", draw.pole);
  each(life.bins, "bin", draw.bin);
  each(lanes.fences, "lane fence", draw.fence);
  each(lanes.things, "lane thing", draw.laneThing);
  each(beds, "bed", draw.bed);
  life.wires.forEach(([a, b, high], i) => high === undefined && draw.wire(solids, life.poles[a], life.poles[b], `wire ${i}`));
}
/** Whether a car would stand before the driveway of a home. */
export const blocks = (cuts, x, z) =>
  cuts.some(({ axis: [a, b, c, s], span: [half, , p, q] }) => {
    const u = (x - a) * c + (z - b) * s,
      v = (z - b) * c - (x - a) * s;
    return Math.abs(u) < half + 2.3 && v > 0 && v < Math.max(p, q) + 3;
  });

/** What the lists of the streets themselves put along them. */
export function furniture(solids, life, { road, step }, whose = "") {
  let n = 0;
  const own = (kind) => `${kind} ${whose}${n++}`;
  const stand = (kind, x, z, y, radius, tall) => round(solids, kind, own(kind), x, z, y, radius, tall, ` ${x},${z}`);
  for (const [x, z, heading, tall] of life.lamps) {
    stand("lamp", x, z, step(x, z), 0.13, 7);
    const reach = tall ? 2.6 : 2.1,
      h = tall ? 9 : 7.4,
      y = step(x, z) + h;
    solids.bar("lamp", `lamp ${whose}${n - 1}`, [x, y, z], [x + Math.cos(heading) * reach, y + 0.1, z - Math.sin(heading) * reach], 0.1, 0.1, `arm ${x},${z}`);
  }
  for (const [x, z] of life.signals) stand("signal", x, z, step(x, z), 0.12, 4.9);
  for (const [x, z] of life.stops) stand("sign", x, z, step(x, z), 0.035, 2.9);
  for (const [x, z] of life.bikeSigns) stand("sign", x, z, step(x, z), 0.035, 2.7);
  for (const [x, z] of life.hydrants) stand("hydrant", x, z, step(x, z), 0.14, 0.75);
  for (const [x, z] of life.post) stand("mailbox", x, z, step(x, z), 0.3, 1.1);
  for (const [x, z, kind] of life.bollards) stand("bollard", x, z, road(x, z) + (kind === 2 ? code.sidewalkRise : 0), 0.05, 0.9);
  for (const [x, z] of life.buses) stand("sign", x, z, step(x, z), 0.05, 2.9);
  for (const [x, z, heading] of life.racks) {
    stand("rack", x, z, step(x, z), 0.04, 1.05);
    const luck = Math.abs(Math.sin(z * 12.9898 + x * 78.233) * 43758.5453) % 1;
    if (luck >= 0.5) continue;
    const [u, v] = turned(x, z, heading, 0.1, luck < 0.25 ? 0.1 : -0.2);
    solids.upright("bicycle", `rack ${whose}${n - 1}`, [u, step(u, v) + 0.02, v], [1.7, 0.95, 0.2], heading + ((luck * 40) % 0.25), `bicycle ${x},${z}`);
  }
}

/** What the city's own lists put along the streets and in the parks. */
export function street(solids, world) {
  const { data, parks, life, ground, road, step } = world,
    forest = read("greenery/forest"),
    wayside = read("signs/wayside"),
    { poles } = read("district/streets");
  let n = 0;
  const own = (kind) => `${kind} of the city ${n++}`;
  const stand = (kind, x, z, y, radius, tall) => round(solids, kind, own(kind), x, z, y, radius, tall, ` ${x},${z}`);
  furniture(solids, life, world);
  data.trees.forEach(([x, z], i) => {
    const [, diameter, , , tall] = forest.records[i];
    stand("tree", x, z, ground(x, z), code.trunkRadius(diameter), Math.min(4, tall * 0.5));
  });
  for (const s of code.siteSpruces()) stand("tree", s.x, s.z, ground(s.x, s.z), 0.15, 3);
  for (const [x, z, on] of wayside.signs) if (on === "own") stand("sign", x, z, step(x, z), 0.035, 2.7);
  for (const [x, z] of wayside.boards) stand("sign", x, z, step(x, z), 0.05, 2);
  for (const { x, z } of poles) stand("sign", x, z, step(x, z), 0.035, 2.5);
  for (const s of code.stations.stations) {
    const [a, b, c] = code.stations.footprint(s),
      mid = [0, 1].map((k) => (a[k] + c[k]) / 2);
    solids.upright("bixi", own("bixi"), [mid[0], road(...mid) + 0.1, mid[1]], [Math.hypot(b[0] - a[0], b[1] - a[1]) - 0.1, 1, Math.hypot(c[0] - b[0], c[1] - b[1]) - 0.1], -Math.atan2(b[1] - a[1], b[0] - a[0]), `bixi ${s.x},${s.z}`);
  }
  const { items } = parks;
  const foot = { BNC: [0.6, 0.75, 1.7], POU: [0.6, 0.9, 0.6], FAB: [0.6, 0.9, 0.6], TPN: [1.8, 0.7, 1.6], seat: [0.5, 0.6, 1.5], pole: [0.09, 6, 0.09], lamp: [0.12, 5, 0.12], mast: [0.24, 12, 0.24], hoop: [0.12, 3, 0.12], spring: [0.4, 0.8, 0.6], sign: [0.1, 1.5, 0.6], log: [2, 0.35, 0.35], pingpong: [1.5, 0.75, 2.7], planter: [1, 0.6, 1] };
  for (const [kind, rows] of Object.entries(items))
    for (const [x, z, heading = 0, long, deep, tall] of rows) {
      const size = kind === "plot" ? [long, 0.3, deep] : kind === "box" ? [long, tall, deep] : foot[kind];
      if (size) solids.upright(["mast", "pole", "lamp"].includes(kind) ? "park pole" : "park thing", own(kind), [x, ground(x, z) + 0.05, z], size, heading, `${kind} ${x},${z}`);
    }
  for (const [kind, tall, line] of parks.fences)
    for (let i = 2; i < line.length; i += 2) {
      if (tall < 0.3) continue;
      const up = (x, z) => [x, ground(x, z) + tall / 2 + 0.05, z];
      solids.bar("park fence", "park fence", up(line[i - 2], line[i - 1]), up(line[i], line[i + 1]), 0.05, tall, `${kind} ${line[i]},${line[i + 1]}`);
    }
}

let models;
/** How long, wide and tall each model of a car is. */
export function carsOf() {
  return (models ??= measured());
}
function measured() {
  const raw = shared("cars/models");
  const all = code.carModels.carModels(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  return all.map(({ name, size, shape }) => ({ name, long: size[0], wide: shape.wide * 2, tall: size[2] }));
}

/** The buildings as outlines with a foot and a top, found by place. */
export function walls({ data, bound, ground, step }) {
  const squares = new Map(),
    cell = 16;
  const volumes = data.buildings
    .filter((b) => !b.modelled)
    .flatMap((b) => {
      const base = ground(...b.center);
      const at = (h, rings) => ({ id: b.id, top: base + h, rings });
      // As the masonry builds them: the homes of a building, or the sections that its drawings show.
      const drawn = new Set(b.faces.flatMap((f) => bound.get(f) ?? []));
      if (![...drawn].some((d) => d.remaining))
        return b.homes ? b.homes.map((home) => at(home.h, home.rings)) : [at(b.h, [code.wallRing(b, bound), ...b.rings.slice(1)])];
      return [...drawn].flatMap((d) => {
        if (!d.upper || b.pitch) return [];
        const top = step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2) + d.height - 0.14;
        return [at(top - base, d.upper), ...(d.remaining ?? []).map((rings, k) => at(d.levels?.[k] ?? b.h, rings))];
      });
    });
  for (const v of volumes) {
    const xs = v.rings[0].map((p) => p[0]),
      zs = v.rings[0].map((p) => p[1]);
    v.edges = edgesOf(v.rings);
    v.span = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++)
      for (let j = Math.floor(Math.min(...zs) / cell); j <= Math.floor(Math.max(...zs) / cell); j++) {
        const key = i * 4096 + j;
        if (!squares.has(key)) squares.set(key, []);
        squares.get(key).push(v);
      }
  }
  /** How deep a point lies inside a building, and in which. */
  return ([x, y, z]) => {
    let best = { deep: 0, id: undefined };
    for (const v of squares.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)) ?? []) {
      if (y > v.top || x < v.span[0] || x > v.span[1] || z < v.span[2] || z > v.span[3]) continue;
      const deep = sunkIn(v.edges, x, z);
      if (deep > best.deep) best = { deep, id: v.id };
    }
    return best;
  };
}

const fuelSizes = { pump: [1.1, 2, 0.6], bin: [0.45, 1.1, 0.45], bollard: [0.16, 0.95, 0.16], ice: [0.8, 1.9, 1.6], cage: [0.7, 1.7, 1.4], air: [0.5, 1.5, 0.5], sign: [0.3, 6.5, 2.2] };
/** Fuel stations: what stands on their lots, the feet of the canopy, the shop and the car wash. */
export function stationsOfFuel(solids, { road }) {
  code.fuel.fuelStations.forEach((s, n) => {
    const own = `fuel ${n}`;
    for (const { kind, x, z, heading } of code.fuel.thingsOf(s)) solids.upright("fuel thing", own, [x, road(x, z) + 0.05, z], fuelSizes[kind], heading, `${kind} ${s.address}`);
    for (const [x, z] of code.fuel.columnsOf(s)) round(solids, "fuel thing", own, x, z, road(x, z), 0.16, s.top - 0.6, ` column ${s.address}`);
    for (const ring of [s.shop, s.wash])
      ring?.forEach(([x, z], i) => {
        const [u, v] = ring[(i + 1) % ring.length],
          up = (a, b) => [a, road(a, b) + 1.4, b];
        solids.bar("fuel shop", own, up(x, z), up(u, v), 0.1, 2.6, `shop ${s.address}`);
      });
    // Its roof hangs over the lot, and trees and lamps reach up to it.
    const e = s.canopy,
      [a, b, , d] = e;
    if (e.length === 4) {
      const mid = code.fuel.middleOf(e),
        long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      solids.upright("fuel roof", own, [mid[0], road(...mid) + s.top - 0.9, mid[1]], [long, 0.9, Math.hypot(d[0] - a[0], d[1] - a[1])], Math.atan2(a[1] - b[1], b[0] - a[0]), `canopy ${s.address}`);
    }
  });
}

/** The walls, stairs and fences of the churches and public buildings, a metre and a half high. */
export function landmarks(solids, { data, road }) {
  for (let i = -8; i < 8; i++)
    for (let j = -7; j < 7; j++) {
      const { walls, posts, fences } = code.siteSolids(i, j, 256, data.heights);
      const line = (kind, [a, b, c, d], tall) => solids.bar(kind, "landmark", [a, road(a, b) + 0.15 + tall / 2, b], [c, road(c, d) + 0.15 + tall / 2, d], 0.06, tall, `${kind} ${a.toFixed(1)},${b.toFixed(1)}`);
      for (const w of walls) line("landmark", w, 1.2);
      for (const f of fences) line("landmark", f.line, f.tall - 0.1);
      for (const [x, z, r] of posts) round(solids, "landmark", "landmark", x, z, road(x, z) + 0.15, r, 1.2, ` post ${x.toFixed(1)},${z.toFixed(1)}`);
    }
}

const lightSizes = { cones: [0.36, 0.7, 0.36], drums: [0.5, 1, 0.5], barricades: [0.4, 1, 1.2], boards: [0.4, 1.3, 0.8] };
/** The street works of a season, from the city's list that the page keeps. */
export function works(solids, { data, life, road, step }, season) {
  const { sitesOf, layout, aroundPosts, heavy } = code.works;
  const posts = [...code.stands.uprights(life), ...data.trees.map(([x, z]) => [x, z, 0.3])];
  const listed = JSON.parse(readFileSync(new URL(`place/${season}.json`, files)));
  const raised = code.covers(life.islands.map(([kerb]) => [kerb]));
  const { sites } = sitesOf(listed, life.axes, read("district/streets").names, (x, z) => code.zone.away(x, z) < 0, (x, z, room) => code.stations.onGround(x, z, room, (s) => s[season]), raised);
  sites.forEach((site, n) => {
    for (const { kind, x, z, heading, raised } of aroundPosts(layout(site, life.axes), posts).things) {
      const size = lightSizes[kind] ?? (heavy[kind] && [heavy[kind][0] * 2, 1.2, heavy[kind][1] * 2]);
      if (size) solids.upright("works", `works ${n}`, [x, (raised ? step : road)(x, z) + 0.05, z], size, heading, `${kind} ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  });
}
