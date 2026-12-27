import * as T from "three";
import { breath } from "./breath.ts";
import { client } from "./tasks.ts";
import { inside, type Point } from "./geo.ts";
import { boxOf, owns, step, type Heights } from "./grid.ts";
import { pavementHeight } from "./slabs.ts";
import { trunkOf } from "./driving/posts.ts";
import { keyOf as cellOf, rimOf } from "./rim.ts";
import { lightenShape } from "./uploads.ts";
import type { Skyline } from "./skyline.ts";
import type { Post } from "./driving/obstacles.ts";
import type { Car } from "./cars.ts";
import type { Lamp } from "./lampField.ts";
import { labelAnchors, merged, middleOf, type Candidates, type NamedStreet } from "./streetNames.ts";
import { unpacked } from "./unpacked.ts";
import type { Standing as Street } from "./island/dressing.ts";
import { clear, furnish, type Furnished, type Furnishers } from "./island/furnish.ts";
import { buildingLook, crowns, dressingLook, geometryOf, groundLook } from "./island/looks.ts";
import { boroughs, gazetteer, type Boroughs } from "./island/places.ts";
import { levelAt, plans, shownParts, type Part, type Shape } from "./island/shapes.ts";
import { ownerOf, type Index, type Tile } from "./island/tiles.ts";

type Kind = keyof typeof plans;
type Outlines = Pick<Tile, "x" | "z" | "rings" | "corners" | "home" | "touch" | "waterRings" | "waterX" | "waterZ">;
/** A tile as the worker hands it over, ready to be drawn. */
export type Opened = {
  ground: Shape;
  bodies: Shape;
  decks?: Shape;
  cover: ImageBitmap;
  heights: Int16Array;
  /** The share of each square under trees and under roofs, by turns. */
  shares?: Uint8Array;
  trees?: { places: Float32Array; tones: Float32Array; homes: Uint8Array };
  outlines?: Outlines;
  /** The cars, the lamps and the names of its streets, in metres from its corner. */
  street?: Street & { names: NamedStreet[] };
};
export type IslandTasks = {
  /** What stands along the streets of a near tile, for those who are close to it. */
  dress(address: string): Shape;
  /** The picture of the ground of a near tile, so many points wide. */
  paint(address: string, wide: number): ImageBitmap;
  open(address: string, kind: Kind, how: { wide: number; high: number; across?: number; every: number }): Opened;
};

/** The ground of a part of the city that is drawn in detail, and the number of its quarter. */
export type Detailed = {
  quarter: number;
  heights: Heights;
  /** Is told how far inside the open part of its outline each corner of its ground lies. */
  edge?: (rim: Uint8Array) => void;
};

/** Metres that coarse ground lies lower where detailed ground covers a part of its cell. */
const under = { near: 0, middle: 1.5, far: 5 };

/**
 * Which triangles of the ground of a tile are drawn: those whose cell no detailed map has, nor a
 * finer tile. Fills `into` and gives what each square of the tile has in it.
 */
export function openGround(
  { index, parts }: Pick<Shape, "index" | "parts">,
  wide: number,
  deep: number,
  into: Uint16Array | Uint32Array,
  replaced: ReadonlySet<number>,
  /** Whether detailed ground covers a cell, or none for a square of the tile that has nothing of it. */
  covered: (square: number) => ((i: number, j: number) => boolean) | undefined,
) {
  let many = 0;
  const found: Stretch[] = [];
  const nodes = (wide + 1) * (deep + 1);
  for (const { square, start, count } of parts) {
    if (replaced.has(square)) continue;
    const hides = covered(square),
      from = many;
    if (!hides) {
      into.set(index.subarray(start, start + count), many);
      many += count;
    } else for (let t = start; t < start + count; t += 3) {
      let i = wide - 1,
        j = deep - 1;
      for (let k = t; k < t + 3; k++) {
        // The points of the skirt come after those of the ground.
        if (index[k] >= nodes) continue;
        i = Math.min(i, index[k] % (wide + 1));
        j = Math.min(j, Math.floor(index[k] / (wide + 1)));
      }
      if (hides(i, j)) continue;
      for (let k = t; k < t + 3; k++) into[many++] = index[k];
    }
    if (many === from) continue;
    const last = found.at(-1);
    if (last?.[0] === square) last[2] += many - from;
    else found.push([square, from, many - from]);
  }
  return found;
}

/** A square of a tile, and the stretch of an index that draws something of it. */
export type Stretch = [square: number, start: number, count: number];
/** How the squares of a tile lie, and between which heights. */
type Laid = { corner: Point; side: number; across: number; over: number; low: number; high: number };
type Look = { eye: { x: number; z: number }; reaches: (box: T.Box3) => boolean; skyline: Pick<Skyline, "on" | "hidesBox"> };
// Metres that things may stand out of the square they are counted in. A deck is up to 400 m long and counted by its middle.
const overhang = { bodies: 60, decks: 230 };
// Water shows what lies this near, also where houses hide it from the eye.
const mirrored = 1500;
const box = new T.Box3();
/** What a look shows of a tile up to so many metres away, joined where one stretch follows another. */
export function inView({ corner, side, across, over, low, high }: Laid, stretches: readonly Stretch[], sight: Look, far: number) {
  const { eye, skyline } = sight;
  const shown: [start: number, count: number][] = [];
  for (const [square, start, count] of stretches) {
    const x = corner[0] + (square % across) * side,
      z = corner[1] + Math.floor(square / across) * side;
    box.min.set(x - over, low, z - over);
    box.max.set(x + side + over, high, z + side + over);
    const away = Math.hypot(Math.max(0, box.min.x - eye.x, eye.x - box.max.x), Math.max(0, box.min.z - eye.z, eye.z - box.max.z));
    if (away > far || !sight.reaches(box) || (away > mirrored && skyline.on && skyline.hidesBox(box))) continue;
    const last = shown.at(-1);
    if (last && last[0] + last[1] === start) last[1] += count;
    else shown.push([start, count]);
  }
  return shown;
}

type Standing = { rings: Point[][] };
type Up = {
  kind: Kind;
  i: number;
  j: number;
  corner: Point;
  group: T.Group;
  ground: T.Mesh<T.BufferGeometry, T.Material[]>;
  shape: Pick<Shape, "index" | "parts">;
  /** The heights as the island has them, and as they are drawn: sewn to the detailed ground beside. */
  heights: Int16Array;
  level: Int16Array;
  bodies: { mesh: T.Mesh; squares: Part[][] }[];
  /** What the ground, the bodies and what stands along the streets have to draw, in this order, by the squares of the tile. */
  drawn: { mesh: T.Mesh; laid: Laid; stretches: Stretch[] }[];
  wood?: { mesh: T.InstancedMesh; places: Float32Array; tones: Float32Array; homes: Uint8Array };
  /** What stands along its streets, while someone is close. */
  dressed?: { mesh: T.Mesh; squares: Part[][] };
  /** Its streets in the metres of the page. */
  street?: Furnished & { names: Candidates[] };
  outlines?: Outlines;
  squares?: Map<string, number[]>;
  known: Map<number, Standing>;
  /** The shores of its waters, from its corner. */
  shores?: Point[][];
  cover: T.Texture;
  /** Whether its ground is painted as fine as those need it who stand on it. */
  sharp: boolean;
  /** The squares of it that finer tiles draw. */
  replaced: Set<number>;
};
const cell = 64;
/**
 * The whole island in light tiles: finer ones around the viewer, coarser ones beyond, and one file
 * for all the rest. What belongs to a part of the city that stands in detail is left out.
 */
export async function openCity(
  folder: string,
  {
    snow,
    phone,
    signal,
    poised,
    changed,
    park,
    light,
  }: {
    snow: { value: number };
    phone: boolean;
    signal: AbortSignal;
    /** Readies the programs of a part before it is shown. */
    poised: (part: T.Object3D) => Promise<void>;
    /** Something came or went, which casts shadows or not. */
    changed: (shadows: boolean) => void;
  } & Furnishers,
) {
  const reach = phone ? { near: 600, middle: 2600 } : { near: 1000, middle: 5000 };
  // Metres up to which the streets are dressed, the ground is painted finely and trees have boughs.
  const care = phone ? { dress: 100, paint: 60, boughs: 60, range: 260 } : { dress: 300, paint: 80, boughs: 180, range: 600 };
  const coarse = phone ? 512 : 1024;
  const index: Index = await (await fetch(folder + "/index.json", { signal })).json();
  const [farWide, farDeep] = index.farCells;
  const listed = { near: new Set<string>(), middle: new Set<string>() };
  for (const kind of ["near", "middle"] as const) for (const [i, j] of index[kind].tiles) listed[kind].add(`${i}_${j}`);
  const ask = client<IslandTasks>(new Worker(new URL("./island.worker.ts", import.meta.url), { type: "module" }), signal);
  const group = new T.Group();
  group.name = "island";
  const front = [buildingLook(snow)],
    along = [dressingLook(snow)];
  // Two shapes, for far and near, and one material serve the trees of all tiles.
  const [crown, boughs] = [false, true].map((fine) =>
    crowns({ treeX: new Int16Array(), treeZ: new Int16Array(), treeTall: new Uint8Array(), treeKind: new Uint8Array(), treeHome: new Uint8Array() } as Tile, () => 0, snow, () => true, 1, fine),
  );
  const placeAt = boroughs((await (await fetch(folder + "/places.json", { signal })).json()) as Boroughs);
  const up = new Map<string, Up>();
  let detailed: Detailed[] = [];
  /** Where each detailed ground gives way, and beside which others that was worked out. */
  const rims = new Map<Heights, { touched: ReadonlySet<string>; beside: Heights[] }>();
  function rim() {
    const all = detailed.map(({ heights }) => heights);
    for (const known of rims.keys()) if (!all.includes(known)) rims.delete(known);
    for (const { heights, edge } of detailed) {
      const [x, z, wide, deep] = boxOf(heights);
      const beside = all.filter((one) => one !== heights && touches(one, x - wide / 2, z - deep / 2, wide, deep));
      const before = rims.get(heights)?.beside;
      if (before?.length === beside.length && beside.every((one) => before.includes(one))) continue;
      const { rim, touched } = rimOf(heights, beside);
      rims.set(heights, { touched, beside });
      edge?.(rim);
    }
  }
  const quarters = () => new Set(detailed.map(({ quarter }) => quarter));
  const keyOf = (kind: Kind, i: number, j: number) => `${kind}/${i}_${j}`;
  const sizeOf = (kind: "near" | "middle") => plans[kind].size[0];
  /** The square of a coarser tile that a tile replaces. */
  const place = (kind: "near" | "middle", i: number, j: number) =>
    kind === "near"
      ? { key: keyOf("middle", i >> 2, j >> 2), square: (i & 3) + 4 * (j & 3) }
      : { key: "far", square: i - index.corner[0] / 2048 + (j - index.corner[1] / 2048) * (farWide / 16) };
  const touches = (heights: Heights, x: number, z: number, wide: number, deep: number) => {
    const [u, v, w, d] = boxOf(heights);
    return x < u + w / 2 && x + wide > u - w / 2 && z < v + d / 2 && z + deep > v - d / 2;
  };

  /** Draws of a tile what neither a detailed part of the city nor a finer tile draws. */
  function arrange(tile: Up) {
    const { kind, corner, ground, shape, heights, level, replaced } = tile,
      plan: (typeof plans)[Kind] & { finer?: number } = plans[kind],
      size = plan.cell,
      [wide, deep] = plan.size.map((v) => v / size);
    const maps = detailed.map((one) => one.heights).filter((one) => touches(one, ...corner, ...(plan.size as Point)));
    /** Whether detailed ground gives way to that of the tile somewhere in a cell. */
    const yields = (i: number, j: number) => maps.some((one) => rims.get(one)?.touched.has(cellOf(size, corner[0] + (i + 0.5) * size, corner[1] + (j + 0.5) * size)));
    const has = (x: number, z: number) => maps.some((one) => owns(one, x, z));
    // The middles of the smallest cells in the corners of a larger one, and its own.
    const spots = size === step ? [size / 2] : [step / 2, size / 2 + step / 2, size - step / 2];
    const shares = (i: number, j: number) => {
      let own = 0;
      for (const a of spots) for (const b of spots) if (has(corner[0] + i * size + a, corner[1] + j * size + b)) own++;
      return own / spots.length ** 2;
    };
    const stride = heights.length === (wide + 3) * (deep + 3) ? wide + 3 : wide + 1,
      rim = stride === wide + 3 ? 1 : 0;
    const places = (ground.geometry.attributes.position as T.InterleavedBufferAttribute).data,
      numbers = places.array as Int16Array;
    const raise = (i: number, j: number, to: number) => {
      const at = (j + rim) * stride + i + rim;
      if (level[at] === to) return;
      level[at] = numbers[(j * (wide + 1) + i) * 4 + 1] = to;
      places.needsUpdate = true;
    };
    if (maps.length || tile.group.userData.sewn) {
      for (let j = 0; j <= deep; j++) for (let i = 0; i <= wide; i++) raise(i, j, heights[(j + rim) * stride + i + rim]);
      tile.group.userData.sewn = maps.length > 0;
    }
    const across = plan.finer ? plan.size[0] / plan.finer : 1,
      side = plan.finer ?? plan.size[0];
    const near = (square: number) =>
      maps.some((one) => touches(one, corner[0] + (square % across) * side, corner[1] + Math.floor(square / across) * side, side, side));
    const into = ground.geometry.index!;
    const stretches = openGround(shape, wide, deep, into.array as Uint16Array, replaced, (square) =>
      near(square)
        ? (i, j) => {
            const own = shares(i, j);
            if (own === 1 && !yields(i, j)) return true;
            if (own || kind === "near")
              for (const a of [i, i + 1])
                for (const b of [j, j + 1]) {
                  if (kind !== "near") {
                    raise(a, b, heights[(b + rim) * stride + a + rim] - under[kind] * 100);
                    continue;
                  }
                  const x = corner[0] + a * size,
                    z = corner[1] + b * size;
                  // A point that detailed ground shares lies as high there as here.
                  const map = maps.find((one) => [-1, 1].some((u) => [-1, 1].some((v) => owns(one, x + u, z + v))));
                  if (map) raise(a, b, Math.round(pavementHeight(map, x, z) * 100));
                }
            return false;
          }
        : undefined,
    );
    into.needsUpdate = true;
    tile.drawn[0].stretches = stretches;
    const known = quarters();
    [...tile.bodies, ...(tile.dressed ? [tile.dressed] : [])].forEach(({ squares }, k) => {
      tile.drawn[k + 1].stretches = squares.flatMap((parts) =>
        shownParts(parts, known, replaced).map(([start, count]): Stretch => [parts[0].square, start, count]),
      );
    });
    if (tile.wood) {
      const { mesh, places, tones, homes } = tile.wood;
      let n = 0;
      for (let k = 0; k < homes.length; k++) {
        if (known.has(homes[k])) continue;
        (mesh.instanceMatrix.array as Float32Array).set(places.subarray(k * 16, k * 16 + 16), n * 16);
        (mesh.instanceColor!.array as Float32Array).set(tones.subarray(k * 3, k * 3 + 3), n * 3);
        n++;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
    tile.squares = undefined;
    pick(tile);
  }
  let seen: { sight: Look; far: number } | undefined;
  /** Draws of a tile the squares that the view reaches. One without squares also casts shadows into the view. */
  function pick(tile: Up) {
    for (const { mesh, laid, stretches } of tile.drawn) {
      const shown = seen && tile.kind !== "near" ? inView(laid, stretches, seen.sight, seen.far) : stretches.map(([, start, count]) => [start, count]);
      mesh.geometry.clearGroups();
      for (const [start, count] of shown) mesh.geometry.addGroup(start, count, 0);
      mesh.visible = shown.length > 0;
    }
  }
  const free = (x: number, z: number) => !detailed.some(({ heights }) => owns(heights, x, z));
  /** Gives a picture of the ground to the graphics chip, in place of the one before. */
  function show(cover: T.Texture, picture: ImageBitmap) {
    cover.dispose();
    cover.source = new T.Source(picture);
    cover.onUpdate = () => picture.close();
    cover.needsUpdate = true;
  }
  function build(kind: Kind, i: number, j: number, corner: Point, made: Opened): Up {
    const plan = plans[kind],
      all = new T.Group();
    all.position.set(corner[0], 0, corner[1]);
    // What a tile holds on to must not hold the rest of what the worker sent.
    const { cover: picture } = made;
    const cover = new T.Texture();
    cover.flipY = false;
    cover.colorSpace = T.NoColorSpace;
    cover.anisotropy = 8;
    cover.generateMipmaps = true;
    cover.minFilter = T.LinearMipmapLinearFilter;
    show(cover, picture);
    let leaves: T.DataTexture | undefined;
    if (made.shares) {
      const wide = kind === "far" ? farWide : 64;
      leaves = new T.DataTexture(made.shares as Uint8Array<ArrayBuffer>, wide, made.shares.length / wide / 2, T.RGFormat);
      leaves.magFilter = leaves.minFilter = T.LinearFilter;
      leaves.unpackAlignment = 1;
      leaves.needsUpdate = true;
    }
    const add = <M extends T.Mesh>(mesh: M, { scale, low, high }: Shape) => {
      mesh.scale.set(...scale);
      mesh.receiveShadow = true;
      const [wide, deep] = plan.size.map((v, k) => v / scale[2 * k]);
      const box = (mesh.geometry.boundingBox = new T.Box3(new T.Vector3(-100, low / scale[1] - 1000, -100), new T.Vector3(wide + 100, high / scale[1] + 1000, deep + 100)));
      mesh.geometry.boundingSphere = box.getBoundingSphere(new T.Sphere());
      all.add(mesh);
      return mesh;
    };
    const side = (plan as { finer?: number }).finer ?? plan.size[0];
    const laid = ({ low, high }: Shape, over = overhang.bodies): Laid => ({ corner, side, across: plan.size[0] / side, over, low, high });
    const land = geometryOf(made.ground);
    // Written again whenever a neighbour comes or goes, so three.js keeps these numbers.
    const drawn = new T.BufferAttribute(made.ground.index.slice(), 1).setUsage(T.DynamicDrawUsage);
    land.setIndex(drawn);
    (land.attributes.position as T.InterleavedBufferAttribute).data.setUsage(T.DynamicDrawUsage);
    const ground = add(new T.Mesh(land, [groundLook(cover, plan, snow, leaves) as T.Material]), made.ground);
    ground.renderOrder = 50;
    const bodies = [made.bodies, made.decks].flatMap((shape) => {
      if (!shape?.index.length) return [];
      const mesh = add(new T.Mesh(geometryOf(shape), front), shape);
      lightenShape(mesh.geometry);
      mesh.castShadow = kind === "near";
      const squares = new Map<number, Part[]>();
      for (const part of shape.parts) squares.set(part.square, [...(squares.get(part.square) ?? []), part]);
      return [{ mesh, laid: laid(shape, shape === made.decks ? overhang.decks : undefined), squares: [...squares.values()] }];
    });
    let wood: Up["wood"];
    if (made.trees?.homes.length) {
      const { places, tones, homes } = made.trees;
      const mesh = new T.InstancedMesh(crown.geometry, crown.material, homes.length);
      mesh.instanceMatrix.array.set(places);
      mesh.instanceColor = new T.InstancedBufferAttribute(tones.slice(), 3);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      all.add(mesh);
      wood = { mesh, places, tones, homes };
    }
    const [west, north] = corner,
      { street } = made;
    return {
      sharp: false,
      street: street && {
        cars: street.cars.map(([x, z, ...rest]): Car => [x + west, z + north, ...rest]),
        lamps: street.lamps.map(([x, z, ...rest]): Lamp => [x + west, z + north, ...rest]),
        names: labelAnchors(street.names.map(({ lines, ...one }) => ({ ...one, lines: lines.map((line) => line.map(([x, z]): Point => [x + west, z + north])) }))),
        parked: new Set(), leave: [], lit: [],
      },
      kind, i, j, corner, group: all, ground, bodies, wood, cover,
      drawn: [{ mesh: ground, laid: laid(made.ground), stretches: [] }, ...bodies.map(({ mesh, laid }) => ({ mesh, laid, stretches: [] }))],
      shape: { index: made.ground.index, parts: made.ground.parts },
      heights: made.heights, level: made.heights.slice(), outlines: made.outlines, known: new Map(), replaced: new Set(),
    }; // prettier-ignore
  }
  function drop(key: string) {
    const tile = up.get(key)!;
    up.delete(key);
    group.remove(tile.group);
    for (const mesh of [tile.ground, ...tile.bodies.map(({ mesh }) => mesh)]) mesh.geometry.dispose();
    tile.ground.material[0].dispose();
    tile.cover.dispose();
    tile.wood?.mesh.dispose();
    undress(tile);
    if (tile.street) clear(tile.street);
    relieve(tile, false);
  }
  /** Tells the coarser tile that a finer one took over a square of it, or left it. */
  function relieve({ kind, i, j }: Pick<Up, "kind" | "i" | "j">, taken: boolean) {
    if (kind === "far") return;
    const { key, square } = place(kind, i, j),
      coarse = up.get(key);
    if (!coarse || coarse.replaced.has(square) === taken) return;
    if (taken) coarse.replaced.add(square);
    else coarse.replaced.delete(square);
    arrange(coarse);
  }
  const every = phone ? 2 : 1;
  const address = (key: string) => new URL(`${folder}/${key}.bin`, location.href).href;
  function undress(tile: Up) {
    if (!tile.dressed) return;
    tile.group.remove(tile.dressed.mesh);
    tile.dressed.mesh.geometry.dispose();
    tile.dressed = undefined;
    tile.drawn.pop();
  }
  /** Brings what stands along the streets of a tile, and has it drawn. */
  async function dress(key: string) {
    const shape = await ask("dress", address(key)),
      tile = up.get(key);
    if (!tile || tile.dressed || !shape.index.length) return;
    const mesh = new T.Mesh(geometryOf(shape), along);
    lightenShape(mesh.geometry);
    mesh.scale.set(...shape.scale);
    mesh.castShadow = mesh.receiveShadow = true;
    const [west, north] = tile.corner;
    const box = (mesh.geometry.boundingBox = new T.Box3(new T.Vector3(0, shape.low, 0), new T.Vector3(512, shape.high, 512)));
    for (const end of [box.min, box.max]) end.divide(mesh.scale);
    mesh.geometry.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const waiting = new T.Group();
    waiting.position.set(west, 0, north);
    waiting.add(mesh);
    await poised(waiting);
    signal.throwIfAborted();
    if (up.get(key) !== tile || tile.dressed) return mesh.geometry.dispose();
    tile.dressed = { mesh, squares: [shape.parts] };
    tile.drawn.push({ mesh, laid: { corner: tile.corner, side: 512, across: 1, over: overhang.bodies, low: shape.low, high: shape.high }, stretches: [] });
    tile.group.add(mesh);
    arrange(tile);
    changed(true);
  }
  async function repaint(key: string, sharp: boolean) {
    const picture = await ask("paint", address(key), sharp ? coarse * 2 : coarse),
      tile = up.get(key);
    if (!tile) return picture.close();
    tile.sharp = sharp;
    show(tile.cover, picture);
    changed(false);
  }
  async function open(kind: Kind, i = 0, j = 0) {
    const plan = plans[kind],
      far = kind === "far",
      key = far ? "far" : keyOf(kind, i, j);
    const wide = far ? (phone ? 2048 : 4096) : kind === "near" ? coarse : 1024;
    const made = await ask("open", address(key), kind, {
      wide,
      high: Math.round((wide * plan.size[1]) / plan.size[0]),
      across: far ? farWide + 1 : undefined,
      every,
    });
    signal.throwIfAborted();
    const tile = build(kind, i, j, far ? (index.corner as Point) : [i * plan.size[0], j * plan.size[1]], made);
    for (const { kind: finer, i, j } of up.values()) {
      if (finer === "far" || finer === kind) continue;
      const at = place(finer, i, j);
      if (at.key === key) tile.replaced.add(at.square);
    }
    await poised(tile.group);
    signal.throwIfAborted();
    await breath().take();
    arrange(tile);
    up.set(key, tile);
    // Cars and lamps ask how high the ground is, which this tile knows from now on.
    if (tile.street) furnish(tile.street, free, { park, light });
    group.add(tile.group);
    relieve(tile, true);
    changed(kind === "near");
  }
  await open("far");

  const away = (kind: "near" | "middle", i: number, j: number, x: number, z: number) => {
    const size = sizeOf(kind);
    return Math.hypot(Math.max(0, i * size - x, x - (i + 1) * size), Math.max(0, j * size - z, z - (j + 1) * size));
  };
  /** Whether detailed parts of the city leave anything of a tile to be drawn. */
  const spared = (kind: "near" | "middle", i: number, j: number) => {
    const size = sizeOf(kind);
    for (let a = step / 2; a < size; a += 32) for (let b = step / 2; b < size; b += 32) if (!detailed.some(({ heights }) => owns(heights, i * size + a, j * size + b))) return true;
    return false;
  };
  let looked = "",
    opening = 0,
    around: { x: number; z: number; near: number; close: boolean } | undefined;
  const failed = new Set<string>(),
    coming = new Set<string>();
  function wanted(kind: "near" | "middle", x: number, z: number, far: number) {
    const size = sizeOf(kind),
      found: { kind: "near" | "middle"; i: number; j: number; away: number }[] = [];
    for (let i = Math.floor((x - far) / size); i * size < x + far; i++)
      for (let j = Math.floor((z - far) / size); j * size < z + far; j++) {
        const d = away(kind, i, j, x, z);
        if (d < far && listed[kind].has(`${i}_${j}`) && spared(kind, i, j)) found.push({ kind, i, j, away: d });
      }
    return found.sort((a, b) => a.away - b.away);
  }
  let queue: ReturnType<typeof wanted> = [];
  /** What the tiles around the viewer still lack or have too much of, the nearest first. */
  function lacking() {
    if (!around) return;
    const { x, z, close } = around;
    let first: { key: string; away: number; bring: () => Promise<unknown> } | undefined;
    for (const [key, tile] of up) {
      if (tile.kind !== "near") continue;
      const far = close ? away("near", tile.i, tile.j, x, z) : Infinity;
      if (far > care.dress * 1.4) undress(tile);
      if (tile.wood) {
        const { mesh } = tile.wood,
          fine = mesh.geometry === boughs.geometry;
        if (far < care.boughs && !fine) mesh.geometry = boughs.geometry;
        else if (far > care.boughs * 1.4 && fine) mesh.geometry = crown.geometry;
      }
      const sharp = far < care.paint || (tile.sharp && far < care.paint * 1.4);
      const bring = far < care.dress && !tile.dressed ? () => dress(key) : sharp !== tile.sharp ? () => repaint(key, sharp) : undefined;
      if (bring && !coming.has("care " + key) && !failed.has("care " + key) && far < (first?.away ?? Infinity) + 1) first = { key: "care " + key, away: far, bring };
    }
    return first;
  }
  function next() {
    while (opening < 2) {
      const one = queue.shift();
      if (!one) {
        const lack = lacking();
        if (lack) begin(lack.key, lack.bring());
        return;
      }
      const key = keyOf(one.kind, one.i, one.j);
      if (up.has(key) || coming.has(key) || failed.has(key)) continue;
      begin(key, open(one.kind, one.i, one.j));
    }
  }
  function begin(key: string, work: Promise<unknown>) {
    opening++;
    coming.add(key);
    work
      .catch((error) => {
        failed.add(key);
        if (!signal.aborted) console.warn(`A part of the island is missing: ${key}`, error);
      })
      .finally(() => {
        opening--;
        coming.delete(key);
        if (!signal.aborted) next();
      });
  }
  function tend() {
    if (!around) return;
    const { x, z, near } = around;
    queue = [...(near ? wanted("near", x, z, near) : []), ...wanted("middle", x, z, reach.middle)];
    // What was left behind goes first, so that both never count at once.
    for (const [key, { kind, i, j }] of [...up])
      if (kind !== "far" && (away(kind, i, j, x, z) > (kind === "near" ? near * 1.3 : reach.middle * 1.2) || !spared(kind, i, j))) {
        drop(key);
        changed(false);
      }
    next();
  }
  /** The finest tile that stands at a place. */
  const tileAt = (x: number, z: number) =>
    up.get(keyOf("near", Math.floor(x / 512), Math.floor(z / 512))) ?? up.get(keyOf("middle", Math.floor(x / 2048), Math.floor(z / 2048))) ?? up.get("far");
  const nearAt = (x: number, z: number) => up.get(keyOf("near", Math.floor(x / 512), Math.floor(z / 512)));
  const on = (x: number, z: number) => listed.near.has(`${Math.floor(x / 512)}_${Math.floor(z / 512)}`);
  /** The buildings of a tile by the squares they lie in. */
  function squaresOf(tile: Up) {
    if (tile.squares) return tile.squares;
    const squares = (tile.squares = new Map<string, number[]>()),
      { x, z, rings, corners, home, touch } = tile.outlines!,
      known = quarters();
    let ring = 0,
      at = 0;
    for (let b = 0; b < rings.length; b++) {
      let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = at; k < at + corners[ring]; k++) {
        [x0, x1] = [Math.min(x0, x[k]), Math.max(x1, x[k])];
        [z0, z1] = [Math.min(z0, z[k]), Math.max(z1, z[k])];
      }
      if (!ownerOf(home[b], touch[b], known))
        for (let i = Math.floor(x0 / 10 / cell); i <= Math.floor(x1 / 10 / cell); i++)
          for (let j = Math.floor(z0 / 10 / cell); j <= Math.floor(z1 / 10 / cell); j++) {
            const list = squares.get(i + " " + j);
            if (list) list.push(ring, at);
            else squares.set(i + " " + j, [ring, at]);
          }
      for (let r = 0; r < rings[b]; r++) at += corners[ring++];
    }
    return squares;
  }

  let lettered: { now: string; names: Candidates[] } = { now: "", names: [] },
    learnt: Promise<ReturnType<typeof gazetteer>> | undefined;
  return {
    group,
    /** The number of a quarter by the name the city gives it. */
    quarter: (name: string) => index.quarters.indexOf(name) + 1,
    /** The parts of the city that stand in detail from now on. */
    detail(now: Detailed[]) {
      const before = detailed;
      detailed = now;
      rim();
      const other = [...before, ...now].filter((one) => before.includes(one) !== now.includes(one));
      for (const tile of up.values()) if (other.some(({ heights }) => touches(heights, ...tile.corner, ...(plans[tile.kind].size as Point)))) {
        arrange(tile);
        if (tile.street) furnish(tile.street, free, { park, light });
      }
      looked = "";
      changed(true);
    },
    /** Has the tiles around a viewer come, and those left behind go. */
    follow(x: number, z: number, range: number) {
      const now = [Math.round(x / 64), Math.round(z / 64), range < 1200, range < care.range].join();
      if (now === looked) return;
      looked = now;
      around = { x, z, near: range < 1200 ? reach.near : 0, close: range < care.range };
      tend();
    },
    /** Leaves out what a look does not reach within so many metres. Holds until the next one. */
    look(sight: Look, far: number) {
      seen = { sight, far };
      for (const tile of up.values()) pick(tile);
    },
    ground(x: number, z: number) {
      const tile = tileAt(x, z)!;
      return levelAt({ heights: tile.level } as Tile, plans[tile.kind], x - tile.corner[0], z - tile.corner[1]);
    },
    on,
    /** The rectangle around the whole island. */
    bounds: { west: index.corner[0], north: index.corner[1], east: index.corner[0] + farWide * index.farStep, south: index.corner[1] + farDeep * index.farStep },
    /** Whether nobody can go there: open water, or the end of the island. */
    closed(x: number, z: number) {
      if (!on(x, z)) return true;
      const tile = nearAt(x, z);
      if (!tile?.outlines) return false;
      if (!tile.shores) {
        const { waterRings, waterX, waterZ } = tile.outlines;
        let at = 0;
        tile.shores = Array.from(waterRings, (many) => {
          at += many;
          return Array.from({ length: many }, (_, k): Point => [waterX[at - many + k] / 10, waterZ[at - many + k] / 10]);
        });
      }
      return inside([x - tile.corner[0], z - tile.corner[1]], tile.shores);
    },
    /** The buildings that may cover a place. The same one is always the same object. */
    near(x: number, z: number): Standing[] {
      const tile = nearAt(x, z);
      if (!tile?.outlines) return [];
      const [u, v] = tile.corner,
        found = squaresOf(tile).get(Math.floor((x - u) / cell) + " " + Math.floor((z - v) / cell)) ?? [];
      const all: Standing[] = [];
      for (let k = 0; k < found.length; k += 2) {
        const [ring, at] = [found[k], found[k + 1]];
        let one = tile.known.get(ring);
        if (!one) {
          const { corners, x: xs, z: zs } = tile.outlines;
          one = { rings: [Array.from({ length: corners[ring] }, (_, n): Point => [u + xs[at + n] / 10, v + zs[at + n] / 10])] };
          tile.known.set(ring, one);
        }
        all.push(one);
      }
      return all;
    },
    /** The trees and lamps in a square of so many metres, as a car meets them, once their tile is there. */
    posts(i: number, j: number, size: number): Post[] | undefined {
      const middle: Point = [(i + 0.5) * size, (j + 0.5) * size];
      if (on(...middle) && !nearAt(...middle) && spared("near", ...(middle.map((v) => Math.floor(v / 512)) as Point))) return;
      const found: Post[] = [];
      const [u, v] = [
        [i * size, (i + 1) * size],
        [j * size, (j + 1) * size],
      ];
      for (const tile of new Set(u.flatMap((x) => v.map((z) => nearAt(x, z))))) {
        for (const [x, z] of tile?.street?.lit ?? []) if (x >= u[0] && x < u[1] && z >= v[0] && z < v[1]) found.push([x, z, 0.12]);
        if (!tile?.wood) continue;
        const { array } = tile.wood.mesh.instanceMatrix;
        for (let k = 0; k < tile.wood.mesh.count; k++) {
          const x = tile.corner[0] + array[k * 16 + 12],
            z = tile.corner[1] + array[k * 16 + 14];
          if (x >= u[0] && x < u[1] && z >= v[0] && z < v[1]) found.push([x, z, trunkOf(array[k * 16 + 5] / 0.74)]);
        }
      }
      return found;
    },
    /** The borough or town that a place is in. */
    place: placeAt,
    /** The names of the streets within so many metres of a place. The same list for as long as nothing changes. */
    names(x: number, z: number, room: number) {
      const here = [...up.values()].filter((tile) => tile.street && away("near", tile.i, tile.j, x, z) < room);
      const now = [...here.map(({ i, j }) => i + "_" + j), ...detailed.map(({ quarter }) => quarter)].join();
      if (now !== lettered.now)
        lettered = {
          now,
          names: merged(here.map(({ street }) => street!.names.map(({ anchors, ...one }) => ({ ...one, anchors: anchors.filter((anchor) => free(...middleOf(anchor))) })))),
        };
      return lettered.names;
    },
    /** Learns the streets and house numbers of the island, for whoever searches. */
    learn: () => (learnt ??= fetch(folder + "/streets.bin", { signal }).then(unpacked).then((rows) => gazetteer(rows, placeAt.all))),
    /** Whether something is still on its way. */
    waiting: () => opening > 0 || queue.length > 0,
    tiles: () => [...up.keys()],
  };
}
export type OpenCity = Awaited<ReturnType<typeof openCity>>;
