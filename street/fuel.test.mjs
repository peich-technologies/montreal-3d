import { files, pilot } from "./here.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { body } from "./app/villeray/driving/car.ts";
import { obstacles } from "./app/villeray/driving/obstacles.ts";
import { covers } from "./app/villeray/driving/town.ts";
import { inside } from "./app/villeray/geo.ts";
import {
  carsAtPumps,
  clearRoofParts,
  clearStations,
  columnsOf,
  fuelSolids,
  fuelStations,
  halfIsland,
  headingOf,
  lightsOf,
  onEntrance,
  onForecourt,
  placeAt,
  standsAsStation,
  thingsOf,
} from "./app/villeray/fuelPlan.ts";
import { brands, cutOut, fromAfar, priced, station } from "./app/villeray/fuelShapes.ts";
import { atOnce } from "./app/villeray/chores.ts";
import { shopPlaces } from "./app/villeray/shops.ts";
import { settle } from "./app/villeray/town.ts";

const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`${name}.bin`, files))));
const plan = read("district/district");
const at = (address) => fuelStations.find((s) => s.address === address);
const middle = (ring) => [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);

test("the stations of the pilot stand where the province lists them", { skip: !pilot }, () => {
  for (const address of ["7700 Papineau", "7205 Saint-Laurent", "1055 rue Jarry est", "790 boul. Crémazie est", "8067 boul. Saint-Laurent", "180 boul. Crémazie ouest"])
    assert.ok(at(address), address);
  // The register no longer lists the one at 535 rue Jarry Ouest.
  assert.ok(!fuelStations.some((s) => Math.hypot(s.x + 1095, s.z - 1445) < 40));
});

test("everything that stands on a forecourt keeps its distance", () => {
  for (const s of fuelStations) {
    const things = thingsOf(s);
    assert.equal(things.filter((t) => t.kind === "pump").length, s.islands.length, s.address);
    for (const t of things) {
      assert.ok(!inside([t.x, t.z], [s.shop]), `${s.address} ${t.kind}`);
      if (t.kind === "pump") assert.ok(inside([t.x, t.z], [s.canopy]), s.address);
      for (const o of things)
        if (o !== t) assert.ok(Math.hypot(o.x - t.x, o.z - t.z) > 0.55, `${s.address} ${t.kind} ${o.kind}`);
    }
    const columns = columnsOf(s);
    assert.ok(columns.length >= 2, s.address);
    for (const [x, z] of columns) {
      assert.ok(inside([x, z], [s.canopy]), `${s.address} column`);
      for (const t of things) assert.ok(Math.hypot(t.x - x, t.z - z) > 0.55, `${s.address} ${t.kind} column`);
    }
  }
});

test("nothing stands in an entrance", () => {
  for (const s of fuelStations)
    for (const [x, z, heading, wide] of s.mouths)
      for (const t of thingsOf(s)) {
        const [u, v] = [t.x - x, t.z - z];
        const ahead = u * Math.cos(heading) - v * Math.sin(heading),
          aside = u * Math.sin(heading) + v * Math.cos(heading);
        assert.ok(Math.abs(ahead) > 1.5 || Math.abs(aside) > wide / 2 - 0.4, `${s.address} ${t.kind}`);
      }
});

test("a car drives past the pumps under the canopy, and stops at one it meets", () => {
  const solid = obstacles();
  const { posts, walls } = fuelSolids(() => undefined);
  for (const p of posts) solid.post(p);
  for (const w of walls) solid.wall(w);
  for (const s of fuelStations.filter((s) => s.islands.length < 6))
    for (const [n, island] of s.islands.entries()) {
      const pump = thingsOf(s).filter((t) => t.kind === "pump")[n];
      assert.ok(solid.house([pump.x - 0.01, pump.z], [pump.x + 0.01, pump.z]) >= 0);
      const lanes = [-2.05, 2.05].map((v) => placeAt(island, 0, v)).filter(([x, z]) => !walls.some(([a, b, c, d]) => {
        const long = Math.hypot(c - a, d - b) || 1,
          t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / long ** 2));
        return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 1;
      }));
      assert.ok(lanes.length > 0, s.address);
      for (const [x, z] of lanes)
        for (const [u, v, r] of posts) assert.ok(Math.hypot(u - x, v - z) > r + 0.95, `${s.address} ${n}`);
    }
});

test("cars wait at some pumps, beside the island and not in the shop", () => {
  const cars = carsAtPumps();
  const sides = fuelStations.reduce((n, s) => n + s.islands.length * 2, 0);
  // Each side of an island has its own chance, so few islands may stray farther from it. Four areas all stay within 2.5 deviations nineteen times in twenty.
  const stray = 2.5 * Math.sqrt(sides * 0.24);
  assert.ok(Math.abs(cars.length - sides * 0.4) < stray, `${cars.length} of ${sides}`);
  for (const [x, z] of cars) {
    assert.ok(onForecourt(x, z, 1));
    assert.ok(!fuelStations.some((s) => inside([x, z], [s.shop])));
  }
  assert.deepEqual(cars, carsAtPumps());
});

test("the canopy of the survey is no longer a house, and its neighbours stay", () => {
  const stores = read("district/shops"),
    data = structuredClone(plan);
  const kept = clearStations(data, stores);
  const ids = new Set(data.buildings.map((b) => b.id));
  for (const { rings, id } of fuelStations.flatMap((s) => s.roofs)) assert.equal(ids.has(id), rings.length > 0);
  const cut = new Set(fuelStations.flatMap((s) => s.roofs.map((r) => r.id)));
  for (const b of data.buildings) {
    if (cut.has(b.id)) assert.equal(b.front.length, b.rings.flat().length);
    for (const s of fuelStations) assert.ok(!inside(middle(s.canopy), b.rings), s.address);
    if (cut.has(b.id)) assert.ok(b.faces.length > 0, String(b.id));
  }
  const lost = plan.buildings.length - data.buildings.length;
  assert.ok(lost >= (pilot ? 5 : 0) && lost < 20, String(lost));
  assert.ok(!pilot || kept.some((s) => s.name === "Chocolat chocolat Inc"));
  assert.ok(!kept.some((s) => s.name === "Petro-Canada" && s.address.startsWith("7700")));
  shopPlaces(kept, data.buildings);
});

test("the map with its stations settles, and a car has asphalt under it at every pump", () => {
  const { data } = settle(structuredClone(plan), read("district/shops"));
  const road = covers(data.road);
  for (const s of fuelStations) for (const [x, z] of s.islands) assert.ok(road(x, z), s.address);
});

const far = fuelStations.find((s) => !plan.boundary.some((ring) => inside([s.x, s.z], [ring])));
test("a plain block beyond the map makes room for a station, and a mall that holds its shop stays", { skip: !far }, () => {
  assert.ok(standsAsStation(far.canopy));
  assert.ok(standsAsStation(far.shop));
  const [x, z] = far.shop[0];
  assert.ok(!standsAsStation([[x - 60, z - 60], [x + 60, z - 60], [x + 60, z + 60], [x - 60, z + 60]]));
  assert.ok(!standsAsStation([[0, 0], [10, 0], [10, 10], [0, 10]]));
});

test("a canopy throws light to both sides of every island", () => {
  for (const s of fuelStations) assert.ok(lightsOf(s).length >= 2 * s.islands.length);
  assert.ok(halfIsland > 1.5);
});

test("a station is drawn once in pieces that a car can take away, within a few hundred kilobytes", () => {
  let most = 0;
  for (const s of fuelStations) {
    const { shape, pieces, level } = atOnce(station(s, (x, z) => 40 + x * 0.004 - z * 0.006, true));
    const { position, normal, uv } = shape.attributes,
      { index } = shape;
    const bytes = [index, ...Object.values(shape.attributes)].reduce((n, a) => n + a.array.byteLength, 0);
    most = Math.max(most, bytes);
    assert.ok(Math.max(...index.array) < position.count);
    assert.ok(position.array.every(Number.isFinite) && uv.array.every(Number.isFinite), s.address);
    assert.ok(normal.normalized);
    assert.equal(pieces.size, thingsOf(s).length);
    for (const [thing, piece] of pieces) {
      const part = cutOut(shape, piece, index.array, { x: s.x, y: level, z: s.z });
      part.computeBoundingSphere();
      const { center, radius } = part.boundingSphere;
      assert.ok(Math.hypot(center.x - thing.x, center.z - thing.z) < 0.6, `${s.address} ${thing.kind}`);
      assert.ok(radius < 4, thing.kind);
    }
  }
  assert.ok(most < 500_000, `${most} bytes`);
  console.log(most);
});

test("the roofs of a station seen from afar face the sky, and every corner knows its direction", () => {
  const { index, attributes: { position, normal } } = fromAfar(fuelStations, () => 40).shape;
  let level = 0;
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => index.getX(i + k));
    const [a, b, c] = corners.map((k) => [position.getX(k), position.getY(k), position.getZ(k)]);
    // The graphics chip paints a whole triangle black when one of its corners has no direction.
    for (const k of corners) assert.ok(Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k)) > 0.9, `corner ${k}`);
    if (Math.abs(a[1] - b[1]) + Math.abs(a[1] - c[1]) > 1e-4 || a[1] < 41) continue;
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    // The undersides of signs and columns are small. Roofs are all that is larger.
    if (Math.abs(up) < 4) continue;
    level++;
    assert.ok(up > 0, "faces up");
    for (const k of corners) assert.ok(normal.getY(k) > 0.9, "takes light and snow from above");
  }
  assert.ok(level > 2 * fuelStations.length, String(level));
});

const square = fuelStations.find((s) => s.canopy.length === 4 && s.islands.length > 1);
test("a station whose pumps found no room is drawn along its canopy", { skip: !square }, () => {
  const from = square;
  const bare = { ...structuredClone(from), islands: [] };
  const turned = Math.abs(Math.cos(headingOf(bare) - from.islands[0][2]));
  assert.ok(turned > 0.98 || turned < 0.2, `${turned}`);
  assert.equal(headingOf(from), from.islands[0][2]);
  const { shape } = atOnce(station(bare, () => 40, true));
  assert.ok(shape.attributes.position.array.every(Number.isFinite));
});

test("prices are written in the way of Québec", () => {
  assert.equal(priced(154.9), "154,9");
  for (const s of fuelStations) assert.ok(brands.includes(s.brand), s.brand);
});

test("no drawing of a neighbour brings the canopy back as a part of its roof", { skip: !pilot }, () => {
  const drawings = read("district/facades").filter((d) => d.remaining);
  const over = () => fuelStations.filter((s) => drawings.some((d) => d.remaining.some((rings) => inside(middle(s.canopy), rings))));
  assert.ok(over().length > 0);
  const parts = drawings.reduce((n, d) => n + d.remaining.length, 0);
  clearRoofParts(drawings);
  assert.equal(over().length, 0);
  const left = drawings.reduce((n, d) => n + d.remaining.length, 0);
  assert.ok(left < parts && left > parts - 4);
  for (const d of drawings) if (d.levels) assert.equal(d.levels.length, d.remaining.length);
});

const large = fuelStations.find((s) => s.islands.length > 1);
test("a fast car knocks a pump down, a slow one does not, and a column stands", { skip: !large }, () => {
  const s = large;
  const meet = ([x, z], heading, pace) => {
    const solid = obstacles(),
      heard = [];
    for (const p of fuelSolids((_, thing) => () => heard.push(thing)).posts) solid.post(p);
    const car = { ...body(x - Math.cos(heading) * 4, z + Math.sin(heading) * 4, heading, 2.2, 0.9, 1.4, 1.5), vx: Math.cos(heading) * pace, vz: -Math.sin(heading) * pace };
    for (let i = 0; i < 240; i++) {
      car.x += car.vx / 120;
      car.z += car.vz / 120;
      solid.meet(car);
    }
    return { car, broken: solid.broken() };
  };
  const pump = thingsOf(s).find((t) => t.kind === "pump"),
    aside = pump.heading + Math.PI / 2;
  assert.equal(meet([pump.x, pump.z], aside, 15).broken[0]?.frail.stuff, "pump");
  assert.equal(meet([pump.x, pump.z], aside, 2).broken.length, 0);
  const { car, broken } = meet(columnsOf(s)[0], aside, 15);
  assert.equal(broken.filter(({ frail }) => !["bin", "bollard", "pump"].includes(frail.stuff)).length, 0);
  assert.ok(Math.hypot(car.x - columnsOf(s)[0][0], car.z - columnsOf(s)[0][1]) > 1);
});

test("ploughs leave the entrances open", () => {
  for (const { x: sx, z: sz, mouths, canopy } of fuelStations) {
    assert.ok(!onEntrance(sx + 85, sz + 85) || mouths.length > 3);
    for (const [x, z, heading, , over] of mouths) assert.ok(onEntrance(x + Math.cos(heading) * (over + 1), z - Math.sin(heading) * (over + 1)));
    assert.ok(!onEntrance(...middle(canopy)));
  }
});
