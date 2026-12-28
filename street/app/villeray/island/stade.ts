/**
 * The Olympic Stadium as it will stand in 2028, once its third roof is finished. Metres north along its axis, above
 * the esplanade and east. The shapes of the concrete were measured in the city's laser scan. See docs/stade-olympique.md.
 */
import type { Point } from "../geo.ts";
import { Pieces, stuffs, tone, type Spot, type Tone } from "./dressing.ts";
import { levelAt, plans, type Shape } from "./shapes.ts";
import type { Tile } from "./tiles.ts";

type Level = keyof typeof plans;
/** The middle of the bowl in island metres, the height of the esplanade, and the way the axis points. */
const site = { x: 5468.5, y: -17.7, z: -1430, ux: -0.19338, uz: -0.98112 };
const concrete = tone(0xcfceca), white = tone(0xdddcd8), shade = tone(0xa7a59f), dark = tone(0x4a4b4b), green = tone(0x455a51), membrane = tone(0xe9e9e4);
const steel = tone(0xc9ccce), glass = tone(0x1d262d), office = tone(0x3b444e), storey = tone(0x5b646d), pane = tone(0x5d7078), wire = tone(0x6d7173), light = tone(0xffd9a0);
const sides = [1, -1];

/** One rib of each pair: its tip north and east, where it points, its height there and far inwards, and how fast it climbs. */
const ribs: [north: number, east: number, bearing: number, tip: number, top: number, length: number][] = [
  [-153.6, 11.1, -5.3, 16.7, 44.3, 27], [-148.3, 35.6, -19.2, 16.9, 44.1, 27], [-139.3, 58.2, -31.4, 15.5, 44.3, 28],
  [-125.9, 77.7, -41.3, 15, 44.1, 28.5], [-109, 95, -48.7, 14.4, 43.9, 30], [-89.1, 109.2, -54.9, 14.1, 42.3, 27],
  [-67, 120, -63.3, 14.5, 42.2, 27.5], [-43.7, 128.1, -71.9, 14.2, 40.6, 24], [-19.6, 132.6, -81.3, 14.3, 39.5, 22.5],
  [3.7, 134.4, -87, 13.4, 38.3, 20.5], [27, 133.1, -92.5, 13.8, 38.3, 21.5], [48.3, 126.1, -96.8, 14, 37, 18],
  [70, 119, -104.3, 13.8, 36.2, 18], [94.2, 112.8, -117, 13, 36.1, 21], [113.7, 100.8, -124.1, 12.6, 35.3, 20],
  [131.5, 86.2, -132, 12.2, 34.4, 19.5], [146.4, 69, -136.2, 12, 33.3, 18.5],
]; // prettier-ignore
/** The short rib that leans on the tower, and the edge of the roof beside it. */
const last: (typeof ribs)[number] = [150, 38, -155.8, 13.5, 34, 16];
const beside: (typeof ribs)[number] = [152, 46, -151.6, 13.5, 33.6, 17];

/** The tower at so many metres: half its front, where its pillar ends, where its side meets the back, and the back. */
const tower: [up: number, front: Point, pillar: Point, side: Point, back: Point][] = [
  [-6.6, [148, 60], [153, 58], [262, 17], [337, 4]], [4, [147, 54], [163, 45], [255, 10.5], [318, 3.2]],
  [10, [147, 49], [160, 42], [237, 11], [291, 3.2]], [16, [146, 45], [152, 43], [219, 15], [271, 3.2]],
  [22, [142.5, 42.3], [151.5, 39.5], [211, 14.6], [255.5, 3.4]], [28, [140, 39.6], [151, 35], [203, 12.7], [240, 3.6]],
  [36, [137.8, 34.9], [150, 30], [191, 13], [218, 3.9]], [44, [136.4, 30.4], [148.3, 25.7], [182, 12], [203, 3.8]],
  [52, [134.3, 26.2], [145.8, 22], [171.5, 11.5], [191, 3.8]], [60, [131.6, 22.5], [142.3, 18.7], [162.5, 10.7], [180, 3.8]],
  [70, [127.6, 18.8], [137.7, 15.4], [150.5, 10.4], [168.5, 3.7]], [80, [123.2, 15.7], [132.3, 13], [141, 9.7], [157, 3.6]],
  [90, [117.7, 13.75], [125.7, 11], [132, 8.6], [147, 3.5]], [96, [114.4, 13.1], [121, 10.7], [128.5, 7.7], [141.5, 3.5]],
  [100, [111.2, 12.9], [118, 10.3], [134, 4.2], [138, 3.5]], [110, [103.8, 12.8], [111.3, 10.2], [127, 4], [130.5, 3.4]],
  [120, [97, 13.9], [104, 11.6], [119.5, 4], [123.5, 3.4]], [130, [90, 15.9], [96.5, 13.2], [112.3, 4], [117.5, 3.5]],
  [140, [83.2, 17.7], [88.5, 15], [105.5, 4.1], [112, 3.9]], [146, [78.3, 19], [83.5, 16.4], [102.3, 4.2], [109.5, 4.1]],
  [152, [72.2, 20.8], [77.5, 17.8], [98.3, 4.3], [107.5, 4.2]], [158.3, [65.5, 23.5], [71, 20], [95, 4.4], [105.8, 4.3]],
]; // prettier-ignore

/** Where the cables hold the roof, on one side of it. */
const anchors: Point[] = [[-48, 15.5], [-36, 5], [-23, 31.5], [-12, 15.5], [-0.5, 36], [13, 15.5], [35.5, 35.5], [36.5, 15.5], [62, 15.5], [73, 25], [75, 14], [85, 4.5]]; // prettier-ignore

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const within = (v: number) => Math.min(1, Math.max(0, v));
/** The technical ring lies in a plane that falls towards the tower. */
const rim = (north: number) => 37.7 - 0.055 * north;
const oval = (north: number, a: number, b: number) => (angle: number): Point => [north - a * Math.cos(angle), b * Math.sin(angle)];
const ringOutside = oval(19.3, 92.5, 58);
/** The new roof ends in a straight edge in front of the tower, between its two struts. */
const roofEdge = (angle: number, share = 1): Point => {
  const [n, e] = oval(17.75, 76.2 * share, 41 * share)(angle);
  return [Math.min(n, 17.75 + 72.5 * share), e];
};
const roofTop = (n: number, share: number) => rim(n) + 6.8 + 2.6 * (1 - share * share);

/** The sphere of the shells on both sides of the tower's foot. */
const dome = (n: number, e: number) => Math.sqrt(135 ** 2 - (n - 210) ** 2 - (e - 30) ** 2) - 121.9;
/** The outer edge of a shell, from the tower round its corner to the tail. */
const domeEdge: Point[] = [[154, 50], [160, 59], [172, 71.5], [184, 82], [195, 92], [201, 95], [207, 92], [216, 82], [228, 71], [240, 60], [252, 47], [260, 36], [265, 25], [270, 15]]; // prettier-ignore

/** Glass stands a few metres behind that edge. */
const domeGlass = ([n, e]: Point, out = 0): Point => [mix(n, 205, 0.08), e - 6 + out];

type Rib = { at(d: number, off?: number): Point; top(d: number): number; end: number; gutter: number; deep: number };
function ribOf([n, e, bearing, tip, top, length]: (typeof ribs)[number], side: number): Rib {
  const a = (bearing * Math.PI) / 180, u = Math.cos(a), v = Math.sin(a);
  const at = (d: number, off = 0): Point => [n + u * d - v * off, side * (e + v * d + u * off)];
  // As far as the outside of the ring.
  const [p, q] = [(n - 19.3) / 92.5, e / 58], [r, s] = [u / 92.5, v / 58];
  const b = p * r + q * s, a2 = r * r + s * s, inner = b * b - a2 * (p * p + q * q - 1);
  const end = inner > 0 ? (-b - Math.sqrt(inner)) / a2 : 48;
  const north = within((n + 60) / 150);
  return {
    at, end, gutter: 21 - 6 * north, deep: 1 - 0.22 * north,
    top: (d) => Math.min(top - (top - tip) * Math.exp(-d / length), rim(at(d)[0]) + 1),
  }; // prettier-ignore
}
/** From the south, up the east side to the tower. */
const pairs = sides.map((side) => ribs.map((one) => ribOf(one, side)));
/** How far the skin lies below the back of the ribs. */
const sunk = (rib: Rib, d: number) =>
  rib.deep * (d < rib.gutter ? 4.1 + 1.1 * Math.exp((5 - d) / 7) : Math.max(1.8, 3.9 - 0.032 * d));

/** Draws a flat piece so that its front looks the way it is told. */
function plate(p: Pieces, corners: Spot[], way: Spot, colour: Tone, stuff: number = stuffs.plain) {
  const [a, b, c] = [corners[0], corners[1], corners[corners.length - 1]];
  const [d, e, f] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [g, h, i] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const facing = (e * i - f * h) * way[0] + (f * g - d * i) * way[1] + (d * h - e * g) * way[2];
  p.face(facing < 0 ? corners.toReversed() : corners, colour, stuff);
}
/** A curved surface through rows of points, shaded smoothly, whose front looks the way it is told in its middle. */
function skin(p: Pieces, rows: Spot[][], way: Spot, colour: Tone, stuff: number = stuffs.plain) {
  const high = rows.length, wide = rows[0].length;
  const less = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const facing = rows.map((row, i) => row.map((_, j): Spot => {
    const a = less(rows[Math.min(high - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]);
    const b = less(row[Math.min(wide - 1, j + 1)], row[Math.max(0, j - 1)]);
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  })); // prettier-ignore
  const m = facing[high >> 1][wide >> 1], turned = m[0] * way[0] + m[1] * way[1] + m[2] * way[2] < 0;
  const flip = ([x, y, z]: Spot): Spot => (turned ? [-x, -y, -z] : [x, y, z]);
  for (let i = 1; i < high; i++)
    for (let j = 1; j < wide; j++) {
      const four: [number, number][] = [[i - 1, j - 1], [i, j - 1], [i, j], [i - 1, j]];
      if (turned) four.reverse();
      p.face(four.map(([a, b]) => rows[a][b]), colour, stuff, four.map(([a, b]) => flip(facing[a][b])));
    }
} // prettier-ignore
/** A straight beam with four sides. */
function bar(p: Pieces, a: Spot, b: Spot, half: number, deep: number, colour: Tone) {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = (-(b[2] - a[2]) / long) * half, v = ((b[0] - a[0]) / long) * half;
  const edge = ([x, y, z]: Spot, s: number, t: number): Spot => [x + u * s, y + t * deep, z + v * s];
  for (const s of sides) {
    plate(p, [edge(a, s, -1), edge(b, s, -1), edge(b, s, 1), edge(a, s, 1)], [u * s, 0, v * s], colour);
    plate(p, [edge(a, -1, s), edge(b, -1, s), edge(b, 1, s), edge(a, 1, s)], [0, s, 0], colour);
  }
}
/** Two crossed strips, so that a cable has a width from every side. */
function cable(p: Pieces, a: Spot, b: Spot, half: number) {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], flat = Math.hypot(x, z), long = Math.hypot(flat, y);
  for (const w of [[-z / flat, 0, x / flat], [(-x * y) / flat / long, flat / long, (-z * y) / flat / long]]) {
    const edge = (c: Spot, s: number): Spot => [c[0] + w[0] * half * s, c[1] + w[1] * half * s, c[2] + w[2] * half * s];
    p.face([edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1)], wire);
  }
}

/** A rib: its back, its flanks, the beak at its foot and the arm that runs back under the stands. */
function rib(p: Pieces, one: Rib, near: boolean, leaning = false) {
  const half = 1.05, low = one.top(0) - 1;
  const under = (d: number) => mix(3, low, Math.max(0, 1 - d / 14) ** 1.6);
  const from = leaning ? 12 : 0;
  const stops = near ? [0, 2, 5, 9, 14, 20, 28, 38, 50] : [0, 10];
  const along = [...stops.filter((d) => d >= from && d < one.end - 4), one.end];
  const point = (d: number, y: number, s: number): Spot => { const [n, e] = one.at(d, s * half); return [n, y, e]; };
  skin(p, along.map((d) => [point(d, one.top(d), -1), point(d, one.top(d), 1)]), [0, 1, 0], concrete);
  const out = (s: number): Spot => { const [a, b] = one.at(0, s), [c, d] = one.at(0); return [a - c, 0, b - d]; };
  for (const s of sides) {
    for (let k = 1; k < along.length; k++) {
      const [a, b] = [along[k - 1], along[k]];
      const foot = (d: number) => (d < 9.1 && near ? under(d) : one.top(d) - sunk(one, d) - 0.5);
      plate(p, [point(a, foot(a), s), point(b, foot(b), s), point(b, one.top(b), s), point(a, one.top(a), s)], out(s), concrete);
    }
    // A round vent on each flank.
    if (near && !leaning) plate(p, Array.from({ length: 6 }, (_, k) => point(5.6 + 0.45 * Math.cos((k * Math.PI) / 3), low - 0.4 + 0.45 * Math.sin((k * Math.PI) / 3), s * 1.03)), out(s), dark);
    if (near && !leaning) for (const [a, b] of [[5, 10], [10, 17]])
      plate(p, [point(a, under(a), s), point(b, under(b), s), point(b, under(b) + 2.6, s), point(a, under(a) + 4.4, s)], out(s), concrete);
  }
  if (leaning) return;
  const [a, b] = [one.at(0), one.at(1)], ahead: Spot = [a[0] - b[0], 0, a[1] - b[1]];
  plate(p, [point(0, under(0), -1), point(0, under(0), 1), point(0, one.top(0), 1), point(0, one.top(0), -1)], ahead, concrete);
  if (!near) return;
  const below = [0, 2, 5, 10, 17];
  for (let k = 1; k < below.length; k++) {
    const [c, d] = [below[k - 1], below[k]];
    plate(p, [point(c, under(c), -1), point(d, under(d), -1), point(d, under(d), 1), point(c, under(c), 1)], [ahead[0], -1, ahead[2]], shade);
  }
} // prettier-ignore

/** Between two ribs: the white shell, the green roof above it, the band of windows and what leans back below. */
function bay(p: Pieces, a: Rib, b: Rib, near: boolean, roofOnly = false) {
  const row = (d: (rib: Rib) => number, sink?: (rib: Rib, d: number) => number): Spot[] =>
    [a, b].map((rib) => { const far = d(rib), [n, e] = rib.at(far); return [n, sink ? sink(rib, far) : rib.top(far) - sunk(rib, far), e]; });
  const upper = near ? [0, 0.16, 0.4, 0.7, 1] : [0, 0.4, 1], start = (rib: Rib) => (roofOnly ? 13 : rib.gutter);
  skin(p, upper.map((t) => row((rib) => mix(start(rib) + 0.01, rib.end, t))), [0, 1, 0], green);
  if (roofOnly) return;
  const lower = near ? [4.8, 8, 12.5, 1] : [4.8, 1];
  skin(p, lower.map((d) => row((rib) => (d === 1 ? rib.gutter - 0.01 : d))), [0, 1, 0], white);
  const [m, n] = [a.at(0), b.at(0)], [c, d] = [a.at(9), b.at(9)];
  const out: Spot = [m[0] + n[0] - c[0] - d[0], 0, m[1] + n[1] - c[1] - d[1]], down: Spot = [out[0], -4, out[2]];
  const sill = (rib: Rib) => rib.top(4.8) - sunk(rib, 4.8);
  const band = (d0: number, y0: (rib: Rib) => number, d1: number, y1: (rib: Rib) => number, way: Spot, colour: Tone, stuff?: number) =>
    plate(p, [...row(() => d0, y0), ...row(() => d1, y1).reverse()], way, colour, stuff);
  // The gutter between shell and roof.
  if (near) band(a.gutter, (rib) => rib.top(rib.gutter) - sunk(rib, rib.gutter - 0.01), a.gutter, (rib) => rib.top(rib.gutter) - sunk(rib, rib.gutter + 0.01), out, shade);
  // Two lips over the panes, and a sill under them.
  const lips = near ? [[4.4, 0, 4.4, 0.9, 1], [5, 0.9, 5, 1.3, 0], [4.7, 1.3, 4.7, 2.1, 1], [4.5, 5.1, 5, 6.2, 1]] : [];
  for (const [a, up, b, low, bright] of lips) band(a, (rib) => sill(rib) - up, b, (rib) => sill(rib) - low, out, bright ? white : dark);
  band(5.4, (rib) => sill(rib) - (near ? 2.1 : 1.4), 5.2, (rib) => sill(rib) - 5.1, out, glass, stuffs.glass);
  if (!near) band(4.6, sill, 5, (rib) => sill(rib) - 1.4, out, white);
  const y = (t: number) => (rib: Rib) => mix(sill(rib) - 6.2, 3.9, t);
  if (near) {
    band(4.5, (rib) => sill(rib) - 5.1, 5.4, (rib) => sill(rib) - 5.1, [0, 1, 0], white);
    band(5, (rib) => sill(rib) - 6.2, 5.6, y(0), [0, -1, 0], dark);
    const steps = [5.6, 9.2, 9.7, 12];
    for (let k = 1; k < steps.length; k++) band(steps[k - 1], y((steps[k - 1] - 5.6) / 6.4), steps[k], y((steps[k] - 5.6) / 6.4), down, k % 2 ? concrete : dark);
    // Uprights between the panes.
    const [from, to] = [row(() => 5.2, (rib) => sill(rib) - 2.1), row(() => 5, (rib) => sill(rib) - 5.1)];
    for (let k = 1; k < 8; k++) {
      const spot = ([s, t]: Spot[], shift: number): Spot => { const f = k / 8 + shift; return [mix(s[0], t[0], f), mix(s[1], t[1], f), mix(s[2], t[2], f)]; };
      plate(p, [spot(from, -0.0025), spot(from, 0.0025), spot(to, 0.0025), spot(to, -0.0025)], out, shade);
    }
    const lamps = row(() => 12.6, () => 3.7);
    for (const f of [0.3, 0.7]) {
      const [n, e] = [mix(lamps[0][0], lamps[1][0], f), mix(lamps[0][2], lamps[1][2], f)];
      p.box(n - 0.35, n + 0.35, 3.5, 3.72, e - 0.35, e + 0.35, light, stuffs.lamp);
    }
    band(12, () => 3.9, 17, () => 3.7, [0, -1, 0], dark);
  } else band(5.2, (rib) => sill(rib) - 5.1, 12, y(1), down, shade);
  band(17, () => 3.7, 17, () => -0.7, out, glass, stuffs.window);
} // prettier-ignore

/** The rim of the technical ring, the glass between it and the new roof, the roof itself, its two struts and its cables. */
function lid(p: Pieces, near: boolean) {
  const steps = near ? 68 : 24, angles = Array.from({ length: steps + 1 }, (_, k) => (k / steps) * 2 * Math.PI);
  const loop = (at: (angle: number) => Point, up: (n: number) => number) => angles.map((a): Spot => { const [n, e] = at(a); return [n, up(n), e]; });
  const outside = loop(ringOutside, (n) => rim(n) - 2.6), kerb = loop(ringOutside, (n) => rim(n) + 1.2);
  const sill = loop(oval(19.3, 91, 56.5), (n) => rim(n) + 1.2), under = loop((a) => roofEdge(a, 0.985), (n) => rim(n) + 5);
  const hem = loop(roofEdge, (n) => rim(n) + 4.5), edge = loop(roofEdge, (n) => rim(n) + 6.8);
  const around = (a: Spot[], b: Spot[], up: number, colour: Tone, stuff?: number) => {
    for (let k = 0; k < steps; k++) {
      const middle = (angles[k] + angles[k + 1]) / 2;
      plate(p, [a[k], a[k + 1], b[k + 1], b[k]], [-Math.cos(middle), up, Math.sin(middle)], colour, stuff);
    }
  };
  around(outside, kerb, 0, steel);
  if (near) around(kerb, sill, 9, steel);
  around(near ? sill : kerb, under, 4, pane, stuffs.glass);
  around(hem, edge, 0, membrane);
  const rings = near ? [1, 0.8, 0.5, 0.2] : [1, 0.5];
  const rows = rings.map((share) => loop((a) => roofEdge(a, share), (n) => roofTop(n, share)));
  skin(p, rows, [0, 1, 0], membrane);
  plate(p, rows.at(-1)!.slice(0, -1), [0, 1, 0], membrane);
  if (near) {
    // Steel between the panes: sixty-eight beams across and three around.
    const lift = ([n, y, e]: Spot): Spot => [n, y + 0.12, e];
    const across = (k: number, t: number): Spot => lift([mix(sill[k][0], under[k][0], t), mix(sill[k][1], under[k][1], t), mix(sill[k][2], under[k][2], t)]);
    for (let k = 0; k < steps; k++) {
      const [a, b] = [across(k, 0), across(k, 1)], long = Math.hypot(b[0] - a[0], b[2] - a[2]), u = (-(b[2] - a[2]) / long) * 0.16, v = ((b[0] - a[0]) / long) * 0.16;
      plate(p, [[a[0] - u, a[1], a[2] - v], [b[0] - u, b[1], b[2] - v], [b[0] + u, b[1], b[2] + v], [a[0] + u, a[1], a[2] + v]], [0, 1, 0], steel);
      for (const t of [0.25, 0.5, 0.75]) plate(p, [across(k, t - 0.008), across(k + 1, t - 0.008), across(k + 1, t + 0.008), across(k, t + 0.008)], [0, 1, 0], steel);
    }
  }
  for (const s of sides) {
    bar(p, [138, 32.5, 5.2 * s], [90, rim(90) + 5.8, 15.5 * s], 0.75, near ? 0.95 : 1.2, membrane);
    for (const [n, e] of anchors) {
      const share = Math.min(1, Math.hypot((n - 17.75) / 76.2, e / 41)), y = roofTop(n, share);
      // The far ones hang from the top of the niche, the near ones from its foot.
      const t = within((90 - n) / 138), up = mix(106.5, 131.5, t), [front] = towerAt(up)[0];
      cable(p, [n, y + 1, e * s], [front + 1.5, up, Math.min(6.4, 1.2 + e * 0.17) * s], near ? 0.09 : 0.14);
      if (near) p.box(n - 2.4, n + 2, y - 0.6, y + 1.5, e * s - 1.1, e * s + 1.1, membrane);
    }
  }
} // prettier-ignore

/** The four corners of one half of the tower at any height. */
function towerAt(up: number): Point[] {
  let k = 1;
  while (k < tower.length - 1 && tower[k][0] < up) k++;
  const [a, b] = [tower[k - 1], tower[k]], t = (up - a[0]) / (b[0] - a[0]);
  return [1, 2, 3, 4].map((c) => { const [p, q] = [a[c] as Point, b[c] as Point]; return [mix(p[0], q[0], t), mix(p[1], q[1], t)]; });
} // prettier-ignore

function mast(p: Pieces, near: boolean) {
  const heights = near ? tower.map(([up]) => up) : [-6.6, 10, 22, 36, 52, 70, 96, 110, 130, 158.3];
  const strip = (levels: number[], from: number, to: number, s: number, steps = 1): Spot[][] =>
    levels.map((up) => { const all = towerAt(up), [a, b] = [all[from], all[to]]; return Array.from({ length: steps + 1 }, (_, k): Spot => [mix(a[0], b[0], k / steps), up, s * mix(a[1], b[1], k / steps)]); });
  for (const s of sides) {
    const out: Spot = [0.25, 0, s];
    skin(p, strip(heights, 0, 1, s), out, concrete);
    skin(p, strip(heights.filter((h) => h <= 22), 1, 2, s, 2), out, concrete);
    skin(p, strip(heights.filter((h) => h >= 96), 1, 2, s), out, concrete);
    skin(p, strip(heights, 2, 3, s, 2), out, concrete);
    // The glass front of the offices, storey by storey.
    if (near) for (let k = 0; k < 17; k++) {
      const low = 17.7 + k * 4.55, rows = strip([low, low + 0.75, low + 4.55], 1, 2, s);
      plate(p, [...rows[0], ...rows[1].toReversed()], out, storey, stuffs.glass);
      plate(p, [...rows[1], ...rows[2].toReversed()], out, office, stuffs.window);
    } else skin(p, strip([22, 36, 52, 70, 96], 1, 2, s), out, office, stuffs.window);
    // Slots of the observatory.
    for (const up of near ? [144.4, 148.2, 152] : []) {
      const [a, b] = [towerAt(up), towerAt(up + 1.2)];
      const spot = (c: Point[], y: number, t: number): Spot => [mix(c[0][0], c[2][0], t), y, s * (mix(c[0][1], c[2][1], t) + 0.25)];
      plate(p, [spot(a, up, 0.1), spot(a, up, 0.42), spot(b, up + 1.2, 0.42), spot(b, up + 1.2, 0.1)], out, glass, stuffs.window);
    }
  }
  // The back, with the rails of the funicular along its middle.
  const back = (levels: number[], a: number, b: number, lift: number): Spot[][] => levels.map((up) => { const [n, e] = towerAt(up)[3]; return [[n + lift, up, e * a], [n + lift, up, e * b]]; });
  skin(p, back(heights, -1, 1, 0), [1, 0.4, 0], concrete);
  if (near) for (const s of sides) skin(p, back(heights.slice(1, -3), 0.18 * s, 0.5 * s, 0.25), [1, 0.4, 0], wire);
  const [f, , , g] = towerAt(158.3);
  plate(p, [[f[0], 158.3, f[1]], [g[0], 158.3, g[1]], [g[0], 158.3, -g[1]], [f[0], 158.3, -f[1]]], [0, 1, 0], concrete);
  front(p, near);
  if (!near) return;
  p.box(84, 101, 158.3, 161.4, -4, 4, steel);
  p.box(95.8, 96.1, 161.4, 166, -0.15, 0.15, steel);
  for (const s of sides) bar(p, [66.2, 158.9, 23 * s], [94, 158.9, 4.8 * s], 0.06, 0.6, pane);
  bar(p, [66.2, 158.9, -23], [66.2, 158.9, 23], 0.06, 0.6, pane);
  // The line of light along the top of its face.
  plate(p, [[65.4, 157.9, -23], [65.4, 157.9, 23], [65.4, 158.2, 23], [65.4, 158.2, -23]], [-1, 0, 0], light, stuffs.lamp);
} // prettier-ignore

/** The face over the bowl: two tall windows, the niche the cables come from, and the windows of the observatory. */
function front(p: Pieces, near: boolean) {
  const south: Spot = [-1, -0.3, 0];
  const spot = (up: number, e: number, ahead = 0): Spot => [towerAt(up)[0][0] - ahead, up, e];
  const quad = (low: number, high: number, e: (up: number) => [number, number], colour: Tone, stuff?: number, ahead = 0) => {
    const [a, b] = [e(low), e(high)], lean = (up: number): Spot => [-1, (towerAt(up + 2)[0][0] - towerAt(up - 2)[0][0]) / 4, 0];
    const four: Spot[] = [spot(low, a[0], ahead), spot(low, a[1], ahead), spot(high, b[1], ahead), spot(high, b[0], ahead)], facing = [lean(low), lean(low), lean(high), lean(high)];
    if (a[0] < a[1]) p.face(four, colour, stuff, facing);
    else p.face(four.toReversed(), colour, stuff, facing.toReversed());
  };
  const half = (up: number) => towerAt(up)[0][1];
  const inner = (up: number) => mix(7.2, 4.2, (up - 47) / 45), outer = (up: number) => mix(18.4, 7.6, (up - 47) / 45);
  // The city gives its height along the slope: 35 m.
  const niche = (up: number) => mix(4.55, 8.95, (up - 105.5) / 29);
  const between = (from: number, to: number) => [from, ...tower.map(([up]) => up).filter((up) => up > from && up < to && (near || up % 20 < 1 || up === 52)), to];
  const zone = (from: number, to: number, draw: (low: number, high: number) => void) => between(from, to).reduce((a, b) => (draw(a, b), b));
  const whole = (low: number, high: number) => quad(low, high, (up) => [-half(up), half(up)], concrete);
  zone(20, 47, whole);
  zone(47, 92, (low, high) => {
    quad(low, high, (up) => [-inner(up), inner(up)], concrete);
    for (const s of sides) {
      quad(low, high, (up) => [s * inner(up), s * outer(up)], glass, stuffs.window);
      quad(low, high, (up) => [s * outer(up), s * half(up)], concrete);
    }
  });
  zone(92, 105.5, whole);
  zone(105.5, 134.5, (low, high) => {
    const deep = (up: number) => 7.4 * Math.min(1, (up - 103.5) / 8);
    const corner = (up: number, e: number): Spot => [towerAt(up)[0][0] + deep(up), up, e];
    plate(p, [corner(low, -niche(low)), corner(low, niche(low)), corner(high, niche(high)), corner(high, -niche(high))], south, shade);
    for (const s of sides) {
      quad(low, high, (up) => [s * niche(up), s * half(up)], concrete);
      plate(p, [spot(low, s * niche(low)), corner(low, s * niche(low)), corner(high, s * niche(high)), spot(high, s * niche(high))], [0, 0, -s], shade);
    }
    for (const [at, end, way] of [[134.5, high, -1], [105.5, low, 1]])
      if (at === end) plate(p, [spot(at, -niche(at)), corner(at, -niche(at)), corner(at, niche(at)), spot(at, niche(at))], [0, way, 0], shade);
  });
  zone(134.5, 158.3, whole);
  // Rounded corners at the top of the niche.
  if (near) for (const s of sides) plate(p, [spot(134.6, 9 * s, 0.1), spot(134.6, 6.2 * s, 0.1), spot(133.9, 7.8 * s, 0.1), spot(131.6, 8.6 * s, 0.1)], south, concrete);
  const window = (low: number, high: number, a: number, b: number, colour = glass) => quad(low, high, () => [a, b], colour, stuffs.window, 0.25);
  for (const s of sides) window(38.4, 40.6, 9.8 * s, 21 * s);
  for (const e of [-1, 0, 1]) {
    window(145.4, 149.4, e * 6.9 - 2.8, e * 6.9 + 2.8);
    window(152.6, 154.1, e * 7.7 - 2.9, e * 7.7 + 2.9);
  }
} // prettier-ignore

/** The two shells at the foot of the tower, over the pools: a piece of a sphere on three points, with glass under its edges. */
function shells(p: Pieces, near: boolean) {
  const edge = near ? domeEdge : domeEdge.filter((_, k) => k % 3 === 0 || k === 5 || k === 11);
  const across = near ? [0, 0.3, 0.6, 0.85, 1] : [0, 0.55, 1];
  const inner = (n: number) => Math.max(3, 43 - (n - 150) * 0.4);
  for (const s of sides) {
    skin(p, across.map((t) => edge.map(([n, e]): Spot => { const at = mix(inner(n), e, t); return [n, dome(n, at), s * at]; })), [0, 1, 0], concrete);
    for (let k = 1; k < edge.length; k++) {
      const [[a, b], [c, d]] = [edge[k - 1], edge[k]], way: Spot = [d - b, 0, s * (a - c)];
      const out: Spot = way[2] * s < 0 ? [-way[0], 0, -way[2]] : way;
      plate(p, [[a, dome(a, b) - 1.5, s * b], [c, dome(c, d) - 1.5, s * d], [c, dome(c, d), s * d], [a, dome(a, b), s * b]], out, concrete);
      const [f, g] = [domeGlass(edge[k - 1]), domeGlass(edge[k])];
      if (near) plate(p, [[a, dome(a, b) - 1.5, s * b], [c, dome(c, d) - 1.5, s * d], [g[0], dome(...g) - 1.5, s * g[1]], [f[0], dome(...f) - 1.5, s * f[1]]], [0, -1, 0], shade);
      plate(p, [[f[0], -7.6, s * f[1]], [g[0], -7.6, s * g[1]], [g[0], dome(...g) - 1.4, s * g[1]], [f[0], dome(...f) - 1.4, s * f[1]]], out, glass, stuffs.window);
    }
    if (!near) continue;
    // The foot at its outer corner.
    const foot = Array.from({ length: 9 }, (_, k): Point => [201 + 4 * Math.cos((k * Math.PI) / 4), 97 + 4 * Math.sin((k * Math.PI) / 4)]);
    for (let k = 1; k < 9; k++) {
      const [[a, b], [c, d]] = [foot[k - 1], foot[k]];
      plate(p, [[a, -7.6, s * b], [c, -7.6, s * d], [c, -2.6, s * d], [a, -2.6, s * b]], [a + c - 402, 0, s * (b + d - 194)], concrete);
    }
    plate(p, foot.slice(1).map(([n, e]): Spot => [n, -2.6, s * e]), [0, 1, 0], concrete);
    // A row of skylights beside the tower, like gills.
    for (let k = 0; k < 17; k++) {
      const n = 178 + k * 3.95, m = 43 - (n - 177) * 0.36, long = 5.4 - k * 0.09;
      const lift = (a: number, e: number): Spot => [n + a, dome(n + a, m + e * long) + 0.22, s * (m + e * long)];
      plate(p, [lift(0, -1), lift(1.15, -0.62), lift(1.5, 0), lift(1.15, 0.62), lift(0, 1), lift(-1.15, 0.62), lift(-1.5, 0), lift(-1.15, -0.62)], [0, 1, 0], office, stuffs.window);
    }
  }
} // prettier-ignore

/** From across the river: a ring of slopes, the roof and the leaning tower. */
function silhouette(p: Pieces) {
  const angles = Array.from({ length: 17 }, (_, k) => (k * Math.PI) / 8);
  const loop = (at: (a: number) => Point, up: (n: number) => number) => angles.map((a): Spot => { const [n, e] = at(a); return [n, up(n), e]; });
  const rows = [loop(oval(-2, 138, 118), () => -4), loop(oval(-2, 146, 128), (n) => 14.5 - 0.01 * n), loop(oval(8, 124, 100), (n) => 30 - 0.03 * n), loop(ringOutside, rim), loop((a) => roofEdge(a), (n) => rim(n) + 6)];
  rows.forEach((row, k) => k && skin(p, [rows[k - 1], row], [0, 1, 0], [shade, shade, concrete, green, pane][k]));
  plate(p, rows[4].slice(0, -1), [0, 1, 0], membrane);
  const heights = [-7, 22, 60, 110, 158.3];
  const at = heights.map((up) => { const [a, , , d] = towerAt(up); return [[a[0], up, -a[1]], [a[0], up, a[1]], [d[0], up, d[1] + 1], [d[0], up, -d[1] - 1]] as Spot[]; });
  for (let k = 1; k < at.length; k++) for (let c = 0; c < 4; c++) {
    const d = (c + 1) % 4;
    plate(p, [at[k - 1][c], at[k - 1][d], at[k][d], at[k][c]], [[-1, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, -1]][c] as unknown as Spot, concrete);
  }
  plate(p, at[4], [0, 1, 0], concrete);
} // prettier-ignore

const inIsland = ([n, e]: Point): Point => [site.x + n * site.ux - e * site.uz, site.z + n * site.uz + e * site.ux];
/** Where nobody can walk: the glass at the foot of the bowl, and the foot of the tower with its shells. */
export function footings(): { rings: Point[][] }[] {
  // A step before the glass, so that nobody's eye gets through it.
  const [right, left] = pairs.map((pair) => pair.map((rib) => rib.at(16.2)));
  const bowl: Point[] = [...right, [128, 40], [128, -40], ...left.toReversed()];
  const east: Point[] = [[126, 38], [146, 48], [147.4, 61], [154, 59], ...domeEdge.slice(1).map((at) => domeGlass(at, 0.8)), [276, 16], [300, 12], [338, 5]];
  const foot = [...east, ...east.map(([n, e]): Point => [n, -e]).toReversed()];
  const corner = (side: number) => Array.from({ length: 8 }, (_, k): Point => [201 + 4.6 * Math.cos((k * Math.PI) / 4), side * 97 + 4.6 * Math.sin((k * Math.PI) / 4)]);
  return [bowl, foot, corner(1), corner(-1)].map((ring) => ({ rings: [ring.map(inIsland)] }));
} // prettier-ignore

/** The plain blocks of the survey that the model stands for, whichever file they come from. */
function blocks(t: Tile, unit: number, west: number, north: number) {
  const found = new Set<number>();
  for (let b = 0, r = 0, k = 0; b < t.floor.length; b++) {
    const start = k, end = start + t.corners[r];
    for (let n = 0; n < t.rings[b]; n++) k += t.corners[r++];
    const middle = (list: Int16Array) => {
      let [low, high] = [Infinity, -Infinity];
      for (let c = start; c < end; c++) [low, high] = [Math.min(low, list[c]), Math.max(high, list[c])];
      return [((low + high) / 2) * unit, (high - low) * unit];
    };
    const [x, wide] = middle(t.x), [z] = middle(t.z);
    if (t.tall[b] > 300 && wide > 15 && Math.hypot(x + west - 5455, z + north + 1530) < 60) found.add(b);
  }
  return found;
}
/** The base of the esplanade runs on under the shells and the tail of the tower, where it would close their arches. Tells which block it is. */
function clear(t: Tile, west: number, north: number) {
  let base: { b: number; start: number; end: number } | undefined;
  for (let b = 0, r = 0, k = 0; b < t.floor.length; b++) {
    const start = k, end = start + t.corners[r];
    for (let n = 0; n < t.rings[b]; n++) k += t.corners[r++];
    if (t.tall[b] > 40 || end - start < 60 || Math.hypot(t.x[start] / 10 + west - site.x, t.z[start] / 10 + north - site.z) > 400) continue;
    base = { b, start, end };
    for (let c = start; c < end; c++) {
      const x = t.x[c] / 10 + west - site.x, z = t.z[c] / 10 + north - site.z;
      const n = x * site.ux + z * site.uz, e = z * site.ux - x * site.uz;
      if (n <= 146 || Math.abs(e) > 112) continue;
      t.x[c] = Math.round((site.x + 146 * site.ux - e * site.uz - west) * 10);
      t.z[c] = Math.round((site.z + 146 * site.uz + e * site.ux - north) * 10);
    }
  }
  return base;
}
/** People walk on the esplanade. Only where its base stands out of lower ground does it hold them up. */
function ledges(t: Tile, { b, start, end }: { b: number; start: number; end: number }, west: number, north: number) {
  const top = (t.floor[b] + t.tall[b]) / 10, found: { rings: Point[][] }[] = [];
  for (let c = start; c < end; c++) {
    const d = c + 1 < end ? c + 1 : start;
    const [x, z, u, v] = [t.x[c] / 10, t.z[c] / 10, t.x[d] / 10, t.z[d] / 10], long = Math.hypot(u - x, v - z);
    const [n, m] = [-(v - z) / long, (u - x) / long], [a, e] = [(x + u) / 2 + 2 * n, (z + v) / 2 + 2 * m];
    if (!long || Math.min(a, e) < 0 || Math.max(a, e) > 512 || levelAt(t, plans.near, a, e) > top - 0.8) continue;
    const spot = (p: number, q: number, s: number): Point => [p - n * s + west, q - m * s + north];
    found.push({ rings: [[spot(x, z, 0), spot(x, z, 0.4), spot(u, v, 0.4), spot(u, v, 0)]] });
  }
  return found;
} // prettier-ignore

/** The part of the stadium that a tile draws. The bowl and its cables go with one near tile, the tower with the next. */
export function stade(tile: Tile, kind: Level, i: number, j: number): { shape: Shape; replaced: Set<number>; absent?: number[]; footings?: { rings: Point[][] }[] } | undefined {
  const size = plans[kind].size, west = i * size[0], north = j * size[1];
  const near = kind === "near", bowl = near && i === 10 && j === -3, foot = near && i === 10 && j === -4;
  if (near ? !bowl && !foot : kind === "middle" && (i !== 2 || j !== -1)) return;
  const replaced = blocks(tile, plans[kind].unit, west, north);
  if (!replaced.size) return;
  const base = kind === "far" || foot ? undefined : clear(tile, west, north);
  const p = new Pieces(near ? 0.02 : kind === "middle" ? 0.08 : 1.5);
  p.stand(site.x - west, site.y, site.z - north, site.ux, site.uz);
  if (kind === "far") {
    const across = Math.ceil(size[0] / 2048);
    p.of(0, 0, Math.floor((site.x - west) / 2048) + across * Math.floor((site.z - north) / 2048));
    silhouette(p);
    return { shape: p.shape(), replaced };
  }
  if (!foot) {
    p.of(0, 0, near ? 0 : 6);
    for (const pair of pairs) for (const one of pair) rib(p, one, near);
    const edges = sides.map((side) => ribOf(beside, side)), row = [...pairs[1].toReversed(), ...pairs[0]];
    row.forEach((one, k) => k && bay(p, row[k - 1], one, near));
    sides.forEach((side, k) => {
      bay(p, pairs[k].at(-1)!, edges[k], near);
      rib(p, ribOf(last, side), near, true);
    });
    bay(p, edges[0], edges[1], near, true);
    lid(p, near);
  }
  if (!bowl) {
    p.of(0, 0, near ? 0 : 2);
    mast(p, near);
    shells(p, near);
  }
  if (!near) return { shape: p.shape(), replaced };
  return { shape: p.shape(), replaced, absent: [...replaced, ...(base ? [base.b] : [])], footings: [...footings(), ...(base ? ledges(tile, base, west, north) : [])] };
} // prettier-ignore
