import assert from "node:assert/strict";
import test from "node:test";
import { labelAnchors, merged, placeLabels } from "./app/villeray/streetNames.ts";
const view = (changes = {}) => ({
  width: 1000,
  height: 800,
  project: (x, z) => [x + 500, z + 400],
  measure: (name) => name.length * 7,
  hidden: () => false,
  ...changes,
});
const across = (name, z, rank = 0, reach = 450) => ({
  name,
  rank,
  lines: [
    [
      [reach, z],
      [-reach, z],
    ],
  ],
});
test("text follows its street and reads left to right", () => {
  const [label] = placeLabels(labelAnchors([across("Rue Drolet", 0)]), view());
  assert.equal(label.name, "Rue Drolet");
  assert.ok(Math.abs(label.angle) < 1e-9);
  assert.ok(Math.abs(label.y - 400) < 1e-9);
  const upright = {
    name: "Rue Drolet",
    rank: 0,
    lines: [
      [
        [0, -300],
        [0, 300],
      ],
    ],
  };
  const [turned] = placeLabels(labelAnchors([upright]), view());
  assert.ok(Math.abs(turned.angle - Math.PI / 2) < 1e-9);
});
test("a larger street wins where two names would touch", () => {
  const large = across("Rue Villeray", 0, 1);
  const alone = placeLabels(labelAnchors([large]), view());
  const both = placeLabels(
    labelAnchors([across("Rue Leman", 8), large]),
    view(),
  );
  const of = (name) => both.filter((l) => l.name === name);
  assert.deepEqual(
    of("Rue Villeray").map((l) => l.x),
    alone.map((l) => l.x),
  );
  for (const a of of("Rue Leman"))
    for (const b of alone) assert.ok(Math.abs(a.x - b.x) > 75);
});
test("a street shorter than its name on screen stays blank", () => {
  assert.deepEqual(
    placeLabels(labelAnchors([across("Rue Rousselot", 0, 0, 30)]), view()),
    [],
  );
});
test("names repeat only at a distance and hold their place while panning", () => {
  const anchors = labelAnchors([across("Rue Everett", 0)]);
  const before = placeLabels(anchors, view());
  assert.ok(before.length > 1);
  for (const [i, a] of before.entries())
    for (const b of before.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 340);
  const after = placeLabels(
    anchors,
    view({ project: (x, z) => [x + 520, z + 400] }),
    before,
  );
  for (const label of before)
    assert.ok(after.some((l) => Math.abs(l.x - label.x - 20) < 1e-6));
});
test("names behind buildings are left out", () => {
  assert.deepEqual(
    placeLabels(
      labelAnchors([across("Rue Drolet", 0)]),
      view({ hidden: () => true }),
    ),
    [],
  );
});
test("a street that runs through more maps is one street, with the rank of its widest part", () => {
  const [one, other] = [across("Rue Drolet", 0, 1), across("Rue Drolet", 900, 3)].map((street) => labelAnchors([street]));
  const all = merged([one, other, labelAnchors([across("Rue Berri", 0)]), [{ name: "Rue Courte", rank: 0, anchors: [] }]]);
  assert.deepEqual(all.map(({ name, rank }) => [name, rank]), [["Rue Drolet", 3], ["Rue Berri", 0]]);
  assert.equal(all[0].anchors.length, one[0].anchors.length + other[0].anchors.length);
});
