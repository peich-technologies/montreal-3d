import * as T from "three";
import type { Chores } from "./chores.ts";
import type { Breakables, Breaker } from "./driving/breaking.ts";
import type { Broken } from "./driving/strength.ts";
import { fuelSolids, type FuelStation, type FuelThing } from "./fuelPlan.ts";
import { cutOut, fromAfar, fuelSheet, station, type Built } from "./fuelShapes.ts";
import type { Reflections } from "./reflections";
import { keepShape } from "./uploads.ts";
import { weathered } from "./weathered.ts";

type Near = Built & { mesh: T.Mesh<T.BufferGeometry>; order: ArrayLike<number> };

/** What all stations are drawn with. Whoever makes it lets go of it. */
export function forecourtLook(snow: { value: number }, mirror: Pick<Reflections, "use">, phone: boolean) {
  const map = fuelSheet(phone);
  const material = weathered(mirror.use(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, map })), snow);
  material.shadowSide = T.DoubleSide;
  return {
    material,
    dispose() {
      material.dispose();
      map.dispose();
    },
  };
}

/** The fuel stations: each with its canopy, pumps, shop and price sign, built as someone comes near. */
export function forecourts(
  fuelStations: readonly FuelStation[],
  ground: (x: number, z: number) => number,
  /** Whether the ground there is painted with the streets. */
  paved: (x: number, z: number) => boolean,
  snow: { value: number },
  mirror: Pick<Reflections, "use">,
  phone: boolean,
  work: Chores,
  /** What the stations of several lists share. */
  shared?: ReturnType<typeof forecourtLook>,
) {
  const group = new T.Group();
  const look = shared ?? forecourtLook(snow, mirror, phone),
    { material } = look;
  const reach = phone ? 240 : 420;
  const near = new Map<FuelStation, Near | "coming">();
  // What was knocked over stands here no more.
  const gone = new Set<FuelThing>();
  let afar: { mesh: T.Mesh<T.BufferGeometry>; signs: ReturnType<typeof fromAfar>["signs"]; order: ArrayLike<number> } | undefined;

  function meshOf(shape: T.BufferGeometry, name: string) {
    const mesh = new T.Mesh(keepShape(shape), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name;
    group.add(mesh);
    return mesh;
  }
  /** Leaves a part out of a shape, or puts it back. */
  function show({ mesh, order }: { mesh: T.Mesh<T.BufferGeometry>; order: ArrayLike<number> }, piece: readonly [number, number] | undefined, on: boolean) {
    if (!piece) return;
    const index = mesh.geometry.index!;
    for (let i = piece[0]; i < piece[0] + piece[1]; i++) index.array[i] = on ? order[i] : 0;
    index.needsUpdate = true;
  }
  /** Puts the simple shapes in their places, on ground that is known by now. */
  function survey() {
    if (afar) {
      afar.mesh.geometry.dispose();
      group.remove(afar.mesh);
    }
    const { shape, signs } = fromAfar(fuelStations, ground);
    afar = { mesh: meshOf(shape, "fuel stations"), signs, order: shape.index!.array.slice() };
    for (const s of fuelStations) for (const thing of gone) if (thing.kind === "sign" && thing.x === s.sign?.[0]) show(afar, signs.get(s), false);
  }
  survey();
  function* build(s: FuelStation) {
    if (near.get(s) !== "coming") return;
    const built = yield* station(s, ground, paved(s.x, s.z));
    // Whoever left meanwhile needs it no more.
    if (near.get(s) !== "coming") return built.shape.dispose();
    const mesh = meshOf(built.shape, `fuel station ${s.address}`);
    mesh.position.set(s.x, built.level, s.z);
    mesh.updateMatrixWorld();
    const made = { ...built, mesh, order: built.shape.index!.array.slice() };
    near.set(s, made);
    for (const [thing, piece] of built.pieces) if (gone.has(thing)) show(made, piece, false);
  }
  function drop(s: FuelStation) {
    const made = near.get(s);
    near.delete(s);
    if (!made || made === "coming") return;
    group.remove(made.mesh);
    made.mesh.geometry.dispose();
  }
  function fell(breaker: Pick<Breaker, "fell" | "topple">, s: FuelStation, thing: FuelThing, one: Broken) {
    const there = () => {
      const made = near.get(s);
      return made === "coming" ? undefined : made;
    };
    const whole = {
      key: thing,
      parts: () => {
        const made = there();
        return made ? [{ material, shape: cutOut(made.shape, made.pieces.get(thing)!, made.order, made.mesh.position) }] : [];
      },
      show(on: boolean) {
        if (on) gone.delete(thing);
        else gone.add(thing);
        const made = there();
        if (made) show(made, made.pieces.get(thing), on);
        if (thing.kind === "sign" && afar) show(afar, afar.signs.get(s), on);
      },
    };
    if (thing.kind === "sign") breaker.topple({ ...whole, foot: [thing.x, ground(thing.x, thing.z), thing.z], tall: 5.6 }, one);
    else breaker.fell({ ...whole, heading: thing.heading }, one);
  }
  return Object.assign(group, {
    /** Pumps, bollards, bins and signs give way. The canopy's columns and the shop do not. */
    breakables(breaker: Pick<Breaker, "fell" | "topple">): Breakables {
      return {
        ...fuelSolids((s, thing) => (one) => fell(breaker, s, thing, one), fuelStations),
        samples: [{ material, shape: cutOut(afar!.mesh.geometry, [0, 3], afar!.order, group.position) }],
      };
    },
    /** Builds what is near an eye that moved on, and lets go of what is far behind. */
    follow(eye: T.Vector3) {
      for (const s of fuelStations) {
        const away = Math.hypot(s.x - eye.x, s.z - eye.z, Math.max(0, eye.y - 60));
        if (away < reach && !near.has(s)) {
          near.set(s, "coming");
          work.give(`station ${s.address}`, build(s));
        } else if (away > reach * 1.5 && near.has(s)) drop(s);
      }
    },
    /** The ground beyond the detailed map is known only later. */
    settle() {
      survey();
      for (const s of [...near.keys()]) if (!paved(s.x, s.z)) drop(s);
    },
    dispose() {
      afar?.mesh.geometry.dispose();
      for (const s of [...near.keys()]) drop(s);
      if (!shared) look.dispose();
    },
  });
}
export type Forecourts = ReturnType<typeof forecourts>;
