import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import * as T from "three";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve: (path, context, next) =>
    context.parentURL?.startsWith(root) && /^\.\.?\//.test(path) && !/\.(ts|json)$/.test(path)
      ? next(path + ".ts", context)
      : next(path, context),
});
const { gardens } = await import("./app/villeray/gardens.ts");
const { Sight } = await import("./app/villeray/sight.ts");
const { fallout } = await import("./app/villeray/driving/fallout.ts");
const { lumber, wholeWoods } = await import("./app/villeray/driving/lumber.ts");
const { body } = await import("./app/villeray/driving/car.ts");
hooks.deregister();

const read = (name) => JSON.parse(gunzipSync(readFileSync("public/" + name + ".bin")));
const data = read("district/district"),
  forest = read("greenery/forest");
const garden = gardens(data, forest);
const young = forest.records.findIndex(([, girth, , , tall]) => girth === 5 && tall > 3);
const [x, z] = data.trees[young];
const car = Object.assign(body(x - 2.4, z, 0, 2.3, 0.9), { vx: 12 });
const hit = (more) => ({ index: young, girth: 5, broken: true, hard: 12, by: { ...car }, ...more });
/** The numbers that the nearest version of the tree is drawn with. */
function drawn() {
  const camera = new T.PerspectiveCamera(50, 1.5, 0.5, 900);
  const { y } = garden.plantAt(young);
  camera.position.set(x - 6, y + 2, z);
  camera.lookAt(x + 3, y + 1, z);
  camera.updateMatrixWorld();
  const sight = new Sight();
  sight.update(camera);
  garden.look(sight);
  for (const { name, geometry: g } of garden.getObjectByName("close").children) {
    if (name !== "wood near") continue;
    for (let i = 0; i < g.instanceCount; i++) {
      const { place, lean, build } = g.attributes;
      if (Math.hypot(place.getX(i) - x, place.getZ(i) - z) < 12 && Math.abs(build.getX(i) - garden.plantAt(young).radius) < 1e-4)
        if (lean.getX(i) || lean.getY(i) || Math.hypot(place.getX(i) - x, place.getZ(i) - z) < 0.01)
          return { x: place.getX(i), lean: [lean.getX(i), lean.getY(i)] };
    }
  }
}
/** The plants of the one part that is up, with the air that all parts share. */
const woodsOf = (air) => {
  const parts = [{ slug: undefined, woods: lumber(garden, air, () => 0) }];
  return wholeWoods(() => parts, air);
};
const run = (timber) => {
  let lay = 0,
    more;
  for (let i = 0; i < 1200 && (more = timber.advance(1 / 60)) !== undefined; i++) lay += more;
  return lay;
};

test("a felled tree lies where it fell in what is drawn, and stands again after the game", () => {
  const air = fallout(false),
    timber = woodsOf(air);
  assert.deepEqual(drawn().lean, [0, 0]);
  const felt = timber.hit([hit()], car);
  assert.equal(felt.broke, 5);
  assert.ok(felt.jolt > 1);
  assert.equal(run(timber), 1, "comes to lie once, which renews the shadows once");
  const lying = drawn();
  assert.ok(lying.x > x + 1 && Math.hypot(...lying.lean) > 1.1, JSON.stringify(lying));
  assert.equal(air.getObjectByName("stumps").count, 1);
  garden.setSeason("winter");
  assert.ok(Math.hypot(...drawn().lean) > 1.1, "a change of season leaves it lying");
  assert.ok(timber.stand());
  assert.deepEqual(drawn().lean, [0, 0]);
  assert.equal(air.getObjectByName("stumps").count, 0);
  assert.ok(!timber.stand(), "nothing left to do");
  garden.setSeason("summer");
});
test("an old tree only shakes, and leaves its shadow alone", () => {
  const timber = woodsOf(fallout(false));
  const felt = timber.hit([hit({ girth: 50, broken: false })], car);
  assert.equal(felt.broke, 0);
  assert.ok(felt.rustle > 0.5);
  assert.equal(run(timber), 0);
  assert.deepEqual(drawn().lean, [0, 0]);
  timber.stand();
});
test("shrubs lie flat behind a car", () => {
  const timber = woodsOf(fallout(false));
  const [u, v, , index] = garden.low[0];
  const over = Object.assign(body(u, v, 0, 2.3, 0.9), { vx: 9 });
  const before = over.vx;
  const felt = timber.hit([], over);
  assert.ok(felt.rustle > 0 && over.vx < before && over.vx > before * 0.6);
  assert.ok(run(timber) >= 1);
  assert.ok(index >= data.trees.length);
  timber.stand();
});
