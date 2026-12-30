import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { height, footprint } from "./app/villeray/geo.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { drivenTown, wholeTown } from "./app/villeray/driving/town.ts";
import { stroller } from "./app/villeray/onfoot/stroll.ts";
import { carve, modelsOf, placed } from "./app/villeray/landmarks/index.ts";

const area = "le-plateau-mont-royal-1";
const files = process.env.AREA === area && process.env.FILES || `public/areas/${area}`;
const read = (file) => JSON.parse(gunzipSync(readFileSync(`${files}/district/${file}.bin`)));
const district = existsSync(`${files}/district/parks.bin`) && read("district");

for (const [east, south] of [[0, 0], [1430, -2150]]) {
  test(`the footbridge carries walkers both ways above water at offset ${east},${south}`, async () => {
    const { footbridges } = await import("./app/villeray/onfoot/bridges.ts");
    const { sites } = await modelsOf(area, [east, south]);
    const bridge = sites.find((s) => s.name === "Passerelle de la cascade");
    const at = placed(bridge);
    const heights = district ? district.heights.slice() : Array(513 * 449).fill(0);
    heights.middle = [east, south];
    const crossing = footbridges(sites, heights);
    const ponds = district ? read("parks").outlines.pond.map(footprint) : [];
    const closed = (x, z) => crossing(x, z) !== undefined || ponds.some((lake) => lake(x - east, z - south));
    const roads = wholeTown(obstacles());
    const town = drivenTown({ heights, road: [], walk: [], junction: [] }, () => [], [], undefined, closed);
    const leave = roads.join({ town, heights, closed, crossing });
    const ways = { hold: roads.solid.hold, shut: roads.shut, floor: roads.footLevel, blocked: () => false, cars: () => [] };
    const kit = carve(bridge, 0, heights), mesh = new Mesh(kit.geometry(), new MeshBasicMaterial());
    const base = height(heights, ...bridge.origin);
    for (const u of [-1.45, 0, 1.45]) {
      for (let i = -54; i <= 54; i++) {
        const z = i / 5, point = at(u, z);
        assert.ok(!ways.shut(...point) && roads.closed(...point), `deck at ${u}, ${z}`);
        const top = new Raycaster(new Vector3(u, 6, z), new Vector3(0, -1, 0)).intersectObject(mesh, false)[0];
        assert.ok(top && Math.abs(top.point.y + base - ways.floor(...point)) < 0.07, `floor at ${u}, ${z}`);
      }
    }
    for (const sign of [-1, 1]) {
      const heading = -bridge.degrees * Math.PI / 180 - sign * Math.PI / 2;
      const person = stroller(...at(0, -sign * 12), heading, ways);
      const [x, z] = at(0, 12 * sign);
      for (let i = 0; i < 160 && Math.hypot(person.me.x - x, person.me.z - z) > 0.12; i++) {
        const y = person.me.y;
        person.advance(1/30, {way: heading, push: 1, sprint: true});
        assert.ok(!person.me.airborne && Math.abs(y - person.me.y) < 0.22);
      }
      assert.ok(Math.hypot(person.me.x - x, person.me.z - z) < 0.13);
      assert.ok(roads.shut(...at(sign * 1.95, 6.8)));
      if (district) assert.ok(roads.shut(...at(sign * 3, 0)));
    }
    leave();
    assert.equal(roads.footLevel(...at(0, 0)), 0);
  });
}
