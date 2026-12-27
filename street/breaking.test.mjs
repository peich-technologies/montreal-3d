import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as T from "three";
registerHooks({
  resolve: (name, context, next) => next(name.startsWith(".") && !/\.\w+$/.test(name) ? name + ".ts" : name, context),
});
const { breaker, opened, standing } = await import("./app/villeray/driving/breaking.ts");
const { rubble } = await import("./app/villeray/driving/rubble.ts");
const { Solids } = await import("./app/villeray/solids.ts");
const { body } = await import("./app/villeray/driving/car.ts");

const dice = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const material = new T.MeshLambertMaterial({ vertexColors: true });
const part = (x, w, h = 1.2) => {
  const shape = new T.BoxGeometry(w, h, 0.05).translate(x, h / 2, 0).toNonIndexed();
  shape.setAttribute("color", new T.BufferAttribute(new Float32Array(shape.attributes.position.count * 3).fill(0.5), 3));
  return { material, shape };
};
const fence = (shown) => ({
  a: [0, 0],
  b: [12, 0],
  stuff: "wire",
  bay: 3,
  parts: (from, to) => [part((from + to) / 2, to - from)],
  show: (on) => shown.push(on),
});
const by = Object.assign(body(4.5, -2, -Math.PI / 2, 2.3, 0.9), { vz: 12 });
const drawn = (heap) => {
  const { position } = heap.geometry.attributes,
    all = [];
  for (let i = 0; i < position.count; i++) if (position.getY(i)) all.push([position.getX(i), position.getY(i), position.getZ(i)]);
  return all;
};

test("holes join and leave what stands between them", () => {
  assert.deepEqual(opened([[3, 6]], 6, 9), [[3, 9]]);
  assert.deepEqual(standing([[3, 6]], 12), [
    { from: 0, to: 3, torn: [false, true] },
    { from: 6, to: 12, torn: [true, false] },
  ]);
  assert.deepEqual(standing([[0, 12]], 12), []);
});
test("a torn panel flies off, its neighbours lean away and the far bay stands", () => {
  const heap = rubble(true, () => 0, dice(5)),
    shown = [];
  const { tear, mend } = breaker(heap, dice(9)),
    it = fence(shown);
  tear(it, { from: [3, 0], to: [6, 0], at: [4.5, 0], hard: 12, by });
  assert.deepEqual(shown, [false]);
  assert.equal(heap.moving(), 3);
  let rested = 0;
  for (let i = 0; i < 60 * 12 && heap.moving(); i++) rested += heap.advance(1 / 60) ?? 0;
  assert.equal(rested, 3);
  assert.equal(heap.advance(1 / 60), undefined);
  const points = drawn(heap.children[0]);
  // The bay beyond the neighbour stands upright as it was.
  assert.ok(points.filter(([x]) => x > 8.9).every(([, , z]) => Math.abs(z) < 0.03));
  // The torn end of the neighbour leans the way the car went, and not under the ground.
  const torn = points.filter(([x, , z]) => x > 5.9 && x < 6.1 && z < 2);
  assert.ok(Math.max(...torn.map((p) => p[2])) > 0.4, "it leans");
  assert.ok(Math.min(...points.map((p) => p[1])) > -0.1);
  // The panel itself is away from the gap.
  assert.ok(points.some(([, , z]) => z > 4));
  tear(it, { from: [6, 0], to: [9, 0], at: [7.5, 0], hard: 12, by });
  assert.deepEqual(shown, [false], "it is taken out of the picture once");
  mend();
  assert.deepEqual(shown, [false, true]);
  assert.equal(drawn(heap.children[0]).length, 0);
  assert.equal(heap.children[0].visible, false);
});
test("a full heap gives up what came first", () => {
  const heap = rubble(true, () => 0, dice(5));
  const one = { by, hard: 9 };
  for (let i = 0; i < 400; i++) heap.fling(part(i % 7, 1), 0, one);
  assert.ok(heap.moving() <= 40);
  while (heap.moving()) heap.advance(1 / 30);
  assert.ok(drawn(heap.children[0]).length <= 9000);
});

test("what flies keeps the colours it had, also those kept as bytes", () => {
  const heap = rubble(true, () => 0, dice(5)),
    shape = new T.BoxGeometry().toNonIndexed(),
    many = shape.attributes.position.count;
  shape.setAttribute("color", new T.BufferAttribute(new Uint8Array(many * 3).fill(51), 3, true));
  heap.put({ material: new T.MeshLambertMaterial({ vertexColors: true }), shape });
  const { color } = heap.children[0].geometry.attributes;
  assert.ok(Math.abs(color.getX(0) - 0.2) < 1e-6, String(color.getX(0)));
});

test("a rail with a single post under one end comes to lie on the ground, whatever way it is thrown", () => {
  for (let seed = 1; seed < 40; seed++) {
    const heap = rubble(true, () => 0, dice(seed * 97)),
      s = new Solids();
    s.box([0, 1.1, 0], [2, 0.05, 0.05], "#888888");
    s.box([0.97, 0.55, 0], [0.05, 1.1, 0.05], "#888888");
    const heading = seed * 0.7,
      shape = s.geometry().rotateY(heading);
    heap.fling({ material: new T.MeshLambertMaterial(), shape }, heading, { by, hard: 4 + (seed % 12) });
    for (let i = 0; i < 60 * 12 && heap.moving(); i++) heap.advance(1 / 60);
    assert.equal(heap.moving(), 0);
    const heights = drawn(heap.children[0]).map((p) => p[1]);
    assert.ok(Math.min(...heights) < 0.08, `${seed} floats at ${Math.min(...heights)}`);
    assert.ok(Math.max(...heights) < 0.45, `${seed} stands ${Math.max(...heights)} high`);
  }
});

test("something tall falls over its foot, what is only dented leans further with each hit", () => {
  const heap = rubble(true, () => 0, dice(5)),
    { topple, mend } = breaker(heap, dice(9)),
    shown = [],
    moves = [];
  const lamp = {
    key: "lamp",
    foot: [0, 0, 0],
    tall: 9,
    parts: () => [part(0, 0.2, 9)],
    show: (on) => shown.push(on),
    moved: (fall) => moves.push(fall?.angle),
  };
  const hit = { from: [0, 0], to: [0, 0], at: [0, 0], hard: 8, by };
  const rest = () => {
    while (heap.moving()) heap.advance(1 / 60);
  };
  topple(lamp, { ...hit, dented: true });
  rest();
  const once = moves.at(-1);
  assert.ok(once > 0.05 && once < 0.4);
  topple(lamp, { ...hit, dented: true });
  rest();
  assert.ok(moves.at(-1) > once);
  assert.deepEqual(shown, [false]);
  topple(lamp, hit);
  rest();
  const points = drawn(heap.children[0]);
  assert.ok(Math.max(...points.map((p) => p[1])) < 0.6, "it lies");
  assert.ok(Math.max(...points.map((p) => p[2])) > 8, "ahead of the car");
  mend();
  assert.deepEqual(shown, [false, true]);
  assert.equal(moves.at(-1), undefined);
});

test("an area that goes takes along what broke there and what only it is drawn with", async () => {
  const { wreckage } = await import("./app/villeray/driving/wreckage.ts");
  const wreck = wreckage(true, () => 0, { shower() {} });
  const [own, both] = [new T.MeshLambertMaterial(), new T.MeshLambertMaterial()];
  const heaps = () => wreck.children[0].children;
  wreck.expect([own, both].map((material) => ({ ...part(0, 1), material })));
  assert.deepEqual(heaps().map(({ geometry }) => geometry.attributes.position.count), [1, 1], "nothing broke, so there is no room for it yet");
  const shown = [];
  const thing = (material) => ({ key: material, heading: 0, parts: () => [{ ...part(0, 1), material }], show: (on) => shown.push([material, on]) });
  const hit = { frail: { stuff: "picket" }, from: [0, 0], to: [0, 0], at: [0, 0], hard: 8, by };
  wreck.breaker("here").fell(thing(both), hit);
  wreck.breaker("there").fell(thing(own), hit);
  shown.length = 0;
  wreck.leave("there", new Set([both]));
  assert.deepEqual(heaps().map(({ material }) => material), [both]);
  assert.ok(drawn(heaps()[0]).length, "what broke here still lies there");
  wreck.mend();
  assert.deepEqual(shown, [[both, true]]);
});
