import test from "node:test";
import assert from "node:assert/strict";
import { Mesh, Raycaster, Vector3 } from "three";
import { modelsOf, placed } from "./app/villeray/landmarks/index.ts";
import { Kit } from "./app/villeray/landmarks/kit.ts";

const { sites } = await modelsOf("le-plateau-mont-royal-2");
const site = sites.find((s) => s.name === "Métro Laurier (avenue Laurier)");

test("the north hall occupies the isolated roof beside the park", () => {
  assert.ok(site);
  assert.deepEqual(site.roofs, [909]);
  const corners = site.closed[0].map((p) => placed(site)(...p));
  for (const [i, fn] of [Math.min, Math.min, Math.max, Math.max].entries())
    assert.ok(Math.abs(fn(...corners.map((p) => p[i % 2])) - site.surveyBounds[i]) < 0.12);
});

for (const level of [0, 1, 2]) {
  test(`Laurier has a raised skylight and doors on Berri and Laurier at level ${level}`, () => {
    assert.ok(site);
    const kit = new Kit(level, (x, y) => x * 0.005 + y * 0.014);
    site.build(kit);
    const g = kit.geometry();
    const { position: p, finish: f } = g.attributes;
    assert.ok(kit.triangles < [12000, 5500, 1100][level], String(kit.triangles));
    if (!level) assert.ok(g.userData.clear < p.count);
    const mesh = new Mesh(g);
    const skylight = new Raycaster(new Vector3(6, 10, 0), new Vector3(0, -1, 0));
    const monitor = skylight.intersectObject(mesh)[0].point.y;
    const interior = new Raycaster(new Vector3(9, 2, 3), new Vector3(0, 0, 1));
    if (!level) assert.ok(interior.intersectObject(mesh).some((hit) => Math.abs(hit.point.z - 5.67) < 0.25));
    let wing = 0;
    const doors = new Set();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      assert.ok(Math.hypot(x, z) < site.radius && Number.isFinite(y));
      if (x < -6) wing = Math.max(wing, y);
      if (y < 0.8 || y > 1.6 || f.getX(i) < 0.8 || f.getY(i) < 0.5 || f.getZ(i) > 0.2) continue;
      const [u, v] = placed(site)(x, z);
      if (Math.hypot(u - 43.577, v + 1050.332) < 1.45) doors.add("Berri");
      if (Math.hypot(u - 37.456, v + 1046.205) < 1.45) doors.add("Laurier");
    }
    assert.ok(wing > 4 && wing < 5);
    assert.ok(monitor > 5.7 && monitor < 6.6);
    if (level < 2) assert.equal(doors.size, 2);
  });
}
