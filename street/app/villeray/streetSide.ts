import type { Breakables, Breaker } from "./driving/breaking";
import { clearStops } from "./busStops";
import { lightThings, type Light, type Spot, type StreetThing } from "./driving/loose";
import { sidewalkThings } from "./driving/posts";
import { bikeStands, uprights, type Upright } from "./streetStands";
import * as T from "three";
import { breath } from "./breath";
import { perhaps, unpacked } from "./unpacked";
import type { Car, carFleet } from "./cars";
import { outfit, type Outfit, type Wiring } from "./streetOutfit";
import { signFaces } from "./placards";
import { signPlan, type Wayside } from "./signPosts";
import { nothingBeyond, withBeyond, type Beyond } from "./beyond";
import { roadworks, type Surface } from "./roadworks";
import type { pavingScans } from "../paving";
import type { Reflections } from "./reflections";
import { pavementHeight, sidewalkRise } from "./slabs";
import type { Chores } from "./chores";
import type { Crossings } from "./crossings";
import type { clearing } from "./clearing";
import type { Point } from "./geo";
import type { Contact } from "./contacts";
import { winterStreets } from "./winterStreets";
import { covers, type DrivenTown } from "./driving/town";
import type { Body } from "./driving/car";
import type { Signal } from "./bustle/lights";
import { cityLights } from "./cityLights";
import { stutters, type CityLamps, type Spill } from "./cityLamps";
import { bikeShare } from "./stations";
import { crowds, onGround, type Station } from "./stationPlan";
import { forecourts } from "./fuel";
import { carsAtPumps, lightsOf, noteDrawn, onEntrance, onForecourt, type FuelStation } from "./fuelPlan";
import { covers as onGrid, owns, type Heights } from "./grid";
import { areas, type Plot } from "./place";
import type { ZoneOutline } from "./zone";
import { worksOf, type SeasonWorks } from "./works/season";
import type { Worksite } from "./works/setup";
import { worksites, type Worksites } from "./works/worksites";
import type { Named } from "./works/places";

export type Life = Outfit &
  Surface & {
    cars: Car[];
    /** Posts that carry nothing but signs. */
    signs?: [x: number, z: number][];
  };
type Fleet = Awaited<ReturnType<typeof carFleet>>;
export type Cut = { axis: T.Vector4; span: T.Vector4 };
/** What all parts of the city share while their streets are furnished. */
export type StreetStage = {
  snow: { value: number };
  phone: boolean;
  mirror: Reflections;
  crossings: Crossings;
  /** The cars of the whole city. This part gives its own numbers there. */
  park(cars: Car[]): Promise<{ cars: Fleet; numbers: number[] }>;
  /** The light of all street lamps. */
  lamps: CityLamps;
  /** The height of the ground where no detailed map is. */
  outer(x: number, z: number): number;
  changed(shadows: boolean): void;
  /** Readies the programs of a part before it is shown. */
  poised(part: T.Object3D): Promise<void>;
};
/** Where the viewer is and what they look at. */
export type Outlook = {
  eye: T.Vector3;
  facing: T.Vector3;
  x: number;
  z: number;
  range: number;
  /** Metres that the detail lies ahead of the viewer. */
  lead: number;
  landed?: ReturnType<typeof clearing>;
};
/** From how far one sees what stands on the streets. */
export const close = 165;

/** Everything that stands or lies between the house fronts of one plot. Loads after the first view. */
export function streetSide(
  stage: StreetStage,
  plot: Plot,
  own: {
    heights: Heights;
    zone: Pick<ZoneOutline, "away">;
    stations: readonly Station[];
    fuelStations: readonly FuelStation[];
    /** What the streets are called, to find those that the city names. */
    names: Named[];
    /** Where the trees of the city grow. */
    trees: readonly (readonly number[])[];
    /** The driveways of the drawn homes. */
    cuts: Cut[];
    scans: ReturnType<typeof pavingScans>;
    pave(islands: Point[][][], gaps: Point[][][]): void;
  },
  work: Chores,
  signal: AbortSignal,
  /** Where the view starts, which then need not wait for the rest of the district. */
  first?: Point,
  painted = true,
) {
  const { snow, phone, mirror, crossings, changed, poised } = stage,
    { heights, zone, stations, fuelStations, names, trees, cuts, scans, pave } = own;
  const group = new T.Group();
  const ground = (x: number, z: number) => pavementHeight(heights, x, z);
  const kerb = (x: number, z: number) => ground(x, z) + sidewalkRise;
  /** Whether a place lies on the ground that this map knows in detail. */
  const detailed = (x: number, z: number) => onGrid(heights, x, z, 18);
  let things: ReturnType<typeof outfit> | undefined,
    road: ReturnType<typeof roadworks> | undefined,
    rented: ReturnType<typeof bikeShare> | undefined,
    pumps: ReturnType<typeof forecourts> | undefined,
    winter: ReturnType<typeof winterStreets> | undefined,
    yards: Worksites | undefined,
    lit: ReturnType<CityLamps["join"]> | undefined,
    solid: Life | undefined,
    beyond: Beyond | undefined,
    cars: Fleet | undefined;
  let numbers: number[] = [],
    restless: number[] = [],
    spilled: Spill[] = [],
    dark: Contact[] = [],
    under: Contact[] = [],
    loose: ReturnType<typeof lightThings> | undefined,
    listed: SeasonWorks | undefined,
    working: Worksite[] = [],
    snowy: boolean | undefined,
    view: Outlook | undefined;
  /** Builds what is near the viewer, or shows it. */
  function follow(at: Outlook) {
    if (signal.aborted) return;
    view = at;
    const { x, z, range, eye, facing, lead, landed } = at;
    rented?.follow(eye);
    pumps?.follow(eye);
    yards?.follow(eye);
    if (!things || !road) return;
    road
      .follow([x, z], range)
      ?.then((came) => came && !signal.aborted && changed(false))
      .catch((e) => console.warn("Marks on the streets unavailable", e));
    things.visible = road.details.visible = range < close;
    if (things.visible) road.focus(x, z);
    // Whoever drives gets what lies ahead in time.
    if (things.visible) things.focus(x + facing.x * lead, z + facing.z * lead, landed?.thing);
    if (winter) {
      if (things.visible) winter.focus(x, z);
      else winter.visible = false;
    }
  }
  let town: Pick<DrivenTown, "fence"> | undefined;
  const known = new Map<boolean, Promise<SeasonWorks>>();
  /** The works of the snowy or of the green streets, once they are set up. Says whether they are others than before. */
  async function dress(wintry: boolean, spared: (car: number) => boolean) {
    snowy = wintry;
    if (!solid || !cars || !beyond) return false;
    if (!known.has(wintry)) {
      const all = withBeyond(solid, beyond);
      const raised = covers(all.islands.map(([kerb]) => [kerb]));
      const where = { base: plot.base, origin: areas[0].origin, boroughs: plot.area.boroughs };
      known.set(wintry, worksOf(wintry, solid.axes, names, raised, where, zone, signal, [...uprights(all), ...[...trees, ...beyond.trees].map(([x, z]): Upright => [x, z, 0.3])], beyond));
    }
    const now = await known.get(wintry)!;
    if (!yards) {
      const made = await worksites(ground, snow, mirror, phone);
      if (signal.aborted) {
        made.dispose();
        return false;
      }
      await poised(made);
      if (yards) made.dispose();
      else group.add((yards = made));
    }
    if (signal.aborted || snowy !== wintry || listed === now) return false;
    listed = now;
    working = now.sites;
    yards.show(working, now.closed);
    town?.fence(yards.walls());
    const { fleet } = cars;
    // Those that made way for the other season's works stand in their places again first.
    cars.makeWay(plot.slug, [], []);
    const mine = new Set(numbers),
      taken = new Set(working.flatMap((w) => fleet.nearby(w.x, w.z, w.reach + 14)));
    cars.makeWay(
      plot.slug,
      [...taken].filter((n) => {
        const [x, , z] = fleet.row(n);
        return mine.has(n) && !spared(n) && yards!.clears(x, z);
      }),
      working.flatMap((w) => w.cars),
    );
    loose = lightThings(yards.light());
    under = yards.contacts();
    return true;
  }
  async function load() {
    const [file, faces, sights, around] = await Promise.all([
      fetch(plot.base + "/district/streetlife.bin", { signal }),
      signFaces(plot.base, phone, signal),
      perhaps(plot.base + "/signs/wayside.bin", signal).then((found): Wayside => found ?? { signs: [], boards: [], lines: [] }),
      perhaps(plot.base + "/district/beyond.bin", signal).then((found): Beyond => found ?? nothingBeyond()),
    ]);
    if (!file.ok) return;
    const life: Life = await unpacked(file);
    signal.throwIfAborted();
    // Their light takes a moment to work out, and a part without it is dark, so it goes first.
    lit = stage.lamps.join(life.lamps, fuelStations.flatMap(lightsOf));
    lit.spill(spilled);
    const turn = breath();
    const pause = async () => {
      if (!turn.due()) return;
      await turn.take();
      signal.throwIfAborted();
    };
    // A car never blocks the driveway of a drawn home.
    // Nor does one stand on the bank beside a sunken road.
    const steep = (x: number, z: number) =>
      Math.hypot(
        ground(x + 2, z) - ground(x - 2, z),
        ground(x, z + 2) - ground(x, z - 2),
      ) > 0.56;
    const fits = ([x, z, h]: Car) =>
        !steep(x, z) &&
        !crowds(x, z, h) &&
        !onForecourt(x, z, 1) &&
        !cuts.some(({ axis, span }) => {
          const u = (x - axis.x) * axis.z + (z - axis.y) * axis.w,
            v = (z - axis.y) * axis.z - (x - axis.x) * axis.w;
          return (
            Math.abs(u) < span.x + 2.3 &&
            v > 0 &&
            v < Math.max(span.z, span.w) + 3
          );
        });
    const free: Car[] = [];
    for (const car of life.cars) {
      if (fits(car)) free.push(car);
      await pause();
    }
    free.push(...carsAtPumps(fuelStations).filter(([x, z]) => detailed(x, z)));
    ({ cars, numbers } = await stage.park(free));
    restless = numbers.filter((_, i) => free[i][5]);
    signal.throwIfAborted();
    await pause();
    const plan = signPlan(life, sights, around);
    await pause();
    // Their plates are known by where the city says they are, and hang on wherever the posts go.
    clearStops(life.buses, life);
    await pause();
    const drives = [...cuts, ...around.cuts.map(({ axis, span }): Cut => ({ axis: new T.Vector4(...axis), span: new T.Vector4(...span) }))];
    things = outfit(life, { faces, plan }, ground, snow, mirror, phone, work, crossings);
    await pause();
    rented = bikeShare(stations, ground, snow, mirror, phone);
    await pause();
    pumps = forecourts(fuelStations, (x, z) => (detailed(x, z) ? ground : stage.outer)(x, z), detailed, snow, mirror, phone, work);
    await pause();
    const base = (
      rows: number[][],
      long: number,
      wide: number,
      strength: number,
      reach: number,
      rise = sidewalkRise,
    ) =>
      rows.map(([x, z, h = 0]) => [
        x,
        ground(x, z) + rise,
        z,
        h,
        long,
        wide,
        0,
        0,
        strength,
        reach,
      ]);
    dark = [
      ...base(life.lamps, 0.13, 0.13, 0.6, 0.2),
      ...base(life.signals, 0.12, 0.12, 0.6, 0.2),
      ...base(life.stops, 0.04, 0.04, 0.55, 0.12),
      ...base(life.poles, 0.16, 0.16, 0.6, 0.24, 0),
      ...base(life.hydrants, 0.13, 0.13, 0.65, 0.2),
      ...base(life.post, 0.26, 0.26, 0.7, 0.22),
      ...base(life.bins, 0.33, 0.27, 0.75, 0.2, 0.02),
    ];
    await pause();
    const cleared = cars!;
    winter = winterStreets(
      { ...withBeyond(life, around), others: around.axes },
      ground,
      (x, z) =>
        cleared
          .around(x, z, phone ? 75 : 115)
          .map((c) => [c[0], c[2], c[3], ...cleared.halves[Math.floor(c[4])]]),
      (x, z) =>
        onGround(x, z, 0.3, (s) => s.winter) ||
        onEntrance(x, z) ||
        drives.some(({ axis, span }) => {
          const u = (x - axis.x) * axis.z + (z - axis.y) * axis.w,
            v = (z - axis.y) * axis.z - (x - axis.x) * axis.w;
          return (
            Math.abs(u) < span.x + 0.5 &&
            v > -0.5 &&
            v < Math.max(span.z, span.w) + 3
          );
        }),
      snow,
      scans,
      phone,
      work,
    );
    await pause();
    road = roadworks(
      life,
      heights,
      () => free.map(([x, z, h]): [number, number, number] => [x, z, h]),
      snow,
      scans,
      phone,
      work,
      signal,
    );
    // The squares close by first, and the others as soon as someone looks.
    await road.follow(first ?? [0, 0], 0, first ? 120 : Infinity);
    signal.throwIfAborted();
    await turn.take();
    signal.throwIfAborted();
    pave(life.islands, life.gaps);
    road.setPaint(painted);
    await mirror.first;
    const parts = [
      things,
      rented,
      pumps,
      road,
      winter,
    ];
    await Promise.all(parts.map(poised));
    signal.throwIfAborted();
    group.add(...parts);
    noteDrawn(fuelStations, true);
    solid = { ...life, signs: plan.posts };
    beyond = around;
    if (view) follow(view);
    changed(true);
    return { bikes: bikeStands(life, stations), posts: uprights(life) };
  }
  /** Resolves once everything stands, with where racks and rented bicycles do. */
  const bikes = load().catch((e) => {
    if (!signal.aborted) console.warn("Street life unavailable", e);
    return undefined;
  });
  const lampsOut = new Set<number>();
  // Those that flicker, and since when.
  const dying = new Map<number, number>();
  function putOut(lamp: number, out: boolean) {
    dying.delete(lamp);
    if (out) {
      lampsOut.add(lamp);
      if (cityLights.nightNow.value[0] > 0) dying.set(lamp, 0);
    } else lampsOut.delete(lamp);
    lit?.darken(lampsOut);
  }
  function flicker(dt: number) {
    for (const [lamp, before] of dying) {
      const age = before + dt;
      dying.set(lamp, age);
      if (age > 1) dying.delete(lamp);
      if (stutters(age)) lampsOut.delete(lamp);
      else lampsOut.add(lamp);
    }
    lit?.darken(lampsOut);
  }
  // The signals that lie on the ground, whose crossings are everyone's turn to stop.
  const signalsOut = new Set<Signal>();
  let darkened: (() => void) | undefined;
  signal.addEventListener("abort", () => {
    cars?.makeWay(plot.slug, [], []);
    things?.dispose();
    rented?.dispose();
    pumps?.dispose();
    noteDrawn(fuelStations, false);
    yards?.dispose();
    road?.dispose();
    lit?.leave();
  }, { once: true });
  const members = {
    slug: plot.slug,
    /** Whether the ground at a place is on its map. */
    holds: (x: number, z: number) => owns(heights, x, z),
    bikes,
    follow,
    dress,
    /** The records of what stands on the streets, once they are there. */
    get life() {
      return solid;
    },
    /** The numbers of its cars, and of those among them that are on the road, not parked. */
    get numbers() {
      return numbers;
    },
    get restless() {
      return restless;
    },
    get yards() {
      return yards;
    },
    /** What is drawn and set into the pavement, once it is there. */
    markings: () => (road ? [road] : []),
    /** Where things meet the ground. */
    contacts: () => [dark, under],
    gone: (x: number, z: number) => things?.gone(x, z) ?? false,
    signalsOut: signalsOut as ReadonlySet<Signal>,
    /** Hears when a signal falls or stands again. */
    onDarkened(hear: () => void) {
      darkened = hear;
    },
    /** What a car can knock over on the sidewalks, once it is there. */
    breakables(breaker: Breaker): Breakables | undefined {
      const outfit = things;
      if (!solid || !outfit) return;
      const { lamps } = solid;
      return {
        ...sidewalkThings(solid, (kind, row, one) => {
          const key = kind + row.join();
          if (kind !== "lamps" && kind !== "poles" && kind !== "signals")
            return breaker.fell({ key, heading: row[2] ?? 0, ...outfit.knock(kind, row) }, one);
          const { show, moved, ...rest } = outfit.upright(kind, row);
          breaker.topple(
            {
              ...rest,
              key,
              show(on) {
                show(on);
                if (kind === "lamps") putOut(lamps.indexOf(row as Life["lamps"][number]), !on);
                else if (kind === "signals") (on ? signalsOut.delete(row) : signalsOut.add(row), darkened?.());
              },
              moved,
            },
            one,
          );
        }),
        samples: outfit.samples(),
      };
    },
    /** What a car can knock over at the stations of rented bicycles, once they are there. */
    rentals: (breaker: Breaker) => rented?.breakables(breaker),
    /** What a car can knock over at the fuel stations, once they are there. */
    fuel: (breaker: Breaker) => pumps?.breakables(breaker),
    /** The fences around the works in the streets. */
    worksites: (breaker: Breaker) => yards?.breakables(breaker),
    /** Puts the fences of the works in the way of those who drive on this map, now and as they change. */
    fence(on: Pick<DrivenTown, "fence">) {
      town = on;
      if (yards) on.fence(yards.walls());
    },
    /** The ground beyond the map is known from now on. */
    settle: () => pumps?.settle(),
    /** Lets the wires that others hang on the poles move along with them. */
    wired: (others: Wiring) => things?.wired(others),
    /** Where cables tore since this was last asked. */
    torn: () => things?.torn() ?? [],
    /** The station of rented bicycles that a look meets first. */
    rented: (ray: T.Ray, limit: number) => rented?.pick(ray, limit),
    /** The street works that a look meets first. */
    works: (ray: T.Ray, limit: number) => {
      const site = yards?.pick(ray, limit);
      return site && { site, date: listed!.date, live: listed!.live };
    },
    /** Takes what a car touches of the street works out of its way. */
    struck: (by: Body) => loose?.struck(by) ?? [],
    /** The bicycles that someone can take within so many metres, from racks and docks. */
    cycles: (x: number, z: number, reach: number) => [...(things?.cycles(x, z, reach) ?? []), ...(rented?.cycles(x, z, reach) ?? [])],
    /** Takes something light off its place, to be sent flying. */
    loosen: (kind: Light, row: Spot) => (yards?.holds(kind) ? yards.loosen(kind, row) : things?.loosen(kind as StreetThing, row)),
    flicker(dt: number) {
      if (dying.size) flicker(dt);
    },
    /** The light that shop windows throw on the sidewalk. */
    spill(rows: Spill[]) {
      spilled = rows;
      lit?.spill(rows);
    },
    setPaint(on: boolean) {
      painted = on;
      road?.setPaint(on);
    },
  };
  // `Object.assign` would copy what the getters say now, before anything is there.
  return Object.defineProperties(group, Object.getOwnPropertyDescriptors(members)) as typeof group & typeof members;
}
export type StreetSide = ReturnType<typeof streetSide>;
