import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { boxOf, keepShape, lighten, lightenShape, once, sent, sphereOf } from "./app/villeray/uploads.ts";

const upload = (g) => {
  for (const a of [g.index, ...Object.values(g.attributes)])
    a?.onUploadCallback();
};
const plate = () => new T.PlaneGeometry(9, 9, 60, 60);

test("a shape leaves memory after its upload but can still be placed", () => {
  const mesh = new T.Mesh(plate());
  lighten(mesh);
  assert.ok(mesh.geometry.attributes.position.array);
  upload(mesh.geometry);
  assert.equal(mesh.geometry.attributes.position.array, null);
  assert.ok(Math.abs(mesh.geometry.boundingSphere.radius - 4.5 * 2 ** 0.5) < 1e-4);
});

test("a street sign can still be tapped", () => {
  const mesh = new T.Mesh(plate(), new T.MeshBasicMaterial());
  mesh.userData.poles = [];
  lighten(mesh);
  upload(mesh.geometry);
  const ray = new T.Raycaster(new T.Vector3(1.03, 1.01, 5), new T.Vector3(0, 0, -1));
  assert.equal(ray.intersectObject(mesh).length, 1);
});

test("shapes that change keep their numbers", () => {
  const mesh = new T.Mesh(plate());
  mesh.geometry.index.usage = T.DynamicDrawUsage;
  lighten(mesh);
  upload(mesh.geometry);
  assert.ok(mesh.geometry.index.array);
});

test("a kept shape can be shared by a later mesh after the first is thrown away", () => {
  const base = keepShape(plate());
  const borrow = () => {
    const g = new T.BufferGeometry().setIndex(base.index);
    g.setAttribute("position", base.attributes.position);
    return new T.Mesh(g);
  };
  const first = borrow();
  lighten(first);
  upload(first.geometry);
  first.geometry.dispose();
  const second = borrow();
  lighten(second);
  second.geometry.computeBoundingSphere();
  assert.ok(second.geometry.boundingSphere.radius > 6);
});

test("bounds are those that three measures itself", () => {
  const shape = new T.TorusKnotGeometry(3, 1).translate(5, -2, 40);
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  const { position } = shape.attributes;
  const box = boxOf(position),
    sphere = sphereOf(position, box);
  assert.ok(box.equals(shape.boundingBox));
  assert.ok(Math.abs(sphere.radius - shape.boundingSphere.radius) < 1e-9);
  const woven = new T.InterleavedBufferAttribute(
    new T.InterleavedBuffer(new Float32Array(position.array), 3),
    3,
    0,
  );
  assert.ok(boxOf(woven).equals(shape.boundingBox));
});

test("a shape that was drawn before anyone looked at it leaves memory too", () => {
  const mesh = new T.Mesh(plate());
  upload(mesh.geometry);
  assert.ok(mesh.geometry.attributes.position.array, "the numbers went before the shape was measured");
  lighten(mesh);
  assert.equal(mesh.geometry.attributes.position.array, null);
  assert.equal(mesh.geometry.index.array, null);
  assert.ok(mesh.geometry.boundingSphere.radius > 6);
});

test("shapes that share their points know their size, whichever of them comes last", () => {
  const points = new T.BufferAttribute(new Float32Array(9000).map((_, i) => i % 7), 3);
  const [first, second] = [new T.BufferGeometry(), new T.BufferGeometry()];
  for (const shape of [first, second]) shape.setAttribute("position", points);
  lightenShape(first);
  points.onUploadCallback();
  assert.equal(points.array, null);
  lightenShape(second);
  assert.deepEqual(second.boundingSphere, first.boundingSphere);
  assert.ok(second.boundingBox.equals(first.boundingBox));
});

test("numbers that changed since their upload stay until the graphics chip has them too", () => {
  const mesh = new T.Mesh(plate());
  const { position } = mesh.geometry.attributes;
  upload(mesh.geometry);
  position.setX(0, 99);
  position.needsUpdate = true;
  lighten(mesh);
  assert.ok(position.array, "the change is still to be sent");
  assert.equal(mesh.geometry.attributes.uv.array, null, "nothing else waits");
  position.onUploadCallback();
  assert.equal(position.array, null);
});

test("what no picture showed yet goes to the chip a little at a time, and leaves the page", async () => {
  const { sender, lighten, leaving } = await import("./app/villeray/uploads.ts");
  const world = new T.Scene(),
    shape = () => new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(new Float32Array(30000), 3)),
    meshes = [shape(), shape(), shape(), shape()].map((g) => new T.Mesh(g));
  world.add(...meshes);
  meshes[2].geometry.setDrawRange(3, 60);
  lighten(world);
  assert.equal(leaving(meshes[0].geometry), 120000);
  const drawn = [];
  const chip = {
    getRenderTarget: () => null,
    setRenderTarget() {},
    render(stage) {
      const { geometry } = stage.children[0];
      drawn.push([meshes.findIndex((m) => m.geometry === geometry), geometry.drawRange.count]);
      geometry.attributes.position.onUploadCallback();
    },
  };
  const work = sender(chip)(world, 250000);
  assert.equal(work.next().done, false);
  assert.deepEqual(drawn, [[0, 0], [1, 0]]);
  // Whatever was taken down meanwhile stays out.
  world.remove(meshes[3]);
  while (!work.next().done);
  assert.deepEqual(drawn, [[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual({ ...meshes[2].geometry.drawRange }, { start: 3, count: 60 });
  assert.equal(meshes[2].geometry.attributes.position.array, null);
  assert.equal(leaving(meshes[2].geometry), 0);
});

test("numbers that shapes share stay on the chip until the last of them is given back, whoever gives one back", () => {
  const held = new Set();
  // As three does: whoever gives a shape back takes all its numbers off the chip.
  const shape = (...lists) => {
    const g = new T.BufferGeometry().setAttribute("position", lists[0]).setIndex(lists[1]);
    g.addEventListener("dispose", () => [g.index, ...Object.values(g.attributes)].forEach((list) => list && held.delete(list)));
    return g;
  };
  const send = (list) => (held.add(list), list.onUploadCallback());
  const [points, order, own] = [new T.BufferAttribute(new Float32Array(9), 3), new T.BufferAttribute(new Uint16Array(3), 1), new T.BufferAttribute(new Uint16Array(3), 1)];
  const [a, b] = [shape(points, order), shape(points, own)];
  for (const list of [points, order, own]) {
    once(list);
    send(list);
  }
  assert.equal(points.array, null);
  a.dispose();
  assert.deepEqual([...held], [points, own]);
  assert.ok(b.attributes.position && !sent(order), "what nobody else uses has left the chip");
  b.dispose();
  assert.deepEqual([...held], []);
});
test("numbers that the page still has are sent again after their shape was given back", () => {
  const points = new T.BufferAttribute(new Float32Array(9), 3),
    shape = new T.BufferGeometry().setAttribute("position", points);
  points.onUploadCallback();
  shape.dispose();
  once(points);
  assert.ok(points.array, "the chip has no copy, so the page keeps its own until it does");
});
