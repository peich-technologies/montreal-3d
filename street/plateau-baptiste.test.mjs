import assert from "node:assert/strict";
import test from "node:test";
import { Mesh, Raycaster, Vector3 } from "three";
import { clearSites, modelsOf } from "./app/villeray/landmarks/index.ts";
import { Kit } from "./app/villeray/landmarks/kit.ts";

const { sites } = await modelsOf("le-plateau-mont-royal-2");
const church = sites.find((site) => site.name === "Église Saint-Jean-Baptiste");

test("Rachel gets a church while the presbytery on Henri-Julien keeps its wall", () => {
  assert.ok(church);
  // The municipal roof continues north along both streets.
  const presbytery = { a: [754.122, -303.975], b: [736.069, -315.619] };
  const porch = { a: [806.5, -288.2], b: [816.8, -304.5] };
  const building = { id: 62, rings: [], front: [], faces: [presbytery, porch] };
  clearSites({ buildings: [building] }, { sites });
  assert.deepEqual(building.faces, [presbytery]);
  assert.equal(building.replaced(porch.a), true);
  assert.equal(building.replaced(presbytery.b), false);
});

for (const level of [0, 1, 2]) {
  test(`Saint-Jean-Baptiste keeps its twin domes, cross roof and portico at level ${level}`, () => {
    assert.ok(church);
    const kit = new Kit(level, (u, v) => -0.057 * u - 0.013 * v);
    church.build(kit);
    const { position } = kit.geometry().attributes;
    assert.ok(position.count / 3 < [180000, 70000, 14500][level], String(position.count / 3));
    const peaks = [-1, -1], shafts = new Set();
    let ridge = 0, transept = 0, stairs = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      assert.ok(Number.isFinite(y) && Math.hypot(x, z) < church.radius);
      assert.ok(z < 43.8, "a step reaches the carriageway");
      if (Math.hypot(Math.abs(x) - 14.1, z - 28.7) < 1) {
        const k = Number(x > 0);
        peaks[k] = Math.max(peaks[k], y);
      }
      if (Math.abs(x) < 0.1 && z < -10) ridge = Math.max(ridge, y);
      if (Math.abs(x) > 6 && Math.abs(z + 2.85) < 0.6) transept = Math.max(transept, y);
      if (z > 40) stairs++;
      if (z > 36.2 && z < 37.9 && y > 3 && y < 9) {
        for (const c of [2.65, 4.1, 8.2, 9.65]) {
          if (Math.abs(Math.abs(x) - c) < 0.65) shafts.add(Math.sign(x) * c);
        }
      }
    }
    assert.ok(peaks.every((y) => y > 39.5 && y < 42.5), String(peaks));
    assert.ok(ridge > 30 && ridge < 31.5 && transept > 30 && transept < 31.5);
    assert.ok(stairs > 0);
    assert.equal(shafts.size, 8);
  });
}

test("copper slopes meet the upper pediment from both sides of the nave", () => {
  const kit = new Kit(1);
  church.build(kit);
  const roof = new Mesh(kit.geometry());
  for (const x of [-1, 1]) {
    const ray = new Raycaster(new Vector3(x, 50, 32), new Vector3(0, -1, 0));
    const hit = ray.intersectObject(roof)[0];
    assert.ok(hit.point.y > 31 && hit.point.y < 33, `at x=${x} m the roof is ${hit.point.y} m high`);
    assert.ok(hit.face.normal.x * x > 0.2);
    const back = new Raycaster(new Vector3(x, 32.81, 30), new Vector3(0, 0, 1));
    assert.ok(back.intersectObject(roof).some((p) => Math.abs(p.point.z - 35) < 0.2), "open trim behind the pediment");
  }
});
