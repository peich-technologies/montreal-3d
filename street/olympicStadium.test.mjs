import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { inside } from "./app/villeray/geo.ts";
import { stuffs } from "./app/villeray/island/dressing.ts";
import { gazetteer } from "./app/villeray/island/places.ts";
import { bodies, levelAt, plans, shownParts } from "./app/villeray/island/shapes.ts";
import { stade } from "./app/villeray/island/stade.ts";
import { tileOf } from "./app/villeray/island/tiles.ts";
import version from "./app/villeray/island/version.json" with { type: "json" };

const root = new URL(`public/island/${version.folder}/`, import.meta.url);
const read = (file, across) => {
  const data = gunzipSync(readFileSync(file));
  return tileOf(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), across);
};
const island = { skip: existsSync(new URL("near/10_-3.bin", root)) ? false : "Run map.sh for the island data" };
const near = (j) => read(new URL(`near/10_${j}.bin`, root));
const middle = () => read(new URL("middle/2_-1.bin", root));
const index = () => JSON.parse(readFileSync(new URL("index.json", root)));
const whole = () => {
  const { corner, farCells } = index();
  return [read(new URL("far.bin", root), farCells[0] + 1), "far", corner[0] / plans.far.size[0], corner[1] / plans.far.size[1]];
};
/** Every corner of a shape in metres north along the axis, above the esplanade and east. */
function corners({ position, scale }, west, north) {
  return Array.from({ length: position.length / 4 }, (_, k) => {
    const x = position[k * 4] * scale[0] + west - 5468.5, z = position[k * 4 + 2] * scale[2] + north + 1430;
    return [-0.19338 * x - 0.98112 * z, position[k * 4 + 1] * scale[1] + 17.7, 0.98112 * x - 0.19338 * z];
  });
} // prettier-ignore

test("other tiles have nothing of the stadium", () => {
  const elsewhere = read(new URL("island-example.bin", import.meta.url));
  for (const kind of ["near", "middle", "far"]) assert.equal(stade(elsewhere, kind, 0, 0), undefined);
});

test("each near tile takes its own blocks away and draws its own half within a budget", island, () => {
  for (const [j, blocks, most] of [[-3, [62], 8000], [-4, [0, 1], 2000]]) {
    const t = near(j), before = bodies(t, plans.near).index.length;
    const { shape, replaced } = stade(t, "near", 10, j);
    assert.deepEqual([...replaced], blocks);
    assert.ok(bodies(t, plans.near, replaced).index.length < before);
    assert.ok(shape.index.length > 0 && shape.index.length / 3 < most, String(shape.index.length / 3));
    assert.ok(shape.index.every((n) => n < shape.position.length / 4));
    // Places are kept in sixteen bits, which overflow without a word.
    for (const [n, up, e] of corners(shape, 5120, j * 512)) assert.ok(n > -160 && n < 340 && up > -9 && up < 167 && Math.abs(e) < 137);
  }
});

test("from any distance the same stadium stands there once", island, () => {
  const far = whole(), across = Math.ceil(plans.far.size[0] / 2048), [west, north] = index().corner;
  const [a, b] = [stade(middle(), "middle", 2, -1), stade(...far)];
  assert.equal(a.replaced.size, 3);
  assert.equal(b.replaced.size, 3);
  // The half that a finer tile brings leaves the coarser one, and only that half.
  assert.deepEqual(a.shape.parts.map((p) => p.square), [2, 6]);
  assert.deepEqual(shownParts(a.shape.parts, new Set(), new Set([2, 6])), []);
  assert.equal(shownParts(a.shape.parts, new Set(), new Set([6])).length, 1);
  assert.deepEqual(b.shape.parts.map((p) => p.square), [(4096 - west) / 2048 + across * ((-2048 - north) / 2048)]);
  assert.ok(a.shape.index.length / 3 < 2000 && b.shape.index.length / 3 < 250);
  // The tower is as high and leans as far in each of them.
  for (const [shape, x, z, off] of [[stade(near(-4), "near", 10, -4).shape, 5120, -2048, 0.1], [a.shape, 4096, -2048, 0.2], [b.shape, west, north, 2.5]]) {
    const top = corners(shape, x, z).filter(([, up]) => Math.abs(up - 158.3) < Math.max(0.2, off / 2));
    assert.ok(top.length > 3);
    assert.ok(Math.abs(Math.min(...top.map(([n]) => n)) - 65.5) < off + 1);
  }
});

test("the measures of the Parc olympique come out of the model", island, () => {
  const { shape } = stade(near(-3), "near", 10, -3), all = corners(shape, 5120, -1536);
  // Where the laser scan of 2015 has the ends of some ribs of the west side. Each has a twin in the east.
  for (const [n, e] of [[-154.5, -11.2], [-139.3, -58], [-66.8, -120.4], [3.5, -134.3], [94.3, -112.7], [146.3, -69.1]])
    for (const side of [1, -1]) assert.ok(all.some(([a, up, b]) => up > 10 && up < 17.5 && Math.hypot(a - n, b - side * e) < 2), `no rib ends at ${n}, ${side * e}`);
  // The new roof is 150 m long, and its top 55 m over the floor, which lies nine metres under the esplanade.
  const lid = all.filter(([n, up, e]) => up > 40 && up < 52 && Math.abs(e) < 41.5 && n > -60 && n < 91);
  assert.ok(Math.abs(Math.max(...lid.map(([n]) => n)) - Math.min(...lid.map(([n]) => n)) - 150) < 4);
  assert.ok(Math.abs(Math.max(...lid.map(([, up]) => up)) + 9 - 57) < 3);
  const tower = corners(stade(near(-4), "near", 10, -4).shape, 5120, -2048);
  const roof = Math.max(...tower.filter(([n]) => n < 80).map(([, up]) => up));
  // 165 m over the low ground beside the sports centre, which lies six to seven metres under the esplanade.
  assert.ok(Math.abs(roof + 6.6 - 165) < 2.5, String(roof));
  // Three storeys of slots, the offices and the skylights shine at night.
  const { look } = stade(near(-4), "near", 10, -4).shape;
  assert.ok(look.filter((v, k) => k % 4 === 3 && v === stuffs.window).length > 400);
});

test("people reach the stadium over the esplanade and stop at its glass", island, () => {
  const ways = [[-3, 5440, -1250, 0, -1], [-3, 5310, -1440, 1, 0], [-3, 5625, -1440, -1, 0]];
  for (const [j, x, z, u, v] of ways) {
    const t = near(j), { footings, absent } = stade(t, "near", 10, j);
    assert.ok(absent.length === 2, "the base of the esplanade is no wall");
    const held = (d) => footings.some(({ rings }) => inside([x + u * d, z + v * d], rings));
    assert.ok(!held(0));
    const stop = Array.from({ length: 400 }, (_, k) => k / 4).find(held);
    assert.ok(stop > 10 && stop < 80, `${x},${z} stops after ${stop}`);
    // And from there on it is solid.
    for (let d = stop; d < stop + 100; d += 1) assert.ok(held(d));
  }
  // The same walls hold on both sides of the border between the tiles.
  const [south, north] = [-3, -4].map((j) => stade(near(j), "near", 10, j).footings.slice(0, 4));
  assert.deepEqual(south, north);
  // A ledge stands only where the ground before it is lower.
  const t = near(-3), ledges = stade(t, "near", 10, -3).footings.slice(4);
  assert.ok(ledges.length > 20);
  for (const { rings: [[[x, z]]] } of ledges) assert.ok(levelAt(t, plans.near, x - 5120, z + 1536) < -17);
});

test("the search knows the stadium and its tower once", island, () => {
  const unpacked = (name) => { const data = readFileSync(new URL(name, root)); return JSON.parse(data[0] === 0x1f ? gunzipSync(data) : data); };
  const find = gazetteer([], unpacked("places.json").names, unpacked("sights.bin"));
  for (const name of ["Stade olympique", "Tour de Montréal"]) assert.equal(find(name, [5469, -1433]).filter((s) => s.name === name).length, 1);
}); // prettier-ignore
