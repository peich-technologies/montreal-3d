import * as T from "three";
import { shownOnce } from "./pictures.ts";
import type { Crossing, Crossings } from "./crossings.ts";
import type { Sight } from "./sight.ts";
import { finest } from "./light.ts";
import { fineness, pixelAt } from "./pieces.ts";
import { once } from "./uploads.ts";
import { bends } from "./driving/bends.ts";
import { takeSnow } from "./snowfall.ts";
import { frontShrubs } from "./driving/frontShrubs.ts";
import { frontTrims } from "./driving/frontTrims.ts";
import { yardFences } from "./driving/yardFences.ts";
import type { Breaker } from "./driving/breaking.ts";
import type { Rows, YardKind, YardRun } from "./yardBars.ts";
import { enamel } from "./surfaces.ts";
import type { Face, Roof, Point } from "./geo";
import type { ShopFront } from "./shopFronts";

type XYZ = [number, number, number];
/** Parts of a front that a blow can take. A hand is what one holds along a stair. */
export type Loose = "window" | "door" | "rail" | "post" | "hand";
export type Drive = [x: number, width: number, floor: number, run?: number];
export type Drawing = {
  name: string;
  roof: number;
  a: Point;
  b: Point;
  height: number;
  projection?: XYZ;
  path?: number;
  paths?: number[];
  survey?: [Point, Point];
  // A short stretch of wall that the mapped faces leave out.
  piece?: boolean;
  side?: boolean;
  // Drawn from photos, shop front included.
  read?: boolean;
  hedges?: [number, number, number][];
  rampRails?: [number, number];
  upper?: Point[][];
  remaining?: Point[][][];
  // Height of each remaining part above the ground in the middle of the roof.
  levels?: number[];
  paving?: Point[];
  drive?: Drive;
  /** Driveways below grade, and wells before a basement door, which say how far they run. */
  drives?: Drive[];
  plaque?: [number, number, number, number];
  brick: string;
  iron: string;
  // Left, right, bottom, top, then colour, front and back where a section differs,
  // the turn of a wall that does not face the street squarely, and its surface.
  wall: [
    number,
    number,
    number,
    number,
    string?,
    number?,
    number?,
    number?,
    number?,
  ][];
  // Which tile of `surfaces` covers the walls that do not name their own.
  surface?: number;
  // Flat faces at any angle: roof slopes, bay tops and gables.
  sheets?: [string, XYZ[]][];
  // Kind, left, right, height and colour of what lines the sidewalk.
  yard?: [YardKind, number, number, number, string][];
  // Left, right, bottom, top, distance before the wall, colour and words of each sign.
  signs?: Sign[];
  // The shops at street level.
  fronts?: ShopFront[];
  // Left, right, bottom, top and depth of each recess behind the front wall.
  insets?: [number, number, number, number, number][];
  // Centre, size and colour, then a tilt towards the street, a turn about the vertical
  // the surface of a part built like a wall and a roll in the plane of the wall.
  boxes: [
    number,
    number,
    number,
    number,
    number,
    number,
    string,
    number?,
    number?,
    number?,
    number?,
  ][];
  // Both ends, thickness and colour, then the height of a flat bar.
  rods: [XYZ, XYZ, number, string, number?][];
  // What the boxes and rods stand for: a kind, its first and last box and rod,
  // its place on the front and its look. `craft` draws them in full close by.
  parts?: [string, number, number, number, number, ...(number | string)[]][];
  // Kind, middle, width, height, colour and place of what grows before the front.
  plants?: [string, number, number, number, string, string][];
  // Drawn in full, stairs included.
  full?: boolean;
  /** What a blow can take: a kind, its number, and its first and last box and rod. */
  loose?: [Loose, number, number, number, number, number][];
  flight: [XYZ, XYZ][];
  // The colour of the treads, whether boards close the gaps between them, and the colour of the rails.
  stair?: [string, boolean, string?];
};
// The last colour is that of the board, where the letters have one.
export type Sign = [
  number,
  number,
  number,
  number,
  number,
  string,
  string,
  string?,
  SignLook?,
];
/** The letters of a photographed sign, its small print and the colour of its border. */
export type SignLook = [font: string, small: string, edge: string];
export type Drawings = Map<Face, Drawing>;

/** The steps between the edges of the outside stairs. A second stair starts higher than the first one ended. */
export function strides({ flight }: Pick<Drawing, "flight">) {
  const higher = (i: number) => flight[i][0][1] > flight[i - 1][0][1] + 0.01;
  return flight.slice(1).flatMap((b, k) =>
    higher(k + 1)
      ? []
      : {
          a: flight[k],
          b,
          first: !k || higher(k),
          last: k + 2 === flight.length || higher(k + 2),
        },
  );
}

export const driveSpecs = (d: Drawing) =>
  d.drives ?? (d.drive ? [d.drive] : []);

const near = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;

function addPiece(
  roof: Roof | undefined,
  { name, side }: Drawing,
  a: Point,
  b: Point,
) {
  const home = roof?.faces.find((f) => f.address === name);
  if (home && !roof!.faces.some((f) => near(f.a, a) && near(f.b, b)))
    roof!.faces.push({ ...home, a, b, side });
}

export function bindDrawings(roofs: Roof[], drawings: Drawing[]) {
  const byId = new Map(roofs.map((b) => [b.id, b]));
  const result: Drawings = new Map();
  for (const d of drawings) {
    const [a, b] = d.survey ?? [d.a, d.b];
    if (d.piece) addPiece(byId.get(d.roof), d, a, b);
    const faces =
      byId.get(d.roof)?.faces.filter(
        (f) =>
          // The side street can give a corner wall its own address.
          (f.address === d.name || d.side) &&
          ((d.projection && !f.side) || (near(f.a, a) && near(f.b, b))),
      ) ?? [];
    if (
      faces.length !== (d.projection ? 2 : 1) ||
      !faces.some((f) => near(f.a, a)) ||
      !faces.some((f) => near(f.b, b))
    )
      continue;
    for (const f of faces) result.set(f, d);
  }
  return result;
}

// A mapped balcony cover can protrude beyond both flanking brick walls.
// Leave the returns at the wall, and let the fitted decks occupy the opening.
export function wallRing(b: Roof, drawings: Drawings) {
  const covers = new Set(
    b.faces.map((f) => drawings.get(f)).filter((d) => d?.projection),
  );
  const ring = b.rings[0];
  if (!covers.size) return ring;
  return ring.filter(([x, z]) => {
    for (const d of covers) {
      const [start, end, depth] = d!.projection!;
      const [a, c] = d!.a,
        dx = d!.b[0] - a,
        dz = d!.b[1] - c,
        w = Math.hypot(dx, dz);
      const u = ((x - a) * dx + (z - c) * dz) / w,
        v = ((x - a) * dz - (z - c) * dx) / w;
      if (
        Math.abs(v - depth) < 0.12 &&
        Math.min(Math.abs(u - start), Math.abs(u - end)) < 0.12
      )
        return false;
    }
    return true;
  });
}

export function frontageFrame(d: Drawing, ground: number) {
  const [x, z] = d.a,
    [a, b] = d.b;
  const across = new T.Vector3(x - a, 0, z - b).normalize();
  const front = new T.Vector3(-across.z, 0, across.x);
  // Leave room between the municipal shell and recessed glazing.
  const origin = new T.Vector3(
    (x + a) / 2,
    ground,
    (z + b) / 2,
  ).addScaledVector(front, 0.21);
  return new T.Matrix4()
    .makeBasis(across, new T.Vector3(0, 1, 0), front)
    .setPosition(origin);
}

const thicknesses = new WeakMap<T.Object3D, Float32Array>();
// Shadow maps skip the thinnest. These two hold on to nothing of what made a mesh.
const drawn = new WeakMap<T.Object3D, number>();
const skipFinest: T.Object3D["onBeforeShadow"] = (_, object, __, map) => {
  const mesh = object as T.Object3D as T.InstancedMesh;
  drawn.set(mesh, mesh.count);
  mesh.count = countAbove(thicknesses.get(mesh)!, finest(map));
};
const showAgain: T.Object3D["onAfterShadow"] = (_, object) => {
  (object as T.Object3D as T.InstancedMesh).count = drawn.get(object)!;
};
/** How many of the values, which only go down, are at least `least`. */
export function countAbove(values: ArrayLike<number>, least: number) {
  let from = 0,
    to = values.length;
  while (from < to) {
    const middle = (from + to) >> 1;
    if (values[middle] >= least) from = middle + 1;
    else to = middle;
  }
  return from;
}

/**
 * A path or a driveway through a yard. `u` runs along the front and `v` away from it, both from
 * the origin; the far end is known at its left side, its middle and its right side.
 */
export type Patch = {
  origin: Point;
  u: Point;
  v: Point;
  middle: number;
  /** How far to each side it reaches, and how far its ends are measured. */
  wide: number;
  run: number;
  from: number;
  ends: [left: number, middle: number, right: number];
};
function lies(p: Patch, x: number, z: number) {
  const a = x - p.origin[0],
    b = z - p.origin[1];
  const u = a * p.u[0] + b * p.u[1] - p.middle;
  if (Math.abs(u) > p.wide) return false;
  const v = a * p.v[0] + b * p.v[1];
  const end = T.MathUtils.lerp(
    p.ends[1],
    p.ends[u < 0 ? 0 : 2],
    Math.min(1, Math.abs(u) / p.run),
  );
  return v >= p.from && v <= end;
}
/** Finds the paths and driveways through the yards by the squares they touch. */
export function walkways(patches: Patch[]) {
  const squares = new Map<string, Patch[]>();
  const tile = (v: number) => Math.floor(v / 8);
  for (const p of patches) {
    const long = Math.max(...p.ends) - p.from,
      half = p.from + long / 2;
    const x = p.origin[0] + p.u[0] * p.middle + p.v[0] * half,
      z = p.origin[1] + p.u[1] * p.middle + p.v[1] * half,
      radius = Math.hypot(long / 2, p.wide) + 0.3;
    for (let i = tile(x - radius); i <= tile(x + radius); i++)
      for (let j = tile(z - radius); j <= tile(z + radius); j++) {
        const key = i + "/" + j;
        if (!squares.has(key)) squares.set(key, []);
        squares.get(key)!.push(p);
      }
  }
  return (x: number, z: number) =>
    Boolean(squares.get(tile(x) + "/" + tile(z))?.some((p) => lies(p, x, z)));
}
export type Cut = { axis: T.Vector4; span: T.Vector4 };

// The yard and the underlying terrain both cover a driveway below grade.
// Use its own two sidewalk contacts so the cut stops at an oblique curb.
export function cutDriveways(
  material: T.Material,
  cuts: Cut[],
  enabled: T.IUniform<boolean>,
  middle: Point,
) {
  if (!cuts.length) return;
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const near = cutsNearby(cuts, middle);
  material.addEventListener("dispose", () => near.dispose());
  material.customProgramCacheKey = () => key + "/driveways/" + cuts.length;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.showDrives = enabled;
    shader.uniforms.driveMiddle = { value: new T.Vector2(...middle) };
    shader.uniforms.drivesNear = { value: near };
    shader.uniforms.driveAxis = { value: cuts.map((c) => c.axis) };
    shader.uniforms.driveSpan = { value: cuts.map((c) => c.span) };
    shader.fragmentShader =
      `
      uniform bool showDrives;
      uniform vec2 driveMiddle;
      uniform sampler2D drivesNear;
      uniform vec4 driveAxis[${cuts.length}], driveSpan[${cuts.length}];
    ` +
      shader.fragmentShader.replace(
        "void main() {",
        `void main() {
      if (showDrives) {
        vec4 found=texelFetch(drivesNear,ivec2(clamp((groundPoint-driveMiddle)/${cutCell}.+vec2(${cutsWide / 2}.,${cutsLong / 2}.),vec2(0.),vec2(${cutsWide - 1}.,${cutsLong - 1}.))),0)*255.+.5;
        for (int k=0; k<4 && found[k]>=1.; ++k) {
          vec4 axis=driveAxis[int(found[k])-1], bounds=driveSpan[int(found[k])-1];
          vec2 p=groundPoint-axis.xy;
          float u=dot(p,axis.zw);
          float v=dot(p,vec2(-axis.w,axis.z));
          if (abs(u)<bounds.x && v>bounds.y &&
              v<mix(bounds.z,bounds.w,.5+.5*u/bounds.x)) discard;
        }
      }`,
      );
  };
}

const cutCell = 4,
  cutsWide = 1024,
  cutsLong = 896;
/** For every square of the ground, the numbers of up to four cuts that reach into it. */
export function cutsNearby(cuts: Cut[], middle: Point = [0, 0]) {
  if (cuts.length > 255) throw Error("Too many cuts for one byte each");
  const data = new Uint8Array(cutsWide * cutsLong * 4);
  cuts.forEach(({ axis, span }, n) => {
    const corners = [-span.x, span.x].flatMap((u) =>
      [span.y, Math.max(span.z, span.w)].map((v) => [
        axis.x + u * axis.z - v * axis.w,
        axis.y + u * axis.w + v * axis.z,
      ]),
    );
    const [[i0, i1], [j0, j1]] = [cutsWide, cutsLong].map((count, k) => {
      const at = corners.map((c) => (c[k] - middle[k]) / cutCell + count / 2);
      return [Math.floor(Math.min(...at)), Math.floor(Math.max(...at))].map(
        (i) => T.MathUtils.clamp(i, 0, count - 1),
      );
    });
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const at = (j * cutsWide + i) * 4;
        const free = [0, 1, 2, 3].find((k) => !data[at + k]);
        if (free === undefined)
          throw Error("More than four cuts in one square");
        data[at + free] = n + 1;
      }
  });
  const texture = new T.DataTexture(data, cutsWide, cutsLong);
  texture.needsUpdate = true;
  return shownOnce(texture);
}

// A box lists its front first, then its top and sides, its back and its foot, which never
// shows from afar: the corners of one face, and of all but the foot.
const face = 6,
  aboveFoot = 30;
const hideFoot: T.Object3D["onBeforeRender"] = (_, __, ___, geometry) =>
  geometry.setDrawRange(0, aboveFoot);
const showFoot: T.Object3D["onAfterRender"] = (_, __, ___, geometry) =>
  geometry.setDrawRange(0, Infinity);

/** A front seen from above: the way it faces, and how far along that way it lies. */
export type Plane = [x: number, z: number, at: number];
/** What a mesh of boxes says of itself. */
export type Note = {
  /** The square of an outline. */
  place?: Point;
  /** The thickness of each box, from the thickest down. */
  thick?: Float32Array;
  /** Where the bars of each yard fence lie, and those of what a blow can take off a front. */
  bars?: Rows;
  /** Whether it is drawn without the feet of its boxes. */
  footless?: boolean;
  side?: { planes: Plane[]; crest: number; all: number };
};
/** What lies flat on the fronts of a square. The first `crest` of its boxes reach the roof. */
const fronts = new WeakMap<
  T.Object3D,
  { planes: Plane[]; crest: number; all: number }
>();
const behind = (planes: Plane[], { x, z }: T.Vector3) =>
  planes.every(([u, w, at]) => u * x + w * z < at);
function showsFront(this: T.Object3D, eye: T.Vector3) {
  const { planes, crest } = fronts.get(this)!;
  return crest > 0 || !behind(planes, eye);
}
const eye = new T.Vector3();
const faceEye: T.Object3D["onBeforeRender"] = function (
  this: T.Object3D,
  render,
  _,
  camera,
  geometry,
) {
  const mesh = this as T.InstancedMesh;
  const { planes, crest } = fronts.get(mesh)!;
  eye.setFromMatrixPosition(camera.matrixWorld);
  if (behind(planes, eye)) {
    // From behind, the house hides all but the back of what reaches its roof.
    mesh.count = crest;
    geometry.setDrawRange(face, aboveFoot - face);
    return;
  }
  const { center, radius } = mesh.boundingSphere!;
  const away = center.distanceTo(eye) - radius;
  // The reveals around the windows are gone long before the windows are.
  const flat = 0.3 < 1.4 * fineness.share * away * pixelAt(render, camera);
  geometry.setDrawRange(0, flat ? face : aboveFoot - face);
};
const onlyCrest: T.Object3D["onBeforeShadow"] = (_, object) => {
  const mesh = object as T.Object3D as T.InstancedMesh;
  mesh.count = fronts.get(mesh)!.crest;
};
function showAll(this: T.Object3D) {
  const mesh = this as T.InstancedMesh;
  mesh.count = fronts.get(mesh)!.all;
  mesh.geometry.setDrawRange(0, Infinity);
}


/** Makes the shapes of the fronts of a square, here or on another thread. */
export type Joiner = {
  full: (x: number, z: number) => Made<{ full: T.Object3D; plants: T.Object3D }>;
  plain: (x: number, z: number) => Made<T.Object3D>;
};
/** What makes the outlines of a region of squares, named after its place. */
export type Drafter = { outline: (region: string) => Made<T.Object3D> };
type Made<A> = A | Promise<A>;
/** What the homes of a square are drawn as. */
type Form = "outline" | "plain" | "full";
/** Whether a square of homes is drawn in full. */
export type Whole = "no" | "coming" | "yes" | "leaving";
/** The fronts, as far as others have to know them. */
export type Fronts = { passing: () => Pick<Crossing, "share"> | undefined; stirs: () => number; whole: (square: string) => Whole };
/** Metres that a square goes beyond its reach before it is plainer again. */
const slack = 24;
/** The most squares that change at a time. */
const together = 3;

/**
 * The fronts in outline, and those near the viewer in full as `focus` asks for them. Outlines that
 * are not here yet come by `regions`, as `horizon` asks for them.
 */
/** The walls of all parts of the city are of one material, which takes the snow once. */
const dusted = new WeakSet<T.Material>();
export function frontages(
  outlines: T.Object3D,
  join: Joiner & Partial<Drafter>,
  walks: Patch[],
  masonry: T.Material | undefined,
  // Whether the details of every home around a spot have arrived.
  ready: (x: number, z: number, near: number) => boolean = () => true,
  snow = { value: 0 },
  changed: () => void = () => {},
  regions: string[] = [],
  // Has the programs made that a part is drawn with, so that the picture need not wait for them.
  poised: (part: T.Object3D) => Promise<void> = async () => {},
  // Without these a square changes from one picture to the next.
  crossings?: Crossings,
) {
  const group = new T.Group();
  const paved = walkways(walks);
  // Metres of homes drawn in one call.
  const size = 80;
  if (masonry && !dusted.has(masonry)) dusted.add(takeSnow(masonry, snow));
  const painted = (side: T.Side) =>
    takeSnow(new T.MeshLambertMaterial({ vertexColors: true, side }), snow);
  const bent = bends();
  const solid = bent.take(takeSnow(enamel(new T.MeshLambertMaterial()), snow));
  const looks: Record<string, T.Material> = {
    solid,
    masonry: masonry ?? solid,
    paths: painted(T.FrontSide),
    treads: bent.take(painted(T.DoubleSide)),
    both: painted(T.DoubleSide),
  };
  const torn = yardFences(looks.treads),
    trims = frontTrims(looks.treads, bent),
    shrubs = frontShrubs();
  // Leaves of the shrubs along the fronts, once the gardens have grown them.
  let foliage: { shape: T.BufferGeometry; leaves: T.Material } | undefined,
    winter = false;
  /** Gives the meshes their materials, and makes them draw only what their notes say can show. */
  function finish<O extends T.Object3D>(made: O) {
    made.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const mesh = o as T.InstancedMesh;
      const { name } = mesh.material as T.Material;
      if (name === "leaf") {
        if (foliage) {
          mesh.geometry = foliage.shape;
          mesh.material = foliage.leaves;
          // A shrub reaches further up than the box that stands for it.
          mesh.boundingBox!.max.y += 1;
        }
        mesh.visible = Boolean(foliage);
      } else mesh.material = looks[name];
      if (mesh.isInstancedMesh)
        for (const a of [mesh.instanceMatrix, mesh.instanceColor!]) once(a);
      const { thick, footless, side, bars } = (mesh.userData.note ?? {}) as Note;
      if (bars) {
        torn.watch(mesh, bars);
        trims.watch(mesh, bars);
      }
      if (thick) {
        thicknesses.set(mesh, thick);
        mesh.onBeforeShadow = skipFinest;
        mesh.onAfterShadow = showAgain;
      }
      if (footless) {
        mesh.onBeforeRender = hideFoot;
        mesh.onAfterRender = showFoot;
      }
      if (side) {
        fronts.set(mesh, side);
        Object.assign(mesh, { shows: showsFront });
        mesh.onBeforeRender = faceEye;
        mesh.onAfterRender = showAll;
        mesh.onBeforeShadow = onlyCrest;
        mesh.onAfterShadow = showAll;
      }
    });
    return made;
  }
  /** Leaves out what is far thinner than a pixel. `pixel` is its width a metre away. */
  function look(sight: Sight, pixel: number) {
    lastSight = sight;
    const { x, y, z } = sight.eye,
      share = fineness.share * pixel;
    const thin = (made?: T.Object3D) => {
      if (!made?.visible) return;
      for (const o of made.children as T.InstancedMesh[]) {
        const thick = thicknesses.get(o);
        if (!thick) continue;
        const { center, radius } = o.boundingSphere!;
        const dx = center.x - x,
          dy = center.y - y,
          dz = center.z - z;
        const away = Math.sqrt(dx * dx + dy * dy + dz * dz) - radius;
        const count = countAbove(thick, share * Math.max(0, away));
        if (count !== o.count) o.count = count;
      }
    };
    for (const block of blocks.values()) {
      thin(block.outline);
      thin(block.plain);
      thin(block.full);
    }
  }
  type Block = {
    x: number;
    z: number;
    outline?: T.Object3D;
    plain?: T.Object3D;
    full?: T.Object3D;
    plants?: T.Object3D;
    /** The one that is drawn, or on its way in. */
    form?: Form;
  };
  const blocks = new Map<string, Block>();
  const partsOf = ({ outline, plain, full, plants }: Block, form?: Form) =>
    (form === "full" ? [full, winter ? undefined : plants] : form === "plain" ? [plain] : form ? [outline] : []).filter(
      (part): part is T.Object3D => Boolean(part),
    );
  function show(block: Block, form: Form) {
    for (const part of [block.outline, block.plain, block.full, block.plants]) if (part) part.visible = false;
    for (const part of partsOf(block, form)) part.visible = true;
    block.form = form;
    stirs++;
  }
  // The squares that go from one form to another at the moment, and which one they leave.
  let passing: { crossing: Crossing; from: Map<Block, Form> } | undefined,
    // Whether some have done so since the last call.
    passed = false,
    // How often any square changed.
    stirs = 0,
    lastSight: Sight | undefined;
  const inSight = ({ x, z }: Block) =>
    !lastSight || lastSight.sees((x + 0.5) * size, lastSight.eye.y, (z + 0.5) * size, size);
  /** Gives squares another form: at once where nobody looks, and a few at a time elsewhere. Says whether some still wait. */
  function change(due: [block: Block, form: Form][]) {
    const seen = due.filter(([block, form]) => {
      if (crossings && partsOf(block, block.form).length && inSight(block)) return true;
      show(block, form);
      return false;
    });
    if (!seen.length || passing) return seen.length > 0;
    const now = seen.slice(0, together),
      from = new Map(now.map(([block]) => [block, block.form!]));
    const leaving = now.flatMap(([block]) => partsOf(block, block.form));
    for (const [block, form] of now) block.form = form;
    const coming = now.flatMap(([block]) => partsOf(block, block.form));
    const crossing = crossings!.start(leaving, coming, () => {
      passing = undefined;
      passed = true;
      for (const block of from.keys()) show(block, block.form!);
    });
    passing = { crossing, from };
    stirs++;
    return seen.length > now.length;
  }
  /** Puts up finished outlines. Says which squares they show. */
  function include(outlines: T.Object3D) {
    const made = [...outlines.children];
    const shown: string[] = [];
    for (const part of made) {
      group.add(part);
      const place = (part.userData.note as Note | undefined)?.place;
      if (!place) continue;
      const [x, z] = place,
        key = x + "/" + z;
      shown.push(key);
      const block = blocks.get(key) ?? { x, z };
      blocks.set(key, block);
      block.outline = part;
      block.form ??= "outline";
      part.visible = block.form === "outline";
    }
    return { made, shown };
  }
  include(finish(outlines));
  // Metres along each side of a region.
  const wide = 320;
  const lots = regions.map((key) => {
    const [x, z] = key.split("/").map(Number);
    return { key, x, z, here: undefined as ReturnType<typeof include> | undefined };
  });
  let view: [x: number, z: number, reach: number] | undefined;
  const beyond = (lot: { x: number; z: number }, [x, z]: number[]) =>
    Math.hypot(
      Math.max(0, lot.x * wide - x, x - (lot.x + 1) * wide),
      Math.max(0, lot.z * wide - z, z - (lot.z + 1) * wide),
    );
  /** The nearest region still without its outlines. */
  function lacking(reach: number) {
    let best: (typeof lots)[number] | undefined,
      least = reach;
    for (const lot of lots) {
      if (lot.here || !view) continue;
      const away = beyond(lot, view);
      if (away < least) [best, least] = [lot, away];
    }
    return best;
  }
  const draft = (lot: (typeof lots)[number]) =>
    order(
      join.outline!(lot.key),
      (made) => {
        lot.here = include(made);
      },
      finish,
    );
  function horizon(x: number, z: number, reach: number) {
    if (
      view &&
      Math.hypot(x - view[0], z - view[1]) < 40 &&
      Math.abs(reach - view[2]) < 60
    )
      return;
    view = [x, z, reach];
    for (const lot of lots) {
      if (!lot.here || beyond(lot, view) < reach * 1.4 + 100) continue;
      for (const key of lot.here.shown) {
        const block = blocks.get(key);
        if (block) block.outline = undefined;
      }
      for (const part of lot.here.made) {
        if (part instanceof T.Mesh) part.geometry.dispose();
        else release(part);
        group.remove(part);
      }
      lot.here = undefined;
    }
    idle = false;
  }
  function release(made: T.Object3D) {
    for (const o of made.children as T.Mesh[]) {
      if (o.geometry !== foliage?.shape) o.geometry.dispose();
      if (o instanceof T.InstancedMesh) o.dispose();
    }
    group.remove(made);
  }
  function drop(block: Block) {
    release(block.full!);
    release(block.plants!);
    block.full = block.plants = undefined;
  }
  let spot: [x: number, z: number, near: number, middle: number] | undefined;
  // What another thread is making, and what it has made since the last picture.
  let asked = false,
    // Whether every outline within view stands.
    idle = false,
    arrived: (() => void) | undefined;
  // Homes within `near` metres of a spot are drawn in full, those within `middle`
  // metres as plain blocks and the others in outline.
  function focus(x: number, z: number, near = 90, middle = 240) {
    if (!masonry) return;
    spot = [x, z, near, middle];
    const tile = (v: number) => Math.floor(v / size);
    for (let i = tile(x - near); i <= tile(x + near); i++)
      for (let j = tile(z - near); j <= tile(z + near); j++) {
        const key = i + "/" + j;
        if (!blocks.has(key)) blocks.set(key, { x: i, z: j });
      }
  }
  /**
   * Has something made. It appears at once, or with the first picture after it arrives. What is
   * finished here first also has its programs before it appears.
   */
  function order<A>(made: Made<A>, place: (made: A) => void, finished?: (made: A) => T.Object3D) {
    if (!(made instanceof Promise)) {
      finished?.(made);
      return place(made);
    }
    asked = true;
    made
      .then(async (made) => {
        if (finished) await poised(finished(made));
        arrived = () => place(made);
      })
      // The next visit to this spot tries again.
      .catch(() => {
        spot = undefined;
        idle = true;
      })
      .finally(() => {
        asked = false;
        changed();
      });
  }
  /**
   * Draws one more block, the nearest first, as the last call to `focus` asked for. Blocks
   * keep their former look until their turn. Says whether there was something to do.
   */
  function advance() {
    if (passed) {
      passed = false;
      return true;
    }
    if (asked) return false;
    if (!spot && idle && !arrived) return false;
    arrived?.();
    arrived = undefined;
    if (!spot) {
      const next = view && lacking(view[2]);
      if (next) draft(next);
      idle = !next;
      return !idle;
    }
    const [x, z, near, middle] = spot;
    const rows = [...blocks.values()]
      .map((block) => ({
        block,
        away: Math.hypot(
          Math.max(0, block.x * size - x, x - (block.x + 1) * size),
          Math.max(0, block.z * size - z, z - (block.z + 1) * size),
        ),
      }))
      .sort((a, b) => a.away - b.away);
    // The paths and steps of the homes close by come with their outlines.
    const own =
      lacking(near) ??
      (rows.every(({ block, away }) => block.full || away >= near) ? lacking(middle) : undefined);
    let built = Boolean(own);
    if (own) draft(own);
    const due: [Block, Form][] = [];
    for (const { block, away } of rows) {
      const loaded =
        away < middle + (block.form && block.form !== "outline" ? slack : 0) &&
        ready((block.x + 0.5) * size, (block.z + 0.5) * size, size / 2 + 30);
      const close = loaded && away < near;
      if (!built && close && !block.full) {
        built = true;
        order(join.full(block.x, block.z), ({ full, plants }) => {
          full.name = "full";
          plants.name = "plants";
          full.visible = plants.visible = false;
          block.full = finish(full);
          for (const o of plants.children) shrubs.watch(o as T.InstancedMesh);
          block.plants = finish(plants);
          group.add(plants, full);
        });
      }
      if (block.outline) {
        if (!built && loaded && !close && !block.plain) {
          built = true;
          order(
            join.plain(block.x, block.z),
            (plain) => {
              plain.name = "plain";
              plain.visible = false;
              group.add((block.plain = plain));
            },
            finish,
          );
        }
      }
      const kept = close || (loaded && block.form === "full" && away < near + slack);
      const form = kept && block.full ? "full" : loaded && block.plain ? "plain" : "outline";
      if (form !== block.form) due.push([block, form]);
    }
    const late = change(due);
    for (const { block, away } of rows) {
      const free = !passing?.from.has(block);
      if (block.full && away > near + size && block.form !== "full" && free) drop(block);
      if (block.plain && away > middle + size && block.form !== "plain" && free) {
        release(block.plain);
        block.plain = undefined;
      }
    }
    if (!built && !late) spot = undefined;
    return true;
  }
  return Object.assign(group, {
    /** The fences of some yards as walls that give way. */
    fences: (runs: readonly YardRun[], breaker: Breaker) => torn.walls(runs, breaker),
    /** A piece of what falls from them. */
    sample: torn.sample,
    shrubs,
    trims,
    focus,
    horizon,
    advance,
    /** Whether blocks are still to be drawn. */
    waiting: () => Boolean(spot) || (Boolean(view) && !idle),
    /** Whether the next picture can bring one closer. */
    eager: () => (Boolean(spot) || (Boolean(view) && !idle)) && !asked,
    /** Whether the fronts within `near` metres of the last spot are drawn in full. */
    settled: (near: number) =>
      !spot ||
      (!lacking(near) &&
        [...blocks.values()].every(
          (block) =>
            block.full ||
            Math.hypot(
              Math.max(0, block.x * size - spot![0], spot![0] - (block.x + 1) * size),
              Math.max(0, block.z * size - spot![1], spot![1] - (block.z + 1) * size),
            ) >= near,
        )),
    look,
    /** What the squares that change share the picture by. */
    passing: () => passing?.crossing,
    stirs: () => stirs,
    /** Whether a square brings the balconies of its homes itself. */
    whole(square: string): Whole {
      const block = group.visible ? blocks.get(square) : undefined;
      if (!block) return "no";
      if (block.form === "full") return passing?.from.has(block) ? "coming" : "yes";
      return passing?.from.get(block) === "full" ? "leaving" : "no";
    },
    grow(shape: T.BufferGeometry, leaves: T.Material) {
      foliage = { shape, leaves };
    },
    setWinter(on: boolean) {
      winter = on;
      passing?.crossing.finish();
      for (const block of blocks.values()) if (block.plants) block.plants.visible = block.form === "full" && !on;
    },
    canPlant: (x: number, z: number) => !paved(x, z),
  });
}
