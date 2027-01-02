import type { Drawing } from "./facades";
import { withoutBoxes } from "./shopPortraits.ts";

type Box = Drawing["boxes"][number];
type Part = NonNullable<Drawing["parts"]>[number];
type Rect = [left: number, right: number, low: number, high: number];

/** What covers less of an opening than this at its edge only touches its frame. */
const touch = 0.06;
/** What belongs to an opening: a kickplate up to this high at its foot, a transom up to this high across it, and posts this thin. */
const kickplate = 0.32,
  transom = 0.12,
  post = 0.14;
/** How far the edge of a roof, each row of bricks under it and the pattern under those come down over the wall. */
const edge = 0.1,
  row = 0.15,
  pattern = 0.25;
/** How far a cornice comes down over the wall. */
const hangs = 0.63;
/** Half the width of the pipe that brings the rain down, with the air beside it, and how far it may move to the side. */
const pipe = 0.11,
  aside = 1.2;
const rectOf = (x: number, y: number, w: number, h: number): Rect => [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
/** How deep two rectangles lie over each other, on their shallowest side. */
const over = (p: Rect, q: Rect) => Math.min(Math.min(p[1], q[1]) - Math.max(p[0], q[0]), Math.min(p[3], q[3]) - Math.max(p[2], q[2]));

/** Whether a sign stands on a board, which covers what it covers. */
const carries = (signs: Drawing["signs"], board: Rect) => (signs ?? []).some((s) => board.every((v, k) => Math.abs(v - Number(s[k])) < 0.2));

/** How thick a band of stone is, and how little it may stand before its wall. */
const course = 0.06,
  proud = 0.03;
/** A band runs along the front of a bay and goes on along the wall behind it, where the bay ends. */
function bandsOnWalls(d: Drawing, held: Set<number>): Box[][] {
  return d.boxes.map((box, i) => {
    const [x, , z, w, , deep, , tilt, turn, , roll] = box;
    if (held.has(i) || tilt || turn || roll || Math.abs(deep - course) > 0.005 || z < 0.25) return [box];
    const bays = d.wall.filter(([, , , , , front, , turned]) => !turned && (front ?? 0) > 0.2 && z > front! && z - front! < proud);
    if (!bays.length) return [box];
    const ends = [x - w / 2, x + w / 2];
    let past = [ends];
    for (const [l, r] of bays) past = past.flatMap(([a, b]) => [[a, Math.min(b, l)], [Math.max(a, r), b]]).filter(([a, b]) => b - a > 0.15);
    if (!past.length || past[0] === ends) return [box];
    const piece = ([l, r]: number[], out: number) => [(l + r) / 2, box[1], out, r - l, ...box.slice(4)] as unknown as Box;
    const edges = [ends[0], ...past.flat().sort((a, b) => a - b), ends[1]],
      on = edges.flatMap((l, k) => (k % 2 || edges[k + 1] - l < 0.03 ? [] : [[l, edges[k + 1]]]));
    return [...on.map((v) => piece(v, z)), ...past.map((v) => piece(v, z - bays[0][5]!))];
  });
}

/** What is left of a rectangle around an opening. */
function around([l, r, b, t]: Rect, [x0, x1, y0, y1]: Rect): Rect[] {
  const low = Math.max(b, y0),
    high = Math.min(t, y1);
  return ([[l, r, b, low], [l, r, high, t], [l, x0, low, high], [x1, r, low, high]] as Rect[]).filter((v) => Math.min(v[1] - v[0], v[3] - v[2]) > 0.03);
}

/** The same front with its corner stones, bands, panels and cornice cut out around the windows and doors that stand in them, and its downspouts beside them. */
export function clearOpenings(d: Drawing): Drawing {
  const parts = d.parts ?? [];
  const openings = parts
    .filter((p) => (p[0] === "window" || p[0] === "door") && Math.abs(+p[10]) < 0.01)
    .map((p) => ({ z: +p[7], rect: rectOf(+p[5], +p[6], +p[8], +p[9]) }));
  /** An arch lies flat, so none fits over a window on the turned side of a bay. */
  const astray = new Set(parts.filter((p) => p[0] === "arch" && Math.abs(+p[10]) < 0.01 && parts.some((o) => {
    const over = (o[0] === "window" || o[0] === "door") && Math.abs(+o[5] - +p[5]) < 0.3 && Math.abs(+o[6] + +o[9] / 2 - +p[6] - +p[9] / 2) < 0.15;
    return over && Math.abs(+o[10]) > 0.05;
  })));
  const before = (z: number, rect: Rect) => openings.filter((o) => Math.abs(z - o.z) < 0.2 && over(rect, o.rect) > touch).map((o) => o.rect);
  const cornices = new Set(parts.filter((p) => p[0] === "cornice" && before(+p[7], [+p[5] - +p[8] / 2, +p[5] + +p[8] / 2, +p[6] - hangs, +p[6]]).length));
  /** The edge of the roof with as many rows of bricks as there is room for above the windows. */
  const fits = (p: Part) => {
    const [x, y, z, w] = [+p[5], +p[6], +p[7], +p[8]];
    const clear = (rows: number, more: number) => !before(z, [x - w / 2, x + w / 2, y - edge - row * rows - more, y]).length;
    let rows = Number(p[12] ?? 0);
    const patterned = Boolean(Number(p[13] ?? 0));
    if (p[0] !== "cap" || (!rows && !patterned) || clear(rows, patterned ? pattern : 0)) return p;
    while (rows && !clear(rows, 0)) rows--;
    return p.map((v, k) => (k === 12 ? rows : k === 13 ? 0 : v)) as Part;
  };
  const half = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]) / 2;
  /** A downspout beside the windows it would run over. */
  const beside = (p: Part) => {
    if (p[0] !== "fixture" || p[11] !== "downspout" || Math.abs(+p[10]) > 0.01) return p;
    const [x, y, z, , h] = p.slice(5) as number[];
    const free = (at: number) => Math.abs(at) < half - pipe && !openings.some((o) => Math.abs(z - o.z) < 0.2 && over([at - pipe, at + pipe, y - h / 2, y + h / 2], o.rect) > 0.001);
    if (free(x)) return p;
    const places = openings.flatMap(({ rect: [l, r] }) => [l - pipe, r + pipe]).filter((at) => Math.abs(at - x) < aside && free(at));
    const to = places.sort((s, t) => Math.abs(s - x) - Math.abs(t - x))[0];
    return to === undefined ? p : (p.map((v, k) => (k === 5 ? to : v)) as Part);
  };
  const fitting = parts.map((p) => beside(fits(p)));
  const held = new Set([d.path ?? [], d.paths ?? []].flat());
  for (const p of parts) if (!cornices.has(p)) for (let i = p[1]; i < p[2]; i++) held.add(i);
  const gone = new Set<number>([...astray].flatMap((p) => Array.from({ length: p[2] - p[1] }, (_, i) => p[1] + i))),
    left: Box[] = [];
  /** What stays of one flat piece of trim. */
  const cut = (box: Box): Box[] => {
    const [x, y, z, w, h, deep, , tilt, turn, , roll] = box;
    if (tilt || turn || roll || deep >= 0.2) return [box];
    const own = rectOf(x, y, w, h);
    if (carries(d.signs, own)) return [box];
    let pieces = [own];
    for (const o of before(z, own)) {
      const within = own[0] > o[0] - touch && own[1] < o[1] + touch,
        across = w > (o[1] - o[0]) * 0.8 && h < (own[2] < o[2] + touch ? kickplate : transom);
      if (within && (across || (w < post && h > (o[3] - o[2]) / 2))) continue;
      pieces = pieces.flatMap((p) => (over(p, o) > 0 ? around(p, o) : [p]));
    }
    if (pieces.length === 1 && pieces[0] === own) return [box];
    return pieces.map(([l, r, b, t]) => [(l + r) / 2, (b + t) / 2, z, r - l, t - b, ...box.slice(5)] as unknown as Box);
  };
  const boxes = bandsOnWalls(d, held).map((pieces, i): Box => {
    const [first, ...more] = held.has(i) ? pieces : pieces.flatMap(cut);
    if (!first) gone.add(i);
    left.push(...more);
    return first ?? d.boxes[i];
  });
  if (!gone.size && !cornices.size && !astray.size && fitting.every((p, i) => p === parts[i]) && boxes.every((b, i) => b === d.boxes[i])) return d;
  const kept = withoutBoxes({ ...d, boxes, parts: fitting.filter((_, i) => !cornices.has(parts[i]) && !astray.has(parts[i])) }, gone);
  return { ...kept, boxes: [...kept.boxes, ...left] };
}
