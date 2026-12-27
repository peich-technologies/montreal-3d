import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { shadowSheets } from "./app/villeray/shadowCast.ts";

test("a shadow map that is drawn in parts leaves out what left the world meanwhile", () => {
  const sheets = shadowSheets(16),
    sun = new T.DirectionalLight(),
    world = new T.Scene(),
    camera = new T.PerspectiveCamera();
  sun.shadow.map = sheets.sheet();
  sun.position.set(0, 9, 0);
  sun.updateMatrixWorld();
  // So many triangles that each takes a part of its own.
  const heavy = (name) => {
    const mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
    Object.assign(mesh, { name, castShadow: true, frustumCulled: false });
    mesh.geometry.setIndex(new T.BufferAttribute(new Uint32Array(9e6), 1));
    return mesh;
  };
  const [stays, goes] = ["stays", "goes"].map((area) => new T.Group().add(new T.Group().add(heavy(area))));
  world.add(stays, goes);
  const drawn = [];
  const render = { shadowMap: { needsUpdate: true }, clear() {}, initRenderTarget() {} };
  const cast = (_, part) => drawn.push(...part.children.map(({ name }) => name));
  sheets.begin(0, sun, { bias: 0, normalBias: 0 });
  sheets.cast(render, cast, [sun], world, camera);
  world.remove(goes);
  while (sheets.busy) sheets.cast(render, cast, [sun], world, camera);
  assert.deepEqual(drawn, ["stays"]);
});
