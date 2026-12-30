import assert from "node:assert/strict";
import test from "node:test";
import { Mesh, Raycaster, Vector3 } from "three";
import { Kit } from "./app/villeray/landmarks/kit.ts";
import { architecture1, architecture2 } from "./app/villeray/landmarks/plateau/architecture/index.ts";

// Each probe specifies a plan rectangle and the expected range of its highest point.
// Keep the distinguishing rooflines even when the building is across the park.
const landmarks = [
  [1, 26, "Jeanne-Mance", [[-49, -21, -59, -26, 6, 9], [-10, 5, 4, 19, 20, 22], [-22, 6, 44, 58, 11, 14]]],
  [1, 128, "Henriette-Moreau", [[-27, -14, -29, -15, 16, 19], [25, 41, -3, 17, 13, 16], [-10, 14, 16, 30, 6, 8]]],
  [1, 103, "Saint-Pierre-Claver", [[-22, -17, 25, 35, 33, 38], [-1, 5, 25, 35, 33, 38], [-12, -5, -22, 28, 27, 30], [16, 32, 6, 32, 12, 15]]],
  [2, 244, "Saint-Sacrement", [[9, 16, 16, 25, 28, 34], [-35, -27, 15, 29, 10, 13], [7, 16, -29, 5, 21, 23]]],
  [2, 196, "Saint-Denis", [[-21, -13, 21, 28, 34, 39], [-8, -2, 22, 28, 23, 28], [14, 34, 10, 28, 13, 15], [-16, -8, -6, 12, 23, 27]]],
  [1, 141, "École Le Plateau", [[-36, -18, 27, 31, 15, 18], [14, 36, 23, 31, 17, 19], [18, 36, -16, -7, 10, 13]]],
  [2, 268, "Santa Cruz", [[-11, 11, 32, 35, 18, 21], [-19, -13, -22, -18, 17, 20], [16, 19, -22, -18, 12, 14]]],
  [2, 391, "danse", [[-17, 17, 22, 24, 10, 12], [1, 10, 3, 14, 13, 15]]],
  [2, 394, "Lafontaine", [[-6, 6, 15, 18, 14, 16], [-29, -16, -19, -15, 13, 15]]],
  [2, 789, "Salette", [[6, 9, -17, 17, 9, 11], [-9, -6, 12, 16, 9, 11]]],
  [1, 497, "Saint-Casimir", [[-13, -9, 12, 19, 29, 35], [-2, 2, 18, 21, 17, 20]]],
  [2, 308, "Saint-Basile", [[-2, 2, 17, 23, 30, 35], [-23, 23, -23, -18, 15, 20]]],
  [2, 794, "Theotokos", [[-2, 2, 11, 13, 14, 17], [7, 11, 5, 13, 5, 7]]],
  [2, 922, "Hutchison", [[-2, 2, 9, 12, 11, 14], [-5, 5, -12, -8, 8, 11]]],
  [2, 631, "Gilford", [[-10, -7, 10, 20, 13, 16], [-7, -6, 17, 19, 18, 20], [-12, 12, -20, -14, 8, 10]]],
  [2, 12, "Henri-Julien", [[-64, -37, -34, 34, 12, 14], [8, 34, -27, 27, 28, 33], [-36, -4, -12, 12, 9, 12]]],
  [2, 148, "Patineuses", [[-34, 34, 21, 24, 8, 9], [-30, -15, -18, -4, 9, 11]]],
  [2, 266, "Saint-Enfant-Jésus", [[-22, 22, -27, -22, 10, 12], [2, 26, 22, 27, 5, 7]]],
  [2, 127, "Baron Byng", [[-6, 3, 34, 37, 16, 18], [15, 23, -26, 26, 18, 20]]],
  [2, 184, "High School of Montreal", [[-50, 12, 9, 16, 12, 15], [20, 40, 9, 16, 6, 8]]],
  [2, 235, "Robert-Gravel", [[-42, -20, 10, 16, 7, 9], [0, 42, 10, 16, 10, 13]]],
  [2, 238, "Bancroft", [[-7, 7, 13, 15, 20, 23]]],
  [2, 243, "Lambert-Closse", [[-21, 21, -27, -23, 12, 14], [-20, 20, 23, 28, 6, 8]]],
  [1, 180, "meuble", [[-33, -20, 19, 21, 15, 16], [12, 27, 21, 22, 16, 18]]],
  [1, 195, "Champagnat", [[-31, 3, -18, 18, 11, 13], [10, 31, -14, 14, 6, 8]]],
  [1, 261, "Sablon", [[-2, 2, 24, 29, 5, 8], [-16, 16, 20, 24, 17, 19]]],
  [1, 484, "Gonzague", [[-20, 0, -21, 20, 17, 19], [5, 19, -8, 6, 7, 9]]],
  [1, 772, "Oratoire", [[-3, 3, 9, 10, 9, 11], [-10, -8, -10, 0, 8, 10]]],
  [1, 131, "Centre du Plateau", [[-10, 10, -26, -17, 11, 13], [-7, 7, 24, 26, 3, 5]]],
  [1, 238, "Lanaudière", [[-28, 28, 20, 22, 8, 9], [-28, 0, -22, -20, 7, 8]]],
  [1, 556, "Lévesque", [[-14, 0, 14, 16, 7, 9], [9, 14, 0, 10, 8.5, 10]]],
  [1, 634, "roumaine", [[-2, 6, 11, 13, 13, 16], [-14, -10, -14, 4, 6, 8]]],
  [1, 132, "Immaculée", [[-2, 2, 34, 38, 56, 63], [-1, 1, -19, 25, 29, 31], [18, 21, -10, -6, 24, 28], [-20, -10, -41, -32, 4, 6]]],
  [1, 395, "Palestre", [[-17, 17, 15, 18, 23, 24], [-14, 14, -14, 12, 25, 27]]],
  [1, 503, "Paul-Bruchési", [[-20, 20, 13, 15, 13, 15], [11, 20, -15, -10, 7, 9]]],
];

for (const [part, id, name, probes] of landmarks) {
  test(`Plateau ${part} roof ${id} keeps ${name} at each distance`, () => {
    const sites = part === 1 ? architecture1 : architecture2;
    const matches = sites.filter(s => s.roofs.includes(id));
    assert.equal(matches.length, 1);
    const [site] = matches;
    assert.ok(site.name.includes(name));
    let previous = Infinity;
    for (const level of [0, 1, 2]) {
      const kit = new Kit(level, (u, v) => u * .03 - v * .019);
      site.build(kit);
      const geometry = kit.geometry();
      const { position } = geometry.attributes;
      if (part === 2 && (id === 127 || id === 238)) {
        const [u, v, h] = id === 127 ? [0, 0, 6.95] : [16.75, -7, 10.19];
        const ray = new Raycaster(new Vector3(u, 40, v), new Vector3(0, -1, 0));
        const [hit] = ray.intersectObject(new Mesh(geometry));
        assert.ok(hit && Math.abs(hit.point.y - h) < .05, "courtyard link has the wrong roof");
      }
      assert.ok(kit.triangles < Math.min(previous, [180000, 70000, 14500][level]), String(kit.triangles));
      previous = kit.triangles;
      const peaks = probes.map(() => -Infinity);
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        assert.ok(Number.isFinite(y) && Math.hypot(x, z) < site.radius, [x, y, z].join(" "));
        for (let j = 0; j < probes.length; j++) {
          const [a, b, c, d] = probes[j];
          if (x >= a && x <= b && z >= c && z <= d) peaks[j] = Math.max(peaks[j], y);
        }
      }
      peaks.forEach((y, j) => assert.ok(y >= probes[j][4] && y <= probes[j][5], `LOD ${level}, section ${j}, measured ${y} m`));
    }
  });
}

test("the entrance on Cherrier cuts through the brickwork below the canopy", () => {
  const kit = new Kit(0, () => -0.28);
  architecture1.find(s => s.roofs[0] === 395).build(kit);
  const outside = new Raycaster(new Vector3(0.6, 2.9, 24), new Vector3(0, 0, -1));
  const [hit] = outside.intersectObject(new Mesh(kit.geometry()));
  assert.ok(hit && hit.point.z < 17.18 && hit.point.z > 16.77, String(hit?.point.z));
});

test("the covered gallery on the De Lorimier villa meets the entrance landing", () => {
  const kit = new Kit(0, () => .64);
  architecture1.find(s => s.roofs[0] === 128).build(kit);
  const mesh = new Mesh(kit.geometry());
  const floor = x => new Raycaster(new Vector3(x, 3, 15.4), new Vector3(0, -1, 0)).intersectObject(mesh)[0].point.y;
  assert.ok(Math.abs(floor(32.82) - floor(37.17)) < .04);
});

test("the presbytery windows on Saint-Joseph begin above the sloping sidewalk", () => {
  const kit = new Kit(0, (_, z) => z * .08);
  architecture1.find(s => s.roofs[0] === 103).build(kit);
  const outside = new Raycaster(new Vector3(19.96, 4.22, 34), new Vector3(0, 0, -1));
  const [hit] = outside.intersectObject(new Mesh(kit.geometry()));
  assert.ok(hit && hit.point.z < 31.05 && hit.point.z > 30.81, String(hit?.point.z));
});
