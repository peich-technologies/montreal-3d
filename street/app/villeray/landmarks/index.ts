import * as T from "three";
import { pavementHeight } from "../slabs.ts";
import { height, type District, type Point, type Roof } from "../geo.ts";
import { siteFences } from "../driving/siteFences.ts";
import type { Drawing } from "../facades.ts";
import { clearRoofParts } from "../fuelPlan.ts";
import { finishes } from "./finishes.ts";
import { Kit } from "./kit.ts";
import { clearPanes, paneGlass } from "./panes.ts";

/** A wall between a building and the neighbours that stay, on this side of `at` in plan. */
export type Party = {
  side: "left" | "right" | "rear";
  at: number;
  /** The storeys and height of the neighbours that the map gives this building's own height. */
  next?: { above: number; h: number; floors: number };
};
export type Site = {
  name: string;
  /** Shop bays drawn as part of the landmark, still listed in address search. */
  shopKeys?: string[];
  /** Spruces on its lawn that the tree inventory leaves out: place, height and radius. */
  spruces?: [u: number, v: number, height: number, radius: number, colour: "blue" | "green"][];
  /** The mapped roofs this building stands for. */
  roofs: number[];
  /** Where the building's own zero lies on the map, and how far its front is turned. */
  origin: Point;
  degrees: number;
  /** Metres from the origin to its furthest corner. */
  radius: number;
  /** Where a mapped roof also covers neighbours, the wall or walls between. */
  party?: Party | Party[];
  /**
   * Where a mapped roof also covers ground that is open to walk on, the parts within walls, in plan.
   * They take the place of its outline, and of the outline of every other roof in the list.
   */
  closed?: Point[][];
  /** Surveyed bounds of a rebuilt structure, in its area's coordinates [minX, minZ, maxX, maxZ]. */
  surveyBounds?: [number, number, number, number];
  /** Walking elevation in the same frame as the model, or the rail that bounds it. */
  deck?: (u: number, v: number, ground: Kit["ground"]) => number | "rail" | undefined;
  build: (kit: Kit) => void;
};

/** What is modelled by hand in an area. */
export type Models = {
  sites: readonly Site[];
  /** Opens the ground where something lies below it. */
  openGround?: (material: T.Material) => void;
  arena?: {
    needed(x: number, z: number, range: number): boolean;
    load(): Promise<typeof import("./stadium.ts").stadium>;
  };
};
// Fetched only by whoever goes there.
const modelled: Record<string, () => Promise<{ models: Models }>> = {
  villeray: () => import("./villeray.ts"),
  "petite-patrie": () => import("./petite-patrie.ts"),
  "le-plateau-mont-royal-1": async () => {
    const [{ verdure }, { cascade, fountain }, { art1 }, { business1 }, { architecture1 }] = await Promise.all([
      import("./plateau/verdure.ts"), import("./plateau/fontaine.ts"), import("./plateau/art/index.ts"),
      import("./plateau/business/index.ts"), import("./plateau/architecture/index.ts"),
    ]);
    return { models: { sites: [verdure, cascade, fountain, ...art1, ...business1, ...architecture1] } };
  },
  "le-plateau-mont-royal-2": async () => {
    const [{ royal }, { baptiste }, { laurier }, { art2 }, { business2 }, { architecture2 }] = await Promise.all([
      import("./plateau/royal.ts"), import("./plateau/baptiste.ts"), import("./plateau/laurier.ts"),
      import("./plateau/art/index.ts"), import("./plateau/business/index.ts"), import("./plateau/architecture/index.ts"),
    ]);
    return { models: { sites: [royal, baptiste, laurier, ...art2, ...business2, ...architecture2] } };
  },
};
/** The models of an area, `east` and `south` metres from where its own map has them. */
export async function modelsOf(slug: string, [east, south]: Point = [0, 0]): Promise<Models> {
  const { models: own } = (await modelled[slug]?.()) ?? { models: { sites: [] } };
  if (!east && !south) return own;
  return { ...own, sites: own.sites.map((site) => ({ ...site, origin: [site.origin[0] + east, site.origin[1] + south] })) };
}
export let models: Models = { sites: [] };
/** Puts the models of an area in the place of those of another. */
export function modelHere(here: Models) {
  models = here;
}

/** From a building's own plan to the map. */
export function placed({ origin, degrees }: Site) {
  const t = (degrees * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  return (u: number, v: number): Point => [
    origin[0] + u * c - v * s,
    origin[1] + u * s + v * c,
  ];
}

export function carve(site: Site, level: number, heights: number[]) {
  const at = placed(site);
  const base = height(heights, ...site.origin);
  const kit = new Kit(level, (u, v) => pavementHeight(heights, ...at(u, v)) - base);
  site.build(kit);
  return kit;
}

/** The part of a ring where `inside` is positive. It changes linearly over the map. */
function clipped(ring: Point[], inside: (p: Point) => number) {
  const points: Point[] = [],
    from: number[] = [];
  // Translating a roof into the city frame can move a vertex on the wall by roundoff.
  const distances = ring.map((p) => {
    const d = inside(p);
    return Math.abs(d) < 1e-9 ? 0 : d;
  });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = distances[i],
      b = distances[(i + 1) % ring.length];
    if (a >= 0) {
      points.push(p);
      from.push(a === 0 && b < 0 ? -1 : i);
    }
    if (a * b >= 0) return;
    const t = a / (a - b);
    points.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    from.push(b >= 0 ? i : -1);
  });
  return { points, from };
}

/** The spruces of the modelled buildings on the map. */
export const siteSpruces = ({ sites }: Pick<Models, "sites"> = models) =>
  sites.flatMap(({ origin: [ox, oz], degrees, spruces = [] }) => {
    const t = (degrees * Math.PI) / 180,
      [c, s] = [Math.cos(t), Math.sin(t)];
    return spruces.map(([u, v, tall, radius, colour]) => ({
      x: ox + u * c - v * s,
      z: oz + u * s + v * c,
      height: tall,
      radius,
      species: colour === "blue" ? "Picea pungens" : "Picea abies",
    }));
  });

/** Leaves the mapped blocks of these buildings to their own model. */
export function clearSites(data: District, { sites }: Pick<Models, "sites"> = models) {
  const owners = new Map(sites.flatMap((s) => s.roofs.map((id) => [id, s] as const)));
  for (const b of data.buildings) {
    const site = owners.get(b.id);
    if (!site) continue;
    if (site.party) {
      share(b, site);
      continue;
    }
    b.modelled = true;
    b.faces = [];
    if (site.closed) {
      const at = placed(site);
      b.rings = site.closed.map((ring) => ring.map((p) => at(...p)));
      b.front = b.rings.flat().map(() => -1);
      continue;
    }
    b.front = b.front.map(() => -1);
  }
}

/** How far a place of the map lies beyond a wall, on the side of the neighbours. */
function past({ origin: [ox, oz], degrees }: Site, { side, at }: Party) {
  const t = (degrees * Math.PI) / 180,
    [c, s] = [Math.cos(t), Math.sin(t)];
  return ([x, z]: Point) =>
    side === "rear" ? at - ((z - oz) * c - (x - ox) * s) : (side === "left" ? -1 : 1) * ((x - ox) * c + (z - oz) * s - at);
}

/** What stays beyond each wall between a building and its neighbours. Where two walls meet, the first one keeps the corner. */
function neighbours(site: Site) {
  const walls = [site.party ?? []].flat().map((wall) => ({ ...wall, past: past(site, wall) }));
  return walls.map(({ next, past: beyond }, i) => {
    const limits = [beyond, ...walls.slice(0, i).map((w) => (p: Point) => -w.past(p))];
    const within = (p: Point) => limits.every((far) => far(p) > 0);
    const part = (ring: Point[]) =>
      limits.reduce(
        (kept, far) => {
          const { points, from } = clipped(kept.points, far);
          return { points, from: from.map((k) => (k < 0 ? -1 : kept.from[k])) };
        },
        { points: ring, from: ring.map((_, k) => k) },
      );
    const cut = (rings: Point[][]) => rings.map((r) => part(r).points).filter((r) => r.length > 2);
    const lower = (h: number) => (next && h > next.above ? next.h : h);
    return { next, beyond, within, part, cut, lower };
  });
}

/** Cuts the modelled building out of a mapped roof and keeps its neighbours. */
function share(b: Roof, site: Site) {
  const sides = neighbours(site);
  const front: number[] = [];
  let first = 0;
  b.rings = b.rings.flatMap((ring) => {
    const kept = sides.map(({ part }) => part(ring)).filter(({ points }) => points.length > 2);
    for (const { from } of kept) front.push(...from.map((i) => (i < 0 ? -1 : (b.front[first + i] ?? -1))));
    first += ring.length;
    return kept.map(({ points }) => points);
  });
  b.front = front;
  b.replaced = (p) => sides.every(({ beyond }) => beyond(p) < 0);
  b.faces = b.faces.filter((f) => {
    const side = sides.find(({ within }) => within([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]));
    if (!side) return false;
    // A wall that runs on in front of this building stops at the wall between.
    [f.a, f.b] = clipped([f.a, f.b], side.beyond).points.slice(0, 2);
    if (f.h && side.lower(f.h) !== f.h) Object.assign(f, { h: side.next!.h, floors: side.next!.floors });
    return true;
  });
  b.homes = b.homes?.flatMap((home) =>
    sides.flatMap(({ cut, lower }) => {
      const rings = cut(home.rings);
      return rings.length ? [{ ...home, h: lower(home.h), rings }] : [];
    }),
  );
}

/** Leaves the modelled buildings and the fuel stations out of the roof parts that a neighbour's drawing carries. */
export function clearDrawings(drawings: Drawing[]) {
  clearRoofParts(drawings);
  for (const site of models.sites) {
    if (!site.party) continue;
    const sides = neighbours(site);
    for (const d of drawings) {
      if (!site.roofs.includes(d.roof) || !d.remaining) continue;
      const parts = d.remaining.flatMap((rings, i) =>
        sides.map(({ cut, lower }) => ({ rings: cut(rings), level: d.levels && lower(d.levels[i]) })).filter((p) => p.rings.length),
      );
      d.remaining = parts.map((p) => p.rings);
      if (d.levels) d.levels = parts.map((p) => p.level!);
    }
  }
}

/**
 * Whether the model of a level can go, for a building so many metres away. `reach` tells where the
 * finest and the middle one take over. The plainest always stays, to stand in for the others.
 */
export const spent = (level: number, away: number, reach: readonly number[]) =>
  level < reach.length && away > reach[level] * 1.6 + 60;

/** Churches, public buildings and métro entrances, each modelled after its own photographs. */
export function landmarks(
  data: District,
  sites: readonly Site[],
  render: T.WebGLRenderer,
  phone: boolean,
  snow: { value: number },
  /** Makes a model away from the page's own thread, the plainest of three at level 2. */
  make: (site: number, level: number) => Promise<T.BufferGeometry>,
  changed: () => void,
) {
  const group = new T.Group();
  const material = finishes(render, phone, snow),
    glass = paneGlass(snow);
  // Metres from the eye to the nearest wall where a finer model takes over.
  const [close, middle] = phone ? [75, 320] : [130, 520];
  const places = sites.map((site) => {
    const [x, z] = site.origin;
    const spot = new T.Group();
    spot.position.set(x, height(data.heights, x, z), z);
    spot.rotation.y = (-site.degrees * Math.PI) / 180;
    group.add(spot);
    return { site, spot, levels: [] as (T.Mesh | undefined)[], shown: 2 };
  });
  type Placed = (typeof places)[number];
  function stand(place: Placed, i: number, shape: T.BufferGeometry) {
    const mesh = new T.Mesh(shape, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = i === place.shown;
    clearPanes(mesh, glass);
    place.levels[i] = mesh;
    place.spot.add(mesh);
    mesh.updateWorldMatrix(true, false);
    fences.watch(places.indexOf(place), mesh);
  }
  const fences = siteFences();
  // One at a time, the nearest first.
  let waiting = false,
    busy = false;
  function ask(place: Placed, i: number) {
    if (busy) return;
    busy = true;
    make(places.indexOf(place), i)
      .then((shape) => {
        stand(place, i, shape);
        busy = false;
        changed();
      })
      .catch(() => console.warn("Finer landmark unavailable"));
  }
  const first = Promise.all(
    places.map(async (place, i) => stand(place, 2, await make(i, 2))),
  );
  return Object.assign(group, {
    fences,
    /** Once every building stands. */
    first,
    /** Whether models are still to be made. */
    waiting: () => waiting,
    /**
     * Picks the model of each building for this eye. Asks for a finer one ahead of the need, and
     * keeps the plainer one until it comes. Says whether any changed.
     */
    view(eye: T.Vector3) {
      let changed = false;
      const finer: { place: Placed; i: number; away: number }[] = [];
      for (const place of places) {
        const away =
          eye.distanceTo(place.spot.position) - place.site.radius;
        const slack = (i: number) => (place.shown <= i ? 1.12 : 1);
        const wanted = away < close * slack(0) ? 0 : away < middle * slack(1) ? 1 : 2;
        const soon = away < close * 1.4 ? 0 : away < middle * 1.2 ? 1 : 2;
        for (const i of [wanted, soon])
          if (!place.levels[i]) finer.push({ place, i, away });
        place.levels.forEach((mesh, i) => {
          if (!mesh || i === place.shown || !spent(i, away, [close, middle])) return;
          place.spot.remove(mesh);
          mesh.geometry.dispose();
          place.levels[i] = undefined;
        });
        if (place.shown === wanted || !place.levels[wanted]) continue;
        place.levels.forEach((mesh, i) => mesh && (mesh.visible = i === wanted));
        place.shown = wanted;
        changed = true;
      }
      waiting = finer.length > 0;
      if (waiting) {
        const { place, i } = finer.reduce((a, b) => (b.away < a.away ? b : a));
        ask(place, i);
      }
      return changed;
    },
  });
}
