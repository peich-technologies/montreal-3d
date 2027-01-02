import { strides, type Drawing, type Loose } from "./facades.ts";
import { glazed, marks, numbered, surfaces } from "./tiles.ts";

type XYZ = [number, number, number];
type Box = Drawing["boxes"][number];
type Rod = Drawing["rods"][number];

const tile = (name: string) => surfaces.indexOf(name);
// Cut stone and planks, each with edges of its own.
export const stone = tile("concrete") + marks.dressed,
  wood = tile("boards") + marks.dressed;
// In the order the glass shader draws them.
export const hangings = [
  "dark",
  "blind",
  "half_blind",
  "curtains",
  "sheer",
  "shade",
  "door",
  "frosted",
] as const;
type Hanging = (typeof hangings)[number];

const channels = (color: string) =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
export function tone(color: string, factor: number) {
  return (
    "#" +
    channels(color)
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v * factor)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
const woody = (color: string) => {
  const [r, g, b] = channels(color);
  return r > g * 1.12 && g > b * 1.08 && r < 215;
};

// The same home always gets the same small differences.
function chance(d: Drawing) {
  let state = 7;
  for (const c of d.name) state = (state * 31 + c.charCodeAt(0)) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

class Bench {
  boxes: Box[] = [];
  rods: Rod[] = [];

  // A part measures from the middle of its own opening, turned with its wall.
  at(x: number, y: number, z: number, yaw = 0) {
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    return (
      u: number,
      v: number,
      out: number,
      w: number,
      h: number,
      depth: number,
      color: string,
      surface?: number,
      roll = 0,
    ) => {
      if (w <= 0 || h <= 0 || depth <= 0) return;
      this.boxes.push([
        x + u * cos + out * sin,
        y + v,
        z - u * sin + out * cos,
        w,
        h,
        depth,
        color,
        0,
        yaw,
        surface,
        roll,
      ]);
    };
  }
  rod(a: XYZ, b: XYZ, size: number, color: string, tall?: number) {
    this.rods.push(
      tall === undefined ? [a, b, size, color] : [a, b, size, color, tall],
    );
  }
}
type Place = ReturnType<Bench["at"]>;

const pane = "#ffffff";
function hanging(random: () => number, door = false): Hanging {
  if (door) return random() < 0.6 ? "door" : "frosted";
  const pick = random();
  return pick < 0.24
    ? "dark"
    : pick < 0.42
      ? "blind"
      : pick < 0.6
        ? "half_blind"
        : pick < 0.8
          ? "curtains"
          : pick < 0.92
            ? "sheer"
            : "shade";
}

// What a photo showed behind the glass, where it showed anything.
const seen = (behind?: string): Hanging | undefined =>
  hangings.find((h) => h === behind);

// Four bars around an opening `w` by `h`, `bar` wide and `depth` deep from `out`.
function border(
  put: Place,
  u: number,
  v: number,
  w: number,
  h: number,
  bar: number,
  out: number,
  depth: number,
  color: string,
) {
  for (const s of [-1, 1])
    put(u + s * (w / 2 - bar / 2), v, out, bar, h, depth, color);
  for (const s of [-1, 1])
    put(u, v + s * (h / 2 - bar / 2), out, w - 2 * bar, bar, depth, color);
}

// Column widths, the share of a top light, and whether each column slides up.
function layout(
  kind: string,
  division: string,
  w: number,
  h: number,
): [number[], number, boolean] {
  const even = (n: number) => Array<number>(n).fill(1 / n);
  const three = w > 1.9 ? [0.26, 0.48, 0.26] : even(3);
  switch (division) {
    case "one":
      return [[1], 0, false];
    case "sash":
      return [[1], 0, true];
    case "cross":
      return [even(2), 0, true];
    case "transom_one":
      return [[1], 0.27, false];
    case "transom_two":
      return [even(2), 0.27, false];
    case "transom_three":
      return [three, 0.27, false];
    case "two":
      return [even(2), 0, false];
    case "three":
      return [three, 0, false];
    case "grid":
      return [even(Math.max(2, Math.round(w / 0.45))), 0, false];
  }
  const light = h > 1.55 ? 0.24 : 0;
  if (kind === "pair" || kind === "stair") return [even(2), light, false];
  if (kind === "triple") return [three, light, false];
  if (kind === "sash")
    return w > h * 1.15 ? [even(2), 0, false] : [[1], 0, true];
  return [[1], 0, false];
}

export function windowParts(
  put: Place,
  w: number,
  h: number,
  kind: string,
  frame: string,
  sill: string,
  look: Hanging,
  division = "",
  panes: [number, number] = [1, 1],
) {
  const glass = glazed + hangings.indexOf(look);
  const dark = tone(frame, 0.72);
  border(put, 0, 0, w, h, 0.055, -0.1, 0.12, frame);
  border(put, 0, 0, w - 0.11, h - 0.11, 0.016, -0.115, 0.1, dark);
  const iw = w - 0.11,
    ih = h - 0.11;
  put(0, 0, -0.165, iw, ih, 0.02, pane, glass);
  const [columns, light, sash] = layout(kind, division, w, h);
  const top = light ? ih * light : 0,
    low = ih - top,
    mid = -top / 2;
  const bar = (u: number, v: number, wide: number, tall: number) =>
    put(u, v, -0.112, wide, tall, 0.085, frame);
  let left = -iw / 2;
  columns.forEach((part, i) => {
    const span = iw * part,
      u = left + span / 2;
    if (i) bar(left, mid, 0.055, low);
    if (sash) {
      // The lower sash runs in front of the upper one.
      bar(u, mid, span, 0.052);
      border(put, u, mid + low / 4, span, low / 2, 0.032, -0.14, 0.04, frame);
      border(put, u, mid - low / 4, span, low / 2, 0.04, -0.106, 0.05, frame);
    } else border(put, u, mid, span, low, 0.036, -0.132, 0.05, frame);
    left += span;
  });
  if (top) {
    bar(0, ih / 2 - top, iw, 0.06);
    border(put, 0, ih / 2 - top / 2, iw, top, 0.028, -0.135, 0.04, frame);
  }
  // Thin bars that divide the panes themselves.
  const [across, down] = panes;
  for (let i = 1; i < across; i++)
    put(iw * (i / across - 0.5), 0, -0.148, 0.016, ih, 0.02, frame);
  for (let i = 1; i < down; i++)
    put(0, ih * (i / down - 0.5), -0.148, iw, 0.016, 0.02, frame);
  if (kind === "stair") {
    const rows = Math.max(2, Math.round(h / 0.55));
    for (let i = 1; i < rows; i++) bar(0, ih * (i / rows - 0.5), iw, 0.035);
  }
  if (sill === "none") return;
  // The sill slopes out over the wall, with a drip under its nose.
  put(0, -h / 2 - 0.045, 0.02, w + 0.2, 0.09, 0.2, sill, stone);
  put(0, -h / 2 - 0.098, 0.005, w + 0.16, 0.022, 0.13, tone(sill, 0.8), stone);
  put(0, -h / 2 + 0.008, -0.05, w, 0.02, 0.12, frame);
}

function lever(put: Place, u: number, v: number, out: number, side: number) {
  const brass = "#a88d5a";
  put(u, v, out, 0.045, 0.2, 0.02, brass);
  put(u, v + 0.02, out + 0.035, 0.022, 0.022, 0.06, brass);
  put(u - side * 0.05, v + 0.02, out + 0.06, 0.12, 0.022, 0.018, brass);
  put(u, v + 0.17, out + 0.005, 0.05, 0.05, 0.025, brass);
}

// Glass cut into a solid leaf: a slim strip, an oval, an arch, a half circle or a stack of panes.
function lightParts(
  put: Place,
  u: number,
  foot: number,
  inner: number,
  tall: number,
  shape: string,
  glass: number,
  rim: string,
) {
  const light = (v: number, w: number, h: number) => {
    put(u, foot + v, -0.1, w + 0.05, h + 0.05, 0.02, rim);
    put(u, foot + v, -0.088, w, h, 0.012, pane, glass);
  };
  if (shape === "narrow") return light(tall * 0.66, 0.13, tall * 0.4);
  if (shape === "stack") {
    for (let k = 0; k < 3; k++) light(tall * (0.52 + 0.155 * k), inner * 0.38, tall * 0.11);
    return;
  }
  // A curved outline is a pile of thin slices.
  const [middle, wide, high] = {
    oval: [0.6, 0.5, 0.56],
    arched: [0.69, 0.62, 0.38],
    fan: [0.84, 0.62, 0.13],
  }[shape]!;
  const n = 30;
  for (const [out, grow, depth, color, surface] of [
    [-0.1, 0.05, 0.02, rim, undefined],
    [-0.088, 0, 0.012, pane, glass],
  ] as const) {
    const w = inner * wide + grow,
      h = tall * high + grow;
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const share =
        shape === "oval"
          ? Math.sqrt(1 - (2 * f - 1) ** 2) ** 0.7
          : shape === "fan"
            ? Math.sqrt(1 - f * f)
            : f < 0.65
              ? 1
              : Math.sqrt(1 - ((f - 0.65) / 0.35) ** 2 * 0.96);
      put(u, foot + tall * middle + h * (f - 0.5), out, w * share, h / n + 0.0005, depth, color, surface);
    }
  }
}

export function doorParts(
  put: Place,
  w: number,
  h: number,
  kind: string,
  frame: string,
  leaf: string,
  side: number,
  look: Hanging,
  division = "",
  transom = h > 2.24,
  sidelights = "",
  shape = "",
  face = "panels",
) {
  const glass = glazed + hangings.indexOf(look);
  if (sidelights === "double") kind = "double";
  else if (sidelights === "none" && (kind === "side" || (kind === "double" && w < 1.3))) kind = "glazed";
  const back = -0.165;
  if (kind === "slider") {
    const metal = frame;
    border(put, 0, 0, w, h, 0.055, -0.1, 0.12, metal);
    put(0, 0, back, w - 0.1, h - 0.1, 0.02, pane, glass);
    for (const s of [-1, 1])
      border(
        put,
        s * (w / 4 - 0.02),
        0,
        w / 2,
        h - 0.1,
        0.055,
        s > 0 ? -0.11 : -0.135,
        0.04,
        metal,
      );
    put(0.06, -0.05, -0.08, 0.025, 0.24, 0.03, "#8f9294");
    return;
  }
  // Steel threshold and the jambs with their stops.
  put(0, -h / 2 + 0.012, -0.04, w + 0.02, 0.035, 0.24, "#8b8d8a");
  for (const s of [-1, 1]) {
    put(s * (w / 2 - 0.035), 0, -0.075, 0.07, h, 0.15, frame);
    put(s * (w / 2 - 0.082), 0, -0.12, 0.024, h, 0.06, tone(frame, 0.8));
  }
  put(0, h / 2 - 0.035, -0.075, w - 0.14, 0.07, 0.15, frame);
  let top = h / 2 - 0.07,
    left = -w / 2 + 0.07,
    right = w / 2 - 0.07;
  const foot = -h / 2 + 0.03;
  if (transom && h > 1.9) {
    const bar = foot + Math.min(2.06, h * 0.82);
    put(0, bar + 0.03, -0.085, w - 0.14, 0.06, 0.13, frame);
    const tall = top - bar - 0.06;
    put(0, top - tall / 2, back, w - 0.14, tall, 0.02, pane, glass);
    border(put, 0, top - tall / 2, w - 0.14, tall, 0.025, -0.14, 0.04, frame);
    top = bar;
  }
  const lights = ["left", "right", "both"].includes(sidelights)
    ? sidelights
    : kind === "side" && w > 1.15
      ? side > 0 ? "right" : "left"
      : "none";
  const slit = Math.max(0.16, Math.min((w - 0.14) * 0.32, (w - 0.14 - 0.84) / (lights === "both" ? 2 : 1)));
  for (const s of [-1, 1]) {
    if (lights !== "both" && lights !== (s > 0 ? "right" : "left")) continue;
    const post = s > 0 ? right - slit : left + slit;
    const [a, b] = s > 0 ? [post, right] : [left, post];
    const tall = top - foot;
    put(post, foot + tall / 2, -0.085, 0.06, tall, 0.13, frame);
    put((a + b) / 2, foot + tall / 2, back, b - a, tall, 0.02, pane, glass);
    border(put, (a + b) / 2, foot + tall / 2, b - a, tall, 0.045, -0.13, 0.05, frame);
    put((a + b) / 2, foot + 0.35, -0.13, b - a, 0.7, 0.05, leaf);
    if (s > 0) right = post - 0.03;
    else left = post + 0.03;
  }
  const leaves = kind === "double" ? 2 : 1;
  const span = (right - left) / leaves,
    tall = top - foot;
  for (let i = 0; i < leaves; i++) {
    const u = left + span * (i + 0.5),
      v = foot + tall / 2;
    const inner = span - 0.012;
    const line = tone(leaf, 0.72),
      lift = tone(leaf, 1.12);
    // Glass sits in the leaf between its stiles, so the leaf is built around it.
    const cut = ["narrow", "oval", "arched", "fan", "stack"].includes(shape);
    const share = cut
      ? 1
      : ({ none: 1, small: 0.72, half: 0.5, long: 0.27, grid: 0.27, full: 0.09 }[shape || division] ??
        (kind === "small" ? 0.62 : 0.3));
    const lower = tall * share,
      stile = Math.min(0.13, inner * 0.17),
      head = share > 0.6 ? 0.17 : 0.13;
    put(u, foot + lower / 2, -0.13, inner, lower, 0.05, leaf);
    for (const s of [-1, 1])
      put(u + s * (inner / 2 - stile / 2), v + lower / 2, -0.13, stile, tall - lower, 0.05, leaf);
    if (share < 1) put(u, top - head / 2, -0.13, inner - 2 * stile, head, 0.05, leaf);
    const gw = inner - 2 * stile,
      gh = tall - lower - head,
      gv = top - head - gh / 2;
    if (gh > 0.05) {
      put(u, gv, -0.15, gw, gh, 0.02, pane, glass);
      border(put, u, gv, gw + 0.03, gh + 0.03, 0.028, -0.1, 0.025, lift);
      if (shape === "grid") {
        for (const f of [-1 / 6, 1 / 6]) put(u + gw * f, gv, -0.125, 0.018, gh, 0.03, leaf);
        for (let k = 1; k < 5; k++) put(u, gv + gh * (k / 5 - 0.5), -0.125, gw, 0.018, 0.03, leaf);
      }
    }
    if (cut) lightParts(put, u, foot, inner, tall, shape, glass, lift);
    // Panels stay below the glass of a leaf that has a shaped light.
    const solid = cut ? tall * { narrow: 0.42, oval: 0.27, arched: 0.45, fan: 0.76, stack: 0.4 }[shape]! : lower;
    // Raised panels under the glass, two across and one or two high.
    const rows = face !== "panels" ? 0 : solid > 1.7 ? 3 : solid > 1 ? 2 : solid > 0.4 ? 1 : 0,
      across = inner > 0.62 ? 2 : 1;
    const area = solid - 0.2,
      pw = (inner - 0.14 - 0.08 * across) / across,
      ph = (area - 0.08 * (rows - 1)) / rows;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < across; c++) {
        const pu = u + (c - (across - 1) / 2) * (pw + 0.08),
          pv = foot + 0.13 + ph / 2 + r * (ph + 0.08);
        border(put, pu, pv, pw, ph, 0.018, -0.101, 0.012, line);
        put(pu, pv, -0.1, pw - 0.09, ph - 0.09, 0.016, lift);
      }
    if (face === "boards")
      for (let k = 1; k < 7; k++)
        put(u + inner * (k / 7 - 0.5), foot + lower / 2, -0.104, 0.008, lower - 0.02, 0.004, line);
    if (leaves === 1 || i === 1) {
      const s = leaves === 1 ? side : -1;
      lever(put, u + s * (inner / 2 - 0.07), foot + 0.96, -0.095, s);
    }
    if (i) put(u - span / 2, v, -0.1, 0.05, tall, 0.03, tone(leaf, 0.9));
  }
}

// `v` is the top of the opening.
export function headParts(
  put: Place,
  w: number,
  h: number,
  style: string,
  color: string,
  brick: string,
  random: () => number,
) {
  // Bricks on end that lean away from the middle.
  const soldiers = (across: number, rise: number, tall: number, tint: string) => {
    const n = Math.max(5, 2 * Math.round(across / 0.15) + 1);
    put(0, rise * 0.4 + tall / 2, 0.004, across * 0.98, tall * 0.94, 0.02, tone("#b5ab9b", 0.92));
    for (let i = 0; i < n; i++) {
      const f = (2 * i + 1) / n - 1;
      put(
        (f * across) / 2,
        tall / 2 + rise * (1 - f * f),
        0.014,
        across / n - 0.012,
        tall,
        0.03,
        tone(tint, 0.84 + 0.3 * random()),
        stone,
        -f * Math.min(0.24, (4 * rise) / across + 0.08),
      );
    }
  };
  const key = (tall: number, wide: number) => {
    for (let i = 0; i < 4; i++)
      put(0, (tall * (i + 0.5)) / 4 - 0.015, 0.035, wide + 0.022 * i, tall / 4, 0.11, color, stone);
  };
  const block = (u: number, v: number, a: number, b: number, depth = 0.08) =>
    put(u, v, depth / 2 - 0.01, a, b, depth, color, stone);
  if (style === "lintel" || style === "flat_stone") {
    block(0, 0.1, w + 0.3, 0.2);
    put(0, 0.215, 0.042, w + 0.35, 0.03, 0.12, tone(color, 1.04), stone);
    put(0, -0.004, 0.02, w + 0.28, 0.012, 0.07, tone(color, 0.6));
  } else if (style === "keystone_and_ends") {
    soldiers(w + 0.02, 0.035, 0.22, brick);
    key(0.3, 0.13);
    for (const s of [-1, 1]) block(s * (w / 2 + 0.075), 0.09, 0.16, 0.3, 0.075);
  } else if (style === "raised_centre") {
    block(0, 0.09, w + 0.32, 0.18);
    block(0, 0.225, w * 0.46, 0.1, 0.095);
    put(0, 0.285, 0.05, w * 0.5, 0.025, 0.13, tone(color, 1.04), stone);
    for (const s of [-1, 1])
      put(s * (w * 0.36 + 0.08), 0.19, 0.04, w * 0.26 + 0.15, 0.022, 0.11, tone(color, 1.04), stone);
  } else if (style === "brick_arch")
    soldiers(w + 0.14, Math.min(0.12, w * 0.09), 0.21, near(color, brick));
  else {
    // Dressed stones all around, with a joint between each pair.
    block(0, 0.075, w + 0.3, 0.15);
    const n = Math.max(3, Math.round(h / 0.32));
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++)
        block(
          s * (w / 2 + 0.07 + (i % 2) * 0.012),
          -h * ((i + 0.5) / n),
          0.14 + (i % 2) * 0.025,
          h / n - 0.012,
        );
  }
}

// Bricks set on end read as part of the wall, so their colour leans towards it.
const near = (color: string, brick: string) => {
  const wall = channels(brick);
  return (
    "#" +
    channels(color)
      .map((v, i) =>
        Math.round(v * 0.45 + wall[i] * 0.55)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
};

// The wall around a curved top, with its frame and the ring of bricks that carries it.
export function archParts(
  put: Place,
  w: number,
  rise: number,
  shape: string,
  color: string,
  surface: number,
  trim: string,
  crown: string,
  random: () => number,
) {
  const top = (u: number) => {
    const f = Math.min(1, Math.abs((2 * u) / w));
    const high =
      shape === "pointed"
        ? Math.sqrt(Math.max(0, 4 - (1 + f) ** 2)) / Math.sqrt(3)
        : shape === "round"
          ? Math.sqrt(1 - f * f)
          : 1 - f * f;
    return rise * (high - 0.5);
  };
  const n = Math.max(24, Math.round(w / 0.03));
  for (let i = 0; i < n; i++) {
    const u = w * ((i + 0.5) / n - 0.5),
      drop = rise / 2 - top(u);
    if (drop > 0.004)
      put(u, rise / 2 - drop / 2, -0.145, w / n + 0.001, drop, 0.29, color, surface);
  }
  // Walk along the curve in equal steps, so every brick and frame piece has the same width.
  const path: [number, number][] = [];
  for (let i = 0; i <= 96; i++) {
    const u = -(w / 2) * Math.cos((Math.PI * i) / 96);
    path.push([u, top(u)]);
  }
  const ring = (step: number, draw: (u: number, v: number, slope: number, wide: number) => void) => {
    const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    const whole = lengths.reduce((a, b) => a + b, 0),
      count = Math.max(5, Math.round(whole / step)),
      wide = whole / count;
    let at = 0,
      past = 0;
    for (let i = 0; i < count; i++) {
      const goal = wide * (i + 0.5);
      while (at < lengths.length - 1 && past + lengths[at] < goal) past += lengths[at++];
      const [a, b] = [path[at], path[at + 1]],
        f = (goal - past) / lengths[at];
      draw(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0]), wide);
    }
  };
  ring(0.09, (u, v, slope, wide) =>
    put(u + Math.sin(slope) * 0.025, v - Math.cos(slope) * 0.025, -0.07, wide + 0.012, 0.055, 0.12, trim, undefined, slope),
  );
  if (crown)
    ring(0.075, (u, v, slope, wide) =>
      put(
        u - Math.sin(slope) * 0.1, v + Math.cos(slope) * 0.1, 0.012, wide - 0.012, 0.2, 0.03,
        tone(near(crown, color), 0.84 + 0.3 * random()), stone, slope,
      ),
    );
}

function corniceParts(put: Place, w: number, color: string) {
  const dark = tone(color, 0.62);
  for (const [v, depth, tall] of [
    [-0.035, 0.42, 0.07],
    [-0.1, 0.34, 0.06],
    [-0.16, 0.25, 0.06],
    [-0.54, 0.1, 0.05],
    [-0.6, 0.07, 0.06],
  ])
    put(0, v, depth / 2, w, tall, depth, color, stone);
  put(0, -0.35, 0.02, w, 0.33, 0.04, tone(color, 0.94), stone);
  put(0, -0.195, 0.1, w, 0.012, 0.2, dark);
  const small = Math.max(4, Math.round(w / 0.16));
  for (let i = 0; i < small; i++)
    put(w * ((i + 0.5) / small - 0.5), -0.235, 0.075, 0.08, 0.07, 0.09, color, stone);
  const large = Math.max(2, Math.round(w / 0.95));
  for (let i = 0; i <= large; i++) {
    const u = (w - 0.2) * (i / large - 0.5);
    put(u, -0.27, 0.13, 0.13, 0.14, 0.26, color, stone);
    put(u, -0.39, 0.09, 0.11, 0.12, 0.18, color, stone);
    put(u, -0.49, 0.06, 0.09, 0.1, 0.11, color, stone);
  }
}

function deckParts(
  put: Place,
  w: number,
  thick: number,
  depth: number,
  color: string,
  underside = "boards",
  below?: string,
) {
  // Boards underfoot and overhead, closed by a rim the colour of the balcony.
  const plank = woody(color) ? color : "#8d7a66";
  const under = below ?? tone(color, woody(color) ? 0.95 : 0.9);
  const ceiling =
    underside === "boards" ? wood : underside === "concrete" ? stone : undefined;
  const rim = Math.max(0.16, thick);
  put(0, -0.018, depth / 2 + 0.02, w + 0.08, 0.036, depth + 0.05, plank, wood);
  put(0, -rim + 0.02, depth / 2, w - 0.08, 0.02, depth - 0.06, under, ceiling);
  put(0, -rim / 2 - 0.03, depth - 0.02, w, rim - 0.02, 0.045, color, wood);
  for (const s of [-1, 1])
    put(s * (w / 2 - 0.022), -rim / 2 - 0.03, depth / 2, 0.045, rim - 0.02, depth - 0.05, color, wood);
}

export function railParts(
  b: Bench,
  p: XYZ,
  q: XYZ,
  height: number,
  color: string,
  style = "plain",
) {
  const at = (f: number, h: number): XYZ => [
    p[0] + (q[0] - p[0]) * f,
    p[1] + (q[1] - p[1]) * f + h,
    p[2] + (q[2] - p[2]) * f,
  ];
  const run = Math.hypot(q[0] - p[0], q[2] - p[2]);
  if (run < 0.02) return;
  b.rod(at(0, height), at(1, height), 0.042, color, 0.024);
  b.rod(at(0, height - 0.1), at(1, height - 0.1), 0.016, color);
  b.rod(at(0, 0.09), at(1, 0.09), 0.02, color);
  const wooden = style === "wood";
  const n = Math.max(1, Math.round(run / (wooden ? 0.14 : 0.115)));
  const slim = wooden ? 0.036 : 0.0125;
  // Flat curls and rings lie in the plane of the railing.
  const loop = (f: number, h: number, size: number, turns = 1) => {
    let last: XYZ | undefined;
    const steps = Math.round(8 * turns);
    for (let k = 0; k <= steps; k++) {
      const a = (k * Math.PI) / 4,
        s = turns > 1 ? size * (1 - (0.75 * k) / steps) : size;
      const next = at(f + (s * Math.cos(a)) / run, h + s * Math.sin(a));
      if (last) b.rod(last, next, 0.009, color);
      last = next;
    }
  };
  if (style === "rings" || style === "scrolls") {
    const gap = 0.115,
      count = Math.floor(run / gap);
    for (let i = 0; i < count; i++)
      loop((i + 0.5) / count, height - 0.05, 0.043);
    if (style === "scrolls")
      for (let i = 2; i < n - 1; i += 4) {
        loop(i / n, height * 0.62, 0.085, 1.75);
        loop(i / n, height * 0.36, 0.085, 1.75);
      }
  }
  if (style === "twisted")
    for (let i = 1; i < n; i += 2) {
      const [x, y, z] = at(i / n, height * 0.5);
      b.boxes.push([x, y, z, 0.026, 0.12, 0.026, color, 0, 0.7]);
    }
  for (let i = 0; i <= n; i++) {
    const end = i === 0 || i === n;
    b.rod(
      at(i / n, end ? 0 : 0.09),
      at(i / n, end ? height + 0.05 : height),
      end ? (wooden ? 0.09 : 0.034) : slim,
      color,
    );
    if (end) {
      const [x, y, z] = at(i / n, height + 0.07);
      b.boxes.push([x, y, z, 0.05, 0.045, 0.05, color]);
    }
  }
}

function postParts(b: Bench, p: XYZ, q: XYZ, color: string, style = "twin_bars") {
  if (style === "pole" || style === "wood" || style === "none") {
    b.rod(p, q, style === "wood" ? 0.12 : 0.062, color);
    b.boxes.push([q[0], q[1] + 0.015, q[2], 0.17, 0.03, 0.17, color]);
    b.boxes.push([p[0], p[1] - 0.03, p[2], 0.16, 0.05, 0.16, color]);
    return;
  }
  for (const s of [-1, 1])
    b.rod([p[0] + s * 0.075, p[1], p[2]], [q[0] + s * 0.075, q[1], q[2]], 0.026, color);
  const tall = p[1] - q[1];
  const n = Math.max(1, Math.round(tall / (style === "scrolled" ? 0.32 : 0.75)));
  for (let i = 0; i < n; i++) {
    const y = q[1] + (tall * (i + 0.5)) / n;
    // A ring held between the two bars.
    let last: XYZ | undefined;
    for (let k = 0; k <= 8; k++) {
      const a = (k * Math.PI) / 4;
      const next: XYZ = [p[0] + 0.06 * Math.cos(a), y + 0.06 * Math.sin(a), p[2]];
      if (last) b.rod(last, next, 0.009, color);
      last = next;
    }
  }
  b.boxes.push([q[0], q[1] + 0.012, q[2], 0.24, 0.025, 0.12, color]);
  b.boxes.push([p[0], p[1] - 0.03, p[2], 0.22, 0.05, 0.07, color]);
}

// The coping over a curved or pointed parapet follows its line.
function crestParts(put: Place, w: number, rise: number, shape: string, color: string) {
  const slope = { up: 1, down: -1 }[shape];
  const n = slope ? 1 : shape === "peak" ? 2 : 28;
  const at = (i: number): [number, number] => {
    if (slope) return [w * (i - 0.5), slope * rise * (i - 0.5)];
    if (shape === "peak") return [w * (i / n - 0.5), rise * (0.5 - Math.abs(1 - (2 * i) / n))];
    const f = -Math.cos((Math.PI * i) / n);
    return [(w / 2) * f, rise * (Math.sqrt(Math.max(0, 1 - 0.96 * f * f)) - 0.5)];
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = at(i),
      [c, d] = at(i + 1);
    const long = Math.hypot(c - a, d - b),
      tilt = Math.atan2(d - b, c - a);
    for (const [up, thick, out, depth, tint] of [
      [0.035, 0.11, -0.13, 0.42, color],
      [-0.06, 0.09, 0.03, 0.05, tone(color, 0.9)],
    ] as const)
      put((a + c) / 2 - Math.sin(tilt) * up, (b + d) / 2 + Math.cos(tilt) * up, out, long + 0.03, thick, depth, tint, undefined, tilt);
  }
}

function capParts(
  put: Place,
  w: number,
  color: string,
  courses: number,
  pattern: boolean,
  brick: string,
  surface: number,
) {
  put(0, 0.005, -0.38, w, 0.05, 1.0, color);
  put(0, -0.05, 0.075, w, 0.09, 0.025, tone(color, 0.93));
  // Rows of brick step out under the edge of the roof.
  for (let i = 0; i < courses; i++)
    put(0, -0.15 - 0.15 * i, 0.03 - 0.006 * i, w - 0.02, 0.07, 0.07, tone(brick, 1.05), surface);
  if (!pattern) return;
  const y = -0.2 - 0.15 * courses,
    n = Math.max(4, Math.round(w / 0.23));
  for (let i = 0; i < n; i++)
    for (const row of [0, 1])
      if ((i + row) % 2 === 0)
        put(w * ((i + 0.5) / n - 0.5), y - 0.075 * row, 0.02, 0.11, 0.07, 0.05, tone(brick, 1.12));
}

function fixtureParts(put: Place, h: number, kind: string, color: string, number?: number) {
  const glow = "#f3e6c0";
  if (kind === "wall_lamp") {
    put(0, 0.05, 0.02, 0.09, 0.14, 0.04, color);
    put(0, 0.09, 0.08, 0.025, 0.025, 0.12, color);
    put(0, 0, 0.13, 0.1, 0.17, 0.1, glow, glazed + hangings.indexOf("frosted"));
    put(0, 0.1, 0.13, 0.14, 0.035, 0.14, color);
    put(0, -0.095, 0.13, 0.11, 0.02, 0.11, color);
  } else if (kind === "mailbox") {
    put(0, 0, 0.055, 0.34, 0.2, 0.11, color);
    put(0, 0.11, 0.065, 0.36, 0.03, 0.14, tone(color, 1.2));
    put(0, 0.03, 0.115, 0.22, 0.014, 0.008, tone(color, 0.5));
  } else if (kind === "number_plate") {
    put(0, 0, 0.012, 0.24, 0.12, 0.024, color, number && numbered + number);
    if (number) return;
    for (const u of [-0.07, -0.025, 0.025, 0.07])
      put(u, 0, 0.026, 0.024, 0.065, 0.006, tone(color, 0.25));
  } else if (kind === "downspout") {
    put(0, 0, 0.05, 0.075, h, 0.06, color);
    put(0, h / 2, 0.075, 0.17, 0.14, 0.14, color);
    for (let v = -h / 2 + 0.5; v < h / 2; v += 1.6)
      put(0, v, 0.045, 0.11, 0.03, 0.075, tone(color, 0.8));
    put(0, -h / 2 + 0.03, 0.13, 0.08, 0.07, 0.18, color);
  } else if (kind === "air_conditioner") {
    put(0, 0, 0.2, 0.56, 0.38, 0.42, color);
    for (let i = 0; i < 6; i++)
      put(0, 0.13 - i * 0.05, 0.415, 0.48, 0.012, 0.012, tone(color, 0.6));
  } else if (kind === "vent") put(0, 0, 0.03, 0.16, 0.16, 0.06, color);
  else if (kind === "meter") {
    put(0, 0, 0.06, 0.24, 0.36, 0.12, color);
    put(0, 0.04, 0.13, 0.15, 0.15, 0.03, "#c9cfd0");
  }
}

/** So many treads of a stair lose their railing together. */
const treadsTogether = 4;
function flightParts(b: Bench, d: Drawing, loose: NonNullable<Drawing["loose"]>) {
  const lift = ([x, y, z]: XYZ, h: number): XYZ => [x, y + h, z];
  const iron = d.stair?.[2] ?? d.iron;
  for (const [n, { a, b: c, first, last }] of strides(d).entries()) {
    for (const side of [0, 1]) {
      const start = [b.boxes.length, b.rods.length];
      const p = a[side],
        q = c[side];
      b.rod(lift(p, -0.1), lift(q, -0.1), 0.022, iron, 0.2);
      b.rod(lift(p, 0.12), lift(q, 0.12), 0.016, iron);
      b.rod(lift(p, 0.86), lift(q, 0.86), 0.014, iron);
      b.rod(lift(p, 0.96), lift(q, 0.96), 0.042, iron, 0.026);
      b.rod(lift(p, -0.05), lift(p, first ? 1.03 : 0.96), first ? 0.036 : 0.0135, iron);
      const mid = p.map((v, k) => (v + q[k]) / 2) as XYZ;
      b.rod(lift(mid, 0.02), lift(mid, 0.96), 0.0125, iron);
      if (last) {
        b.rod(q, lift(q, 1.03), 0.036, iron);
        b.boxes.push([q[0], q[1] + 1.06, q[2], 0.055, 0.05, 0.055, iron]);
      }
      loose.push(["hand", -1 - 2 * Math.floor(n / treadsTogether) - side, start[0], b.boxes.length, start[1], b.rods.length]);
    }
  }
}

/** Whether a box of a home drawn by hand is a pane: a thin sheet, grey without warmth. */
function isPane([, , , w, h, depth, color]: Box) {
  const [r, g, b] = channels(color);
  return depth <= 0.06 && Math.min(w, h) > 0.25 && Math.max(r, g, b) - Math.min(r, g, b) < 14 && b >= r && r > 50 && r < 125;
}

/** The number of each door of a home, from left to right, as far as its address tells. */
export function doorNumbers(name: string, doors: number) {
  const [first, last = first] = (name.match(/^\d+(?:[–-]\d+)?/)?.[0].split(/[–-]/) ?? []).map(Number);
  if (!first) return [];
  const pairs = Math.max(0, (last - first) / 2);
  return Array.from({ length: doors }, (_, i) => first + 2 * Math.round((pairs * i) / Math.max(1, doors - 1)));
}

/**
 * What rain leaves on a wall below a ledge: a thin sheet with the brick of the wall itself, so that
 * only the dirt tells them apart. `top` is where the ledge ends.
 */
function stain(d: Drawing, b: Bench, x: number, top: number, w: number, h: number, mark: number) {
  for (const [l, r, low, high, tint, front = 0, , turn = 0, surface = d.surface ?? 0] of d.wall) {
    const left = Math.max(l, x - w / 2),
      right = Math.min(r, x + w / 2),
      foot = Math.max(low, top - h),
      head = Math.min(high, top);
    if (turn || surface >= glazed || right - left < 0.3 || head < top - 0.12 || head - foot < 0.25) continue;
    b.boxes.push([
      (left + right) / 2, (foot + head) / 2, front + 0.003, right - left, head - foot, 0.004,
      tint ?? d.brick, 0, 0, mark + surface,
    ]);
  }
}

// Draw a home's named parts in full. Boxes that no part stands for keep their shape
// and take a surface that suits their colour.
/** How far to both sides of an opening `w` wide the wall goes on at height `y`, from its middle. There a sill or a lintel ends. */
export function bearing(d: Drawing, x: number, y: number, z: number, yaw: number, w: number): [number, number] {
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  let known = false;
  const stretches = d.wall.flatMap(([l, r, low, high, , front, back, turn]): [number, number][] => {
    if (Math.abs((turn ?? 0) - yaw) > 0.05) return [];
    const [face, rear] = [front ?? 0, back ?? -0.29];
    const aside = (l + r) / 2 - x,
      out = (face + rear) / 2 - z;
    if (Math.abs(aside * sin + out * cos + (face - rear) / 2) > 0.08) return [];
    const u = aside * cos - out * sin;
    if (Math.abs(u) < (r - l + w) / 2) known = true;
    if (y < low || y > high) return [];
    return [[u - (r - l) / 2, u + (r - l) / 2]];
  });
  if (!known) return [-Infinity, Infinity];
  const joint = 0.03;
  /** Where the wall beside the opening ends on one side. */
  const end = (side: number) => {
    let at = w / 2;
    const beside = stretches.map(([l, r]) => (side < 0 ? [-r, -l] : [l, r])).sort((p, q) => p[0] - q[0]);
    for (const [l, r] of beside) if (l < at + joint) at = Math.max(at, r);
    return side * at;
  };
  return [end(-1), end(1)];
}

/** The same place with nothing beyond these ends of its wall. */
const upTo =
  (put: Place, [left, right]: [number, number]): Place =>
  (u, v, out, w, ...rest) => {
    const [l, r] = [Math.max(left, u - w / 2), Math.min(right, u + w / 2)];
    if (l > u - w / 2 || r < u + w / 2) put((l + r) / 2, v, out, r - l, ...rest);
    else put(u, v, out, w, ...rest);
  };

export function craft(d: Drawing): Drawing {
  const random = chance(d);
  const b = new Bench();
  const spent = new Set<number>(),
    gone = new Set<number>();
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]);
  const loose: NonNullable<Drawing["loose"]> = [];
  const usual = hanging(random);
  const plants: Drawing["plants"] = [];
  const plates = (d.parts ?? []).filter((p) => p[0] === "fixture" && p[11] === "number_plate");
  const across = (part: (typeof plates)[number]) => part[5] as number;
  plates.sort((a, b) => across(a) - across(b));
  const numbers = doorNumbers(d.name, plates.length);
  for (const [n, part] of (d.parts ?? []).entries()) {
    const [kind, b0, b1, r0, r1, ...rest] = part;
    const start = [b.boxes.length, b.rods.length];
    const gives = (kind: Loose) => loose.push([kind, n, start[0], b.boxes.length, start[1], b.rods.length]);
    for (let i = b0; i < b1; i++) spent.add(i);
    for (let i = r0; i < r1; i++) gone.add(i);
    if (kind === "rail" || kind === "post") {
      const v = rest as number[];
      const p: XYZ = [v[0], v[1], v[2]],
        q: XYZ = [v[3], v[4], v[5]];
      const look = rest.slice(6) as string[];
      if (kind === "rail") railParts(b, p, q, v[6], look[1], look[2]);
      else postParts(b, p, q, look[0], look[1]);
      gives(kind);
      continue;
    }
    const [x, y, z, w, h, yaw] = rest as number[];
    const look = rest.slice(6) as string[];
    const put = b.at(x, y, z, yaw);
    if (kind === "window") {
      const [type, frame, division, behind, across, down, , sill] = look;
      windowParts(
        sill === "none" ? put : upTo(put, bearing(d, x, y - h / 2 - 0.05, z, yaw, w)),
        w,
        h,
        type,
        frame,
        sill === "none" ? "none" : sill === "brick" ? tone(d.brick, 0.95) : "#c8bba6",
        seen(behind) ?? (random() < 0.6 ? usual : hanging(random)),
        division,
        [Number(across ?? 1), Number(down ?? 1)],
      );
      gives(kind);
      if (sill !== "none" && Math.abs(yaw) < 0.01)
        stain(d, b, x, y - h / 2 - 0.09, w + 0.2, 0.9 + 0.5 * Math.abs(Math.sin(x * 9)), marks.washed);
    } else if (kind === "door") {
      const [type, frame, leaf, division, behind, , , transom, , sidelights, glass, face] = look;
      doorParts(
        put,
        w,
        h,
        type,
        frame,
        leaf,
        x > 0 ? -1 : 1,
        seen(behind) ?? hanging(random, type !== "slider"),
        division,
        transom === undefined ? undefined : Boolean(Number(transom)),
        sidelights,
        glass,
        face,
      );
      gives(kind);
    } else if (kind === "head")
      headParts(upTo(put, bearing(d, x, y + 0.08, z, yaw, w)), w, h, look[0], look[1], d.brick, random);
    else if (kind === "arch")
      archParts(put, w, h, look[0], look[1], Number(look[2]), look[3], look[4], random);
    else if (kind === "crest") crestParts(put, w, h, look[0], look[1]);
    else if (kind === "cap") {
      capParts(
        put,
        w,
        look[0],
        Number(look[1] ?? 0),
        Boolean(Number(look[2] ?? 0)),
        d.brick,
        d.surface ?? 0,
      );
      if (Math.abs(yaw) < 0.01)
        stain(d, b, x, y - 0.1 - 0.15 * Number(look[1] ?? 0), w, 1.1, marks.dripped);
    } else if (kind === "cornice") corniceParts(put, w, look[0]);
    else if (kind === "deck")
      deckParts(put, w, h, Number(look[0]), look[1], look[2], look[3]);
    else if (kind === "fixture") fixtureParts(put, h, look[0], look[1], numbers[plates.indexOf(part)]);
    else if (kind === "ivy") {
      // Leaves lie flat on the wall and thin out towards the edges.
      const leaves = Math.min(700, Math.round(w * h * 95));
      for (let i = 0; i < leaves; i++) {
        const u = random() + random() - 1,
          v = random() + random() * 0.6 - 0.8;
        put(
          u * w * 0.5,
          v * h * 0.6,
          0.03 + 0.05 * random(),
          0.1 + 0.05 * random(),
          0.1,
          0.012,
          tone("#4f6b33", 0.7 + 0.6 * random()),
          undefined,
          random() * 3,
        );
      }
    } else if (kind === "plant")
      plants.push([look[0], x, w, h, look[1], look[2]]);
  }
  const place = new Map<number, number>();
  d.boxes.forEach((box, i) => {
    if (spent.has(i)) return;
    place.set(i, b.boxes.length);
    const [, , , w, h, depth, color, tilt, turn, surface] = box;
    if (!d.parts?.length && isPane(box))
      b.boxes.push([...(box.slice(0, 6) as [number, number, number, number, number, number]), pane, tilt ?? 0, turn ?? 0, glazed]);
    else if (paths.has(i) || surface !== undefined || Math.min(w, h, depth) < 0.025)
      b.boxes.push(box);
    else
      b.boxes.push([
        ...(box.slice(0, 7) as [number, number, number, number, number, number, string]),
        tilt ?? 0,
        turn ?? 0,
        woody(color) ? wood : stone,
      ]);
  });
  const ramp = d.rampRails;
  let rampRails: [number, number] | undefined;
  d.rods.forEach((r, i) => {
    if (gone.has(i)) return;
    if (ramp && i === ramp[0]) rampRails = [b.rods.length, b.rods.length + ramp[1] - ramp[0]];
    b.rods.push(r);
  });
  flightParts(b, d, loose);
  return {
    ...d,
    full: true,
    loose,
    plants,
    boxes: b.boxes,
    rods: b.rods,
    ...(d.path === undefined ? {} : { path: place.get(d.path) }),
    ...(d.paths ? { paths: d.paths.map((i) => place.get(i)!) } : {}),
    ...(rampRails ? { rampRails } : {}),
  };
}
