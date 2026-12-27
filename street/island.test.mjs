import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { bodies, decks, ground, levelAt, plans, shownParts, side } from "./app/villeray/island/shapes.ts";
import { namesOf, ownerOf, tileOf } from "./app/villeray/island/tiles.ts";
import { buildingLook } from "./app/villeray/island/looks.ts";
import { corners, paint } from "./app/villeray/island/cover.ts";

const read = () => {
  const bytes = gunzipSync(readFileSync(new URL("island-example.bin", import.meta.url)));
  return tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};
const tile = read();
const { near } = plans;

/** Every triangle of a shape, in metres, with the direction it says it faces. */
function* triangles({ position, normal, index, scale }) {
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((v) => position[index[t + k] * 4 + v] * scale[v]));
    const u = b.map((v, i) => v - a[i]),
      w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const long = Math.hypot(...n);
    yield { corners: [a, b, c], area: long / 2, faces: n.map((v) => v / long), says: [0, 1, 2].map((v) => normal[index[t] * 4 + v] / 127), first: index[t] };
  }
}

test("a tile gives back what was packed", () => {
  assert.deepEqual([...tile.floor], [10, 12]);
  assert.deepEqual([...tile.x.subarray(0, 4)].sort((a, b) => a - b), [100, 100, 180, 180]);
  assert.deepEqual(namesOf(tile), ["Rue Émile"]);
  assert.equal(tile.heights.length, 67 * 67);
  assert.ok(Math.abs(levelAt(tile, near, 12, 100) - 0.15) < 1e-9);
});

test("another file is refused", () => {
  assert.throws(() => tileOf(new Uint32Array([1, 2, 3]).buffer), /Not a tile/);
});

test("walls and roofs face outwards and close over the house", () => {
  const shape = bodies(tile, near);
  let top = 0;
  for (const { faces, says, area } of triangles(shape)) {
    assert.ok(area > 0);
    assert.ok(faces[0] * says[0] + faces[1] * says[1] + faces[2] * says[2] > 0.97, `${faces} ${says}`);
    top += area * faces[1];
  }
  // Seen from above, the roofs cover both footprints once.
  assert.ok(Math.abs(top - (96 + 120)) < 0.5, String(top));
  assert.equal(shape.high, (12 + 60 + 25) / 10);
  assert.ok([...shape.look].filter((_, i) => i % 4 === 0).some((v) => v >> 4 === side.roof));
});

test("what belongs to a detailed quarter steps aside, and so does what only touches it", () => {
  const shape = bodies(tile, near);
  assert.equal(shape.parts.length, 2);
  const all = shownParts(shape.parts, new Set());
  assert.deepEqual(all, [[0, shape.index.length]]);
  assert.deepEqual(shownParts(shape.parts, new Set([5])), []);
  assert.deepEqual(shownParts(shape.parts, new Set([4])), all);
  assert.equal(ownerOf(3, 5, new Set([5])), 5);
  assert.equal(ownerOf(3, 5, new Set([3, 5])), 3);
  assert.equal(ownerOf(3, 0, new Set([5])), 0);
});

test("the ground covers the square once and lies on its nodes", () => {
  const shape = ground(tile, near);
  let flat = 0;
  for (const { faces, corners: c, area } of triangles(shape)) {
    if (c.every(([x, y, z]) => Math.abs(y - levelAt(tile, near, x, z)) < 0.006)) flat += area * faces[1];
  }
  assert.ok(Math.abs(flat - 512 * 512) < 1);
  const half = shownParts(shape.parts, new Set([5]));
  const left = half.reduce((n, [, count]) => n + count, 0);
  assert.ok(left > shape.index.length * 0.49 && left < shape.index.length * 0.51);
});

test("a deck hangs together, faces up and stands on pillars where it is high", () => {
  const shape = decks(tile, near);
  let top = 0;
  for (const { faces, says, area } of triangles(shape)) {
    assert.ok(faces[0] * says[0] + faces[1] * says[1] + faces[2] * says[2] > 0.6);
    if (faces[1] > 0.5) top += area;
  }
  assert.ok(Math.abs(top - 100 * 12) < 15, String(top));
  assert.ok(shape.low < 1);
});

test("the ground is painted from the lowest to the uppermost, holes left open", () => {
  const said = [];
  const brush = new Proxy({}, {
    set: (o, k, v) => ((o[k] = v), k === "fillStyle" && said.push(v), true),
    get: (o, k) => o[k] ?? ((...a) => said.push(k + (k === "fill" ? a[0] : ""))),
  });
  paint(brush, tile, near, 512, 512);
  assert.equal(said[0], corners.yard);
  assert.ok(said.indexOf(corners.water) < said.indexOf(corners.road));
  assert.equal(said.filter((s) => s === "fillevenodd").length, 2);
  // The pond and its island are two rings of one picture.
  assert.equal(said.filter((s) => s === "closePath").length, 3);
});

test("a wall of any width has bays of some width, as the light of its windows is divided by it", () => {
  const shader = { uniforms: {}, vertexShader: "#include <begin_vertex>", fragmentShader: "" };
  buildingLook({ value: 0 }).onBeforeCompile(shader);
  // The lines that share out a wall read the same in both languages.
  const [from, to] = ["float floors =", "frame = vec4("].map((words) => shader.vertexShader.indexOf(words));
  assert.ok(from > 0 && to > from);
  const lines = shader.vertexShader.slice(from, to).replace(/\bfloat /g, "let ");
  const share = new Function("wide", "tall", "look", "plan", "faces", `const { max, min, floor } = Math, vec4 = (...v) => v; let cut; ${lines} return cut;`);
  // Walls are stored in whole decimetres.
  for (let long = 1; long < 400; long++)
    for (const tall of [0.1, 0.7, 3, 12]) {
      const [bay, storey, bays] = share(long * 0.1, tall, { w: 2 }, { x: 2.9, y: 0, z: 0.5, w: 0.78 }, 1);
      assert.ok(bay > 0.01 && storey > 0.01 && bays >= 1, `${long} dm: ${bay} by ${storey}`);
      if (long > 17) assert.ok(Math.abs(bay * bays - (long * 0.1 - 0.7)) < 1e-9, "the bays fill the wall");
    }
});
