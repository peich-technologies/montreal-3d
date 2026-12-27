import { files, pilot } from "./here.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import { forecourtGeometry, pavementHeight } from "./app/villeray/slabs.ts";

test("district ground covers entrances and follows every terrain triangle", () => {
  const d = JSON.parse(
    gunzipSync(readFileSync(new URL("district/district.bin", files))),
  );
  const yards = JSON.parse(
    gunzipSync(readFileSync(new URL("greenery/yards.bin", files))),
  );
  // Every front that stands back from the street has its ground, but for a few that a neighbour's covers.
  const back = d.buildings.flatMap((b) => (b.faces.length ? b.faces.map((f) => f.setback) : b.front)).filter((depth) => depth >= 0.25).length;
  assert.ok(yards.length > 0.9 * back && back > d.buildings.length, `${yards.length} yards of ${back} fronts`);
  const g = forecourtGeometry(yards, d.heights, 0, 0, Infinity);
  const { position: v, normal: n, finish: f } = g.attributes;
  assert.ok(v.count > 5 * yards.length, `${v.count} corners`);
  const ids = new Set();
  for (let i = 0; i < v.count; i += 3) {
    if (n.getY(i) < 0.1) continue;
    const avg = (k) =>
      (v.array[i * 3 + k] + v.array[i * 3 + 3 + k] + v.array[i * 3 + 6 + k]) /
      3;
    const y = avg(1) - pavementHeight(d.heights, avg(0), avg(2));
    assert.ok(y > 0.014 && y < 0.106, "surface must meet grade " + y);
    ids.add(f.getX(i));
  }
  assert.ok(ids.size === 9 || (!pilot && ids.size > 6), `${ids.size} finishes`);
});
test("repeating ground scans fit the mobile budget", async () => {
  let total = 0;
  for (const name of [
    "aggregate",
    "slab",
    "gravel",
    "pavers",
    "brick",
    "mulch",
    "stone",
    "blocks",
  ]) {
    const file = readFileSync("public/greenery/" + name + ".webp");
    total += file.length;
    const { width, height } = await sharp(file).metadata();
    assert.equal(width, height);
    assert.ok(width >= 512);
  }
  assert.ok(total < 1200000);
});
test("door paths follow grade up to the sidewalk, stay in the yard and avoid gaps", () => {
  const yard = [
    8,
    0,
    0,
    0,
    5,
    [
      [
        [-3, 0],
        [3, 0],
        [3, -5],
        [-3, -4],
      ],
    ],
  ];
  const heights = Array(513 * 449).fill(0);
  heights[224 * 513 + 256] = 47;
  const g = forecourtGeometry([yard], heights, 0, 0, 100, [
    { x: 0, z: 0, u: 2.8, width: 1.6, start: 1.25 },
  ]);
  const { finish, position: p } = g.attributes;
  const ys = [];
  for (let i = 0; i < p.count; i++)
    if (finish.getX(i) === 9) {
      const x = p.getX(i),
        z = p.getZ(i);
      assert.ok(x <= 3.001 && x >= 1.999 && z <= -1.249 && z >= -4.501 - x / 6);
      ys.push(p.getY(i) - pavementHeight(heights, x, z));
    }
  assert.ok(ys.length > 3);
  assert.ok(Math.abs(Math.max(...ys) - 0.112) < 0.001);
});
test("entrance links put the eye on the sidewalk facing the setback", { skip: !pilot }, async () => {
  const { entranceView, inside } = await import("./app/villeray/geo.ts");
  const d = JSON.parse(
    gunzipSync(readFileSync(new URL("district/district.bin", files))),
  );
  const faces = d.buildings
    .flatMap((b) => b.faces)
    .filter((f) =>
      !f.side && ["7479–7483 rue Drolet", "7473–7477 rue Drolet"].includes(f.address),
    );
  assert.equal(faces.length, 2);
  for (const f of faces) {
    const { eye, target } = entranceView(f);
    assert.ok(d.walk.some((r) => inside(eye, r)));
    assert.ok(!d.walk.some((r) => inside(target, r)));
  }
});
test("buildings without parcel cuts keep paths to mapped sidewalks", async () => {
  const { facades, atStreet } = await import("./app/villeray/geo.ts");
  const d = JSON.parse(
    gunzipSync(readFileSync(new URL("district/district.bin", files))),
  );
  const yards = JSON.parse(
    gunzipSync(readFileSync(new URL("greenery/yards.bin", files))),
  );
  const centers = d.buildings
    .filter((b) => !b.faces.length)
    .flatMap(facades)
    .filter((f) => f.setback > 1.7)
    .map((f) => atStreet(f.a, f.b, 0));
  const covered = centers.filter(([cx, cz]) =>
    yards.some(
      ([, , x, z]) => Math.abs(x - cx) < 0.012 && Math.abs(cz - z) < 0.012,
    ),
  );
  assert.ok(
    covered.length > centers.length * 0.8,
    covered.length + " of " + centers.length,
  );
});
test("each material has a source, scale, tint and relief", () => {
  const tiles = JSON.parse(readFileSync("app/villeray/ground-materials.json"));
  assert.equal(tiles.length, 8);
  const credits = readFileSync("public/licenses.txt", "utf8");
  for (const { source, name, metres, tint, relief } of tiles) {
    assert.ok(credits.includes("https://polyhaven.com/a/" + source + "\n"));
    assert.equal(tint.length, 3);
    assert.ok(metres > 1 && metres < 4 && relief > 0 && relief < 0.03);
    assert.ok(readFileSync("public/greenery/" + name + ".webp").length > 0);
  }
});

test("a step uses the forecourts it knows, and makes again those with another path", () => {
  const read = (file) => JSON.parse(gunzipSync(readFileSync(new URL(file, files))));
  const { heights } = read("district/district.bin"),
    yards = read("greenery/yards.bin");
  const known = new Map(),
    [, , x, z] = yards[0],
    path = [{ x, z, u: 0, width: 1.2, start: 0 }];
  const at = (cx, paths, memory) =>
    forecourtGeometry(yards, heights, cx, z, 60, paths, memory).attributes;
  at(x, [], known);
  for (const [cx, paths] of [
    [x + 30, []],
    [x + 30, path],
    [x, []],
  ]) {
    const stepped = at(cx, paths, known),
      fresh = at(cx, paths);
    for (const name of ["position", "uv", "finish", "normal"])
      assert.deepEqual(stepped[name].array, fresh[name].array);
  }
});
