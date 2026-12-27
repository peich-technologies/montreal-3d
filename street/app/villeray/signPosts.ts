import type { Kit, Stuff, Vec } from "./kit";
import { busStack } from "./busSign";
import { walkingOnly } from "./bustle/lights.ts";
import { allWayStops, crossingsOf, nearestCrossing, oneWayAt, type AllWay } from "./crossroads";
import { post } from "./furniture";
import { plate, plateStrips } from "./nameplates";
import type { Placards } from "./placards";
import type { Outfit } from "./streetOutfit";
import type { Surface } from "./roadworks";
import type { Beyond } from "./beyond";

/** Signs that street photos show, and what calls at each bus stop. */
export type Wayside = {
  signs: [x: number, z: number, on: "own" | "lamps" | "poles" | "signals", hung: [face: string, heading: number][]][];
  boards: [x: number, z: number, heading: number, face: string][];
  lines: [x: number, z: number, ...calls: string[]][];
};
/** A plate that sticks out from its post along its street, and the way of the traffic there. */
type Flag = { name: string; out: number; way?: number };
type NamePost = { at: [number, number]; on: "own" | "lamp" | "signal"; flags: Flag[] };
export type SignPlan = {
  names: NamePost[];
  tabs: Map<readonly number[], AllWay>;
  calls: Map<readonly number[], string[]>;
  signs: Wayside["signs"];
  boards: Wayside["boards"];
  /** Posts that only carry signs. */
  posts: [number, number][];
};

type Row = readonly number[];
/** The nearest row within `reach` of a place. */
function nearest<R extends readonly (number | string)[]>(rows: readonly R[], x: number, z: number, reach: number) {
  let best: R | undefined;
  for (const r of rows) {
    const d = Math.hypot((r[0] as number) - x, (r[1] as number) - z);
    if (d < reach) [best, reach] = [r, d];
  }
  return best;
}

/** Metres within which two posts with the same names mark one corner, and the cosine from which two plates lie over each other. */
const oneCorner = 2,
  sameWay = Math.cos(0.35),
  /** Metres from a post to the middle of its plate. */
  plateAt = 0.55;
/** Whether two plates, each by its post and the way it sticks out, hang in one plane over the same place. */
const overlie = ([[x, z], out]: [at: readonly [number, number], out: number], [[u, v], other]: [at: readonly [number, number], out: number]) =>
  Math.abs(Math.sin(out - other)) < Math.sin(0.35) && Math.hypot(x + Math.cos(out) * plateAt - u - Math.cos(other) * plateAt, z - Math.sin(out) * plateAt - v + Math.sin(other) * plateAt) < 0.45;
/**
 * Works out what hangs where, from what stands on the streets. A crossing on the edge of the map has
 * streets and stops of the next one.
 */
export function signPlan(life: Pick<Outfit, "names" | "plates" | "signals" | "lamps" | "stops" | "buses"> & Pick<Surface, "axes">, wayside: Wayside, beyond: Pick<Beyond, "axes" | "stops"> = { axes: [], stops: [] }): SignPlan {
  const crossings = crossingsOf([...life.axes, ...beyond.axes]);
  const tabs: SignPlan["tabs"] = new Map(),
    calls: SignPlan["calls"] = new Map();
  const tabsOf = allWayStops([...life.stops, ...beyond.stops], crossings);
  life.stops.forEach((stop, i) => tabsOf[i] && tabs.set(stop, tabsOf[i]));
  for (const stop of life.buses) {
    const found = nearest(wayside.lines, stop[0], stop[1], 3);
    if (found) calls.set(stop, found.slice(2) as string[]);
  }
  // A post with only a walking signal is too short for the names of the streets.
  const lights = life.signals.filter((signal) => !walkingOnly(signal));
  const all = life.plates.map(([x, z, a, turnA, b, turnB]): NamePost => {
    // Plates hang on what the corner has: a signal, the post of a stop sign, a lamp.
    const signal = nearest<Row>(lights, x, z, 2.6),
      stop = signal ? undefined : nearest<Row>(life.stops, x, z, 2.2),
      lamp = signal || stop ? undefined : nearest<Row>(life.lamps, x, z, 3);
    const spot = signal ?? stop ?? lamp ?? [x, z];
    const crossing = nearestCrossing(crossings, [x, z], 30);
    const flags = [[a, turnA], [b, turnB]].map(([name, turn]): Flag => {
      // Away from the houses, over the corner.
      const ahead = !crossing || (crossing.at[0] - spot[0]) * Math.cos(turn) - (crossing.at[1] - spot[1]) * Math.sin(turn) > 0;
      return { name: life.names[name], out: ahead ? turn : turn + Math.PI, way: crossing && oneWayAt(crossing, turn) };
    });
    // Streets that go nearly the same way, such as the two halves of one, would hang in one plane.
    const [first, second] = flags;
    if (Math.cos(first.out - second.out) > sameWay) second.out += Math.PI;
    return { at: [spot[0], spot[1]], on: signal ? "signal" : lamp ? "lamp" : "own", flags };
  });
  // Where a crossing is drawn as two, both have plates for the corner that they share. Each street is named once there.
  const names: NamePost[] = [];
  for (const { flags, ...post } of all) {
    const beside = names.filter(({ at }) => Math.hypot(at[0] - post.at[0], at[1] - post.at[1]) < oneCorner);
    const own: Flag[] = [];
    for (const flag of flags) {
      if (beside.some((other) => other.flags.some(({ name }) => name === flag.name))) continue;
      const free = [flag.out, flag.out + Math.PI].find((out) => ![...beside, { at: post.at, flags: own }].some(({ at, flags }) => flags.some((other) => overlie([post.at, out], [at, other.out]))));
      own.push(free === undefined ? flag : { ...flag, out: free });
    }
    if (own.length) names.push({ ...post, flags: own });
  }
  return {
    names,
    tabs,
    calls,
    signs: wayside.signs,
    boards: wayside.boards,
    posts: [
      ...names.filter((n) => n.on === "own").map((n) => n.at),
      ...wayside.signs.filter((s) => s[2] === "own").map(([x, z]): [number, number] => [x, z]),
      ...wayside.boards.map(([x, z]): [number, number] => [x, z]),
    ],
  };
}

const steel: Stuff = { colour: "#8a8f91", rough: 0.45, metal: 0.6 },
  strap: Stuff = { colour: "#26282a", rough: 0.5, metal: 0.3 };
const sidesOf = (out: number) => [out + Math.PI / 2, out - Math.PI / 2];
const step = ([x, y, z]: Vec, heading: number, far: number): Vec => [x + Math.cos(heading) * far, y, z - Math.sin(heading) * far];
/** Whether someone who looks at a face finds the way `heading` on the right. */
const toRight = (facing: number, heading: number) => Math.sin(heading - facing) > 0;

/** The plates with the names of two streets, each along its own, and the arrows of one-way streets below. */
export function hangNames(kit: Kit, plates: Placards, { on, flags }: NamePost, fine: boolean) {
  const thick = on === "own" ? 0.03 : 0.075;
  const high = on === "signal" ? 5.12 : on === "lamp" ? 3.85 : 3.62;
  if (on === "own") post(kit, high + 0.14);
  // The post of a signal ends below the plates.
  if (on === "signal") kit.of(strap).tube([[0, 4.85, 0], [0, high + 0.12, 0]], 0.045, 6);
  const foot = kit.world([0, 0, 0]);
  for (const { name, out, way } of flags) {
    const hang = (y: number, long: number, draw: (c: Vec, facing: number) => void) => {
      const inner = thick + 0.05;
      const middle = step([foot[0], foot[1] + y, foot[2]], out, inner + long / 2);
      for (const facing of sidesOf(out)) draw(step(middle, facing, 0.006), facing);
      if (!fine) return;
      kit.of(strap);
      for (const v of [0.06, -0.06]) {
        const a: Vec = [0, y + v, 0],
          b = step(a, out, inner + 0.03);
        kit.tube([a, b], 0.011, 4);
      }
    };
    hang(high, plate.width, (c, facing) => {
      const right = facing + Math.PI / 2;
      // The post is on the left when the plate leads away to the right.
      for (const { part, from, to, mirrored } of plateStrips(plates.sizeOf(name)[0], toRight(facing, out)))
        plates.plate(step(c, right, (from + to - plate.width) / 2), facing, part === "name" ? name : part, { mirrored, size: [to - from, plate.height] });
    });
    if (way !== undefined) {
      const [long, tall] = plates.sizeOf("oneWay");
      hang(high - (plate.height + tall) / 2 - 0.04, long, (c, facing) =>
        plates.plate(c, facing, "oneWay", { mirrored: !toRight(facing, way) }),
      );
    }
  }
}

/** A sign that only one side can read, with its metal back. */
export function faceAt(plates: Placards, c: Vec, facing: number, name: string, mirrored = false) {
  plates.plate(c, facing, name, { mirrored });
  plates.back(step(c, facing, -0.005), facing + Math.PI, name);
}

/** What some signs carry below them, and which faces are others seen in a mirror. */
const composed: Record<string, [face: string, mirrored: boolean][]> = {
  bump: [["bump", false], ["bumpHere", false]],
  bumpLeft: [["bump", false], ["bumpHere", true]],
  keepRight: [["keepRight", false], ["hazard", false]],
  keepLeft: [["keepRight", true], ["hazard", true]],
};

/** Road signs on one post, the first on top. */
export function hangSigns(kit: Kit, plates: Placards, [, , on, hung]: Wayside["signs"][number], housing = 0) {
  const thick = on === "own" ? 0.03 : on === "poles" ? 0.16 : on === "lamps" ? 0.09 : 0.07;
  const foot = kit.world([0, 0, 0]);
  const facings: { facing: number; faces: [string, boolean][] }[] = [];
  for (const [name, facing] of hung) {
    const same = facings.find((f) => Math.cos(f.facing - facing) > 0.7) ?? facings[facings.push({ facing, faces: [] }) - 1];
    same.faces.push(...(composed[name] ?? [[name, false]]));
  }
  let top = 0;
  for (const { facing, faces } of facings) {
    // A board that marks an island stands low.
    let y = faces.some(([n]) => n === "hazard") ? 0.95 : 2.1;
    // Beside the housing of a signal, not before it.
    const beside = on === "signals" ? (toRight(facing, housing) ? -1 : 1) : 0;
    for (const [name, mirrored] of [...faces].reverse()) {
      const [w, h] = plates.sizeOf(name);
      const c = step([foot[0], foot[1] + y + h / 2, foot[2]], facing, beside ? 0.02 : thick + 0.012);
      faceAt(plates, beside ? step(c, facing + (beside * Math.PI) / 2, thick + 0.03 + w / 2) : c, facing, name, mirrored);
      y += h + 0.02;
    }
    top = Math.max(top, y);
  }
  if (on === "own") post(kit, top - 0.06);
}

/** The plate of a bus stop on its post, read from both sides. */
export function busPlate(kit: Kit, plates: Placards, calls: string[], heading: number) {
  const { tall, parts } = busStack(calls);
  const low = 2.05;
  post(kit, low + tall + 0.05, 0.035, steel);
  const [width] = plates.sizeOf("busHead");
  const foot = kit.world([0, 0, 0]);
  const middle = step(foot, heading + Math.PI, 0.05 + width / 2);
  for (const facing of sidesOf(heading))
    for (const { face, at } of parts) plates.plate(step([middle[0], foot[1] + low + at, middle[2]], facing, 0.005), facing, face);
  kit.of(steel);
  for (const v of [0.1, tall - 0.12]) kit.tube([[0, low + v, 0], [-0.1, low + v, 0]], 0.014, 5);
}

/** The board with the name of a park, hung from the arm of a black post. */
export function parkBoard(kit: Kit, plates: Placards, facing: number, name: string) {
  const [w, h] = plates.sizeOf(name);
  const black: Stuff = { colour: "#1d1f21", rough: 0.5 };
  kit.of(black).tube([[0, 0, 0], [0, 2.75, 0]], 0.055, 10);
  kit.tube([[0, 2.45, -0.25], [0, 2.45, w + 0.2]], 0.04, 8);
  for (const v of [0.25, w - 0.05]) kit.tube([[0, 2.45, v], [0, 2.32, v]], 0.012, 5);
  const c = kit.world([0, 2.32 - h / 2, 0.1 + w / 2]);
  for (const side of [facing, facing + Math.PI]) plates.plate(step(c, side, 0.012), side, name);
}
