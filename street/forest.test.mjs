import { files, pilot } from "./here.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  ageOf,
  leafColors,
  pickTree,
  profile,
  treeInfo,
  trunkRadius,
} from "./app/villeray/forest.ts";
import { growPlant, stature } from "./app/villeray/growth.ts";
import * as T from "three";
const read = (name) =>
  JSON.parse(gunzipSync(readFileSync(new URL(name + ".bin", files))));
const data = read("district/district"),
  forest = read("greenery/forest");
test("Tree identities, dimensions and sources stay paired with mapped stems", { skip: !pilot }, () => {
  assert.equal(forest.records.length, data.trees.length);
  assert.equal(forest.species.length, 304);
  const index = data.trees.findIndex(([x, z]) => x === 134 && z === 636);
  const selected = treeInfo(forest, index);
  assert.equal(selected.latin, "Acer saccharinum");
  assert.equal(selected.diameter, 64);
  assert.ok(selected.canopy);
  const young = treeInfo(
    forest,
    data.trees.findIndex(([x, z]) => x === 126 && z === 633),
  );
  assert.equal(young.planted, 2020);
  assert.equal(young.canopy, 0);
  assert.ok(young.height < selected.height);
  assert.notEqual(
    profile("Picea pungens").form,
    profile("Acer saccharinum").form,
  );
  assert.notEqual(
    profile("Gleditsia triacanthos").form,
    profile("Acer saccharinum").form,
  );
  assert.ok(forest.beds.length > 1000);
});
test("Trunk width follows the inventory", () => {
  assert.equal(trunkRadius(64), 0.32);
  assert.ok(trunkRadius(400) <= 0.75 && trunkRadius(0) > 0);
});
// Every corner of a model at its natural size.
function corners(plant, { leaves, wood }) {
  const box = new T.Box3(),
    p = new T.Vector3();
  for (const [g, unit] of [
    [leaves, 1],
    [wood, plant.trunk],
  ]) {
    const { position, reach } = g.attributes;
    for (let i = 0; i < position.count; i++)
      box.expandByPoint(
        p.set(
          position.getX(i) * plant.radius + reach.getX(i) * unit,
          position.getY(i) * plant.height + reach.getY(i) * unit,
          position.getZ(i) * plant.radius + reach.getZ(i) * unit,
        ),
      );
  }
  return box;
}
test("Both versions of a grown plant fill its measured radius and height", () => {
  for (const [form, age] of [
    ["silver", "great"],
    ["locust", "grown"],
    ["spruce", "grown"],
    ["pine", "great"],
    ["column", "grown"],
    ["shrub", "young"],
  ]) {
    const plant = growPlant(form, age, 1);
    const [R, H] = stature(form, age);
    for (const level of ["near", "middle"]) {
      const { min, max } = corners(plant, plant[level]);
      const name = `${form} ${age} ${level}`;
      assert.ok(max.y > 0.88 * H && max.y < 1.3 * H, `${name} height ${max.y / H}`);
      assert.ok(min.y > -0.2 * H, `${name} foot ${min.y / H}`);
      const wide = Math.max(max.x, max.z, -min.x, -min.z);
      assert.ok(wide > 0.8 * R && wide < 1.45 * R, `${name} radius ${wide / R}`);
    }
    const triangles = (v) => (v.leaves.index.count + v.wood.index.count) / 3;
    assert.ok(triangles(plant.near) < 16000, `${form} ${triangles(plant.near)}`);
    assert.ok(triangles(plant.middle) < 6000, `${form} ${triangles(plant.middle)}`);
  }
});
test("The same seed grows the same plant, another seed another one", () => {
  const points = (seed) => growPlant("ash", "young", seed).near.leaves.attributes.position.array;
  assert.deepEqual(points(1), points(1));
  assert.notDeepEqual(points(1), points(2));
});
test("A trunk that nobody measured is not shown as a recorded one", () => {
  const forest = { species: [["Acer rubrum", "Érable rouge"]], records: [[0, 35, 2020, 1990, 9, 3, 1], [0, 14, 0, 0, 7, 1.9, 0, 1]], beds: [] };
  assert.equal(treeInfo(forest, 0).diameter, 35);
  assert.equal(treeInfo(forest, 1).diameter, undefined);
});
test("Leaves inside a crown see less of the sky than those at its top", () => {
  const { leaves } = growPlant("norway", "grown", 1).near;
  const { position, light } = leaves.attributes;
  const mean = { top: [], middle: [] };
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (y > 0.88) mean.top.push(light.getW(i));
    else if (Math.hypot(x, z) < 0.4 && y > 0.5 && y < 0.8) mean.middle.push(light.getW(i));
  }
  const of = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  assert.ok(of(mean.top) > 1.5 * of(mean.middle), `${of(mean.top)} ${of(mean.middle)}`);
});
test("Selecting a tree respects intervening walls", { skip: !pilot }, () => {
  const i = data.trees.findIndex(([x, z]) => x === 134 && z === 636);
  const ray = new T.Ray(new T.Vector3(134, 1, 632), new T.Vector3(0, 0, 1));
  assert.equal(
    pickTree(data.trees, forest, ray, () => 0, 5),
    i,
  );
  assert.equal(
    pickTree(data.trees, forest, ray, () => 0, 2),
    undefined,
  );
});
test("Species keep their own habit and colour in every season", () => {
  const maple = profile("Acer platanoides"),
    crimson = profile("Acer platanoides 'Crimson King'"),
    spruce = profile("Picea glauca");
  assert.notEqual(crimson.color, maple.color);
  assert.equal(profile("Ginkgo biloba 'Autumn Gold'").form, "ginkgo");
  assert.equal(profile("Quercus robur 'Fastigiata'").form, "column");
  const hue = (tree, season) => leafColors(tree, 3, season)[0].getHSL({}).h * 360;
  for (let i = 0; i < 200; i++) {
    const { h, s } = leafColors(maple, i, "summer")[0].getHSL({});
    assert.ok(h * 360 > 75 && h * 360 < 130 && s < 0.5, `${h * 360} ${s}`);
  }
  const autumn = Array.from({ length: 300 }, (_, i) => leafColors(maple, i, "autumn"));
  const part = (test) => autumn.filter(test).length / autumn.length;
  const turned = part(([c]) => c.getHSL({}).h * 360 < 62);
  assert.ok(turned > 0.35 && turned < 0.85, `turned ${turned}`);
  const thinned = part(([, , full]) => full < 0.7);
  assert.ok(thinned > 0.04 && thinned < 0.35, `thinned ${thinned}`);
  assert.equal(leafColors(maple, 3, "summer")[2] ?? 1, 1);
  assert.equal(hue(spruce, "autumn"), hue(spruce, "winter"));
  assert.deepEqual([ageOf(1, 4), ageOf(3, 9), ageOf(7, 18)], ["young", "grown", "great"]);
});
test("A pine carries its boughs in tiers that shorten towards the top", () => {
  const { position } = growPlant("pine", "great", 1).near.leaves.attributes;
  const reach = (low, high) => {
    let far = 0;
    for (let i = 0; i < position.count; i++)
      if (position.getY(i) > low && position.getY(i) < high)
        far = Math.max(far, Math.hypot(position.getX(i), position.getZ(i)));
    return far;
  };
  assert.ok(reach(0.85, 1) < 0.65 * reach(0.3, 0.5));
});
test("Trees of private yards stand inside the district at believable sizes", () => {
  const yards = read("greenery/yard-trees");
  assert.ok(yards.length > (pilot ? 5000 : 500), `${yards.length} trees`);
  for (const [x, z, tall, wide] of yards) {
    assert.ok(Math.abs(x) < 25000 && Math.abs(z) < 25000);
    assert.ok(tall >= 15 && tall <= 280 && wide >= 8 && wide < 120, `${tall} ${wide}`);
  }
});
