import { text } from "./locale";
import * as T from "three";
import { factsOf, goOut, type Plot } from "./place";
import { mason } from "./mason";
import { joinTown } from "./town";
import { perhaps, unpacked } from "./unpacked";
import { Pictures, sharpen } from "./pictures.ts";
import type { Observation } from "./observations";
import { mainFace, observations, streetEye } from "./observations";
import { outlineOf } from "./zone";
import { treeInfo, type Forest } from "./forest";
import { nearestPole, type Pole, type Streets } from "./curb";
import type { Approach, Yard } from "./slabs";
import { pavementHeight, sidewalkRise } from "./slabs";
import { cellsInside, owns } from "./grid";
import { middleOf, onForecourt } from "./fuelPlan";
import { distance, facades, footprint, height, inside, places, type Face, type Place, type Point, type Roof } from "./geo";
import { endAtRim } from "./terrain";
import { bindDrawings, cutDriveways, frontageFrame, frontages, type Sign } from "./facades";
import { show } from "./homes";
import { terrain, detailing, observedFronts } from "./model";
import { pavement } from "./pavement";
import type { Soil } from "./soil";
import type { WholeGround } from "./wholeGround";
import { buildings, frontsUpTo } from "./blocks";
import { backLanes } from "./lanes";
import { network, signs, type signSheet } from "./streetFurniture";
import { genericStores, visibleStores } from "./shops";
import { shopStreet } from "./storefront";
import type { Foliage } from "./foliage";
import { planting } from "./gardens";
import { siteSpruces } from "./landmarks";
import { lettering as signLettering } from "./lettering";
import { streetSide } from "./streetSide";
import type { StreetLife } from "./streetLife";
import type { Park } from "./park";
import type { Outskirts } from "./outskirts";
import type { SkyUniforms } from "./sky";
import type { Daylight } from "./light";
import type { Season } from "./seasons";
import type { Sight } from "./sight";
import type { Skyline } from "./skyline";
import type { Crossings } from "./crossings";
import { atOnce, type Chore, type Chores } from "./chores";
import { adBoards } from "./ads";
import { billboardPlan, billboards } from "./billboards";
import { labelAnchors } from "./streetNames";
import { tourFrames } from "./trial";
import { cornersOf } from "./corners";
import { trunkOf, trunks } from "./driving/posts";
import { lumber, type Lumber } from "./driving/lumber";
import type { Fallout } from "./driving/fallout";
import type { Breakables, Breaker } from "./driving/breaking";
import { lightThings } from "./driving/loose";
import { drivenTown, type DrivenTown, type WholeTown } from "./driving/town";
import { benches, stoops, type Seat } from "./bustle/seats";
import { footbridges } from "./onfoot/bridges";
import type { floors } from "./onfoot/floors";
import { breath, inTurns } from "./breath";
import { touched } from "./touch";
import { letGoOf, letGoOfShapes } from "./discard";

/** Names of an area that its map does not have, and those to suggest. */
export type Spots = { explore: Place[]; also: Place[]; about: string[]; aboutFr?: string[] };

/** What the parts of the city are drawn with and what they have in common. */
export type Stage = {
  render: T.WebGLRenderer;
  camera: T.PerspectiveCamera;
  light: Daylight;
  sky: SkyUniforms;
  soil: Soil;
  life: StreetLife;
  /** The ground of all parts that are up. */
  land: WholeGround;
  skyline: Skyline;
  crossings: Crossings;
  work: Chores;
  motion: { moving: boolean };
  phone: boolean;
  /** Metres up to which fronts come in full, and up to which they come at all. */
  near: number;
  middle: number;
  records: Observation[];
  foliage: Foliage;
  facing: T.Material | undefined;
  plates: ReturnType<typeof signSheet>;
  /** What is shown, as the page asked for it. */
  shown: { municipal: boolean; shops: boolean; signs: boolean; trees: boolean; season: Season };
  /** Something came or changed, which casts other shadows or not. */
  changed(shadows: boolean): void;
  /** Readies the programs of a part before it is shown. */
  poised(part: T.Object3D): Promise<void>;
};
/** Where the viewer is, in metres on the ground, and from how far they look. */
export type View = { x: number; z: number; range: number; walking: boolean };

/** Asks for all that the map of a plot is made of, at once. */
export function filesOf(plot: Plot, records: Observation[], phone: boolean, signal: AbortSignal) {
  const { base } = plot;
  const packed = (path: string) =>
    fetch(base + path, { signal }).then((file) => {
      if (!file.ok) throw Error("Missing " + path);
      return file.arrayBuffer();
    });
  const noted = async (address: string) => {
    const file = await fetch(address, { signal });
    return file.ok ? file.json() : undefined;
  };
  const spare = (path: string) => packed(path).catch(() => undefined);
  const facts = factsOf(plot.area, noted, base),
    spots: Promise<Partial<Spots> | undefined> = noted(base + "/place/spots.json").catch(() => undefined);
  const district = packed("/district/district.bin"),
    shops = spare("/district/shops.bin"),
    grounds = spare("/district/grounds.bin"),
    homes = records.length ? undefined : spare("/district/homes.bin");
  const crew = mason({ facts, district: district.catch(() => undefined), shops, grounds, homes }, records, phone, signal, location.origin + base);
  const all = Promise.all([
    joinTown({ facts, district, shops, grounds, homes }),
    new Pictures().loadAsync(base + "/district/ground-first.webp").then((map) => {
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      return map;
    }),
    fetch(base + "/district/streets.bin", { signal }).then((file): Promise<Streets> => unpacked(file)),
    fetch(base + "/greenery/forest.bin", { signal }).then((file): Promise<Forest> => unpacked(file)),
    perhaps(base + "/greenery/yards.bin", signal) as Promise<Yard[] | undefined>,
    perhaps(base + "/greenery/yard-trees.bin", signal).catch(() => undefined) as Promise<number[][] | undefined>,
    spots,
  ]);
  all.catch(() => {});
  return { plot, crew, all };
}
export type Files = ReturnType<typeof filesOf>;

/**
 * One part of the city with everything that stands in it: its ground, houses, shops, trees and what
 * stands on its streets. Several stand side by side, and each is put up and taken down as one.
 */
export async function quarter(
  stage: Stage,
  { plot, crew, all }: Files,
  signal: AbortSignal,
  {
    first,
    shown: begun = Promise.resolve(),
    hurry = false,
  }: {
    /** Where the view starts, which then need not wait for the rest. */
    first?: Point;
    /** Once the first picture is there. What nobody misses in it waits for that. */
    shown?: Promise<void>;
    /** Nobody sees the page yet, so nothing has to leave it time to draw. */
    hurry?: boolean;
  } = {},
) {
  const { render, light, soil, life, crossings, work, phone, near, middle, facing, shown, poised } = stage,
    { snow } = soil,
    { base, slug } = plot;
  const refresh = () => stage.changed(false),
    renew = () => stage.changed(true);
  const turn = breath(5);
  /** Lets the page draw between two parts. */
  const pause = async () => {
    if (hurry || !turn.due()) return;
    await turn.take();
    signal.throwIfAborted();
  };
  /** Does long work, with time for the page to draw in between. */
  const piecemeal = <R>(long: Chore<R>) => (hurry ? atOnce(long) : inTurns(long, signal, 5));
  const [town, texture, streets, forest, yardRecords, yardTrees, spots] = await all;
  signal.throwIfAborted();
  // Its part of the page's work goes by its own name.
  const own: Pick<Chores, "give"> & Chores = { ...work, give: (name, chore) => work.give(`${slug} ${name}`, chore) };
  const { data, fields, shops, edges, facts, models, fuelStations, stations } = town;
  const { homes: faces, lent, plans, hedges, walks } = town.town;
  const ponds = [data.jarry.pond, ...(fields?.outlines.pond ?? [])].filter((rings) => rings.length).map(footprint);
  const pond = (x: number, z: number) => ponds.some((contains) => contains(x, z));
  const zone = outlineOf(plot.area, facts.zone, plot.middle);
  if (forest.records.length !== data.trees.length) throw Error("Tree inventory does not match the map");
  // The inventory leaves some trees at the middle of their park, on artificial turf.
  const turf = (fields?.outlines.turf ?? []).map(footprint);
  forest.records.forEach((record, i) => {
    const [x, z] = data.trees[i];
    if (pond(x, z) || turf.some((contains) => contains(x, z)) || onForecourt(x, z)) record[4] = record[5] = 0.01;
    data.trees[i][2] = record[4];
  });
  data.heights.own = cellsInside(data.heights, data.boundary);
  data.heights.rings = data.boundary;
  const leave: (() => void)[] = [stage.land.join(data.heights)];
  await pause();
  const group = new T.Group();
  group.name = slug;
  // The lot of a fuel station has no lawns, gardens or trees of a home.
  const yards = (yardRecords ?? []).filter(([, , , , , rings]) => !onForecourt(...middleOf(rings[0])));
  const surface = await piecemeal(terrain(data, texture));
  await pause();
  const elevations = observations(data.buildings, stage.records);
  /** The ground close by is painted anew, once what was laid is there. */
  const repaint = () => work.give("ground", soil.painting(...laid));
  let laid: Point = [0, 0];
  const paths = pavement(soil, base, data, surface.material, streets, yards, refresh, fields, phone, (again) =>
    own.give("ground", (function* () {
      yield* again;
      repaint();
    })()),
  );
  await pause();
  const blocks = buildings(crew, snow, facing?.userData.tiles, phone, stage.motion, renew, poised, stage.skyline, signal, slug, first ? begun : undefined),
    observed = observedFronts(data, elevations);
  const y = (x: number, z: number) => height(data.heights, x, z);
  const step = (x: number, z: number) => pavementHeight(data.heights, x, z) + sidewalkRise;
  models.openGround?.(surface.material);
  const sharpened = begun.then(() => {
    const { ground, cover } = paths.ground,
      size = phone ? "-phone" : "";
    return Promise.all([
      sharpen(ground.value, `${base}/district/ground${size}.webp`, signal).then(refresh),
      sharpen(cover.value, `${base}/district/cover${size}.webp`, signal).then(refresh),
    ]);
  });
  sharpened.catch((error) => {
    if (!signal.aborted) console.warn("The ground stays coarse", error);
  });
  const lanes = backLanes(base, begun, (x, z) => pavementHeight(data.heights, x, z), snow, phone, renew, poised, own, signal);
  await pause();
  const bikeRoutes = network(streets.routes, y);
  const hits = data.buildings.map((b) => {
    let r = 0;
    for (const a of b.rings[0]) r = Math.max(r, Math.hypot(a[0] - b.center[0], a[1] - b.center[1]));
    return { b, r };
  });
  const standing = hits.map(({ b, r }) => ({ center: b.center, reach: r, base: y(...b.center), parts: b.homes ?? [{ h: b.h, rings: b.rings }] }));
  await pause();
  const cell = 32;
  const around = new Map<string, typeof hits>();
  for (const hit of hits) {
    const [x, z] = hit.b.center;
    for (let i = Math.floor((x - hit.r) / cell); i * cell <= x + hit.r; i++)
      for (let j = Math.floor((z - hit.r) / cell); j * cell <= z + hit.r; j++) {
        const key = i + "," + j,
          here = around.get(key);
        if (here) here.push(hit);
        else around.set(key, [hit]);
      }
  }
  const none: typeof hits = [];
  /** The buildings that may cover a place. */
  const over = (x: number, z: number) => around.get(Math.floor(x / cell) + "," + Math.floor(z / cell)) ?? none;
  const alone = new Map<unknown, Roof[]>();
  /** The same without how far they reach. Whoever moves asks for them all the time. */
  const roofs = (x: number, z: number) => {
    const here = over(x, z);
    let known = alone.get(here);
    if (!known) alone.set(here, (known = here.map(({ b }) => b)));
    return known;
  };
  await pause();
  const names = labelAnchors(streets.names);
  // Asked for early, so that the programs are made while the rest is worked out.
  const early = hurry ? [surface.group, paths.sidewalk, paths.courts, blocks, blocks.outfit, lanes, paths.grass].map(poised) : [];
  const drawings = bindDrawings(data.buildings, faces);
  const fitted = [...new Set(drawings.values())];
  const byName = tourFrames(fitted.filter((d) => !d.side));
  const generic = genericStores(shops, models.sites);
  const activeShops = visibleStores(generic, fitted);
  const { explore = [], also = [], about = [], aboutFr = about } = spots ?? {};
  const rows = [...shops, ...places(data, drawings, also)];
  await pause();
  const cuts = town.town.cuts.map(({ axis, span }) => ({ axis: new T.Vector4(...axis), span: new T.Vector4(...span) }));
  const { regions } = await crew.opened;
  signal.throwIfAborted();
  const architecture = Object.assign(frontages(new T.Group(), crew.join, walks, facing, undefined, snow, refresh, regions, poised, crossings), { cuts, hedges });
  await pause();
  const words = signLettering(
    fitted.flatMap((d) => {
      if (!d.signs?.length) return [];
      const frame = frontageFrame(d, step((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2));
      return d.signs.map((sign): [T.Matrix4, Sign] => [frame, sign]);
    }),
  );
  if (words) architecture.add(words);
  await pause();
  // The walls that borrow the drawing of a similar home.
  const borrowers = new Set(plans.map(([i, k]) => data.buildings[i].faces[k]));
  const showDrives = { value: shown.municipal };
  for (const material of [surface.material, paths.courts.material]) cutDriveways(material, cuts, showDrives, plot.middle);
  const edge = endAtRim(surface.material, data.heights);
  await pause();
  const trees = await piecemeal(planting(
    data,
    forest,
    stage.foliage,
    [...fitted.flatMap((d) => d.hedges ?? []), ...hedges],
    architecture.canPlant,
    { render, phone, signal, changed: renew, poised },
    (yardTrees ?? []).filter(([x, z]) => !onForecourt(x / 10, z / 10)),
    shown.season,
    siteSpruces(models),
  ));
  architecture.grow(trees.shrub.shape, trees.shrub.leaves);
  await pause();
  const solid = [paths.sidewalk, paths.courts, surface.group, blocks, blocks.outfit, observed, architecture];
  for (const part of solid)
    part.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = o.parent !== surface.group;
        o.receiveShadow = true;
        // The ground leaves holes for water and driveways, so the chip works out all of it that
        // is not known to be hidden. After the rest, what stands before it spares that.
        if (o.parent === surface.group && !(o.material as T.Material).transparent) o.renderOrder = 50;
      }
    });
  // A kerb is too low for the shadow map, which would draw it as teeth.
  paths.sidewalk.castShadow = false;
  const side = streetSide(
    life.stage,
    plot,
    {
      heights: data.heights,
      zone,
      stations,
      fuelStations,
      names: streets.names,
      trees: data.trees,
      cuts,
      scans: soil.scans,
      pave: (islands, gaps) => paths.extend(islands, gaps),
    },
    own,
    signal,
    first,
  );
  leave.push(life.join(side));
  await pause();
  const fronts = shopStreet(
    data,
    [...fitted, ...lent],
    (every) => (every ? generic : activeShops),
    borrowers,
    step,
    streets.poles,
    stage.sky,
    words,
    phone,
    own,
    crossings,
    renew,
    side.spill,
  );
  side.bikes.then((places) => {
    if (places && !signal.aborted) fronts.avoid(places);
  });
  await pause();
  // What stays in place and may be hidden by the houses.
  const solids: T.Object3D[] = [lanes, blocks, architecture, fronts, paths.sidewalk, paths.courts, surface.group];
  side.bikes.then(() => {
    solids.push(...side.markings());
  });
  const parts: T.Object3D[] = [lanes, ...solid, trees, paths.grass, fronts, bikeRoutes];
  if (!hurry)
    for (const part of parts) {
      await poised(part);
      signal.throwIfAborted();
    }
  let far: Outskirts | undefined;
  /** Puts up what lies away from the homes: parks, water and monuments. */
  async function furnishFar(quick: boolean) {
    const [{ outskirts }, grounds] = await Promise.all([
      import("./outskirts"),
      fields && (perhaps(base + "/district/parks.bin", signal) as Promise<Park | undefined>),
    ]);
    signal.throwIfAborted();
    const made = await outskirts(
      {
        data, models, fields: grounds, render, paths, sky: stage.sky, light, phone, work: own, signal, immediate: quick,
        add(part, solid) {
          group.add(part);
          if (solid) solids.push(part);
          renew();
        },
      },
      crew.monument,
      refresh,
      () => new Promise((next) => setTimeout(next, quick ? 0 : 60)),
    );
    signal.throwIfAborted();
    made.setWinter(shown.season === "winter");
    if (!quick)
      for (const part of made.parts) {
        await poised(part);
        signal.throwIfAborted();
      }
    group.add(...made.parts);
    solids.push(...made.parts.filter((part) => part !== made.water));
    far = made;
    renew();
    await made.monuments.first;
  }

  /** Asks for what the photos show around a spot. */
  function approach(x: number, z: number, reach: number) {
    crew
      .approach(x, z, reach)
      .then(({ shops, seen }) => {
        if (signal.aborted) return;
        for (const [i, more] of seen) show(faces[i], more);
        if (seen.length || Object.keys(shops).length) fronts.portray(shops);
      })
      .catch(() => {
        if (!signal.aborted) console.warn("Façade detail unavailable");
      });
  }
  let ads: ReturnType<typeof billboards> | undefined;
  /** Puts up the billboards, which nobody misses in the first picture. */
  async function advertise() {
    await Promise.all([begun, side.bikes]);
    const [boards, known] = await Promise.all([
      adBoards(phone, signal),
      fetch("/ads/places.json", { signal }).then((file): Promise<Point[]> => file.json()),
    ]);
    signal.throwIfAborted();
    const plan = billboardPlan(
      known,
      shops.map(({ shop: { a, b }, roof }) => ({ a, b, roof })),
      side.life?.axes.map(([points]) => points) ?? [],
      (x, z) => owns(data.heights, x, z),
      (x, z) => !data.road.some((rings) => inside([x, z], rings)) && !over(x, z).some(({ b }) => inside([x, z], b.rings)),
    );
    const made = billboards(plan, boards, y);
    for (const part of made.children) part.castShadow = part.receiveShadow = true;
    await poised(made);
    if (signal.aborted) return made.dispose();
    group.add((ads = made));
    made.posts.forEach((post) => roads?.post(post));
    renew();
  }
  advertise().catch((error) => {
    if (!signal.aborted) console.warn("No billboards", error);
  });
  let close: (T.InstancedMesh & { approaches: Approach[] }) | undefined,
    poles: T.Group | undefined;
  // What comes and goes with the view keeps its materials: a new one would need its program made again.
  const trim = new T.MeshLambertMaterial();
  function discard() {
    if (!close) return;
    if (poles) {
      group.remove(poles);
      for (const m of poles.children)
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      poles = undefined;
    }
    group.remove(close);
    close.geometry.dispose();
    close.dispose();
    close = undefined;
  }
  /** What stands around a place, seen from the street. */
  function* dressing(x: number, z: number): Chore {
    const { municipal } = shown;
    const made = yield* detailing(
      data,
      x,
      z,
      shown.shops ? edges : new Set(),
      municipal ? elevations : undefined,
      municipal ? drawings : undefined,
      municipal ? borrowers : undefined,
      trim,
    );
    made.castShadow = made.receiveShadow = true;
    const plates = yield* signs(stage.plates, streets.poles, y, x, z);
    yield;
    discard();
    [close, poles] = [made, plates];
    close.visible = seen < 165;
    poles.visible = shown.signs && seen < 165;
    group.add(close, poles);
    own.give(
      "ground",
      (function* () {
        yield* paths.move(x, z, made.approaches);
        laid = [x, z];
        repaint();
      })(),
    );
  }
  // From how far the viewer looked last.
  let seen = Infinity;
  function setSeason(season: Season) {
    trees.setSeason(season);
    architecture.setWinter(season === "winter");
    fronts.setWinter(season === "winter");
    far?.setWinter(season === "winter");
  }
  setSeason(shown.season);
  const nearestFace = (roof: Roof, x: number, z: number) => facades(roof).sort((a, b) => distance(a, x, z) - distance(b, x, z))[0];
  /** Benches, and the steps of stairs that are there so far. */
  const sat: Seat[] = benches(data.jarry.items?.BNC ?? []);
  const trodden = new Set<string>();
  let roads: DrivenTown | undefined,
    loose: ReturnType<typeof lightThings> | undefined,
    woods: Lumber | undefined;
  trees.visible = shown.trees;
  observed.visible = shown.municipal;

  return {
    slug,
    plot,
    zone,
    group,
    parts,
    solids,
    data,
    /** Tells its ground where it gives way to the plain city. */
    edge,
    streets,
    forest,
    shops,
    rows,
    explore,
    get about() {
      return text(aboutFr, about);
    },
    names,
    drawings: byName,
    elevations,
    paths,
    blocks,
    architecture,
    trees,
    fronts,
    lanes,
    side,
    bikeRoutes,
    texture,
    early,
    sharpened,
    furnishFar,
    setSeason,
    over,
    nearestFace,
    get far() {
      return far;
    },
    get poles() {
      return poles;
    },
    /** Whether the ground there is on its map. */
    holds: (x: number, z: number) => owns(data.heights, x, z),
    corners: (words: string) => cornersOf(streets.names, words),
    /** Whether someone can stand there, as far as its houses and its water go. */
    open: (x: number, z: number) =>
      !pond(x, z) &&
      !far?.solid(x, z) &&
      !over(x, z).some(({ b, r }) => Math.abs(b.center[0] - x) <= r && Math.abs(b.center[1] - z) <= r && inside([x, z], b.rings)),
    /** The wall that is nearest to a place, of the house that covers it or stands close by. */
    frontAt(x: number, z: number): Face | undefined {
      const b = hits.find(({ b, r }) => Math.hypot(x - b.center[0], z - b.center[1]) < r && inside([x, z], b.rings))?.b;
      if (b) return nearestFace(b, x, z);
      const best = hits
        .filter(({ b, r }) => Math.hypot(b.center[0] - x, b.center[1] - z) < r + 14)
        .flatMap(({ b }) => facades(b))
        .sort((a, b) => distance(a, x, z) - distance(b, x, z))[0];
      return best && distance(best, x, z) < 12 ? best : undefined;
    },
    /** Where to stand to see a front. */
    eyeFor: (f: Face, h: number, aspect: number, outside: (x: number, z: number) => boolean) => streetEye(f, h, aspect, data.trees, streets.poles, outside),
    /** Which of its houses a look meets first, and where. */
    hit(ray: T.Ray) {
      const hit = touched(ray, standing);
      return hit && { ...hit, roof: data.buildings[hit.which] };
    },
    publicTree(index: number, aspect: number): Place {
      const [x, z] = data.trees[index],
        tree = treeInfo(forest, index);
      return { x, z, tree, name: tree.name, scale: Math.max(16, tree.height * (aspect < 0.8 ? 2.85 : 2.15)) };
    },
    nearestPole: (x: number, z: number): Pole | undefined => nearestPole(streets.poles, x, z),
    /** How many openings of the front of a place were worked out, not seen. */
    inferred(row: Place) {
      const wall = (row.roof && mainFace(row.roof, row.name)) ?? row.face;
      return wall && elevations.get(wall)?.openings.filter((p) => p.inferred).length;
    },
    /** Moves everything that is only there close by to a new place, a little in each frame. */
    dress: (x: number, z: number) => own.give("place", dressing(x, z)),
    /** Rooms behind shop windows only show from close by. */
    furnish(x: number, z: number) {
      if (shown.shops) fronts.focus(x, z, shown.municipal);
      else fronts.clear();
    },
    /** Asks for the fronts around a spot. The first picture waits only for the nearest. */
    surround(x: number, z: number, opening: boolean) {
      approach(x, z, opening ? near : middle + 110);
      architecture.focus(x, z, near, opening ? near : middle);
    },
    /** Shows what belongs to a view. Says whether fronts came, and whether shadows changed. */
    show({ x, z, range, walking }: View, arrived: boolean) {
      const { municipal } = shown;
      seen = range;
      let renewed = false,
        parked = false;
      const showFronts = range < (phone ? 240 : frontsUpTo);
      architecture.visible = municipal && showFronts;
      observed.visible = municipal;
      // From the street the homes further off hide behind those nearby.
      if (architecture.visible) architecture.horizon(x, z, phone || range < 165 ? 520 : 420 + range * 4);
      const building = !arrived && architecture.advance();
      if (building && !architecture.waiting()) renewed = true;
      blocks.show(municipal, !showFronts);
      blocks.approach(x, z, range);
      if (blocks.outfit.focus(x, z, walking ? 60 : range, architecture)) renewed = true;
      if (far?.park?.setRange(range, x, z)) renewed = parked = true;
      far?.approach(x, z, range);
      far?.arena?.follow(stage.camera.position);
      far?.water?.setRange(range, x, z);
      showDrives.value = architecture.visible;
      if (trees.frontage) trees.frontage.visible = architecture.visible && !snow.value;
      paths.courts.visible = paths.sidewalk.visible = range < 165;
      if (close) close.visible = range < 165;
      fronts.visible = range < 165;
      if (poles) poles.visible = shown.signs && range < 165;
      bikeRoutes.visible = soil.bikes && range >= 115;
      bikeRoutes.material.linewidth = range > 1800 ? 2.8 : 4.5;
      bikeRoutes.material.depthTest = range < 430;
      trees.visible = shown.trees;
      return { building, renewed, parked };
    },
    /** Puts what is there close by out of sight, as when it was only made to be ready. */
    rest() {
      if (close) close.visible = false;
      if (poles) poles.visible = false;
    },
    /** Sorts what is drawn by what the view shows. */
    look(sight: Sight, pixel: number, dirty: boolean, sorted: boolean) {
      blocks.outfit.look(sight, architecture);
      if (architecture.visible && sorted) architecture.look(sight, pixel);
      if (trees.visible) trees.look(sight, dirty);
    },

    /** Where people can sit within so many metres. */
    seats: (x: number, z: number, room: number) => sat.filter((s) => Math.abs(s.x - x) < room && Math.abs(s.z - z) < room),
    /** The bicycles that someone can take within so many metres. */
    cycles: side.cycles,
    /** Has the stairs, porches and balconies around someone come, by the square of the yards they stand in. */
    climb(x: number, z: number, treads: ReturnType<typeof floors>) {
      for (const dx of [-30, 30])
        for (const dz of [-30, 30]) {
          const [i, j] = [Math.floor((x + dx) / 80), Math.floor((z + dz) / 80)],
            key = i + "," + j;
          if (trodden.has(key)) continue;
          trodden.add(key);
          crew.floors(i, j).then(
            (found) => {
              if (signal.aborted) return;
              treads.lay(found);
              sat.push(...stoops(found, treads.under));
            },
            () => trodden.delete(key),
          );
        }
    },
    trims: crew.trims,
    /** Its streets for those who drive and walk, among those of the whole city. */
    async enter(
      whole: WholeTown,
      { air, breaker, taken, level }: { air: Fallout; breaker: Breaker; taken: (x: number, z: number) => boolean; level: (x: number, z: number) => number },
    ) {
      await side.bikes;
      if (roads || signal.aborted || !side.life) return;
      const turn = breath();
      await turn.take();
      const crossing = footbridges(models.sites, data.heights);
      const closed = (x: number, z: number) => crossing?.(x, z) !== undefined || pond(x, z) || Boolean(far?.solid(x, z));
      const own = (roads = drivenTown(
        { ...data, unwalked: side.life.unwalked },
        roofs,
        trunks(data.trees, forest.records.map(([, girth]) => girth), slug),
        undefined,
        closed,
        undefined,
        whole.solid,
      ));
      side.fence(own);
      own.ask((i, j) =>
        far?.monuments && crew.solids(i, j).then(({ walls, yards, posts, low, fences }) => {
          const rails = architecture.trims.low(low, breaker);
          return { posts: [...posts, ...rails.posts], walls: [...walls, ...architecture.fences(yards, breaker), ...rails.walls, ...far!.monuments.fences.walls(fences, breaker)] };
        }),
      );
      own.ask((i, j) => {
        const park = far?.park;
        if (!park) return;
        return new Promise((done) => {
          work.give(`${slug} playground ${i} ${j}`, (function* () {
            done(yield* park.structures(i, j));
          })());
        });
      });
      leave.push(whole.join({ town: own, heights: data.heights, closed, crossing }));
      // The photograph from above shows crowns, and one that hangs over the road has its trunk elsewhere.
      for (const { x, z, height, index, girth } of trees.yards) {
        if (turn.due()) await turn.take();
        if (signal.aborted) return;
        if (height > 1.5 && own.under(x, z) !== "road" && !taken(x, z)) own.post([x, z, trunkOf(height), { index, girth, of: slug }]);
      }
      ads?.posts.forEach(own.post);
      woods = lumber(trees, air, level, architecture.shrubs);
      loose = lightThings(side.life);
      side.wired(lanes);
    },
    get roads() {
      return roads;
    },
    get woods() {
      return woods;
    },
    /** Light things on the sidewalks. */
    get things() {
      return loose;
    },
    /** What gives way before a car, each once it is there. */
    breakables: (): ((breaker: Breaker) => Breakables | undefined)[] => [
      lanes.breakables,
      (breaker) => far?.park?.breakables(breaker),
      () => far?.monuments.fences.breakables(),
      side.breakables,
      side.rentals,
      side.fuel,
      side.worksites,
      (breaker) => fronts.breakables(breaker, architecture.sample().material, (post) => roads?.post(post)),
    ],
    /** Takes it down, after its signal, a little at a time: gives back all that nothing else in the `world` uses. */
    *leave(world: T.Object3D): Chore {
      for (const go of leave) {
        go();
        yield;
      }
      work.drop(`${slug} `);
      discard();
      goOut(slug);
      far?.water?.drain();
      ads?.dispose();
      yield;
      trees.dispose();
      yield;
      fronts.dispose();
      yield;
      paths.dispose();
      texture.dispose();
      stage.skyline.forget(slug);
      yield* letGoOfShapes(side, world);
      yield* letGoOf(render, group, world, () => [...stage.foliage.kept(), ...(facing ? [facing] : [])]);
    },
  };
}
export type Quarter = Awaited<ReturnType<typeof quarter>>;
