import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { carve, clearSites, placed } from "./app/villeray/landmarks/index.ts";
import { Kit } from "./app/villeray/landmarks/kit.ts";
import { verdure } from "./app/villeray/landmarks/plateau/verdure.ts";

test("the theatre faces the upper walk and covers the four surveyed stage corners", () => {
  const at = placed(verdure);
  for (const [u, v, east, north] of [
    [-14.6, 9.1, 299225.08, 5042837.42],
    [14.6, 9.1, 299251.71, 5042825.41],
    [14.6, -9.1, 299259.25, 5042842.04],
    [-14.6, -9.1, 299232.62, 5042854.04],
    [0.4, 49.75, 299222.08, 5042794.17],
  ]) {
    const [x, z] = at(u, v);
    assert.ok(Math.hypot(x + 298820 - east, 5043376 - z - north) < 0.15);
  }
});

for (const level of [0, 1, 2]) {
  test(`the stage frames the far bank at level ${level}`, () => {
    const kit = new Kit(level);
    verdure.build(kit);
    const mesh = new Mesh(kit.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
    const look = (x, y, z, dx, dy, dz) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(dx, dy, dz)).intersectObject(mesh, false);
    for (const x of [-7, 0, 7]) {
      assert.equal(look(x, 3, 17, 0, 0, -1).length, 0);
      assert.ok(look(x, 3, 0, 0, -1, 0).length);
      assert.ok(look(x, 3, 0, 0, 1, 0).length);
    }
    for (const x of [-12, 12]) assert.ok(look(x, 3, 17, 0, 0, -1).length);
    const p = mesh.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      assert.ok(Number.isFinite(p.getY(i)) && Math.hypot(p.getX(i), p.getZ(i)) <= verdure.radius);
    }
    assert.ok(kit.triangles < [24000, 8000, 1800][level], `${kit.triangles} triangles`);
  });
}

test("three seating banks climb the slope with clear radial aisles", () => {
  const ground = (x, z) => Math.max(0, Math.hypot(x, z + 14) - 33) * 0.17;
  const kit = new Kit(1, ground);
  verdure.build(kit);
  const mesh = new Mesh(kit.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
  for (const angle of [-0.36, -0.18, 0, 0.18, 0.36]) {
    let last = -Infinity;
    for (const r of [34, 40, 46, 51]) {
      const x = r * Math.sin(angle), z = r * Math.cos(angle) - 14;
      const hits = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0)).intersectObject(mesh, false);
      const h = hits[0].point.y;
      assert.ok(h > last && h > ground(x, z));
      if (Math.abs(angle) === 0.18) assert.ok(h < ground(x, z) + 0.4, "clear aisle");
      last = h;
    }
  }
});

const area = "le-plateau-mont-royal-1";
const files = process.env.AREA === area && process.env.FILES || `public/areas/${area}`;
const file = `${files}/district/district.bin`;
test("the municipal and open-map stage outlines and control booth give way to the theatre", { skip: !existsSync(file) }, () => {
  const map = JSON.parse(gunzipSync(readFileSync(file)));
  clearSites(map, { sites: [verdure] });
  const roofs = map.buildings.filter(({ center: [x, z] }) => Math.hypot(x - 422.17, z - 536.27) < 3 || Math.hypot(x - 402.1, z - 581.8) < 3);
  assert.equal(roofs.length, 3);
  for (const roof of roofs) assert.ok(roof.modelled, `roof ${roof.id} remains`);
  const kit = carve(verdure, 1, map.heights);
  const mesh = new Mesh(kit.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
  for (const a of [-0.51, 0.51]) for (let i = 0; i < 20; i++) {
    const r = 33.2 + 0.925 * i;
    const x = r * Math.sin(a), z = r * Math.cos(a) - 14;
    const hits = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0)).intersectObject(mesh, false);
    assert.ok(hits[0].point.y > kit.ground(x, z), "outer tread above terrain");
  }
});
