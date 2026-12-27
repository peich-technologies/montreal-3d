import { MeshBasicMaterial } from "three";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { bindDrawings } from "./app/villeray/facades.ts";
import {
  complete,
  divide,
  library,
  shells,
  sketch,
  square,
  squareOf,
  surroundings,
} from "./app/villeray/homes.ts";
import { withShops } from "./app/villeray/shopFronts.ts";
import { models, readPlans, typicalDrawings, typicals, writePlans } from "./app/villeray/typical.ts";
import { facadeMeshes, yardSpans } from "./app/villeray/joinery.ts";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const district = asset("district");
const stores = asset("shops");
const portraits = JSON.parse(gunzipSync(readFileSync("shop-portraits.bin")));
const drawings = asset("facades").map((d) => withShops(d, stores, portraits.drawn));
const copy = (value) => JSON.parse(JSON.stringify(value));
const divided = JSON.stringify(divide(drawings, "v"));
/** All drawings divided into outlines and squares, anew for every test, as some of them change what they get. */
const division = () => JSON.parse(divided);
const middle = (d) => [(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2];

test("an outline and its details add up to the whole drawing", () => {
  const { outlines, squares } = division();
  const seen = new Set();
  for (const [key, { homes }] of Object.entries(squares))
    for (const [i, more] of homes) {
      assert.equal(key, squareOf(drawings[i]));
      assert.deepEqual(copy(complete(outlines.homes[i], more)), copy(drawings[i]));
      seen.add(i);
    }
  assert.equal(seen.size, drawings.length);
  const size = (v) => JSON.stringify(v).length;
  assert.ok(size(outlines) < size(drawings) / 4, size(outlines) / size(drawings));
});

test("an outline leaves the same gaps in the yard and the same paths", () => {
  const { outlines } = divide(drawings, "v");
  drawings.forEach((d, i) => {
    const far = outlines.homes[i];
    assert.deepEqual(yardSpans(-5, 5, far), yardSpans(-5, 5, d));
    const ways = (r) => [r.path ?? [], r.paths ?? []].flat().map((k) => r.boxes[k]);
    assert.deepEqual(ways(far), ways(d));
  });
});

test("what photos show of a shop arrives with its square and never before", () => {
  const { outlines, squares } = copy(divide(drawings, "v", stores, portraits.plain));
  for (const d of outlines.homes) {
    for (const f of d.fronts ?? []) assert.equal(f.closer, undefined);
    for (const s of d.signs ?? []) assert.ok(s.length <= 8);
  }
  const placed = Object.entries(squares).flatMap(([key, s]) => Object.keys(s.shops).map((shop) => [shop, key]));
  assert.equal(placed.length, Object.keys(portraits.plain).length);
  for (const [shop, key] of placed) assert.equal(squareOf(stores.find((s) => s.key === shop)), key);
  const filled = drawings.flatMap((d) => d.fronts ?? []).filter((f) => f.closer);
  assert.ok(filled.length > 100);
});

test("only the squares near a visitor load, once each, and a failure is retried", async () => {
  const { outlines, squares } = division();
  const asked = [];
  let arrivals = 0,
    broken = true;
  const near = surroundings(
    outlines,
    () => arrivals++,
    new AbortController().signal,
    async (file) => {
      asked.push(file);
      if (broken) throw Error("offline");
      return squares[file.match(/v-(.*)\.bin/)[1]];
    },
  );
  const [x, z] = middle(drawings[0]);
  const settled = () => new Promise((r) => setTimeout(r));
  await assert.rejects(near.approach(x, z, 10), /offline/);
  await settled();
  assert.equal(near.ready(x, z, 10), false);
  const first = asked.length;
  assert.ok(first >= 1 && first <= 4);
  broken = false;
  near.approach(x, z, 10);
  near.approach(x, z, 10);
  await settled();
  assert.equal(asked.length, first * 2);
  assert.equal(arrivals, first);
  assert.ok(near.ready(x, z, 10));
  assert.deepEqual(copy(outlines.homes[0]), copy(drawings[0]));
  const far = drawings.findIndex((d) => Math.hypot(d.a[0] - x, d.a[1] - z) > 4 * square);
  assert.deepEqual(outlines.homes[far].rods, []);
  assert.ok(near.ready(99999, 99999, 100), "nothing to wait for");
});

test("homes appear in full only once their square has loaded", () => {
  const d = drawings.find((d) => d.rods.length > 50);
  const { outlines, squares } = copy(divide([d], "v"));
  const [home] = outlines.homes;
  let ready = false;
  const group = facadeMeshes([home], () => 0, new MeshBasicMaterial(), district, undefined, () => ready);
  const named = (name) => group.children.filter((o) => o.name === name && o.visible && o.children.length);
  const [x, z] = middle(d);
  group.focus(x, z, 90, 240);
  while (group.advance());
  assert.equal(named("full").length, 0);
  assert.equal(named("outline").length, 1);
  Object.assign(home, Object.values(squares)[0].homes[0][1]);
  ready = true;
  group.focus(x, z, 90, 240);
  while (group.advance());
  assert.equal(named("full").length, 1);
  assert.equal(named("outline").length, 0);
  group.focus(x + 200, z, 90, 240);
  while (group.advance());
  assert.equal(named("plain").length, 1);
  group.focus(x + 2000, z, 90, 240);
  while (group.advance());
  assert.equal(named("outline").length, 1);
  assert.equal(group.children.filter((o) => o.name === "plain").length, 0, "freed");
});

test("undrawn homes borrow from the pattern homes before any square loads", () => {
  const { outlines } = division();
  const bound = bindDrawings(district.buildings, outlines.homes);
  assert.equal(models(district.buildings, bound).length, 0);
  const patterns = new Map(outlines.homes.map((d, i) => [d, drawings[i]]));
  const whole = typicals(district, bindDrawings(district.buildings, drawings));
  const early = typicals(district, bound, undefined, patterns);
  assert.ok(early.size >= 0.99 * whole.size, early.size + " of " + whole.size);
});

test("a sketch and its shell add up to the outline, each in the block of its building", () => {
  const { outlines } = division();
  const files = copy(shells(outlines.homes, district.buildings, {}));
  const made = outlines.homes.map((d) => copy(sketch(d)));
  for (const { homes } of Object.values(files)) for (const [i, shell] of homes) Object.assign(made[i], shell);
  assert.deepEqual(made, outlines.homes);
});

test("written plans lend the same drawings as the plans themselves", () => {
  const { outlines } = division();
  const patterns = new Map(outlines.homes.map((d, i) => [d, drawings[i]]));
  const plans = typicals(district, bindDrawings(district.buildings, outlines.homes), undefined, patterns);
  const read = readPlans(district, copy(writePlans(district, plans, outlines.homes, patterns)), outlines.homes, patterns);
  // Only walls that the map lists can be told apart from one reading to the next.
  const listed = new Set(district.buildings.flatMap((b) => b.faces));
  const kept = [...plans].filter(([face]) => listed.has(face));
  assert.equal(read.size, kept.length);
  for (const [face, plan] of kept.filter((_, i) => i % 40 === 0))
    assert.deepEqual(copy(typicalDrawings(face, read.get(face), 9)), copy(typicalDrawings(face, plan, 9)));
});

test("a file is fetched once, and again only after it failed", async () => {
  let asked = 0;
  const found = [];
  const files = library(async (key) => {
    if (!asked++) throw Error("offline");
    return key;
  }, (key) => found.push(key));
  await assert.rejects(files.bring("a"), /offline/);
  assert.ok(!files.ready("a"));
  await Promise.all([files.bring("a"), files.bring("a")]);
  await files.bring("a");
  assert.deepEqual([asked, found, files.ready("a")], [2, ["a"], true]);
});
