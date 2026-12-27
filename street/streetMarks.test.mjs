import assert from "node:assert/strict";
import test from "node:test";
import { cutOf } from "./app/villeray/pieces.ts";
import { pack, unpack } from "./app/villeray/freight.ts";
import { marksIn, squareOf } from "./app/villeray/streetMarks.ts";

/** A street of 120 m, a lane beside it, a stripe and a cover, and the same again a kilometre to the east. */
const street = (x) => ({
  alleys: [[1, 2, 1, [[x + 20, 40], [x + 80, 40], [x + 80, 45], [x + 20, 45]]]],
  axes: [[[[x + 10, 20], [x + 130, 20]], 4, 4, 5, 115, 0, 0]],
  paint: [[x + 30, 20, x + 60, 20, 0.12, 0]],
  holes: [[x + 50, 21]],
  drains: [[x + 55, 24, 0]],
});
const both = Object.fromEntries(Object.keys(street(0)).map((key) => [key, [...street(0)[key], ...street(1000)[key]]]));
const fold = (x) => 10 + Math.abs((x % 16) - 8) / 8;
const near = squareOf([30, 20]);

test("only the squares that were asked for are painted", () => {
  const group = marksIn(both, fold, new Set([near]));
  assert.deepEqual(group.children.map(({ name, userData }) => [name, userData.note]), [[near, 0], [near, 1]]);
  for (const { geometry } of group.children) {
    const { array } = geometry.attributes.position;
    for (let i = 0; i < array.length; i += 3) assert.ok(array[i] < 200);
  }
  assert.equal(marksIn(both, fold, new Set(["9,9"])).children.length, 0);
});
test("no fold of the ground stands out of a mark", () => {
  for (const { geometry } of marksIn(both, fold, new Set([near])).children) {
    const { array } = geometry.attributes.position;
    for (let i = 0; i < array.length; i += 3) assert.ok(array[i + 1] > fold(array[i]));
  }
});
test("marks travel from the painter to the page whole, with what is drawn from afar", () => {
  const { load } = pack(marksIn(both, fold, new Set([near])));
  const meshes = unpack(structuredClone(load)).children;
  assert.deepEqual(meshes.map(({ name }) => name), [near, near]);
  assert.ok(meshes.every((mesh) => mesh.geometry.attributes.trait.array.length > 0 && cutOf(mesh).afar));
});
