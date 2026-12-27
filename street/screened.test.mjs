import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { fixtures, screenOff } from "./app/villeray/screened.ts";
import { Sight } from "./app/villeray/sight.ts";

/** Houses that hide everything west of a line. */
const skyline = { on: true, hidesBox: (box) => box.max.x < 0 };
const sight = { skyline, reaches: () => true };
const shown = (mesh) => mesh.layers.isEnabled(0);

test("benches that were set out anew are looked for where they stand now", () => {
  const benches = new T.InstancedMesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial(), 4);
  const setOut = (...places) => {
    benches.count = places.length;
    places.forEach((x, i) => benches.setMatrixAt(i, new T.Matrix4().setPosition(x, 0, 0)));
    benches.instanceMatrix.needsUpdate = true;
    benches.computeBoundingSphere();
  };
  setOut(-300, -280);
  const fixed = fixtures([benches]);
  screenOff(fixed, sight);
  assert.ok(!shown(benches));
  setOut(20, 40, 60);
  screenOff(fixed, sight);
  assert.ok(shown(benches));
  setOut(-50);
  screenOff(fixed, sight);
  assert.ok(!shown(benches));
});

test("a mesh that stays is hidden and shown again with the houses", () => {
  const wall = new T.Mesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial());
  wall.geometry.computeBoundingBox();
  wall.position.x = -9;
  wall.updateMatrixWorld();
  screenOff([wall], sight);
  assert.ok(!shown(wall));
  screenOff([wall], { ...sight, skyline: { ...skyline, on: false } });
  assert.ok(shown(wall));
});

test("what lies outside the view and its margin is left to the shadow maps, and is back before it can be seen", () => {
  const camera = new T.PerspectiveCamera(50, 1.6, 0.1, 4000);
  const walls = [];
  for (let x = -300; x <= 300; x += 20)
    for (let z = -300; z <= 300; z += 20) {
      const wall = new T.Mesh(new T.BoxGeometry(6, 9, 6), new T.MeshBasicMaterial());
      wall.geometry.computeBoundingBox();
      wall.position.set(x, 4, z);
      wall.updateMatrixWorld();
      walls.push(wall);
    }
  const view = new Sight(),
    frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    box = new T.Box3();
  let turns = 0,
    fewest = walls.length;
  for (let k = 0; k < 600; k++) {
    // A walk along a bend, with the head turning.
    camera.position.set(Math.sin(k / 90) * 60, 1.7, -k * 0.25 + 70);
    camera.lookAt(camera.position.x + Math.sin(k / 70) * 9, 1.2, camera.position.z - 9);
    camera.updateMatrixWorld();
    // The lists are sorted in the frame after the view has left its margin.
    const late = turns && !view.abrupt;
    if (late) screenOff(walls, view);
    turns = view.update(camera) ? 1 : 0;
    if (turns && view.abrupt) screenOff(walls, view);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const wall of walls) if (frustum.intersectsBox(box.setFromObject(wall))) assert.ok(shown(wall), `picture ${k}`);
    fewest = Math.min(fewest, walls.filter(shown).length);
  }
  assert.ok(fewest < walls.length / 2, `${fewest} of ${walls.length} are looked at`);
});

test("the places of fixed things are worked out once, and of what comes later when it comes", () => {
  const world = new T.Scene(),
    street = new T.Group(),
    house = (x) => {
      const mesh = new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.MeshBasicMaterial());
      mesh.position.x = x;
      return mesh;
    };
  const first = house(5),
    later = house(9);
  street.position.z = 3;
  // Places are passed on from the world down, which stays where it is.
  world.matrixAutoUpdate = false;
  world.add(street.add(first));
  fixtures([street]);
  world.updateMatrixWorld();
  assert.deepEqual(first.getWorldPosition(new T.Vector3()).toArray(), [5, 0, 3]);
  street.add(later);
  world.updateMatrixWorld();
  assert.deepEqual(new T.Vector3().setFromMatrixPosition(later.matrixWorld).toArray(), [9, 0, 3]);
  let worked = 0;
  for (const o of [street, first]) {
    const { updateMatrix } = o;
    o.updateMatrix = () => (worked++, updateMatrix.call(o));
    o.matrixWorld.multiplyMatrices = () => assert.fail("worked out again");
  }
  fixtures([street]);
  world.updateMatrixWorld();
  assert.equal(worked, 0);
});

test("the walls of a part of the city have their places worked out once, not at every walk through the world", () => {
  const world = new T.Scene(),
    quarter = new T.Group(),
    wall = new T.Mesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial());
  world.matrixAutoUpdate = false;
  quarter.add(wall);
  world.add(quarter);
  fixtures([wall]);
  world.updateMatrixWorld();
  let times = 0;
  const worked = wall.matrixWorld.multiplyMatrices;
  wall.matrixWorld.multiplyMatrices = function (...both) {
    times++;
    return worked.apply(this, both);
  };
  world.updateMatrixWorld();
  world.updateMatrixWorld();
  assert.equal(times, 0);
});
