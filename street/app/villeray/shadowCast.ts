import * as T from "three";
import { facing } from "./depths.ts";
import { standsIn } from "./discard.ts";
import type { Showing } from "./pieces.ts";

// What a frame spends on a map that is drawn in parts: each drawing counts as one, and so do this
// many triangles.
const spend = 44,
  bulk = 45_000;
type Lift = { normalBias: number; bias: number };
type Job = {
  which: number;
  sun: T.DirectionalLight;
  lift: Lift;
  /** What is still to be drawn, once the first part begins. */
  parts?: T.Mesh[][];
  done: number;
};

/**
 * What casts a shadow in a world and lies in the light's view, in parts that take about as long.
 * Cars come last and together: they change places among their meshes from one frame to the next.
 */
export function castParts(world: T.Object3D, seen: (mesh: T.Mesh) => boolean, layers: T.Layers) {
  const parts: T.Mesh[][] = [],
    cars: T.Mesh[] = [];
  let spent = Infinity;
  const look = (o: T.Object3D) => {
    if (o instanceof T.Mesh) {
      // Those that show nothing to the eye may still stand in the light.
      if (!o.visible && !(o as Partial<Showing>).shows) return;
      if (o.castShadow && o.layers.test(layers) && (!o.frustumCulled || seen(o))) {
        if (o.name.startsWith("cars ")) cars.push(o);
        else add(o);
      }
    } else if (!o.visible) return;
    for (const child of o.children) look(child);
  };
  const add = (o: T.Mesh) => {
        const { index, attributes, drawRange } = o.geometry as T.BufferGeometry;
        const corners = Math.min(index?.count ?? attributes.position?.count ?? 0, drawRange.count);
        const cost = 1 + (corners / 3) * (o instanceof T.InstancedMesh ? o.count : 1) / bulk;
        if (spent + cost > spend) {
          parts.push([]);
          spent = 0;
        }
        parts.at(-1)!.push(o);
        spent += cost;
  };
  look(world);
  if (cars.length) parts.push(cars);
  return parts;
}

/**
 * The sheets that shadows are drawn on. A map is drawn on a spare one, a part in each frame, and
 * takes the place of the old one when it is whole.
 */
export function shadowSheets(size: number, down = false) {
  // The chip wants a colour for every sheet. Nobody reads it, so they all share one.
  let colour: T.Texture | undefined, spare: T.WebGLRenderTarget | undefined, job: Job | undefined;
  /** The smallest kind that serves: 16 bits of depth part heights a centimetre apart near the viewer. */
  function sheet() {
    const depthTexture = new T.DepthTexture(size, size, T.UnsignedShortType);
    depthTexture.compareFunction = down ? T.GreaterEqualCompare : T.LessEqualCompare;
    depthTexture.minFilter = depthTexture.magFilter = T.LinearFilter;
    const made = new T.WebGLRenderTarget(size, size, {
      format: T.RedFormat,
      generateMipmaps: false,
      depthTexture,
    });
    if (colour) made.texture = colour;
    else colour = made.texture;
    return made;
  }
  const caster = new T.DirectionalLight();
  caster.shadow.mapSize.set(size, size);
  caster.shadow.autoUpdate = false;
  facing(caster.shadow.camera, down);
  const part = new T.Group(),
    frustum = new T.Frustum(),
    matrix = new T.Matrix4();
  type Cast = T.WebGLRenderer["shadowMap"]["render"];
  return {
    sheet,
    get busy() {
      return Boolean(job);
    },
    /** Begins a map for a sun where it stands now. Until it is whole, the old one is shown. */
    begin(which: number, sun: T.DirectionalLight, lift: Lift) {
      sun.shadow.needsUpdate = false;
      job = { which, sun, lift, done: 0 };
      caster.position.copy(sun.position);
      caster.target.position.copy(sun.target.position);
      caster.updateMatrixWorld();
      caster.target.updateMatrixWorld();
      const { shadow } = caster;
      shadow.camera.copy(sun.shadow.camera);
      shadow.camera.userData = { ...sun.shadow.camera.userData };
      shadow.camera.updateProjectionMatrix();
    },
    /** Gives up what was begun, and says which map that was. */
    drop() {
      const which = job?.which ?? -1;
      job = undefined;
      return which;
    },
    /** Draws what was asked for in place of three.js, which `cast` stands for. */
    cast(render: T.WebGLRenderer, cast: Cast, suns: T.Light[], world: T.Object3D, camera: T.Camera) {
      if (!render.shadowMap.needsUpdate) return;
      if (!job) {
        cast.call(render.shadowMap, suns, world as T.Scene, camera);
        // Made while a stop goes unnoticed anyway.
        if (!spare) render.initRenderTarget((spare = sheet()));
        return;
      }
      const { shadow } = caster;
      shadow.map = spare ??= sheet();
      if (!job.parts) {
        shadow.updateMatrices(caster);
        frustum.setFromProjectionMatrix(
          matrix.multiplyMatrices(shadow.camera.projectionMatrix, shadow.camera.matrixWorldInverse),
          T.WebGLCoordinateSystem,
          down,
        );
        job.parts = castParts(world, (mesh) => frustum.intersectsObject(mesh), camera.layers);
        if (!job.parts.length) job.parts.push([]);
      }
      const now = job.parts[job.done].filter((mesh) => standsIn(world, mesh)),
        unseen = now.filter((mesh) => !mesh.visible),
        clear = render.clear;
      for (const mesh of unseen) mesh.visible = true;
      part.children = now.map((mesh) => leaf(mesh));
      if (job.done) render.clear = () => {};
      shadow.needsUpdate = true;
      cast.call(render.shadowMap, [caster], part as unknown as T.Scene, camera);
      render.clear = clear;
      for (const mesh of unseen) mesh.visible = false;
      part.children = [];
      if (++job.done < job.parts.length) return;
      const { sun, lift } = job;
      [sun.shadow.map, spare] = [spare, sun.shadow.map as T.WebGLRenderTarget];
      sun.shadow.matrix.copy(shadow.matrix);
      Object.assign(sun.shadow, lift);
      job = undefined;
    },
  };
}
/** three.js draws the children of a mesh along with it, which here have their own turn. */
const leaf = (mesh: T.Mesh): T.Object3D =>
  mesh.children.length ? (Object.create(mesh, { children: { value: [] } }) as T.Mesh) : mesh;
