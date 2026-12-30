// What does not fit where two areas meet: things that are in both files, things of the neighbour's,
// streets that stop, and grounds that differ. `neighbourhood/seam.py` has the rule that both follow.
//   node border.mjs                                          every pair of areas that share an edge
//   node border.mjs villeray=/tmp/try/public                 with the files of one of them from elsewhere
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import areas from "./app/villeray/areas.json" with { type: "json" };
import { covers } from "./app/villeray/driving/town.ts";

const here = new URL("public", import.meta.url).pathname;
/** Metres on either side of the shared edge that count as its surroundings. */
const beside = 24;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const apart = ([x, z], [a, b]) => Math.hypot(x - a, z - b);

export function within([x, z], ring) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd;
  }
  return odd;
}
/** How far a place is from a line of points. */
export function away([x, z], line) {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [[a, b], [c, d]] = [line[i - 1], line[i]],
      long = (c - a) ** 2 + (d - b) ** 2 || 1e-9,
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / long));
    least = Math.min(least, Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z));
  }
  return least;
}
export function halfWay(line) {
  let left = sum(line.slice(1).map((p, i) => apart(p, line[i]))) / 2;
  for (let i = 1; i < line.length; i++) {
    const long = apart(line[i], line[i - 1]);
    if (left <= long) return line[i].map((v, k) => line[i - 1][k] + ((v - line[i - 1][k]) * left) / (long || 1));
    left -= long;
  }
  return line[0];
}
/** The centre and the size of an outline. */
export function middle(ring) {
  let x = 0,
    z = 0,
    twice = 0;
  const [u, v] = ring[0];
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length],
      k = (a - u) * (d - v) - (c - u) * (b - v);
    twice += k;
    x += (a + c - 2 * u) * k;
    z += (b + d - 2 * v) * k;
  });
  return Math.abs(twice) < 1e-6 ? { at: ring[0], size: 0 } : { at: [u + x / (3 * twice), v + z / (3 * twice)], size: Math.abs(twice / 2) };
}

const across = ([a, b, c, d]) => [(a + c) / 2, (b + d) / 2];
/** The lines of painted crossings, each with the middle of the crossing that it is a part of. `share.py` keeps a crossing whole. */
export const stripes = (crossings, move) =>
  crossings.flatMap(({ lines }) => {
    const middles = lines.map(across),
      of = move([0, 1].map((k) => sum(middles.map((p) => p[k])) / middles.length));
    return middles.map((p) => ({ at: move(p), of }));
  });
/** The rows whose place, or that of the thing they are a part of, is where it should not be. */
export const strayed = (rows, wrong) => rows.filter(({ at, of }) => wrong(of ?? at));

const symbols = [2, 6, 7, 8, 9];
/** Everything that stands in the files of an area, with its place in the metres of the first one. */
function things(area, folder) {
  const read = (name) => JSON.parse(gunzipSync(readFileSync(`${folder}/${name}.bin`)));
  const note = (name) => JSON.parse(readFileSync(`${folder}/place/${name}.json`, "utf8"));
  const [dx, dz] = [area.origin[0] - areas[0].origin[0], areas[0].origin[1] - area.origin[1]];
  const move = ([x, z]) => [x + dx, z + dz];
  const map = read("district/district"),
    life = read("district/streetlife"),
    streets = read("district/streets"),
    lanes = read("district/lanes"),
    forest = read("greenery/forest"),
    wayside = read("signs/wayside");
  const points = (rows, at = (r) => r.slice(0, 2)) => rows.map((r) => ({ at: move(at(r)) }));
  const rings = (rows, of = (r) => r) => rows.map((r) => { const { at, size } = middle(of(r)); return { at: move(at), size }; });
  const lists = {
    buildings: rings(map.buildings, (b) => b.rings[0]),
    "road pieces": rings(map.road, (r) => r[0]),
    sidewalks: rings(map.walk, (r) => r[0]),
    crossings: rings(map.junction, (r) => r[0]),
    trees: points(map.trees),
    benches: points(map.benches),
    ...Object.fromEntries(["cars", "lamps", "stops", "signals", "plates", "hydrants", "buses", "racks", "post", "bins", "poles", "drains", "holes", "bollards", "bikeSigns"].map((n) => [n, points(life[n])])),
    paint: life.paint.map((r) => ({ at: move(symbols.includes(r[5]) ? r.slice(0, 2) : across(r)) })),
    islands: rings(life.islands, (r) => r[0]),
    lots: rings(life.lots),
    lanes: rings(life.alleys, (r) => r[3]),
    axes: life.axes.map((a) => ({ at: move(halfWay(a[0])), line: a[0].map(move) })),
    crosswalks: life.crosswalks.map((r) => ({ at: move(halfWay(r)) })),
    "parking signs": points(streets.poles, (p) => [p.x, p.z]),
    "painted crossings": stripes(streets.crossings, move),
    "bicycle routes": streets.routes.map((r) => ({ at: move(halfWay(r.points)) })),
    fences: points(lanes.fences, across),
    "things in lanes": points(lanes.things),
    "flower beds": points(forest.beds),
    "yard trees": points(read("greenery/yard-trees"), ([x, z]) => [x / 10, z / 10]),
    "road signs": points(wayside.signs),
    "bus lines": points(wayside.lines),
    "bicycle stations": points(note("bixiStations"), (r) => [r.x, r.z]),
    "fuel stations": points(note("fuelStations").stations, (r) => [r.x, r.z]),
    "street works": points(note("summer").permits, (r) => [r.x, r.z]),
  };
  return { area, folder, lists, shift: [dx, dz], heights: map.heights, quarter: map.boundary.map((r) => r.map(move)) };
}

/** The streets, people's ways and trees of all areas on this machine as one map, in the metres of the first area. */
export function together(folders = {}) {
  const life = { cars: [], lamps: [], stops: [], signals: [], hydrants: [], buses: [], racks: [], post: [], bins: [], poles: [], bollards: [], bikeSigns: [], axes: [], crosswalks: [], islands: [], unwalked: [] },
    plan = { road: [], walk: [], junction: [], trees: [], buildings: [], boundary: [], slugs: [] };
  for (const area of areas) {
    const folder = folders[area.slug] ?? here + area.base;
    if (!existsSync(`${folder}/district/lanes.bin`)) continue;
    const read = (name) => JSON.parse(gunzipSync(readFileSync(`${folder}/district/${name}.bin`)));
    const [dx, dz] = [area.origin[0] - areas[0].origin[0], areas[0].origin[1] - area.origin[1]];
    const at = ([x, z, ...more]) => [x + dx, z + dz, ...more],
      line = (points) => points.map(at),
      rings = (all) => all.map(line);
    const [streets, map] = [read("streetlife"), read("district")];
    const first = plan.walk.length;
    life.unwalked.push(...streets.unwalked.map((n) => n + first));
    for (const name of ["cars", "lamps", "stops", "signals", "hydrants", "buses", "racks", "post", "bins", "poles", "bollards", "bikeSigns"]) life[name].push(...streets[name].map(at));
    life.axes.push(...streets.axes.map(([points, ...more]) => [line(points), ...more]));
    life.crosswalks.push(...streets.crosswalks.map(line));
    life.islands.push(...streets.islands.map(rings));
    for (const name of ["road", "walk", "junction"]) plan[name].push(...map[name].map(rings));
    plan.trees.push(...map.trees.map(at));
    plan.buildings.push(...map.buildings.map((b) => ({ rings: b.rings.map(line) })));
    plan.boundary.push(rings(map.boundary));
    plan.slugs.push(area.slug);
  }
  return { life, plan };
}

/**
 * What lines the back lanes but stands on a roadway or a sidewalk of any of the areas, with its place
 * in the metres of the first one. `slack` is the rim that `lanes.py` leaves out, and the 14 cm by which
 * the published outlines are simplified.
 */
export function onStreets(plan, folders = {}, slack = 0.45) {
  const paved = covers([...plan.road, ...plan.junction, ...plan.walk]);
  const ring = Array.from({ length: 24 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)].map((v) => (v * slack * (1 + (k >> 3))) / 3));
  const deep = ([x, z]) => paved(x, z) && ring.every(([u, v]) => paved(x + u, z + v));
  const found = { fences: [], edges: [], things: [] };
  for (const area of areas) {
    const file = `${folders[area.slug] ?? here + area.base}/district/lanes.bin`;
    if (!existsSync(file)) continue;
    const lanes = JSON.parse(gunzipSync(readFileSync(file)));
    const [dx, dz] = [area.origin[0] - areas[0].origin[0], areas[0].origin[1] - area.origin[1]];
    for (const kind of ["fences", "edges"])
      for (const [a, b, c, d] of lanes[kind]) {
        const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 0.25));
        const at = Array.from({ length: n + 1 }, (_, k) => [a + ((c - a) * k) / n + dx, b + ((d - b) * k) / n + dz]).find(deep);
        if (at) found[kind].push(at);
      }
    for (const [x, z] of lanes.things) if (deep([x + dx, z + dz])) found.things.push([x + dx, z + dz]);
  }
  return found;
}

/** The stretches of the outline of one quarter that the other one shares, in steps of two metres. */
export function sharedEdge(p, q) {
  const near = [],
    rings = q.quarter.map((ring) => [...ring, ring[0]]);
  for (const outline of p.quarter)
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length],
        n = Math.max(1, Math.round(apart(a, b) / 2));
      for (let k = 0; k < n; k++) {
        const at = a.map((v, j) => v + ((b[j] - v) * k) / n);
        if (rings.some((ring) => away(at, ring) < 1)) near.push(at);
      }
    });
  return near;
}

/** Places every two metres on the outlines of two quarters where neither meets the other. */
export function outside(edge, ...sides) {
  const shared = net(edge.map((at) => ({ at })));
  return sides.flatMap(({ quarter }) =>
    quarter.flatMap((outline) =>
      outline.flatMap((a, i) => {
        const b = outline[(i + 1) % outline.length],
          n = Math.max(1, Math.round(apart(a, b) / 2));
        return Array.from({ length: n }, (_, k) => a.map((v, j) => v + ((b[j] - v) * k) / n)).filter((at) => !shared(at, 3).length);
      }),
    ),
  );
}

/** Places every two metres along the edges that an area shares with others on this machine, in its own metres. */
export function edgesOf(slug) {
  const own = areas.find((area) => area.slug === slug);
  const quarter = ({ base, origin: [e, n] }) =>
    JSON.parse(gunzipSync(readFileSync(`${here}${base}/district/district.bin`))).boundary.map((ring) => ring.map(([x, z]) => [x + e - own.origin[0], z + own.origin[1] - n]));
  const others = areas.filter((area) => area !== own && existsSync(`${here}${area.base}/district/district.bin`));
  return others.flatMap((area) => sharedEdge({ quarter: quarter(own) }, { quarter: quarter(area) }));
}

/** A square net that answers how far the nearest of some places is. */
export function net(places, size = 16) {
  const cells = new Map(),
    key = (x, z) => Math.floor(x / size) * 65536 + Math.floor(z / size);
  for (const place of places) {
    const k = key(...place.at);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(place);
  }
  return ([x, z], reach) => {
    const found = [],
      n = Math.ceil(reach / size);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const p of cells.get(key(x + i * size, z + j * size)) ?? []) if (apart(p.at, [x, z]) <= reach) found.push(p);
    return found;
  };
}

/** The colours of a picture of the ground around some places, in metres of the first area. */
async function picture(side, name, places) {
  const { data, info } = await sharp(`${side.folder}/district/${name}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [w, h] = side.area.size;
  return places.map(([x, z]) => {
    const u = Math.floor(x - side.shift[0] + w / 2),
      v = Math.floor(z - side.shift[1] + h / 2);
    return u < 0 || v < 0 || u >= info.width || v >= info.height ? undefined : [0, 1, 2].map((k) => data[(v * info.width + u) * info.channels + k]);
  });
}

/** Within which distance two rows of a kind are one thing drawn twice. */
const same = { cars: 1.5, bins: 0.4, paint: 0.05, "painted crossings": 0.3, plates: 0.05, signals: 0.1, fences: 0.1, "things in lanes": 0.1, "flower beds": 0.3, "yard trees": 0.8, trees: 0.15, "bus lines": 0.05, axes: 3, buildings: 1 };

/** What goes with the lot it stands on, wherever its own middle is. */
const ofLots = ["fences", "things in lanes"];

/** Both ends of every street of an area. */
export const endsOf = (side) => side.lists.axes.flatMap(({ line }) => [{ at: line[0], from: line.at(-1), side }, { at: line.at(-1), from: line[0], side }]);
/** The ends of streets from which none of these areas goes on. Three of them can meet at one crossing. */
export function loose(ends, areas) {
  const meet = net(areas.flatMap(endsOf));
  return ends.filter(({ at }) => meet(at, 0.021).length < 2);
}

/** Streets can cross a railway in a single long span. Follow them to the junction on
 * the far side. Side roads that stop before the tracks have no join to test. */
export function streetEnds(p, q, all = [p, q], edge = sharedEdge(p, q)) {
  const line = net(edge.map((at) => ({ at })));
  const near = (at, reach) => line(at, reach).length > 0;
  const ends = [p, q].flatMap(endsOf);
  const close = ends.filter(({ at }) => near(at, 20));
  const meet = net(ends);
  const apartFrom = net(outside(edge, p, q).map((at) => ({ at })));
  const reaches = ends.filter(({ at, side, from }) => {
    const other = side === p ? q : p;
    if (near(at, 1.2)) return true;
    if (other.quarter.some((ring) => within(at, ring)) && side.quarter.some((ring) => within(from, ring))) return true;
    if (!near(at, 20)) return false;
    // A median can separate the two halves. Two unfinished approaches can also
    // point at one another from the full 20 m survey strip on either side.
    return meet(at, 40).some((r) => {
      if (r.side !== other) return false;
      if (apart(at, r.at) <= 24) return true;
      const toward = (a, b, c) => apart(a, b) + apart(b, c) - apart(a, c) < 0.5;
      return toward(from, at, r.at) && toward(r.from, r.at, at);
    });
  });
  return {
    all: reaches.length,
    // Where the edge itself ends, its street leaves both areas, for a third one that goes on with it or that may not be here.
    alone: loose(reaches, all).filter(({ at }) => !apartFrom(at, 24).length).map(({ at }) => at),
    beside: close.filter(({ at }) => meet(at, 6).some((r) => apart(r.at, at) > 0.021)).map(({ at }) => at),
    joined: reaches.filter(({ at, side }) => meet(at, 0.021).some((r) => r.side !== side)).length,
    // On a boulevard whose median is the edge, each side has one roadway, and they end across from each other.
    facing: reaches.filter(({ at, side }) => !meet(at, 0.021).some((r) => r.side !== side) && meet(at, 24).some((r) => r.side !== side)).length,
  };
}

/** What does not fit between two areas, among all that are on this machine. */
export async function measure(p, q, all = [p, q]) {
  const edge = sharedEdge(p, q);
  if (edge.length < 20) return undefined;
  const line = net(edge.map((at) => ({ at }))),
    near = (at, reach = beside) => line(at, reach).length > 0;
  const holds = (side, at) => side.quarter.some((ring) => within(at, ring));
  const report = { edge: edge.length * 2, twice: {}, astray: {}, beside: {} };
  for (const kind of Object.keys(p.lists)) {
    const [a, b] = [p.lists[kind], q.lists[kind]];
    const other = net(b);
    const both = a.filter(({ at, size }) => other(at, same[kind] ?? 0.3).some((r) => size === undefined || Math.abs(size - r.size) < 0.02 * size + 0.1));
    if (both.length) report.twice[kind] = both.map(({ at }) => at);
    // The published outline of a quarter is simplified by up to 14 cm.
    const lost = [[a, q], [b, p]].flatMap(([rows, side]) => strayed(rows, (at) => holds(side, at) && !near(at, 1.2)));
    if (lost.length && !ofLots.includes(kind)) report.astray[kind] = lost.map(({ at }) => at);
    report.beside[kind] = [a, b].map((rows) => rows.filter(({ at }) => near(at)).length);
  }
  report.ends = streetEnds(p, q, all, edge);
  // Metres of traffic along the edge itself, and how much of it one side drives beside the other.
  const steps = (side) => side.lists.axes.flatMap(({ line }) => line.slice(1).flatMap((b, i) => { const n = Math.max(1, Math.round(apart(b, line[i]) / 2)); return Array.from({ length: n }, (_, k) => ({ at: b.map((v, j) => line[i][j] + ((v - line[i][j]) * (k + 0.5)) / n) })); })).filter(({ at }) => near(at, 14));
  const [own, others] = [steps(p), steps(q)],
    beyond = net(others);
  report.traffic = { metres: [own.length * 2, others.length * 2], twice: own.filter(({ at }) => beyond(at, 2).length).length * 2 };

  const [w, h] = p.area.size,
    high = (side, x, z) => {
      const u = (x - side.shift[0] + side.area.size[0] / 2) / 8,
        v = (z - side.shift[1] + side.area.size[1] / 2) / 8;
      return u < 0 || v < 0 || u > side.area.size[0] / 8 || v > side.area.size[1] / 8 ? undefined : side.heights[v * (side.area.size[0] / 8 + 1) + u];
    };
  const steep = [];
  for (let z = -h / 2; z <= h / 2; z += 8)
    for (let x = -w / 2; x <= w / 2; x += 8) {
      const at = [x + p.shift[0], z + p.shift[1]];
      if (!near(at)) continue;
      const [a, b] = [high(p, ...at), high(q, ...at)];
      if (a !== undefined && b !== undefined) steep.push(Math.abs(a - b) / 100);
    }
  report.heights = { nodes: steep.length, worst: Math.max(...steep), over: steep.filter((d) => d > 0.02).length };

  const spots = [];
  for (const [x, z] of edge.filter((_, i) => i % 2 === 0)) for (let i = -10; i <= 10; i += 2) for (let j = -10; j <= 10; j += 5) spots.push([x + i, z + j]);
  report.pictures = {};
  for (const name of ["ground", "cover"]) {
    const [a, b] = [await picture(p, name, spots), await picture(q, name, spots)];
    const gaps = a.flatMap((c, i) => (c && b[i] ? [sum(c.map((v, k) => Math.abs(v - b[i][k]))) / 3] : [])).sort((m, n) => m - n);
    report.pictures[name] = { mean: sum(gaps) / gaps.length, p99: gaps[Math.floor(gaps.length * 0.99)], over: gaps.filter((d) => d > 24).length / gaps.length };
  }
  return report;
}

/** Every pair of areas on this machine that share an edge, with what does not fit between them. */
export async function borders(from = {}) {
  const sides = areas.map((area) => ({ area, folder: from[area.slug] ?? here + area.base })).filter(({ folder }) => existsSync(`${folder}/district/lanes.bin`));
  const open = sides.map(({ area, folder }) => things(area, folder)),
    found = [];
  for (const [i, p] of open.entries())
    for (const q of open.slice(i + 1)) {
      const report = await measure(p, q, open);
      if (report) found.push({ between: [p.area.slug, q.area.slug], ...report });
    }
  return found;
}

if (process.argv[1] === import.meta.filename) {
  const examples = (lists) => Object.entries(lists).map(([kind, at]) => `${at.length} ${kind} (${at.slice(0, 3).map(([x, z]) => `${x.toFixed()},${z.toFixed()}`).join(" ")})`).join("; ") || "none";
  for (const r of await borders(Object.fromEntries(process.argv.slice(2).map((a) => a.split("="))))) {
    console.log(`${r.between.join(" and ")}: ${r.edge} m of shared edge`);
    console.log("  in both files:", examples(r.twice));
    console.log("  on the wrong side:", examples(r.astray));
    console.log(`  within ${beside} m of it:`, Object.entries(r.beside).filter(([, n]) => sum(n)).map(([kind, n]) => `${kind} ${n.join("+")}`).join(", "));
    console.log("  traffic along it:", JSON.stringify(r.traffic));
    console.log(`  ends of streets: ${r.ends.all}, joined over the edge ${r.ends.joined}, across a median ${r.ends.facing},`, examples({ alone: r.ends.alone, "nearly meeting": r.ends.beside }));
    console.log("  heights:", JSON.stringify(r.heights));
    console.log("  pictures:", JSON.stringify(r.pictures));
  }
}
