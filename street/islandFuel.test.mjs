import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { atOnce } from "./app/villeray/chores.ts";
import { carsAtPumps, columnsOf, lightsOf, noteDrawn, openFuel, thingsOf, undrawn } from "./app/villeray/fuelPlan.ts";
import { bandAt, brands, fromAfar, nameAt, station } from "./app/villeray/fuelShapes.ts";
import { inside } from "./app/villeray/geo.ts";
import { corners, paint } from "./app/villeray/island/cover.ts";
import { dressing, standing, stuffs } from "./app/villeray/island/dressing.ts";
import { fuelOf, serve } from "./app/villeray/island/fuelTile.ts";
import { clear, furnish } from "./app/villeray/island/furnish.ts";
import { bodies, plans } from "./app/villeray/island/shapes.ts";
import { tileOf } from "./app/villeray/island/tiles.ts";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const keys = json("app/villeray/island/fuelTiles.json"),
  register = json("../neighbourhood/island/fuelRegister.json");
const { near } = plans;
const island = new URL(`public/island/${json("app/villeray/island/version.json").folder}/near/`, import.meta.url);
const plots = new Map(keys.map((key) => [key, json(`public/fuel/${key}.json`)]));
const all = [...plots.values()].flatMap(({ stations }) => stations);
const tileAt = (key) => {
  const bytes = gunzipSync(readFileSync(new URL(key + ".bin", island)));
  return tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};
const westNorth = (key) => key.split("_").map((v) => v * 512);
const middle = (ring) => [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);
/** The outlines of the buildings of a tile in the metres of the page. */
function outlines(tile, [west, north]) {
  const found = [];
  let ring = 0, at = 0;
  for (const many of tile.rings) for (let r = 0; r < many; r++) {
    const n = tile.corners[ring++];
    if (!r) found.push(Array.from({ length: n }, (_, k) => [west + tile.x[at + k] / 10, north + tile.z[at + k] / 10]));
    at += n;
  }
  return found;
}

test("every open station of the register stands on the map or has a reason", () => {
  const drawn = new Set(all.map((s) => s.brand + s.address));
  for (const { brand, address, missing } of register.stations) assert.ok(missing ? !drawn.has(brand + address) : drawn.has(brand + address), address);
  assert.ok(register.stations.length > 200);
  assert.equal(register.stations.filter((s) => !s.missing).length, all.length);
  assert.ok(register.stations.filter((s) => s.missing).length < 5);
});

test("a station stands until the neighbourhood with the same one has drawn it, and again once that has gone", () => {
  const one = all[0],
    same = { ...one, x: one.x + 4 },
    other = { ...one, address: "elsewhere" };
  const taken = () => false;
  assert.ok(undrawn(one, [other], () => true));
  assert.ok(!undrawn(one, [other], taken), "no neighbourhood has it on its ground");
  assert.ok(undrawn(one, [same], taken), "the neighbourhood is on its way");
  noteDrawn([same], true);
  assert.ok(!undrawn(one, [same], () => true));
  noteDrawn([same], false);
  assert.ok(undrawn(one, [same], taken));
});

test("only near tiles that have a station ask for one", () => {
  assert.equal(fuelOf(`/island/abc/near/${keys[0]}.bin`), `/fuel/${keys[0]}.json`);
  assert.equal(fuelOf(`/island/abc/middle/${keys[0]}.bin`), undefined);
  assert.equal(fuelOf("/island/abc/far.bin"), undefined);
  assert.equal(fuelOf("/island/abc/near/999_999.bin"), undefined);
});

test("a station takes its canopy out of the plain buildings, and its neighbours stay", { skip: !existsSync(island) }, () => {
  for (const [key, plot] of plots) {
    const at = westNorth(key),
      tile = tileAt(key),
      served = serve(tile, plot, ...at);
    for (const name of ["floor", "low", "tall", "rise", "angle", "kind", "wall", "roof", "storeys", "flags", "home", "touch"]) {
      assert.equal(served[name].length, served.rings.length, `${key} ${name}`);
      assert.equal(served[name].constructor, tile[name].constructor);
    }
    const count = (list) => list.reduce((a, b) => a + b, 0);
    assert.equal(count(served.rings), served.corners.length);
    for (const name of ["x", "z", "faces"]) assert.equal(served[name].length, count(served.corners), `${key} ${name}`);
    assert.equal(served.rings.length, tile.rings.length - plot.gone.length + plot.rest.flat().length, key);
    const rings = outlines(served, at);
    for (const s of plot.stations) assert.ok(!rings.some((ring) => inside(middle(s.canopy), [ring])), s.address);
    assert.equal(served.treeX.length, served.treeHome.length);
    for (let k = 0; k < served.treeX.length; k++) {
      const p = [at[0] + served.treeX[k] / 10, at[1] + served.treeZ[k] / 10];
      for (const s of plot.stations) assert.ok(!inside(p, [s.canopy]) && !inside(p, [s.shop]), s.address);
    }
    assert.ok(served.treeX.length <= tile.treeX.length);
    assert.ok(bodies(served, near).index.length > 0 || !served.rings.length);
  }
});

test("neither a parked car, nor a lamp, nor a kerb stands in an entrance or on a lot", { skip: !existsSync(island) }, () => {
  let fewer = 0;
  for (const key of keys.filter((_, k) => k % 12 === 0)) {
    const plot = plots.get(key),
      tile = tileAt(key),
      served = serve(tile, plot, ...westNorth(key));
    const { cars, lamps } = standing(served, near);
    for (const [x, z] of [...cars, ...lamps]) assert.ok(!served.lots.on(x, z) && !served.lots.entrance(x, z), key);
    fewer += standing(tile, near).cars.length - cars.length;
    const { position, look, scale } = dressing(served, near, { cars: false });
    for (let k = 0; k < look.length; k += 4) {
      if (look[k + 3] !== stuffs.kerb) continue;
      for (const s of plot.stations)
        for (const [x, z] of s.mouths) assert.ok(Math.hypot(position[k] * scale[0] + key.split("_")[0] * 512 - x, position[k + 2] * scale[2] + key.split("_")[1] * 512 - z) > 1, s.address);
    }
  }
  assert.ok(fewer > 0);
});

test("the lot is painted as asphalt, under the sidewalk and the street", () => {
  const calls = [];
  const brush = { fillRect() {}, beginPath() {}, moveTo: (...p) => calls.push(p), lineTo() {}, closePath() {}, stroke() {}, fill: () => calls.push(brush.fillStyle) };
  const bytes = gunzipSync(readFileSync(new URL("island-example.bin", import.meta.url)));
  const tile = tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const lots = { rings: [[[10, 20], [30, 20], [30, 40]]], on: () => false, entrance: () => false };
  const walk = { walkRings: Uint16Array.of(3), walkX: Int16Array.of(0, 50, 50), walkZ: Int16Array.of(0, 0, 50) };
  paint(brush, { ...tile, ...walk, lots }, near, 1024, 1024);
  const at = calls.findIndex((c) => Array.isArray(c) && c[0] === 20 && c[1] === 40);
  assert.equal(calls[at + 1], corners.road);
  assert.ok(calls.lastIndexOf(corners.walk) > at);
});

test("every station is drawn whole: its brand has a look, its things keep their distance, its size is that of the others", () => {
  let most = 0;
  for (const s of all) {
    assert.ok(brands.includes(s.brand), s.brand);
    const things = thingsOf(s);
    assert.ok(s.islands.length && columnsOf(s).length >= (s.open ? 1 : 2), s.address);
    for (const t of things) {
      assert.ok(!inside([t.x, t.z], [s.shop]), `${s.address} ${t.kind}`);
      if (t.kind === "pump") assert.ok(inside([t.x, t.z], [s.canopy]), s.address);
      for (const o of things) if (o !== t) assert.ok(Math.hypot(o.x - t.x, o.z - t.z) > 0.55, `${s.address} ${t.kind} ${o.kind}`);
    }
    assert.ok(lightsOf(s).length >= 2 * s.islands.length);
    const { shape } = atOnce(station(s, (x, z) => 40 + x * 0.004 - z * 0.006, false));
    assert.ok(shape.attributes.position.array.every(Number.isFinite), s.address);
    most = Math.max(most, [shape.index, ...Object.values(shape.attributes)].reduce((n, a) => n + a.array.byteLength, 0));
  }
  assert.ok(most < 1_500_000, `${most} bytes`);
});

test("pumps without a canopy have nothing above them but their lamps", () => {
  const bare = all.filter((s) => s.open);
  assert.ok(bare.length);
  for (const s of bare) {
    const roofed = { ...s, open: undefined },
      flat = () => 0;
    const afar = (one) => fromAfar([one], flat).shape.index.count;
    assert.ok(afar(s) < afar(roofed), s.address);
    const { shape } = atOnce(station(s, flat, false));
    const area = (ring) => Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2;
    // The surface that lies flat above a tall van is that of a few lamps.
    const { position } = shape.attributes,
      index = shape.index.array;
    let high = 0;
    for (let i = 0; i < index.length; i += 3) {
      const p = [0, 1, 2].map((k) => [position.getX(index[i + k]) + s.x, position.getZ(index[i + k]) + s.z]),
        y = [0, 1, 2].map((k) => position.getY(index[i + k]));
      if (Math.min(...y) > 3 && inside([(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3], [s.canopy])) high += area(p);
    }
    assert.ok(high > 0.2 && high < 2 * s.islands.length, `${s.address} ${high}`);
    assert.ok(lightsOf(s).length >= 2 * s.islands.length, s.address);
  }
});

test("no name on the sheet lies over another", () => {
  const areas = brands.flatMap((b) => [nameAt(b), bandAt(b)]);
  for (const [x, y, w, h] of areas) assert.ok(x >= 0 && y >= 0 && x + w <= 1024 && y + h <= 1024);
  areas.forEach(([x, y, w, h], i) => areas.forEach(([u, v, a, b], k) => assert.ok(i === k || x + w <= u || u + a <= x || y + h <= v || v + b <= y, `${i} ${k}`)));
});

test("cars wait at the pumps once the page knows the stations, and none in a shop", () => {
  openFuel("island", { stations: all });
  const cars = carsAtPumps(all);
  openFuel("island");
  assert.ok(cars.length > all.length && cars.length < 3 * all.length, String(cars.length));
  for (const [x, z] of cars) assert.ok(!all.some((s) => Math.hypot(s.x - x, s.z - z) < 90 && inside([x, z], [s.shop])));
});

test("the light of a station goes on and out with the station", () => {
  let burning = [];
  const how = { park: () => () => {}, light: (lamps, spills = []) => ((burning = [...lamps, ...spills]), () => (burning = [])) };
  const street = { cars: [], lamps: [[0, 0, 0, 0]], parked: new Set(), leave: [], lit: [] };
  furnish(street, () => true, how);
  assert.equal(burning.length, 1);
  street.spills = lightsOf(all[0]);
  furnish(street, () => true, how);
  assert.equal(burning.length, 1 + street.spills.length);
  street.spills = [];
  furnish(street, () => false, how);
  assert.equal(burning.length, 0);
  clear(street);
});
