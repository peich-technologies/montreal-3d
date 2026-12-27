import * as T from "three";
import { cutOf } from "./pieces.ts";
import type { Sight } from "./sight.ts";

/** What the camera cannot see moves to this layer, for shadow maps and mirrors to draw. */
export const unseen = 1;

type Cast = T.WebGLRenderer["shadowMap"]["render"];
/** Lets the shadow maps draw what houses hide from the camera, in the way that `by` does it. */
export function castHidden(
  render: T.WebGLRenderer,
  by: (render: T.WebGLRenderer, cast: Cast, ...what: Parameters<Cast>) => void,
) {
  const { shadowMap } = render,
    cast = shadowMap.render;
  shadowMap.render = (lights, scene, camera) => {
    camera.layers.enable(unseen);
    by(render, cast, lights, scene, camera);
    camera.layers.disable(unseen);
  };
}

/** `set` counts how often the places of a repeated shape were written, which moves its box. */
type Known = { shape: T.BufferGeometry; set: number; box: T.Box3 };
const known = new WeakMap<T.Mesh, Known>();
/** The space that a mesh which stays in place takes up. */
function boxOf(mesh: T.Mesh) {
  const had = known.get(mesh),
    set = mesh instanceof T.InstancedMesh ? mesh.instanceMatrix.version : 0;
  if (had?.shape === mesh.geometry && had.set === set) return had.box;
  const own =
    mesh instanceof T.InstancedMesh
      ? (mesh.boundingBox ?? mesh.boundingSphere?.getBoundingBox(new T.Box3()))
      : (cutOf(mesh)?.box ?? mesh.geometry.boundingBox);
  if (!own) return;
  const box = new T.Box3().copy(own).applyMatrix4(mesh.matrixWorld);
  known.set(mesh, { shape: mesh.geometry, set, box });
  return box;
}

/** Has the place of something that stays there worked out at the next walk through the world, and never again. */
function settle(o: T.Object3D) {
  if (!o.matrixAutoUpdate) return;
  o.updateMatrix();
  o.matrixAutoUpdate = false;
}
/** The meshes that stay in place, so that they are looked for only when the view changes. */
export function fixtures(parts: T.Object3D[]) {
  const found: T.Mesh[] = [];
  for (const part of parts) {
    // What it hangs under stays too. If not, every walk would work out all that hangs there again.
    part.traverseAncestors(settle);
    part.traverse((o) => {
      if (!(o instanceof T.Mesh)) settle(o);
      if (o instanceof T.Mesh && o.frustumCulled && !(o.geometry instanceof T.InstancedBufferGeometry)) {
        settle(o);
        found.push(o);
      }
    });
  }
  return found;
}
/** Leaves out what lies outside the view, or behind buildings. */
export function screenOff(meshes: T.Mesh[], sight: Pick<Sight, "reaches"> & { skyline: Pick<Sight["skyline"], "on" | "hidesBox"> }) {
  const { skyline } = sight;
  for (const mesh of meshes) {
    const box = boxOf(mesh);
    mesh.layers.set(box && (!sight.reaches(box) || (skyline.on && skyline.hidesBox(box))) ? unseen : 0);
  }
}
