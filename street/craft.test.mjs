import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshLambertMaterial } from "three";
import { archParts, craft, doorNumbers, doorParts, hangings } from "./app/villeray/craft.ts";
import { bindDrawings } from "./app/villeray/facades.ts";
import { narrow } from "./app/villeray/narrow.ts";
import { abroad, fitted, flush, models, readPlans, stairSide, typicalDrawings, typicals, writePlans } from "./app/villeray/typical.ts";
import { frontHeight } from "./app/villeray/geo.ts";
import { glazed, marks, numbered, surfaces, tileOf } from "./app/villeray/tiles.ts";
import { facadeMeshes } from "./app/villeray/joinery.ts";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const drawings = asset("facades");
const named = drawings.filter((d) => d.parts?.length);

test("every home read from photos names its parts", () => {
  assert.ok(named.length > 400);
  assert.ok(named.every((d) => d.parts.every((p) => p[2] <= d.boxes.length && p[4] <= d.rods.length)));
});

test("a full drawing keeps sound shapes and known surfaces", () => {
  for (const d of named) {
    const full = craft(d);
    for (const [x, y, z, w, h, depth, color, , , surface] of full.boxes) {
      assert.ok([x, y, z, w, h, depth].every(Number.isFinite), d.name);
      assert.ok(Math.min(w, h, depth) > 0, d.name);
      assert.match(color, /^#[0-9a-f]{6}$/i);
      assert.ok(
        surface == null ||
          surfaces[tileOf(surface)] ||
          surface > numbered ||
          hangings[surface - glazed],
        `${d.name} surface ${surface}`,
      );
    }
    for (const [a, b, size, color] of full.rods) {
      assert.ok([...a, ...b, size].every(Number.isFinite), d.name);
      assert.match(color, /^#[0-9a-f]{6}$/i);
    }
  }
});

test("the same home is drawn the same way every time", () => {
  assert.deepEqual(craft(named[7]), craft(named[7]));
});

test("a full drawing keeps its paths and its openings in place", () => {
  for (const d of named) {
    const full = craft(d);
    for (const [i, j] of [
      [d.path, full.path],
      ...(d.paths ?? []).map((v, k) => [v, full.paths[k]]),
    ])
      if (i !== undefined) assert.deepEqual(full.boxes[j].slice(0, 6), d.boxes[i].slice(0, 6));
  }
});

test("only the homes near the viewer are drawn in full", () => {
  const facing = new MeshLambertMaterial();
  const group = facadeMeshes(named, () => 0, facing, asset("district"));
  const visible = (name) =>
    group.children.filter((m) => m.name === name && m.visible && m.children.length).length;
  const all = visible("outline");
  const [x, z] = named[100].a;
  group.focus(x, z);
  while (group.advance());
  const full = visible("full");
  assert.ok(full > 0 && full <= 16);
  assert.ok(visible("outline") < all);
  group.focus(9000, 9000);
  while (group.advance());
  assert.equal(visible("full"), 0);
  assert.equal(visible("plain"), 0);
  assert.equal(visible("outline"), all);
});

test("homes nobody has read borrow a similar one that fits before the sidewalk", () => {
  const district = asset("district");
  const bound = bindDrawings(district.buildings, drawings);
  const plans = typicals(district, bound);
  assert.ok(plans.size > 6000);
  for (const [face, plan] of plans) {
    assert.ok(!bound.has(face));
    for (const { model } of plan.sections)
      assert.ok(!model || model.reach <= face.setback + 0.5, face.address);
  }
  assert.deepEqual(
    [...typicals(district, bound).values()].map((p) => p.sections[0].model?.drawing.name),
    [...plans.values()].map((p) => p.sections[0].model?.drawing.name),
  );
});

test("an area without drawn homes borrows from another, and draws none of the lenders", () => {
  const district = asset("district");
  const lenders = models(district.buildings, bindDrawings(district.buildings, drawings));
  const guests = abroad(lenders, [-1856, -656]);
  assert.deepEqual(guests[0].middle, [lenders[0].middle[0] - 1856, lenders[0].middle[1] - 656]);
  const homes = guests.map((m) => ({ ...m.drawing })),
    whole = new Map(homes.map((d, i) => [d, guests[i].drawing]));
  const bound = bindDrawings(district.buildings, homes);
  assert.equal(bound.size, 0);
  const plans = typicals(district, bound, undefined, undefined, guests);
  assert.ok(plans.size > 6000);
  const back = readPlans(district, writePlans(district, plans, homes, whole), homes, whole);
  assert.ok(back.size > 6000);
  for (const [face, { sections }] of back)
    plans.get(face).sections.forEach(({ model }, i) => assert.equal(sections[i].model?.drawing.name, model?.drawing.name));
});

test("a borrowed home wears the brick and keeps the stair side its photos show", () => {
  const district = asset("district");
  const bound = bindDrawings(district.buildings, drawings);
  let bricks = 0,
    sides = 0;
  for (const [face, plan] of typicals(district, bound)) {
    const { brick, stair } = face.seen ?? {};
    if (!brick || plan.narrow) continue;
    bricks++;
    assert.equal(plan.brick, brick);
    const [{ model, mirror }] = plan.sections;
    assert.equal(model.drawing.brick, brick);
    if (plan.sections.length > 1 || !["left", "right"].includes(stair)) continue;
    const drawn = fitted(model, mirror, "", face.a, face.b, 8);
    if (stairSide(drawn) === "none") continue;
    sides++;
    assert.equal(stairSide(drawn), stair, face.address);
  }
  assert.ok(bricks > 40, String(bricks));
  assert.ok(sides > 5, String(sides));
});

/** How far two fronts cover each other where they stand in one line, in metres. */
function shared(p, q) {
  const run = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]),
    u = [0, 1].map((k) => (p.b[k] - p.a[k]) / run);
  const [s, t] = [q.a, q.b].map((v) => [(v[0] - p.a[0]) * u[0] + (v[1] - p.a[1]) * u[1], (v[0] - p.a[0]) * u[1] - (v[1] - p.a[1]) * u[0]]);
  if (t[0] < s[0] || Math.abs(s[1]) > 0.3 || Math.abs(t[1]) > 0.3) return 0;
  return Math.min(run, t[0]) - Math.max(0, s[0]);
}

test("one front stands on each stretch of wall", () => {
  const district = asset("district");
  const bound = bindDrawings(district.buildings, drawings);
  const plans = typicals(district, bound);
  let fronts = 0;
  for (const roof of district.buildings) {
    const laid = roof.faces.flatMap((f) => (plans.has(f) ? typicalDrawings(f, plans.get(f), 8) : []));
    fronts += laid.length;
    laid.forEach((d, i) => laid.slice(i + 1).forEach((e) => assert.ok(shared(d, e) < 0.1, `${d.name} and ${e.name}`)));
  }
  assert.ok(fronts > 6000);
});

test("a wall behind a wider front is drawn where it comes out from behind it", () => {
  const district = asset("district");
  const roof = district.buildings.find((b) => !b.pitch && b.faces.some((f) => f.use === "residential" && !f.side && f.setback > 3 && Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]) > 7));
  const face = roof.faces.find((f) => f.use === "residential" && !f.side && f.setback > 3);
  const wall = (from, to, more) => ({ ...face, side: undefined, a: [from, 0], b: [to, 0], ...more });
  const lay = (faces, drawn = new Map()) => {
    const own = { ...district, buildings: [{ ...roof, faces }] };
    const guests = models(district.buildings, bindDrawings(district.buildings, drawings));
    const plans = typicals(own, drawn, undefined, undefined, guests);
    return faces.map((f) => (plans.has(f) ? typicalDrawings(f, plans.get(f), 8).map(({ a, b }) => [a[0], b[0]].map((v) => +v.toFixed(2))) : []));
  };
  const wide = wall(0, 10), next = wall(6, 14), hidden = wall(2, 9);
  const [all, rest, none] = lay([wide, next, hidden]);
  assert.deepEqual([all[0][0], all.at(-1)[1]], [0, 10]);
  assert.deepEqual([rest[0][0], rest.at(-1)[1]], [10, 14]);
  assert.deepEqual(none, []);
  // What was drawn from photos stays, however narrow.
  assert.deepEqual(lay([wide, wall(0, 6)], new Map([[wide, drawings[0]]]))[1], []);
  const [left] = (() => { const own = wall(0, 4.5), bigger = wall(0, 10); return lay([bigger, own], new Map([[own, drawings[0]]])); })();
  assert.deepEqual([left[0][0], left.at(-1)[1]], [4.5, 10]);
  // Walls that turn a corner or stand back from each other both keep their fronts.
  assert.ok(lay([wide, wall(0, 8, { a: [0, 2], b: [8, 2] })]).every((f) => f.length));
});

test("a stair in the middle of the front changes side when mirrored", () => {
  const step = (l, r, y) => [[l, y, 1], [r, y, 1]];
  const stair = (l, r) => ({ flight: [step(l, r, 3), step(l, r, 0)] });
  assert.equal(stairSide(stair(-0.42, 0.48)), "right");
  assert.equal(stairSide(stair(-0.48, 0.42)), "left");
});

test("homes of unequal height under one roof each keep their own", () => {
  const district = asset("district");
  let homes = 0;
  for (const roof of district.buildings)
    for (const face of roof.faces) {
      if (face.h === undefined) continue;
      homes++;
      assert.equal(frontHeight(roof, face), face.h);
      assert.ok(roof.homes.some((v) => v.h === face.h), face.address);
    }
  assert.ok(homes > 2000);
  assert.equal(frontHeight({ h: 7 }, {}), 7);
  assert.equal(frontHeight({ h: 7, pitch: { eave: 4 } }, { h: 9 }), 4);
});

test("a turned and stretched home keeps its parts on its boxes", () => {
  const d = named.find((d) => d.flight.length && d.path !== undefined);
  const width = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]);
  const model = { drawing: d, width, year: 1920, reach: 3, middle: [0, 0] };
  const same = fitted(model, false, d.name, d.a, d.b, d.height);
  assert.deepEqual(same.boxes.map((b) => b.slice(0, 6)), d.boxes.map((b) => b.slice(0, 6)));
  const turned = fitted(model, true, d.name, [0, 0], [width * 1.1, 0], d.height);
  for (const [i, b] of d.boxes.entries())
    assert.ok(Math.abs(turned.boxes[i][0] + b[0] * 1.1) < 1e-9);
  assert.ok(craft(turned).boxes.length > 50);
});

test("a home on the sidewalk has no stairs, balconies or doors in the air", () => {
  let count = 0;
  for (const d of named) {
    const m = flush({ drawing: d, width: 7, year: 1920, reach: 3, middle: [0, 0] });
    if (!m) continue;
    count++;
    assert.equal(m.drawing.flight.length + m.drawing.rods.length, 0);
    for (const [kind, b0, b1, , , , y, , , h] of m.drawing.parts) {
      assert.ok(b1 >= b0 && b1 <= m.drawing.boxes.length);
      if (kind === "door") assert.ok(y - h / 2 < 0.45);
    }
    assert.ok(craft(m.drawing).boxes.every((b) => b[2] + b[5] / 2 < 0.6));
  }
  assert.ok(count > 50);
});

test("the bricks of an arch follow its curve and meet the wall", () => {
  const pieces = [];
  const put = (u, v, out, w, h, depth, color, surface, roll = 0) => pieces.push({ u, v, w, h, color, surface, roll });
  archParts(put, 1.2, 0.3, "round", "#884433", 1, "#ffffff", "#775544", () => 0.5);
  const wall = pieces.filter((p) => p.surface === 1),
    crown = pieces.filter((p) => p.h === 0.2);
  assert.ok(wall.every((p) => Math.abs(p.v + p.h / 2 - 0.15) < 1e-9));
  assert.ok(crown.length > 10);
  const left = crown[0],
    right = crown.at(-1);
  assert.ok(left.roll > 0.6 && Math.abs(left.roll + right.roll) < 1e-6);
  assert.ok(crown.every((p) => p.v > -0.2 && p.v < 0.3));
});

test("a narrow front keeps its doors at the ground and its railings on balconies", () => {
  const like = named.find((d) => d.parts.some((p) => p[0] === "rail") && d.parts.some((p) => p[0] === "door"));
  const kinds = (d) => d.parts.map((p) => p[0]);
  const front = (role, room, width) => narrow({ like, role, room }, "1 rue", [width, 0], [0, 0], 7.2);
  const entry = front("doors", 3.5, 2.5);
  assert.equal(kinds(entry).filter((k) => k === "door").length, 3);
  assert.equal(kinds(entry).filter((k) => k === "deck").length, 1);
  assert.ok(entry.path !== undefined && entry.boxes.every((b) => b[2] + b[5] / 2 < 3.5));
  const [, , , , , , , , , , , high, color] = entry.parts.find((p) => p[0] === "rail");
  assert.ok(high >= 0.95 && /^#/.test(color));
  // Next to the sidewalk nothing stands out and no upper door opens on the air.
  const tight = front("doors", 0.6, 2.5);
  assert.equal(kinds(tight).filter((k) => k === "deck" || k === "rail").length, 0);
  assert.ok(tight.boxes.every((b) => b[2] + b[5] / 2 <= 0.6));
  assert.ok(tight.parts.filter((p) => p[0] === "door").every((p) => p[6] - p[9] / 2 < 0.3));
  assert.ok(!kinds(front("windows", 3.5, 3)).includes("door"));
  // The wall and its openings fill the front exactly.
  for (const d of [entry, tight, front("windows", 3.5, 3), front("windows", 3.5, 0.8)]) {
    const wide = Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]);
    const area = d.wall.reduce((sum, [l, r, low, high]) => sum + (r - l) * (high - low), 0);
    const holes = d.parts.filter((p) => ["door", "window"].includes(p[0])).reduce((sum, p) => sum + p[8] * p[9], 0);
    assert.ok(Math.abs(area + holes - wide * 7.2) < 1e-6);
    assert.ok(craft(d).boxes.every((b) => Math.min(b[3], b[4], b[5]) > 0));
  }
});

test("a door shows the sidelights and the shape of glass that its photo showed", () => {
  const door = (sidelights, glass, face = "panels") => {
    const pieces = [];
    const put = (u, v, out, w, h, depth, color, surface) => pieces.push({ u, v, out, w, h, depth, color, surface });
    doorParts(put, 1.7, 2.1, "side", "#ffffff", "#334455", 1, hangings[0], "", false, sidelights, glass, face);
    return pieces;
  };
  const lit = (pieces) => pieces.filter((p) => p.surface !== undefined);
  assert.ok(lit(door("left", "none")).every((p) => p.u < 0));
  assert.ok(lit(door("right", "none")).every((p) => p.u > 0));
  assert.equal(lit(door("both", "none")).length, 2);
  assert.equal(lit(door("none", "none")).length, 0);
  assert.equal(lit(door("none", "stack")).length, 3);
  const oval = lit(door("none", "oval")).map((p) => p.w);
  assert.ok(oval[0] < oval[6] && oval.at(-1) < oval[6]);
  assert.ok(door("none", "none", "flat").length < door("none", "none").length);
});

test("doors carry the numbers of their address", () => {
  assert.deepEqual(doorNumbers("7478–7484 rue Saint-Denis", 4), [7478, 7480, 7482, 7484]);
  assert.deepEqual(doorNumbers("7431–7433 avenue Henri-Julien", 1), [7431]);
  assert.deepEqual(doorNumbers("7413 rue Drolet", 2), [7413, 7413]);
  assert.deepEqual(doorNumbers("Parc Jarry", 2), []);
});

test("rain marks the wall of the home itself, under its windows", () => {
  let washed = 0;
  for (const d of named) {
    const tints = new Set([d.brick, ...d.wall.map((w) => w[4])]);
    for (const [, , , w, h, , color, , , surface] of craft(d).boxes) {
      if (!(surface >= marks.washed && surface < marks.footing)) continue;
      washed++;
      assert.ok(tints.has(color) && w >= 0.3 && h >= 0.25, d.name);
    }
  }
  assert.ok(washed > named.length);
});
