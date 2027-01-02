// What stands in the windows and doors of the fronts: between the glass and the face of the wall, where only air
// belongs, or flat against the glass.
import { code } from "./world.mjs";
import { walls } from "./things.mjs";
import { clashes, Solids } from "./solids.mjs";

/** Where the glass of an opening lies behind the face of its wall, the frame around it, and how far out a thing still hangs on the wall. */
const glass = -0.14,
  frame = 0.06,
  onWall = 0.15;
/** Samples along each side of the glass. */
const side = 8;
/** Things that run before the glass on their way, and only clip where they enter the opening itself. */
const passing = new Set(["rail", "post", "tread", "box"]);
const sizes = { wall_lamp: [0.18, 0.18], mailbox: [0.36, 0.14], number_plate: [0.24, 0.03], downspout: [0.17, 0.14], air_conditioner: [0.56, 0.42], vent: [0.16, 0.06], meter: [0.24, 0.13] };
const tall = { wall_lamp: 0.25, mailbox: 0.26, number_plate: 0.12, air_conditioner: 0.38, vent: 0.16, meter: 0.36 };

const cross = ([a, b, c], [u, v, w]) => [b * w - c * v, c * u - a * w, a * v - b * u];
const less = (p, q) => p.map((v, k) => v - q[k]);
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
/** How far along `way` from `p` a triangle is met. */
function hit(p, way, [a, b, c]) {
  const u = less(b, a),
    v = less(c, a),
    h = cross(way, v),
    det = dot(u, h);
  if (Math.abs(det) < 1e-9) return;
  const s = less(p, a),
    i = dot(s, h) / det,
    q = cross(s, u),
    j = dot(way, q) / det;
  return i < 0 || j < 0 || i + j > 1 ? undefined : dot(v, q) / det;
}
/** From where to where along `way` from `p` a box is met. */
function through({ rows: r }, i, p, way) {
  const o = i * 15;
  let from = -Infinity,
    to = Infinity;
  for (let k = 0; k < 3; k++) {
    const axis = r.subarray(o + 6 + 3 * k, o + 9 + 3 * k),
      at = dot(axis, less(p, r.subarray(o, o + 3))),
      go = dot(axis, way),
      half = r[o + 3 + k];
    if (Math.abs(go) < 1e-9) {
      if (Math.abs(at) > half) return;
      continue;
    }
    const [s, t] = [(-half - at) / go, (half - at) / go];
    from = Math.max(from, Math.min(s, t));
    to = Math.min(to, Math.max(s, t));
  }
  return from < to ? [from, to] : undefined;
}

/** The openings of a front, and everything on it that could stand in one. */
export function facade(solids, d, owner, { step }) {
  const at = code.frontageFrame(d, step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2)),
    e = at.elements;
  const turned = ([x, y, z]) => [e[0] * x + e[8] * z, y, e[2] * x + e[10] * z],
    world = (p) => turned(p).map((v, k) => v + e[12 + k]);
  const openings = [],
    probes = [];
  /** A box with its middle on a wall that is turned by `yaw`, rolled in its plane or tilted towards the street. */
  function box(kind, n, [x, y, z], [w, h, deep], yaw = 0, roll = 0, tilt = 0) {
    const turn = ([a, b, c]) => turned([a * Math.cos(yaw) + c * Math.sin(yaw), b, c * Math.cos(yaw) - a * Math.sin(yaw)]);
    const lean = ([a, b, c]) => turn([a, b * Math.cos(tilt) + c * Math.sin(tilt), c * Math.cos(tilt) - b * Math.sin(tilt)]);
    const axes = [[Math.cos(roll), Math.sin(roll), 0], [-Math.sin(roll), Math.cos(roll), 0], [0, 0, 1]].flatMap(lean);
    solids.add(kind, owner, world([x, y, z]), [w / 2, h / 2, deep / 2], axes, n);
    return solids.count - 1;
  }
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]),
    spent = new Set();
  for (const [n, [kind, b0, b1, , , ...rest]] of (d.parts ?? []).entries()) {
    for (let i = b0; i < b1; i++) spent.add(i);
    if (kind === "rail" || kind === "post") {
      const [x, y, z, u, v, w, high] = rest;
      const [low, top] = kind === "rail" ? [0.09, high] : [0, 0];
      solids.bar(kind, owner, world([x, y + (low + top) / 2, z]), world([u, v + (low + top) / 2, w]), 0.04, kind === "rail" ? top - low : 0.06, n);
      continue;
    }
    const [x, y, z, w, h, yaw = 0, ...look] = rest,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    /** A piece of the part from `left` to `right`, `low` to `high` and `back` to `front`, all from its middle. */
    const piece = (as, [left, right], [low, high], [back, front]) => {
      const u = (left + right) / 2,
        out = (back + front) / 2;
      return box(as, n, [x + u * c + out * s, y + (low + high) / 2, z - u * s + out * c], [right - left, high - low, front - back], yaw);
    };
    /** Small probes in the wall behind both ends of a stone. */
    const ends = (as, half, up) => code.bearing(d, x, y + up, z, yaw, w).forEach((edge, k) => {
      const side = k ? 1 : -1,
        at = side * (Math.min(half, side * edge) - 0.015);
      probes.push({ d, n, as, half: side, box: piece("end", [at - 0.015, at + 0.015], [up - 0.015, up + 0.015], [-0.1, -0.03]), x, y });
    });
    const wide = (more = 0) => [-w / 2 - more, w / 2 + more];
    if (kind === "window" || kind === "door") {
      if (w < 0.25 || h < 0.25) continue;
      openings.push({ d, owner, n, kind, world, turned, x, y, z, w, h, yaw });
      piece("glass", wide(-frame), [-h / 2 + frame, h / 2 - frame], [glass, onWall]);
      piece(kind, wide(), [-h / 2, h / 2], [-0.165, 0.01]);
      if (kind === "window" && look[7] !== "none") {
        piece("sill", wide(0.1), [-h / 2 - 0.11, -h / 2], [0, 0.12]);
        ends("sill", w / 2 + 0.1, -h / 2 - 0.05);
      }
    } else if (kind === "head") {
      if (["lintel", "flat_stone", "raised_centre", "keystone_and_ends"].includes(look[0])) piece("head", wide(0.15), [0, 0.22], [0, 0.1]);
      else piece("head", wide(0.07), [0, 0.2], [0, 0.03]);
      if (look[0] !== "brick_arch") ends("head", w / 2 + 0.15, 0.08);
    } else if (kind === "cornice") piece("cornice", wide(), [-0.63, 0], [0, 0.3]);
    else if (kind === "cap") piece("cap", wide(), [-0.1 - 0.15 * Number(look[1] ?? 0), 0.03], [-0.1, 0.1]);
    else if (kind === "deck") piece("deck", wide(), [-Math.max(0.16, h), 0], [0, Number(look[0])]);
    else if (kind === "fixture" && sizes[look[0]]) {
      const [across, out] = sizes[look[0]],
        high = tall[look[0]] ?? h;
      piece(look[0], [-across / 2, across / 2], [-high / 2, high / 2], [0, out]);
    }
  }
  d.boxes.forEach(([x, y, z, w, h, deep, , tilt = 0, turn = 0, , roll = 0], i) => {
    if (spent.has(i) || paths.has(i)) return;
    // Quoins, bands and panels lie flat on the wall; the rest stands before it.
    const flat = !tilt && deep < 0.2 && z + deep / 2 < 0.2;
    box(flat ? "trim" : "box", i, [x, y, z], [w, h, deep], turn || 0, roll || 0, tilt || 0);
  });
  d.wall.forEach(([l, r, b, t, , front, back, turn], i) => {
    const [out, into] = [front ?? 0, back ?? -0.29];
    box("wall", i, [(l + r) / 2, (b + t) / 2, (out + into) / 2], [r - l, t - b, out - into], turn || 0);
  });
  (d.signs ?? []).forEach(([l, r, b, t, out], i) => box("sign", i, [(l + r) / 2, (b + t) / 2, out], [r - l, t - b, 0.04]));
  for (const [n, { a, b }] of code.strides(d).entries()) {
    const mid = ([p, q]) => p.map((v, k) => (v + q[k]) / 2),
      wide = Math.hypot(...less(a[0], a[1]));
    solids.bar("tread", owner, world(mid(a)), world(mid(b)), wide, 0.05, n);
  }
  const sheets = (d.sheets ?? []).map(([, points]) => points.map(world)).flatMap((ring) => ring.slice(2).map((p, i) => [ring[0], ring[i + 1], p]));
  return { openings, sheets, probes };
}

/** Fronts of one building that are drawn over each other on the same stretch of wall, and for how many metres. */
export function twins(map) {
  const buildings = new Map();
  for (const d of [...map.shown, ...map.lent]) {
    if (!d.boxes.length) continue;
    const key = [d.a[0] + d.b[0], d.a[1] + d.b[1]].map((v) => Math.floor(v / 32)).join();
    for (const near of around(key)) (buildings.get(near) ?? buildings.set(near, []).get(near)).push(d);
  }
  const found = new Map();
  for (const fronts of buildings.values())
    fronts.forEach((d, i) => fronts.slice(i + 1).forEach((e) => {
      const over = shared(d, e);
      if (over > 0.3) found.set(d.name + "/" + e.name + "/" + d.a, { name: d.name, next: e.name, over });
    }));
  return [...found.values()];
}
const around = (key) => {
  const [x, z] = key.split(",").map(Number);
  return [0, 1].flatMap((i) => [0, 1].map((j) => x + i + "," + (z + j)));
};
/** How many metres of one wall two fronts share. */
function shared({ a, b }, { a: p, b: q }) {
  const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
    [x, z] = [(b[0] - a[0]) / run, (b[1] - a[1]) / run];
  const [s, t] = [p, q].map((v) => [(v[0] - a[0]) * x + (v[1] - a[1]) * z, (v[0] - a[0]) * z - (v[1] - a[1]) * x]);
  return t[0] < s[0] || Math.max(Math.abs(s[1]), Math.abs(t[1])) > 0.3 ? 0 : Math.min(run, t[0]) - Math.max(0, s[0]);
}

/** What a front shows in an opening that it should not: the share of the glass it hides, and where. */
export function inPanes(map) {
  const fronts = [...map.shown.map((d) => [d, false]), ...map.lent.map((d) => [d, true])],
    solids = new Solids(),
    openings = new Map(),
    within = walls(map),
    probes = new Map(),
    found = [];
  fronts.forEach(([d, lent], i) => {
    const { openings: own, sheets, probes: asked } = facade(solids, d, i, map);
    for (const p of asked) probes.set(p.box, { ...p, lent });
    for (const o of own) openings.set(i + "/" + o.n, { ...o, lent, sheets, blocked: new Map() });
  });
  /** Points on the glass, and the way out from it. */
  const points = (o) =>
    (o.points ??= Array.from({ length: side * side }, (_, k) => {
      const u = (((k % side) + 0.5) / side - 0.5) * (o.w - 2 * frame),
        v = ((Math.floor(k / side) + 0.5) / side - 0.5) * (o.h - 2 * frame);
      const [c, s] = [Math.cos(o.yaw), Math.sin(o.yaw)];
      return o.world([o.x + u * c + glass * s, o.y + v, o.z - u * s + glass * c]);
    }));
  const way = (o) => (o.way ??= o.turned([Math.sin(o.yaw), 0, Math.cos(o.yaw)]));
  const block = (o, name, k) => {
    if (!o.blocked.has(name)) o.blocked.set(name, new Set());
    o.blocked.get(name).add(k);
  };
  const allowed = (a, b) => (a === "end" || b === "end" ? (a === "wall" || b === "wall" || a === "trim" || b === "trim" ? 0.001 : undefined) : (a === "glass") !== (b === "glass") ? 0.004 : undefined);
  for (const { i, j } of clashes(solids, allowed)) {
    const end = [i, j].find((k) => solids.kinds[k] === "end");
    if (end !== undefined) {
      probes.delete(end);
      continue;
    }
    const [g, t] = solids.kinds[i] === "glass" ? [i, j] : [j, i],
      own = solids.owners[g] === solids.owners[t],
      kind = solids.kinds[t],
      o = openings.get(solids.owners[g] + "/" + solids.names[g]);
    if (own && kind === o.kind && solids.names[t] === solids.names[g]) continue;
    const reach = (passing.has(kind) ? 0 : onWall) - glass;
    points(o).forEach((p, k) => {
      const met = through(solids, t, p, way(o));
      if (met && met[1] > 0.004 && met[0] < reach) block(o, own ? kind : `${kind} of the next home`, k);
    });
  }
  /** Behind the front wall a recess has walls of its own, and the building leaves it open. */
  const recessed = ({ d, x, y, z }) => z < -0.1 && (d.insets ?? []).some(([l, r, b, t, deep]) => x > l - 0.1 && x < r + 0.1 && y > b && y < t && z > -deep - 0.3);
  for (const o of openings.values()) {
    const open = recessed(o);
    for (const [k, p] of points(o).entries()) {
      for (const t of o.sheets) {
        const s = hit(p, way(o), t);
        if (s > 0 && s < onWall - glass) block(o, "sheet", k);
      }
      if (!open && within(p.map((v, n) => v + 0.02 * way(o)[n])).deep > 0.005) block(o, "building", k);
    }
    for (const [what, hidden] of o.blocked) {
      const share = hidden.size / side ** 2;
      found.push({ kind: o.kind, what, share, name: o.d.name, lent: o.lent, d: o.d, x: o.x, y: o.y, z: o.z, w: o.w, h: o.h, yaw: o.yaw, n: o.n });
    }
  }
  // A stone of which one end has no wall behind it hangs in the air.
  const hanging = [...probes.values()].filter(({ box }) => !within(solids.middle(box)).deep).map(({ d, lent, as, n, half, x, y }) => ({ name: d.name, d, lent, as, n, half, x, y }));
  return { found, hanging, all: openings.size, fronts: fronts.length };
}
