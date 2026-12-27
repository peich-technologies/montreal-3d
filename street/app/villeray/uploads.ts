import * as T from "three";
import { standsIn } from "./discard.ts";

const known = new WeakSet<T.BufferGeometry>();
const kept = new WeakSet<object>();
const least = 16384;

type Held = T.BufferAttribute | T.InterleavedBufferAttribute;
const listOf = (held: Held) => (held instanceof T.InterleavedBufferAttribute ? held.data : held);
// How many shapes use a list of numbers. three takes all lists of a shape that is given back off the
// graphics chip, also those that another shape is drawn with, and the page may have no copy left.
const users = new WeakMap<object, number>();
const count = (held: Held | null | undefined, more: 1 | -1) => {
  if (held) users.set(listOf(held), (users.get(listOf(held)) ?? 0) + more);
};
const { setAttribute, deleteAttribute, setIndex, dispose } = T.BufferGeometry.prototype;
Object.assign(T.BufferGeometry.prototype, {
  setAttribute(this: T.BufferGeometry, name: string, held: Held) {
    count(held, 1);
    count(this.attributes[name], -1);
    return setAttribute.call(this, name, held);
  },
  deleteAttribute(this: T.BufferGeometry, name: string) {
    count(this.attributes[name], -1);
    return deleteAttribute.call(this, name);
  },
  setIndex(this: T.BufferGeometry, index: T.BufferAttribute | number[] | null) {
    const before = this.index;
    setIndex.call(this, index);
    count(this.index, 1);
    count(before, -1);
    return this;
  },
  dispose(this: T.BufferGeometry) {
    const shared = (held: Held) => !listOf(held).array && users.get(listOf(held))! > 1;
    for (const [name, held] of Object.entries(this.attributes)) if (shared(held)) this.deleteAttribute(name);
    if (this.index && shared(this.index)) this.setIndex(null);
    dispose.call(this);
    for (const held of [this.index, ...Object.values(this.attributes)]) if (held) uploaded.delete(listOf(held));
  },
});

// Those the graphics chip holds already, and in which version. three tells every attribute of its upload.
const uploaded = new WeakMap<object, number>();
for (const kind of [T.BufferAttribute, T.InterleavedBuffer])
  kind.prototype.onUploadCallback = function () {
    uploaded.set(this, this.version);
  };
/** Whether the graphics chip has these numbers already, in the form they had then. */
export const sent = (numbers: object) => uploaded.has(numbers);
function forget(this: { array: unknown; version: number }) {
  uploaded.set(this, this.version);
  this.array = null;
}
/** Lets go of an attribute's numbers once the graphics chip has its own copy, with their last change. */
export function once(attribute: T.BufferAttribute | T.InterleavedBuffer) {
  if (uploaded.get(attribute) === attribute.version) forget.call(attribute);
  else attribute.onUpload(forget as () => void);
}
/** How many bytes of a mesh the graphics chip still has to get. */
export function unsent(mesh: T.Mesh) {
  const { index, attributes } = mesh.geometry;
  // Asking for the array of the places could write it out.
  let bytes = mesh instanceof T.InstancedMesh && !uploaded.has(mesh.instanceMatrix) ? mesh.instanceMatrix.count * 64 : 0;
  // All of a shape goes at once, so its points tell for the rest.
  if (!attributes.position || uploaded.has(listOf(attributes.position))) return bytes;
  for (const list of [index, ...Object.values(attributes).map(listOf)]) if (list && !uploaded.has(list)) bytes += list.array?.byteLength ?? 0;
  return bytes;
}

/** Keeps the numbers of a shape whose attributes outlive the meshes drawn with them. */
export function keepShape(geometry: T.BufferGeometry) {
  for (const a of [geometry.index, ...Object.values(geometry.attributes)])
    if (a) kept.add(a);
  return geometry;
}

type Points = T.BufferAttribute | T.InterleavedBufferAttribute;
/** Every point as numbers side by side, without a copy where they already are. */
function flat(points: Points) {
  if (
    points instanceof T.BufferAttribute &&
    points.itemSize === 3 &&
    points.array instanceof Float32Array
  )
    return points.array;
  const all = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    all[3 * i] = points.getX(i);
    all[3 * i + 1] = points.getY(i);
    all[3 * i + 2] = points.getZ(i);
  }
  return all;
}
// Millions of points pass through these two, so they hold plain numbers alone.
export function boxOf(points: Points) {
  const p = flat(points);
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return new T.Box3(new T.Vector3(x0, y0, z0), new T.Vector3(x1, y1, z1));
}
/** The sphere around the middle of the box that holds every point. */
export function sphereOf(points: Points, box: T.Box3) {
  const p = flat(points),
    center = box.getCenter(new T.Vector3()),
    { x, y, z } = center;
  let far = 0;
  for (let i = 0; i < p.length; i += 3) {
    const a = p[i] - x,
      b = p[i + 1] - y,
      c = p[i + 2] - z,
      d = a * a + b * b + c * c;
    if (d > far) far = d;
  }
  return new T.Sphere(center, Math.sqrt(far));
}

/** The size of points that several shapes may share, and which only the first of them can still read. */
const sizes = new WeakMap<Points, { box: T.Box3; sphere: T.Sphere }>();
/**
 * Shapes that never change need no second copy in memory. Those that do change say so
 * with a dynamic usage. A lost graphics context cannot be filled again after this.
 * The triangles of a `traced` shape stay, for the taps that land on it.
 */
export function lightenShape(geometry: T.BufferGeometry, traced = false) {
  if (known.has(geometry)) return;
  known.add(geometry);
  const { index, attributes } = geometry;
  const { position } = attributes;
  if (!position?.count) return;
  if (position.array) {
    if (!geometry.boundingBox) geometry.boundingBox = boxOf(position);
    if (!geometry.boundingSphere)
      geometry.boundingSphere = sphereOf(position, geometry.boundingBox);
    sizes.set(position, { box: geometry.boundingBox, sphere: geometry.boundingSphere });
  } else {
    const size = sizes.get(position);
    geometry.boundingBox ??= size?.box.clone() ?? null;
    geometry.boundingSphere ??= size?.sphere.clone() ?? null;
  }
  for (const [name, held] of Object.entries({ index, ...attributes })) {
    const a = held instanceof T.InterleavedBufferAttribute ? held.data : held;
    if (
      !(traced && /^(index|position|normal|uv)$/.test(name)) &&
      a &&
      !kept.has(a) &&
      !(a instanceof T.InstancedBufferAttribute || a instanceof T.InstancedInterleavedBuffer) &&
      a.usage === T.StaticDrawUsage &&
      a.array?.byteLength >= least
    )
      once(a);
  }
}

export function lighten(world: T.Object3D) {
  world.traverse((o) => {
    const { geometry, userData } = o as T.Mesh;
    if (geometry)
      lightenShape(geometry, Boolean(userData.poles));
  });
}

/** How many bytes of a shape the page lets go of once the graphics chip has them. */
export function leaving({ index, attributes }: T.BufferGeometry) {
  let bytes = 0;
  for (const list of [index, ...Object.values(attributes).map(listOf)]) if (list?.array && list.onUploadCallback === forget) bytes += list.array.byteLength;
  return bytes;
}

/**
 * Sends shapes that no picture showed yet to the graphics chip. The page keeps no copy of them
 * then, and the picture that first shows them does not wait for them.
 */
export function sender(render: Pick<T.WebGLRenderer, "render" | "getRenderTarget" | "setRenderTarget">) {
  const spot = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }),
    empty = new T.BufferGeometry(),
    stand = new T.Mesh(empty, new T.MeshBasicMaterial()),
    stage = new T.Scene().add(stand),
    eye = new T.PerspectiveCamera();
  stand.frustumCulled = false;
  function send(shape: T.BufferGeometry) {
    const { start, count } = shape.drawRange,
      before = render.getRenderTarget();
    stand.geometry = shape;
    // The chip gets all of the shape and draws none of it.
    shape.setDrawRange(0, 0);
    render.setRenderTarget(spot);
    render.render(stage, eye);
    render.setRenderTarget(before);
    shape.setDrawRange(start, count);
    stand.geometry = empty;
  }
  /** All that is in the `world` now, up to `most` bytes at each step. */
  return function* (world: T.Object3D, most: number): Generator<void, void> {
    const owed = new Map<T.BufferGeometry, T.Object3D>();
    world.traverse((o) => {
      const { geometry } = o as T.Mesh;
      if (o instanceof T.Mesh && !(geometry instanceof T.InstancedBufferGeometry) && leaving(geometry)) owed.set(geometry, o);
    });
    let bytes = 0;
    for (const [shape, mesh] of owed) {
      const more = leaving(shape);
      if (!more || !standsIn(world, mesh)) continue;
      if (bytes && bytes + more > most) {
        yield;
        bytes = 0;
        // It may have been drawn or taken down since.
        if (!leaving(shape) || !standsIn(world, mesh)) continue;
      }
      bytes += more;
      send(shape);
    }
  };
}
