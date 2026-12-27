import * as T from "three";
import { height, type District } from "./geo";
import { siteSpruces } from "./landmarks/index";
import { ageOf, leafColors, profile, trunkRadius, type Forest } from "./forest";
import { grown } from "./gardener.ts";
import {
  growPlant,
  stature,
  type Age,
  type Form,
  type Leaf,
  type Plant,
} from "./growth";
import { foliage, twigShare, type Foliage } from "./foliage";
import { shared, sprigMaterial } from "./leafage";
import { fallen } from "./litter";
import { capacity, pageOf, type Portraits } from "./portraits";
import type { Season } from "./seasons";
import type { Sight } from "./sight";
import { pavementHeight, sidewalkRise } from "./slabs";
import { bySquare, yard } from "./driving/town";
import { atOnce, type Chore } from "./chores";

/** Every model: habit, age and how many different plants of it exist. */
export const nursery: [Form, Age, number][] = [
  ["silver", "grown", 1],
  ["silver", "great", 2],
  ["norway", "young", 1],
  ["norway", "grown", 2],
  ["norway", "great", 1],
  ["locust", "young", 1],
  ["locust", "grown", 2],
  ["locust", "great", 1],
  ["ash", "young", 1],
  ["ash", "grown", 2],
  ["ash", "great", 1],
  ["linden", "young", 1],
  ["linden", "grown", 1],
  ["linden", "great", 1],
  ["elm", "grown", 1],
  ["elm", "great", 1],
  ["oak", "grown", 1],
  ["oak", "great", 1],
  ["column", "young", 1],
  ["column", "grown", 1],
  ["ornamental", "grown", 1],
  ["ginkgo", "grown", 1],
  ["spruce", "young", 1],
  ["spruce", "grown", 2],
  ["pine", "grown", 1],
  ["pine", "great", 1],
  ["larch", "grown", 1],
  ["shrub", "young", 2],
  ["hedge", "young", 1],
];
// Habits without a model of an age borrow another's.
const stand: Partial<Record<string, [Form, Age]>> = {
  "silver young": ["ash", "young"],
  "elm young": ["ash", "young"],
  "oak young": ["norway", "young"],
  "ornamental young": ["linden", "young"],
  "ginkgo young": ["linden", "young"],
  "pine young": ["pine", "grown"],
  "larch young": ["larch", "grown"],
  "column great": ["column", "grown"],
  "ornamental great": ["linden", "great"],
  "ginkgo great": ["ginkgo", "grown"],
  "spruce great": ["spruce", "grown"],
  "larch great": ["larch", "grown"],
};
export function modelOf(form: Form, age: Age, index: number) {
  const [f, a] = nursery.some(([f, a]) => f === form && a === age)
    ? [form, age]
    : stand[`${form} ${age}`]!;
  let first = 0;
  for (const [g, b, count] of nursery) {
    if (g === f && b === a) return first + (index % count);
    first += count;
  }
  throw Error(`No model of ${form} ${age}`);
}
export const modelCount = nursery.reduce((n, [, , count]) => n + count, 0);
if (modelCount > capacity) throw Error("Too many plants for the album");

const stride = 20;
// Where each part of an instance starts in its numbers.
const fields: [string, number, number][] = [
  ["place", 4, 0],
  ["build", 4, 4],
  ["tintA", 3, 8],
  ["tintB", 3, 11],
  ["bark", 4, 14],
  ["lean", 2, 18],
];
function instances(
  shape: T.BufferGeometry,
  buffer: T.InstancedInterleavedBuffer,
) {
  const g = new T.InstancedBufferGeometry();
  g.setIndex(shape.index);
  for (const [name, value] of Object.entries(shape.attributes))
    g.setAttribute(name, value);
  for (const [name, size, offset] of fields)
    g.setAttribute(
      name,
      new T.InterleavedBufferAttribute(buffer, size, offset),
    );
  // The numbers behind the shape may be gone by the time these are asked for.
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  g.boundingSphere = shape.boundingSphere;
  g.instanceCount = 0;
  g.userData = shape.userData;
  return g;
}

type Planting = {
  /** Its place while it stands as it grew. */
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  trunk: number;
  model: number;
  /** The colours of its kind, and what makes this one a little different. */
  dye: Dye;
  n: number;
  lift: number;
  /** How it leans by itself, as in the shader. */
  lean?: Pose["lean"];
};
/** The colours that all plants of a kind share. There are tens of thousands of plants and few kinds. */
type Dye = {
  /** Two leaf colours of plant `n`, and the share of its leaves that it has when not 1. */
  leaves: (n: number, season: Season, lift: number) => [T.Color, T.Color, number?];
  bark: (n: number) => T.Color;
};
/** How a plant stands or lies: its foot, shares of its height and width, and its lean as in the shader. */
export type Pose = { x: number; y: number; z: number; tall: number; wide: number; lean: [number, number] };
let raised: Promise<Plant[]> | undefined;
/**
 * Grows every model for one view, which uses them up: the gardens of all its areas are drawn with
 * the same ones, so none of them may give these back. Calling this early saves the wait later.
 */
export const raise = () => (raised = grown(specimens));

/** Kinds that people plant behind their houses. The photograph from above does not tell them apart. */
const planted = [
  "Acer platanoides",
  "Acer saccharinum",
  "Ulmus pumila",
  "Acer negundo",
  "Fraxinus pennsylvanica",
  "Tilia cordata",
  "Acer platanoides",
  "Celtis occidentalis",
].map(profile);
const [apple, lilac, cedar, poplar] = [
  "Malus",
  "Syringa vulgaris",
  "Thuja occidentalis",
  "Populus nigra Fastigiata",
].map(profile);
const wild = new WeakMap<ReturnType<typeof profile>, Dye>();
function unnamedDye(kind: ReturnType<typeof profile>) {
  let dye = wild.get(kind);
  if (!dye) {
    const bark = new T.Color(kind.bark).offsetHSL(0, -0.03, -0.01);
    dye = {
      leaves(n, season, lift) {
        const both = leafColors(kind, n, season);
        both[0].offsetHSL(0, 0, lift);
        both[1].offsetHSL(0, 0, lift);
        return both;
      },
      bark: () => bark,
    };
    wild.set(kind, dye);
  }
  return dye;
}
/** A tree known only by its place, size and, from the photograph, how bright its crown is. */
function unnamed(
  x: number,
  y: number,
  z: number,
  tall: number,
  radius: number,
  n: number,
  bright = 100,
  slim = false,
  known?: ReturnType<typeof profile>,
): Planting {
  const dice = Math.abs(Math.round(x * 7.3) * 31 + Math.round(z * 5.1) * 17);
  const kind = known ?? (slim
    ? tall < 9
      ? cedar
      : poplar
    : tall < 5.5
      ? dice % 3
        ? apple
        : lilac
      : planted[dice % planted.length]);
  return {
    x,
    y,
    z,
    radius,
    height: tall,
    trunk: trunkRadius(8 + radius * 7),
    model: modelOf(kind.form, ageOf(radius, tall), dice),
    dye: unnamedDye(kind),
    n,
    lift: T.MathUtils.clamp((bright - 100) / 900, -0.035, 0.035),
  };
}

/** The numbers of many plants, in one table that the graphics card reads. */
function* register(plants: Planting[], lonely = false): Chore<Register> {
  const table = new Float32Array(plants.length * stride);
  const pages = new Float32Array(plants.length * 3);
  for (const [i, p] of plants.entries()) {
    const [form, age] = specimens[p.model];
    const [R, H] = stature(form, age);
    // Sprays grow with the tree, but never by more than a quarter.
    const leaf = T.MathUtils.clamp(
      Math.cbrt((p.radius / R) ** 2 * (p.height / H)),
      0.6,
      1.25,
    );
    table.set([p.x, p.y, p.z, (i * 2.39996) % 6.2831853], i * stride);
    table.set([p.radius, p.height, leaf, p.trunk], i * stride + 4);
    table.set(p.dye.bark(p.n).toArray(), i * stride + 14);
    if (p.lean) table.set(p.lean, i * stride + 18);
    pages.set([...pageOf(p.model), lonely ? 1 : 0], i * 3);
    yield;
  }
  const rows = new T.InstancedInterleavedBuffer(table, stride);
  return {
    plants,
    table,
    rows,
    pages: new T.InstancedBufferAttribute(pages, 3),
    *dye(season: Season) {
      for (const [i, p] of plants.entries()) {
        const [a, b, full = 1] = p.dye.leaves(p.n, season, p.lift);
        a.toArray(table, i * stride + 8);
        b.toArray(table, i * stride + 11);
        table[i * stride + 17] = season === "winter" && !evergreen(p.model) ? 0 : full;
        yield;
      }
      rows.clearUpdateRanges();
      rows.needsUpdate = true;
    },
  };
}
const evergreen = (model: number) => ["spruce", "pine"].includes(specimens[model][0]);
type Register = {
  plants: Planting[];
  table: Float32Array;
  rows: T.InstancedInterleavedBuffer;
  pages: T.InstancedBufferAttribute;
  /** Gives every plant the colours of a season. */
  dye(season: Season): Chore;
};

/**
 * Everything that grows, in three versions by distance. `yards` lists private
 * trees as x, z, height and radius in decimetres, brightness, and 1 when slim.
 */
export function* planting(
  data: District,
  forest: Forest,
  worn: Foliage = foliage(null, false),
  hedges: [number, number, number][] = [],
  canPlant?: (x: number, z: number) => boolean,
  stage?: {
    render: T.WebGLRenderer;
    phone: boolean;
    changed: () => void;
    /** Readies the programs of a part before it is shown. */
    poised: (part: T.Object3D) => Promise<void>;
    signal: AbortSignal;
  },
  yards: number[][] = [],
  first: Season = "summer",
) {
  const result = new T.Group();
  const phone = Boolean(stage?.phone);
  // Leaf by leaf over a wide band: a crown that turns within a few steps is seen to stir.
  shared.near.value.set(...((phone ? [2.9, 4.7] : [5.1, 7.7]) as [number, number]));
  shared.middle.value.set(
    ...((phone ? [17, 19.5] : [25, 28]) as [number, number]),
  );
  const kinds = forest.species.map(([latin]) => {
    const kind = profile(latin);
    const dye: Dye = {
      leaves: (n, season) => leafColors(kind, n, season),
      bark: (n) => new T.Color(kind.bark).offsetHSL(0, -0.03, 0.05 * Math.sin(n * 7)),
    };
    return { form: kind.form, dye };
  });
  const plants: Planting[] = data.trees.map(([x, z], i) => {
    const [species, diameter, , , tall, wide] = forest.records[i];
    const kind = kinds[species];
    return {
      x,
      y: height(data.heights, x, z),
      z,
      radius: wide,
      height: tall,
      trunk: trunkRadius(diameter),
      model: modelOf(kind.form, ageOf(wide, tall), i),
      dye: kind.dye,
      n: i,
      lift: 0,
    };
  });
  for (const [i, lost, ...lean] of forest.besideWalls ?? []) {
    plants[i].radius *= 1 - lost / 20;
    plants[i].lean = [lean[0] / 50, lean[1] / 50];
  }
  const spruces = siteSpruces();
  for (const { x, z, height: tall, radius, species } of spruces)
    plants.push(unnamed(x, height(data.heights, x, z), z, tall, radius, plants.length, 100, false, profile(species)));
  yield;
  for (const [i, [x, z, tall, wide, bright, slim]] of yards.entries()) {
    yield;
    const [a, b] = [x / 10, z / 10];
    if (spruces.some((s) => Math.hypot(s.x - a, s.z - b) < s.radius + 1)) continue;
    plants.push(
      unnamed(a, height(data.heights, a, b), b, tall / 10, wide / 8.2, i, bright, slim > 0),
    );
  }
  const greens = [
    "#56713a",
    "#456033",
    "#6c7f41",
    "#4f6a45",
    "#3f5a2e",
    "#5c6f33",
  ];
  const flowers = ["#d9b9cb", "#b85a66", "#d99b34", "#9a86c6", "#e9e2c4"];
  const stems = new T.Color("#5b4a3b");
  const lowDye = (bloom?: string): Dye => ({
    bark: () => stems,
    leaves(n, season) {
      const first = new T.Color(greens[n % greens.length]).offsetHSL(
        0,
        0,
        0.03 * Math.sin(n * 5.3),
      );
      if (season === "spring") first.offsetHSL(-0.01, 0.05, 0.08);
      if (season === "autumn")
        first.lerp(new T.Color(["#a8472a", "#b98f3a", "#6f6a35"][n % 3]), 0.65);
      const second =
        bloom && (season === "spring" || season === "summer")
          ? first.clone().lerp(new T.Color(bloom), 0.75)
          : first.clone().offsetHSL(-0.01, 0.02, 0.05);
      return [first, second];
    },
  });
  const green = lowDye(),
    blooming = flowers.map((bloom) => lowDye(bloom));
  const low = (
    x: number,
    y: number,
    z: number,
    radius: number,
    tall: number,
    model: number,
    n: number,
    dye = green,
  ): Planting => ({
    x,
    y,
    z,
    radius,
    height: tall,
    trunk: 0.013,
    model,
    dye,
    n,
    lift: 0,
  });
  for (const [i, [x, z, angle, w]] of forest.beds.entries()) {
    yield;
    const n = Math.ceil(w / 0.55);
    for (let j = 0; j < n; j++) {
      const wobble = Math.sin(i * 3.7 + j * 9.1);
      const u = ((j + 0.5 + wobble * 0.25) / n - 0.5) * w,
        a = x + Math.cos(angle) * u - Math.sin(angle) * wobble * 0.12,
        b = z + Math.sin(angle) * u + Math.cos(angle) * wobble * 0.12;
      if (canPlant && !canPlant(a, b)) continue;
      const tall = 0.42 + (i % 7) * 0.09 + 0.14 * Math.cos(j * 3 + i);
      plants.push(
        low(
          a,
          height(data.heights, a, b),
          b,
          0.34 + 0.09 * Math.sin(i + j * 2),
          tall,
          modelOf("shrub", "young", i + j),
          i * 3 + (j % 2),
          i % 3 === 1 ? blooming[(i * 17) % 5] : undefined,
        ),
      );
    }
  }
  let frontage: T.Group | undefined;
  if (hedges.length) {
    frontage = new T.Group();
    // Only the upper half of each mound stands out of the ground.
    const mound = new T.SphereGeometry(1, 10, 3, 0, 2 * Math.PI, 0, Math.PI / 2),
      stem = new T.CylinderGeometry(0.4, 1, 1, 5, 1, true);
    const [earth, wood] = ["#3f3126", "#4a3a2c"].map(
      (color) => new T.MeshLambertMaterial({ color }),
    );
    const beds = new Map<string, [soil: T.Matrix4, root: T.Matrix4][]>();
    const m = new T.Matrix4(),
      size = new T.Vector3();
    hedges.forEach(([x, z, h], i) => {
      const y = pavementHeight(data.heights, x, z) + sidewalkRise;
      m.makeRotationY(i * 2.4)
        .scale(size.set(0.32, 0.068, 0.31))
        .setPosition(x, y - 0.031, z);
      const earthed = m.clone();
      m.makeScale(0.02, h * 0.5, 0.02).setPosition(x, y + h * 0.2, z);
      const key = [x, z].map((v) => Math.floor(v / 40)).join();
      if (!beds.has(key)) beds.set(key, []);
      beds.get(key)!.push([earthed, m.clone()]);
      plants.push(
        low(
          x,
          y,
          z,
          0.37,
          h * 1.08,
          modelOf("hedge", "young", 0),
          Math.floor(i / 40) * 5 + 1,
        ),
      );
    });
    for (const list of beds.values())
      for (const [k, name] of ["soil", "stems"].entries()) {
        const mesh = new T.InstancedMesh(
          k ? stem : mound,
          k ? wood : earth,
          list.length,
        );
        list.forEach((bed, i) => mesh.setMatrixAt(i, bed[k]));
        mesh.computeBoundingSphere();
        mesh.name = name;
        mesh.receiveShadow = true;
        frontage.add(mesh);
      }
    result.add(frontage);
  }

  /** The first of the low plants, which give way to anything. */
  const lowest = plants.findIndex((p) => p.trunk === 0.013);
  const members = Array<number>(modelCount).fill(0);
  for (const p of plants) members[p.model]++;
  yield;
  const all = yield* register(plants);
  const registers = [all];
  const { table } = all;

  const materials: T.Material[] = [];
  const keep = <M extends T.Material>(m: M) => (materials.push(m), m);
  type Version = {
    mesh: T.Mesh<T.InstancedBufferGeometry, T.MeshLambertMaterial>;
    leaf?: Leaf;
  };
  type Batch = {
    data: Float32Array;
    buffer: T.InstancedInterleavedBuffer;
    versions: Version[];
    count: number;
  };
  const batches: { near: Batch; middle: Batch }[] = [];
  const close = new T.Group();
  close.name = "close";
  result.add(close);
  const models: Plant[] = [];
  function plant(model: Plant, n: number) {
    models[n] = model;
    const room = members[n];
    const made = (["near", "middle"] as const).map((level): Batch => {
      const data = new Float32Array(room * stride);
      const buffer = new T.InstancedInterleavedBuffer(data, stride);
      buffer.setUsage(T.DynamicDrawUsage);
      const versions = (["leaves", "wood"] as const).map((part): Version => {
        const mesh = new T.Mesh(
          instances(model[level][part], buffer),
          part === "wood" ? worn.timber[level] : worn.leaves(model.leaf, level),
        );
        mesh.name = `${part} ${level}`;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.visible = false;
        close.add(mesh);
        return { mesh, leaf: part === "leaves" ? model.leaf : undefined };
      });
      return { data, buffer, versions, count: 0 };
    });
    batches[n] = { near: made[0], middle: made[1] };
  }

  let season: Season | undefined,
    ready = false;
  function dress() {
    const winter = season === "winter";
    batches.forEach(({ near, middle }, n) => {
      for (const [level, batch] of [
        ["near", near],
        ["middle", middle],
      ] as const)
        for (const { mesh, leaf } of batch.versions) {
          if (!leaf) {
            // Leaves hide the thinner boughs of the middle version.
            const { thick } = mesh.geometry.userData;
            mesh.geometry.setDrawRange(0, winter ? Infinity : thick);
            continue;
          }
          const naked = winter && !evergreen(n);
          mesh.material = naked ? worn.bare(level) : worn.leaves(leaf, level);
          mesh.geometry.setDrawRange(
            0,
            naked
              ? Math.floor((mesh.geometry.index!.count * twigShare(leaf)) / 6) * 6
              : Infinity,
          );
        }
    });
    if (ready) worn.shoot(models, winter);
  }
  const ground = fallen(data, phone);
  result.add(ground);
  const sheds = plants.map((p) => p.height > 2.5 && !["spruce", "pine"].includes(specimens[p.model][0]));
  // The look around that the plants were last sorted by.
  let seen = -1;
  function* turn(next: Season): Chore {
    if (next === season) return;
    season = next;
    shared.snow.value = season === "winter" ? 1 : 0;
    for (const list of registers) yield* list.dye(next);
    dress();
    yield;
    ground.shed(
      next === "autumn"
        ? plants.map((p, i) => {
            if (!sheds[i]) return;
            const [a, b, full = 1] = p.dye.leaves(p.n, next, p.lift);
            return { x: p.x, z: p.z, radius: p.radius, lost: 1.7 - full, colors: [a, b] };
          })
        : [],
    );
    seen = -1;
  }

  // Plants that no longer stand as they grew.
  const moved = new Map<number, Pose>();
  function write(i: number, { x, y, z, tall, wide, lean }: Pose) {
    const at = i * stride,
      p = plants[i];
    table.set([x, y, z], at);
    table[at + 4] = p.radius * wide;
    table[at + 5] = p.height * tall;
    const [a, b] = p.lean ?? [0, 0];
    table.set([a + lean[0], b + lean[1]], at + 18);
    all.rows.addUpdateRange(at, stride);
    all.rows.needsUpdate = true;
    seen = -1;
  }
  /** Bends, moves or lays down a plant until all of them stand again. */
  function pose(i: number, change: Partial<Pose>) {
    const { x, y, z } = plants[i];
    const next = { x, y, z, tall: 1, wide: 1, lean: [0, 0] as Pose["lean"], ...moved.get(i), ...change };
    moved.set(i, next);
    write(i, next);
  }
  /** Every plant stands again as it grew. Says whether one did not. */
  function stand() {
    const some = moved.size > 0;
    for (const i of moved.keys()) {
      const { x, y, z } = plants[i];
      write(i, { x, y, z, tall: 1, wide: 1, lean: [0, 0] });
    }
    moved.clear();
    return some;
  }
  /** What someone who runs into a plant has to know. */
  function plantAt(i: number) {
    const { x, y, z, height, radius, trunk } = plants[i];
    const at = i * stride;
    return {
      x,
      y,
      z,
      height,
      radius,
      trunk,
      bark: new T.Color().fromArray(table, at + 14),
      leaves: [8, 11].map((k) => new T.Color().fromArray(table, at + k)) as [T.Color, T.Color],
      /** The share of its leaves that it has now. */
      full: table[at + 17],
    };
  }

  // A big plant shows its leaves from further away.
  const reachOf = (p: Planting) => 1.2 + 0.8 * Math.max(p.radius, p.height * 0.4),
    widest = plants.reduce((most, p) => Math.max(most, reachOf(p)), 0),
    /** How far a plant may lie from where it grew. */
    thrown = 20,
    planted = bySquare(plants.map((_, i) => i), (i) => [plants[i].x, plants[i].z]);
  let blown = 0;
  /**
   * Chooses the versions of every plant that show from around here. The wind blows as long as the
   * view is `alive`.
   */
  function look(sight: Sight, alive = false) {
    if (!ready) return;
    if (alive) {
      const now = performance.now() / 1000;
      shared.wind.value += Math.min(0.05, now - blown);
      blown = now;
    }
    if (seen === sight.turn) return;
    seen = sight.turn;
    const { eye, slack } = sight;
    ground.follow(eye);
    // From further away their hedge covers them.
    for (const bed of (frontage?.children ?? []) as T.InstancedMesh[]) {
      const { center, radius } = bed.boundingSphere!;
      bed.visible = center.distanceTo(eye) - radius < 110;
    }
    for (const { near, middle } of batches) near.count = middle.count = 0;
    const furthest = shared.middle.value.y,
      nearest = shared.near.value;
    const about = furthest * widest + slack + thrown;
    const [west, east, north, south] = [eye.x - about, eye.x + about, eye.z - about, eye.z + about].map((v) => Math.floor(v / yard));
    for (let u = west; u <= east; u++) for (let v = north; v <= south; v++) planted(u, v).forEach(choose);
    function choose(i: number) {
      const grown = plants[i];
      const lying = moved.size ? moved.get(i) : undefined;
      const p = lying ? { ...grown, x: lying.x, y: lying.y, z: lying.z } : grown;
      const reach = reachOf(p);
      const [dx, dz] = [p.x - eye.x, p.z - eye.z];
      const limit = furthest * reach + slack;
      if (dx > limit || dx < -limit || dz > limit || dz < -limit) return;
      const off = Math.hypot(dx, p.y + p.height * 0.5 - eye.y, dz),
        far = (off - slack) / reach;
      if (far > furthest) return;
      if (!sight.sees(p.x, p.y + p.height * 0.5, p.z, Math.max(p.radius, p.height * (lying ? 0.8 : 0.5)) * 1.3)) return;
      const { near, middle } = batches[p.model];
      const row = table.subarray(i * stride, (i + 1) * stride);
      if (far < nearest.y) near.data.set(row, near.count++ * stride);
      if ((off + slack) / reach > nearest.x) middle.data.set(row, middle.count++ * stride);
    }
    for (const { near, middle } of batches)
      for (const batch of [near, middle]) {
        if (batch.count) {
          batch.buffer.clearUpdateRanges();
          batch.buffer.addUpdateRange(0, batch.count * stride);
          batch.buffer.needsUpdate = true;
        }
        for (const { mesh } of batch.versions) {
          mesh.visible = batch.count > 0;
          mesh.geometry.instanceCount = batch.count;
        }
      }
  }

  const square = new T.BufferGeometry();
  square.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  square.setIndex([0, 1, 2, 0, 2, 3]);
  const unseen = keep(
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      colorWrite: false,
      depthWrite: false,
    }),
  );
  function hang(
    pictures: Portraits,
    { rows, pages, plants }: Register,
    into: T.Object3D,
  ) {
    const [distant, wintry, shade] = [0, 1, 2].map(() => {
      const g = instances(square, rows);
      g.setAttribute("page", pages);
      g.instanceCount = plants.length;
      return g;
    });
    const seen = new T.Mesh(distant, pictures.material);
    seen.name = "distant";
    seen.receiveShadow = true;
    const bare = new T.Mesh(wintry, pictures.bare);
    bare.name = "distant bare";
    bare.receiveShadow = true;
    bare.onBeforeRender = () => void (wintry.instanceCount = season === "winter" ? plants.length : 0);
    // One flat picture of each plant, turned to the sun, throws its shadow. It is never seen itself.
    const caster = new T.Mesh(shade, unseen);
    caster.name = "shade";
    caster.castShadow = true;
    caster.customDepthMaterial = pictures.shade;
    caster.onBeforeRender = () => void (shade.instanceCount = 0);
    caster.onBeforeShadow = () => void (shade.instanceCount = plants.length);
    seen.frustumCulled = bare.frustumCulled = caster.frustumCulled = false;
    into.add(seen, bare, caster);
  }
  const waiting: [Register, T.Object3D][] = [[all, result]];

  yield;
  const small = growPlant("shrub", "young", 3).middle.leaves;
  yield;
  const sprigs = sprig(small);
  const sprigLeaves = keep(sprigMaterial(worn.sheet("small")));
  async function grow() {
    if (!stage) return;
    const { render, changed, signal, poised } = stage;
    const pause = () => new Promise((next) => setTimeout(next));
    for (const [n, model] of (await (raised ?? raise())).entries()) {
      if (signal.aborted) return;
      // Drawing the leaves of a kind takes a frame by itself.
      if (!worn.drawn(model.leaf)) {
        worn.sheet(model.leaf);
        await pause();
      }
      plant(model, n);
    }
    if (signal.aborted) return;
    const pages = await worn.portraits(render);
    if (signal.aborted) return;
    const far = waiting.map(([list, into]) => {
      const made = new T.Group();
      hang(pages, list, made);
      return { made, into };
    });
    ready = true;
    dress();
    await Promise.all(far.map(({ made }) => poised(made)));
    if (signal.aborted) return;
    for (const { made, into } of far) into.add(...made.children);
    changed();
  }
  if (stage) grow().catch((error) => console.error("Trees unavailable", error));
  else {
    specimens.forEach((specimen, n) => plant(growPlant(...specimen), n));
    ready = true;
  }

  yield* turn(first);
  return Object.assign(result, {
    setSeason: (next: Season) => atOnce(turn(next)),
    look,
    frontage,
    pose,
    stand,
    plantAt,
    /** Trees behind the houses: place, height, number and the thickness of the trunk in centimetres. */
    yards: plants.slice(data.trees.length, lowest < 0 ? undefined : lowest).map((p, i) => ({
      x: p.x,
      z: p.z,
      height: p.height,
      index: data.trees.length + i,
      girth: 8 + p.radius * 7,
    })),
    /** Shrubs, flowers and hedges: place, radius and number of each. */
    low: lowest < 0 ? [] : plants.slice(lowest).map((p, i): [number, number, number, number] => [p.x, p.z, p.radius, lowest + i]),
    plants: plants.length,
    shrub: { shape: sprigs, leaves: sprigLeaves },
    dispose() {
      ground.drain();
      for (const m of materials) m.dispose();
    },
  });
}
export const gardens = (...how: Parameters<typeof planting>) => atOnce(planting(...how));
const specimens = nursery.flatMap(([form, age, count]) =>
  Array.from({ length: count }, (_, i): [Form, Age, number] => [
    form,
    age,
    i + 1,
  ]),
);

/** A shrub in the box that a front gives its plants: one unit wide, from 0.31 to 1 in height. */
function sprig(shape: T.BufferGeometry) {
  const g = shape.clone();
  const { position, reach } = g.attributes;
  const [R, H] = stature("shrub", "young");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) + reach.getX(i) / R,
      y = position.getY(i) + reach.getY(i) / H,
      z = position.getZ(i) + reach.getZ(i) / R;
    position.setXYZ(i, x, 0.31 + Math.max(0, y) * 0.69, z);
  }
  g.deleteAttribute("reach");
  g.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      new Float32Array(position.count * 3).fill(0.577),
      3,
    ),
  );
  return g;
}
