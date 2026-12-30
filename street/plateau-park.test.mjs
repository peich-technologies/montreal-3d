import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { footprint } from "./app/villeray/geo.ts";

const area = "le-plateau-mont-royal-1";
const files = process.env.AREA === area && process.env.FILES || `public/areas/${area}`;
const file = `${files}/district/parks.bin`;
const park = existsSync(file) && JSON.parse(gunzipSync(readFileSync(file)));

test("the cascade separates the two lakes and the stage stays on its island", { skip: !park }, () => {
  assert.equal(park.outlines.pond?.length, 2);
  const [upper, lower] = park.outlines.pond.map(footprint);
  assert.deepEqual(park.shore.levels, [-10.88, -13.38]);
  assert.ok(upper(371.6, 498.5));
  assert.ok(!upper(422, 536));
  assert.ok(lower(635, 745));
  assert.ok(park.replaced.includes(1062));
  assert.equal(park.items.fountain.filter(([x,z]) => upper(x,z)).length, 1);
});

test("La Fontaine has two banks of courts, mapped path lights and no sports stand in the theatre", { skip: !park }, () => {
  const { net = [], stand, lamp } = park.items;
  assert.equal(net.filter(([x, z]) => x > 700 && x < 820 && z > 245 && z < 350).length, 14);
  assert.ok(!stand.some(([x,z]) => Math.hypot(x - 410, z - 564) < 15));
  assert.ok(lamp.filter(([x,z]) => x > 210 && x < 990 && z > 0 && z < 900).length >= 200);
});

test("the mirror follows the nearest shore on either side of the cascade", async () => {
  const { pondLevels, nearestLevel } = await import("./app/villeray/ponds.ts");
  const island = [[402, 519], [450, 519], [440, 551]];
  const upper = [[320, 460], [499, 510], [368, 545]];
  const lower = [[502, 510], [716, 752], [623, 806]];
  const lakes = pondLevels([], { outlines: { pond: [[upper, island], [lower]] }, shore: { levels: [-10.88, -13.38] } });
  assert.equal(lakes.length, 2);
  assert.equal(nearestLevel(lakes, 497, 505), -10.88);
  assert.equal(nearestLevel(lakes, 508, 512), -13.38);
  assert.equal(nearestLevel(lakes, 680, 740), -13.38);
  const jarry = pondLevels([upper], { outlines: {}, shore: { level: 5.93 } });
  assert.equal(nearestLevel(jarry, 0, 0), 5.93);
  assert.deepEqual(pondLevels([], undefined), []);
});

test("flocks can leave the dry centre of a winding lake without getting stuck", async () => {
  const { flockPoint } = await import("./app/villeray/ponds.ts");
  const box = [501, 499, 716, 806];
  let calls = 0;
  const random = () => (++calls % 97) / 97;
  assert.equal(flockPoint(box, 0.62, 0.5, 26, () => false, random), undefined);
  assert.ok(calls <= 128);
  if (park) {
    const wet = footprint(park.outlines.pond[1]);
    const spot = flockPoint(box, 0.62, 0.5, 26, ([x, z]) => wet(x, z), random);
    assert.ok(spot && wet(...spot));
  }
});

test("the concrete promenades hug the upper and lower banks", { skip: !park }, () => {
  const paths = park.outlines.concrete.map(footprint);
  for (const [x, z] of [[420, 482], [715.9, 761]]) {
    assert.ok(paths.some((contains) => contains(x, z)), `bare bank at ${x}, ${z}`);
  }
});

test("the footbridge spans both banks, with a clear deck and the octagonal fountain upstream", async () => {
  const { modelsOf, placed, carve } = await import("./app/villeray/landmarks/index.ts");
  const { Mesh, MeshBasicMaterial, DoubleSide, Vector3, Raycaster } = await import("three");
  const { sites } = await modelsOf(area);
  const bridge = sites.find((s) => s.name === "Passerelle de la cascade");
  const jet = sites.find((s) => s.name === "Fontaine lumineuse");
  assert.ok(bridge && jet);
  const where = placed(bridge);
  for (const [v, x, z] of [[-7.61, 499.33, 504.45], [7.61, 496.67, 519.44]]) {
    const [a, b] = where(0, v);
    assert.ok(Math.hypot(x - a, z - b) < 0.03);
  }
  const heights = park ? JSON.parse(gunzipSync(readFileSync(`${files}/district/district.bin`))).heights : new Array(513 * 449).fill(0);
  for (const site of [bridge, jet]) {
    let count = Infinity;
    for (const level of [0, 1, 2]) {
      const kit = carve(site, level, heights);
      const geo = kit.geometry();
      geo.computeBoundingSphere();
      assert.ok(geo.boundingSphere.radius < site.radius && kit.triangles > 0 && kit.triangles < count);
      count = kit.triangles;
      const mesh = new Mesh(geo, new MeshBasicMaterial({ side: DoubleSide }));
      if (site === bridge) {
        for (const z of [-7, 0, 7]) {
          const top = new Raycaster(new Vector3(0, 8, z), new Vector3(0, -1, 0)).intersectObject(mesh, false)[0].point.y;
          assert.ok(top > 1 && top < 2.5);
        }
      } else {
        const rim = new Raycaster(new Vector3(3.85, 5, 0), new Vector3(0, -1, 0));
        assert.ok(rim.intersectObject(mesh, false).length > 0);
      }
    }
  }
});

test("shore grass uses one draw per lake with only nearby tufts, retaining their colours", async () => {
  const { nearbyGrass } = await import("./app/villeray/ponds.ts");
  const { Color, InstancedMesh, Matrix4, PlaneGeometry, MeshBasicMaterial } = await import("three");
  const mesh = new InstancedMesh(new PlaneGeometry(), new MeshBasicMaterial(), 3);
  for (const [i, x] of [355, 400, 600].entries()) {
    mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0, 500));
    mesh.setColorAt(i, new Color().setRGB(i, 0, 0));
  }
  const follow = nearbyGrass(mesh, 48);
  follow(330, 500);
  assert.equal(mesh.count, 1);
  follow(380, 500);
  assert.equal(mesh.count, 2);
  follow(600, 500);
  assert.equal(mesh.count, 1);
  assert.equal(mesh.instanceColor.getX(0), 2);
  assert.equal(mesh.instanceMatrix.array[12], 600);
  follow(355, 500);
  assert.equal(mesh.count, 2);
  assert.equal(mesh.instanceColor.getX(0), 0);
  assert.equal(mesh.instanceMatrix.array[12], 355);
});
