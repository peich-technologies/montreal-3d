import * as T from "three";
import type { Point } from "../geo.ts";
import { flyOn, launch, piece, placed, type Piece, type Vec } from "./tumbling.ts";
import type { Fall } from "./falling.ts";
import type { Broken } from "./strength.ts";

type Numbers = Float32Array;
/** A part of a heap: where its points and corners start, and how many there are. */
type Lot = {
  heap: Heap;
  at: number;
  many: number;
  /** Hears that its room went to something else. */
  lost?: () => void;
};
type Motion = {
  lot: Lot;
  /** The points and the normals, measured from where they are moved from. */
  points: Numbers;
  normals: Numbers;
  /** Moves them on, and says whether they still move. */
  go(dt: number): boolean;
};

const points = (room: number, size: number) => new T.BufferAttribute(new Float32Array(room * size), size).setUsage(T.DynamicDrawUsage);
/**
 * One drawing for all that lies about of one material. Its points are moved by hand, so what
 * lies still costs nothing and everything together is a single thing to draw.
 */
class Heap extends T.Mesh<T.BufferGeometry, T.Material> {
  /** Parts in the order in which they came, over a ring of points. */
  lots: Lot[] = [];
  private next = 0;
  private readonly room: number;
  constructor(
    material: T.Material,
    pattern: T.BufferGeometry,
    room: number,
    shadow: boolean,
  ) {
    const g = new T.BufferGeometry();
    // One point of each kind is enough to ready the material. The rest comes with the first part.
    for (const [name, a] of Object.entries(pattern.attributes)) g.setAttribute(name, points(1, a.itemSize));
    super(g, material);
    this.room = room;
    // What it holds lies wherever the car went.
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);
    this.frustumCulled = false;
    this.castShadow = shadow;
    this.receiveShadow = true;
    this.visible = false;
  }
  /** Finds room for so many points, which the oldest give up when there is none. */
  take(many: number): Lot | undefined {
    if (many > this.room) return;
    const { attributes } = this.geometry;
    if (attributes.position.count < this.room)
      for (const [name, a] of Object.entries(attributes)) this.geometry.setAttribute(name, points(this.room, a.itemSize));
    if (this.next + many > this.room) this.next = 0;
    const from = this.next,
      to = from + many;
    for (const lot of this.lots.filter((l) => l.at < to && l.at + l.many > from)) {
      this.drop(lot);
      lot.lost?.();
    }
    const lot: Lot = { heap: this, at: from, many };
    this.lots.push(lot);
    this.next = to;
    this.visible = true;
    this.extend();
    return lot;
  }
  drop(lot: Lot) {
    const i = this.lots.indexOf(lot);
    if (i < 0) return;
    this.lots.splice(i, 1);
    const { position } = this.geometry.attributes as Record<string, T.BufferAttribute>;
    (position.array as Numbers).fill(0, lot.at * 3, (lot.at + lot.many) * 3);
    this.sent(position, lot);
    this.visible = this.lots.length > 0;
    this.extend();
  }
  has = (lot: Lot) => this.lots.includes(lot);
  sent(a: T.BufferAttribute, { at, many }: Lot) {
    a.addUpdateRange(at * a.itemSize, many * a.itemSize);
    a.needsUpdate = true;
  }
  private extend() {
    this.geometry.setDrawRange(0, this.lots.reduce((n, l) => Math.max(n, l.at + l.many), 0));
  }
}

const flat = (shape: T.BufferGeometry) => (shape.index ? shape.toNonIndexed() : shape);
/** The numbers of an attribute as a shader reads them. Colours are often kept as bytes that stand for shares. */
const read = (a: T.BufferAttribute | T.InterleavedBufferAttribute) =>
  a.normalized
    ? Float32Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize))
    : (a.array as Numbers);

/** What is to be drawn of something broken: its material and its shape as it stood in the world. */
export type Part = { material: T.Material; shape: T.BufferGeometry };
/** A bay that still stands beside a hole: from its fixed post to the torn end, and how far it leans. */
export type Lean = { from: Point; to: Point; angle: number; way: Point; at: number };

/**
 * Everything broken that flies about, lies on the ground or leans over. A part keeps the look it had
 * while it stood, because it is drawn with the same material.
 */
export function rubble(
  phone: boolean,
  ground: (x: number, z: number) => number,
  luck: () => number = Math.random,
  /** How high the ground or whatever lies on it is, and how far a house is that way. */
  under: { level: (x: number, z: number) => number; wall: (from: Point, way: Point, reach: number) => number } = {
    level: ground,
    wall: () => Infinity,
  },
) {
  const group = new T.Group();
  const heaps = new Map<T.Material, Heap>();
  let moving: Motion[] = [];
  // Points that a heap of one material holds, and pieces that may be in the air together.
  const room = phone ? 9000 : 24000,
    most = phone ? 40 : 90;
  function heapOf({ material, shape }: Part) {
    let heap = heaps.get(material);
    if (!heap) {
      heap = new Heap(material, shape, room, !material.transparent);
      heaps.set(material, heap);
      group.add(heap);
    }
    return heap;
  }
  /** Writes the numbers of a part into its heap. */
  function lay(part: Part): { lot: Lot; shape: T.BufferGeometry } | undefined {
    const shape = flat(part.shape),
      many = shape.attributes.position.count;
    if (!many) return;
    const heap = heapOf({ ...part, shape }),
      lot = heap.take(many);
    if (!lot) return;
    for (const [name, a] of Object.entries(heap.geometry.attributes)) {
      const given = shape.attributes[name];
      if (given) (a.array as Numbers).set(read(given), lot.at * a.itemSize);
      heap.sent(a as T.BufferAttribute, lot);
    }
    return { lot, shape };
  }
  function write({ lot, points, normals }: Motion, move: (p: Vec, i: number, to: Vec) => void, turn?: (n: Vec, to: Vec) => void) {
    const { position, normal } = lot.heap.geometry.attributes as Record<string, T.BufferAttribute>;
    const own: Vec = [0, 0, 0],
      to: Vec = [0, 0, 0],
      places = position.array as Numbers,
      faces = turn && (normal?.array as Numbers | undefined);
    for (let i = 0; i < lot.many; i++) {
      const at = (lot.at + i) * 3;
      own[0] = points[3 * i];
      own[1] = points[3 * i + 1];
      own[2] = points[3 * i + 2];
      move(own, i, to);
      places[at] = to[0];
      places[at + 1] = to[1];
      places[at + 2] = to[2];
      if (!faces) continue;
      own[0] = normals[3 * i];
      own[1] = normals[3 * i + 1];
      own[2] = normals[3 * i + 2];
      turn!(own, to);
      faces[at] = to[0];
      faces[at + 1] = to[1];
      faces[at + 2] = to[2];
    }
    lot.heap.sent(position, lot);
    if (faces) lot.heap.sent(normal, lot);
  }
  const origin: Vec = [0, 0, 0];

  return Object.assign(group, {
    /** Readies a material, so that the first break with it costs nothing extra. */
    expect(part: Part) {
      heapOf({ ...part, shape: flat(part.shape) });
    },
    /** Shows something as it stood. */
    put: (part: Part) => lay(part)?.lot,
    drop(lot: Lot) {
      lot.heap.drop(lot);
    },
    /** Sends a part flying before the car that broke it. `heading` is the way its length runs, `weight` is in tonnes. */
    fling(part: Part, heading: number, { by, hard }: Pick<Broken, "by" | "hard">, lively = 1, weight = 0) {
      const laid = lay(part);
      if (!laid) return;
      const { lot, shape } = laid;
      const points = Float32Array.from(shape.attributes.position.array),
        normals = Float32Array.from(shape.attributes.normal ? read(shape.attributes.normal) : []);
      // Its own axes: along the length, up and across.
      const c = Math.cos(heading),
        s = Math.sin(heading);
      const back = (a: Numbers) => {
        for (let i = 0; i < a.length; i += 3) {
          const [x, z] = [a[i], a[i + 2]];
          a[i] = x * c - z * s;
          a[i + 2] = x * s + z * c;
        }
      };
      back(points);
      back(normals);
      const low: Vec = [Infinity, Infinity, Infinity],
        high: Vec = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < points.length; i++) {
        low[i % 3] = Math.min(low[i % 3], points[i]);
        high[i % 3] = Math.max(high[i % 3], points[i]);
      }
      const middle = low.map((v, i) => (v + high[i]) / 2),
        half = low.map((v, i) => Math.max(0.015, (high[i] - v) / 2)) as Vec;
      for (let i = 0; i < points.length; i++) points[i] -= middle[i % 3];
      const [u, y, w] = middle,
        body: Piece = piece([u * c + w * s, y, -u * s + w * c], half, heading);
      launch(body, by, hard, luck, weight);
      for (let i = 0; i < 3; i++) body.spin[i] *= lively;
      if (moving.length >= most) settle(moving[0]);
      const one: Motion = {
        lot,
        points,
        normals,
        go(dt) {
          const goes = flyOn(body, dt, ground(body.at[0], body.at[2]) + 0.01);
          const turned = { at: origin, turn: body.turn };
          write(one, (p, _, to) => placed(body, p, to), (n, to) => placed(turned, n, to));
          return goes;
        },
      };
      moving.push(one);
    },
    /** Shows a bay beside a hole that is pulled along by its torn end. Returns it, so that it can be dropped. */
    lean(part: Part, { from, to, angle, way, at }: Lean) {
      const laid = lay(part);
      if (!laid) return;
      const { lot, shape } = laid;
      const points = Float32Array.from(shape.attributes.position.array),
        length2 = (to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2 || 1;
      const foot = ground((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
      let age = at;
      const one: Motion = {
        lot,
        points,
        normals: points,
        go(dt) {
          age += dt;
          // It swings past where it stays and comes back.
          const t = Math.min(1, age / 0.55),
            reach = angle * (1 - (1 - t) ** 3 * Math.cos(t * 5));
          write(one, (p, _, out) => {
            const share = Math.max(0, Math.min(1, ((p[0] - from[0]) * (to[0] - from[0]) + (p[2] - from[1]) * (to[1] - from[1])) / length2));
            const a = reach * share ** 1.4,
              high = p[1] - foot;
            out[0] = p[0] + way[0] * (Math.sin(a) * high + a * 0.12);
            out[1] = foot + high * Math.cos(a) + 0.02 * Math.sin(a);
            out[2] = p[2] + way[1] * (Math.sin(a) * high + a * 0.12);
          });
          return t < 1;
        },
      };
      moving.push(one);
      if (at > 0.55) settle(one);
      return lot;
    },
    /**
     * Has something tall fall over its foot, or lean on it. Returns its parts, so that they can be
     * dropped. `moved` hears of every move.
     */
    topple(parts: Part[], fall: Fall, moved?: () => void) {
      const wall = () => under.wall([fall.foot[0], fall.foot[2]], fall.way, fall.tall);
      let goes = true;
      return parts.flatMap((part, i) => {
        const laid = lay(part);
        if (!laid) return [];
        const { lot, shape } = laid;
        const one: Motion = {
          lot,
          points: Float32Array.from(shape.attributes.position.array),
          normals: Float32Array.from(shape.attributes.normal ? read(shape.attributes.normal) : []),
          go(dt) {
            // The first part moves the whole.
            if (!i) goes = fall.go(dt, under.level, wall);
            write(one, (p, _, to) => fall.carry(p, to), (n, to) => fall.face(n, to));
            if (!i) moved?.();
            return goes;
          },
        };
        moving.push(one);
        return [lot];
      });
    },
    /** Goes on for a moment. Says how many pieces came to rest, or nothing while none moved. */
    advance(dt: number) {
      if (!moving.length) return;
      const before = moving.length;
      moving = moving.filter((one) => one.lot.heap.has(one.lot) && one.go(dt));
      return before - moving.length;
    },
    /** How many pieces move. */
    moving: () => moving.length,
    /** Everything is cleared away. */
    clear() {
      moving = [];
      for (const heap of heaps.values()) for (const lot of [...heap.lots]) heap.drop(lot);
    },
    /** Clears away what is of other materials than these. */
    keep(materials: ReadonlySet<T.Material>) {
      for (const [material, heap] of heaps) {
        if (materials.has(material)) continue;
        heap.lots = [];
        heap.removeFromParent();
        heap.geometry.dispose();
        heaps.delete(material);
      }
    },
    dispose() {
      for (const heap of heaps.values()) heap.geometry.dispose();
    },
  });
  /** Brings a piece to where it ends, at once. */
  function settle(one: Motion) {
    for (let i = 0; i < 600 && one.go(1 / 30); i++);
    moving = moving.filter((m) => m !== one);
  }
}
export type Rubble = ReturnType<typeof rubble>;
export type { Lot };
