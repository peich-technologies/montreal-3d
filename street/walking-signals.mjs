/**
 * Puts a walking signal in sight of everyone who crosses at a traffic light.
 *
 * Usage: node walking-signals.mjs FEUX-PIETONS.GEOJSON
 * The file is the city's list of the crossings whose lights have signals for people on foot.
 * Every way over a street there gets one that faces the people who come, on the pole of a traffic
 * light at the far corner, or on a post of its own where the corner has none. What an earlier run
 * put up is taken away first, so run this again after the streets were placed anew.
 *
 * A row of `signals` is a pole: x, z, the way its lights face, main street, group, and then a
 * heading and a group for each walking signal more that it carries. On a post of its own (main is
 * -1) the first heading and group are those of its walking signal, which is all it has.
 */
import { area, files } from "./here.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { footways } from "./app/villeray/bustle/footways.ts";
import { cycle, figureOf, walkingOnly, walkingSignals } from "./app/villeray/bustle/lights.ts";
import { nearestOn, pointAt } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { sidewalkThings, trunks } from "./app/villeray/driving/posts.ts";
import { drivenTown } from "./app/villeray/driving/town.ts";
import { ringBounds } from "./app/villeray/geo.ts";

/** How far a walking signal may be beyond the end of a crossing, and beside the way there. */
const beyond = 9,
  beside = 5;
/** How far from the end of a crossing the pole of a traffic light still serves it. */
const near = 6;
/** Where a post of its own can stand: metres from the end of the crossing. */
const rings = [1, 1.4, 1.8, 2.2, 2.6, 3, 3.5, 4, 4.5, 5, 5.5, 6];

const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Metres of pavement on the far side, where a leg may lead over nothing else. */
function pavementAtEnd(legs) {
  let metres = 0;
  for (const { way, back } of legs.toReversed()) {
    const { across, path } = way;
    if (across && across.kerbs[0] + across.kerbs[1] < path.long - 0.1) return metres + across.kerbs[back ? 0 : 1];
    metres += path.long;
  }
  return metres;
}

/** Every way to cross at a light, in both directions, up to the corner on the other side. */
export function crossingsAtLights(feet, axes) {
  const found = new Map();
  for (const axis of axes.keys())
    for (const k of [0, 1, 2, 3]) {
      const id = axis * 4 + k;
      for (const first of feet.from(id)) {
        const legs = [];
        for (let on = first; on; on = on.then) legs.push(on);
        if (!legs.some(({ way }) => way.across?.turn)) continue;
        const start = legs[0],
          end = legs[legs.length - 1];
        const from = pointAt(start.way.path, start.back ? start.way.path.long : 0),
          to = pointAt(end.way.path, end.back ? 0 : end.way.path.long);
        const key = [...from, ...to].map((v) => v.toFixed(1)).join();
        // The far side begins at its kerb, and the way often ends well behind that.
        if (!found.has(key)) found.set(key, { from, to, shore: pavementAtEnd(legs), legs });
      }
    }
  return [...found.values()];
}

/** How far a pole is from the pavement on which a crossing ends. */
function besideEnd({ from, to, shore }, pole) {
  const long = apart(from, to),
    back = Math.min(shore, Math.max(0, ((to[0] - pole[0]) * (to[0] - from[0]) + (to[1] - pole[1]) * (to[1] - from[1])) / long));
  return apart(pole, [to[0] + ((from[0] - to[0]) * back) / long, to[1] + ((from[1] - to[1]) * back) / long]);
}
/** Whether a pole stands where someone looks who sets out. */
function inSight({ from, to, shore }, pole) {
  const long = apart(from, to),
    ux = (to[0] - from[0]) / long,
    uz = (to[1] - from[1]) / long;
  const ahead = (pole[0] - from[0]) * ux + (pole[1] - from[1]) * uz,
    aside = Math.abs((pole[1] - from[1]) * ux - (pole[0] - from[0]) * uz);
  return ahead > long - shore - 2.5 && ahead < long + beyond && aside < beside;
}
const headingOf = ({ from, to }) => Math.atan2(from[1] - to[1], to[0] - from[0]);
/** The last street of a way that has a light. */
const lastLit = ({ legs }) => legs.findLast(({ way }) => way.across?.turn).way.across;
/** Whether a group at one crossing walks at the same moments as those who go this way. */
function alike(way, turn, group) {
  const mine = lastLit(way);
  for (let t = 0; t < cycle; t++) if (figureOf(turn, group, t) !== figureOf(mine.turn, 1 - mine.group, t)) return false;
  return true;
}
/** The walking signals that face someone who goes this way: whether each one is about their own crossing. */
export const facingThem = (way, poles) =>
  poles
    .filter(({ row }) => inSight(way, row))
    .flatMap(({ row, turn }) =>
      walkingSignals(row)
        .filter(([facing]) => Math.cos(facing - headingOf(way)) < -0.7)
        .map(([, group]) => alike(way, turn, group)),
    );
const polesOf = (turns) => [...turns.values()].flatMap((turn) => turn.signals.map((row) => ({ row, turn })));

/** Things by the squares that they reach, with 2 m to spare. */
function grid() {
  const side = 16,
    cells = new Map();
  return {
    add(thing, [x0, z0, x1, z1]) {
      for (let i = Math.floor((x0 - 2) / side); i <= Math.floor((x1 + 2) / side); i++)
        for (let j = Math.floor((z0 - 2) / side); j <= Math.floor((z1 + 2) / side); j++) {
          const key = i + "," + j;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(thing);
        }
    },
    at: (x, z) => cells.get(Math.floor(x / side) + "," + Math.floor(z / side)) ?? [],
  };
}

/**
 * The rows of one crossing whose lights all agree: both ways along a street have their green together,
 * and the street across it the other one. Where a boulevard meets a street its two halves are crossings
 * of their own, and a light that stands closer to the other half may have come with the wrong group.
 */
export function agreed(rows) {
  const along = (a, b) => Math.abs(Math.cos(a[2] - b[2])) > 0.7;
  const groupBy = (lead) => (row) => (along(lead, row) ? lead[4] : 1 - lead[4]);
  const votes = (lead) => rows.filter((row) => groupBy(lead)(row) === row[4]).length + lead[3] / 2;
  const lead = rows.reduce((best, row) => (votes(row) > votes(best) ? row : best));
  return rows.map((row) => row.with(4, groupBy(lead)(row)));
}

/** The rows of `signals` with a walking signal for every way over a street with lights. */
export function withWalkingSignals(life, plan, listed) {
  const signals = life.signals.filter((row) => !walkingOnly(row)).map((row) => row.slice(0, 5));
  for (const turn of streets({ ...life, signals }).turns.values()) {
    const rows = agreed(turn.signals);
    turn.signals.forEach((row, i) => (row[4] = rows[i][4]));
  }
  const own = { ...life, signals };
  const posts = [...trunks(plan.trees), ...sidewalkThings(own).posts];
  const houses = grid(),
    things = grid();
  for (const b of plan.buildings) houses.add(b, ringBounds(b.rings));
  for (const post of posts) things.add(post, [post[0], post[1], post[0], post[1]]);
  const { paved, under } = drivenTown(
    { ...plan, unwalked: life.unwalked },
    houses.at,
    posts,
  );
  const road = (x, z) => under(x, z) === "road";
  const taken = (x, z, room) => things.at(x, z).some(([u, v, r]) => Math.hypot(u - x, v - z) < r + room);
  const town = streets(own);
  const feet = footways(own, town, paved, (x, z) => !taken(x, z, 0.35), undefined, road);
  // The city lists which crossings have signals for people on foot. The others keep their traffic lights alone.
  // But every traffic light shows a figure, and at a skewed corner the only one in sight may be that of the other street.
  const poles = polesOf(town.turns);
  const misled = (way) => {
    const seen = facingThem(way, poles);
    return seen.length > 0 && !seen.includes(true);
  };
  const ways = crossingsAtLights(feet, life.axes).filter((way) => listed.some((at) => apart(at, way.to) < 60) || misled(way));
  /** The lights that a post there goes with. */
  const turnBy = (at) => {
    let least = 32,
      found;
    for (const [node, turn] of town.turns) {
      const off = apart(town.nodes[node], at);
      if (off < least) [least, found] = [off, turn];
    }
    return found;
  };
  const missing = () => ways.filter((way) => !facingThem(way, poles).includes(true));
  const hang = (way, pole) => {
    const facing = wrap(headingOf(way) + Math.PI);
    if (!inSight(way, pole.row) || walkingSignals(pole.row).some(([h]) => Math.cos(h - facing) > 0.8)) return false;
    const group = [0, 1].find((g) => alike(way, pole.turn, g));
    if (group === undefined) return false;
    pole.row.push(+facing.toFixed(2), group);
    return true;
  };
  const before = missing().length;
  const toHang = () => {
    for (const way of missing()) {
      if (facingThem(way, poles).includes(true)) continue;
      poles
        .filter(({ row }) => besideEnd(way, row) < near)
        .sort((a, b) => besideEnd(way, a.row) - besideEnd(way, b.row))
        .some((pole) => hang(way, pole));
    }
  };
  toHang();
  const bare = missing().length;
  // Where nobody walks: beside the kerb, clear of what stands there and of the ways over the corner.
  const lines = [...new Set(ways.flatMap(({ legs }) => legs.map(({ way }) => way.path)))];
  const free = (x, z) =>
    paved(x, z) &&
    around(0.4).every(([u, v]) => !road(x + u, z + v)) &&
    around(1.8).some(([u, v]) => road(x + u, z + v)) &&
    !taken(x, z, 0.3) &&
    lines.every((line) => nearestOn(line, x, z).off > 0.6);
  const stands = [];
  for (let left = missing(); left.length; left = missing()) {
    const [way] = left;
    let best;
    for (const r of rings)
      for (const [u, v] of around(r)) {
        const at = [+(way.to[0] + u).toFixed(2), +(way.to[1] + v).toFixed(2)];
        if (!inSight(way, at) || !free(...at)) continue;
        const turn = turnBy(at);
        const group = turn && [0, 1].find((g) => alike(way, turn, g));
        if (group === undefined) continue;
        // One post serves both streets of a corner where it can.
        const cost = r - 2 * left.filter((other) => other !== way && inSight(other, at)).length;
        if (!best || cost < best.cost) best = { cost, turn, row: [...at, +wrap(headingOf(way) + Math.PI).toFixed(2), -1, group] };
      }
    if (!best) {
      stands.push(way);
      ways.splice(ways.indexOf(way), 1);
      continue;
    }
    signals.push(best.row);
    const [x, z] = best.row;
    things.add([x, z, 0.13], [x, z, x, z]);
    poles.push({ row: best.row, turn: best.turn });
    toHang();
  }
  return { signals, report: { ways: ways.length + stands.length, before, bare, posts: signals.filter(walkingOnly).length, without: stands.map(({ to, from }) => [...from, ...to].map(Math.round).join()) } };
}
const around = (r) => Array.from({ length: 16 }, (_, k) => [r * Math.cos((k * Math.PI) / 8), r * Math.sin((k * Math.PI) / 8)]);

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = (name) => new URL(`district/${name}.bin`, files);
  const read = (name) => JSON.parse(gunzipSync(readFileSync(file(name))));
  const life = read("streetlife");
  // The city gives metres in its own grid.
  const [east, north] = area.origin;
  const listed = JSON.parse(readFileSync(process.argv[2])).features.map(({ properties: p }) => [p.LOC_X - east, north - p.LOC_Y]);
  const { signals, report } = withWalkingSignals(life, read("district"), listed);
  console.log(report);
  writeFileSync(file("streetlife"), gzipSync(JSON.stringify({ ...life, signals }), { level: 9 }));
}
