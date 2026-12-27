import * as T from "three";
import { pavementHeight } from "../slabs.ts";
import { height, type District, type Point, type Roof } from "../geo.ts";
import { siteFences } from "../driving/siteFences.ts";
import type { Drawing } from "../facades.ts";
import { clearRoofParts } from "../fuelPlan.ts";
import { finishes } from "./finishes.ts";
import { Kit } from "./kit.ts";

export type Site = {
  name: string;
  /** Spruces on its lawn that the tree inventory leaves out: place, height and radius. */
  spruces?: [u: number, v: number, height: number, radius: number, colour: "blue" | "green"][];
  /** The mapped roofs this building stands for. */
  roofs: number[];
  /** Where the building's own zero lies on the map, and how far its front is turned. */
  origin: Point;
  degrees: number;
  /** Metres from the origin to its furthest corner. */
  radius: number;
  /** Where a mapped roof also covers neighbours, the wall between: they stay, on this side of `at` in plan. */
  party?: {
    side: "left" | "right";
    at: number;
    /** The storeys and height of the neighbours that the map gives this building's own height. */
    next?: { above: number; h: number; floors: number };
  };
  build: (kit: Kit) => void;
};

/** What is modelled by hand in an area. */
export type Models = {
  sites: readonly Site[];
  /** Opens the ground where something lies below it. */
  openGround?: (material: T.Material) => void;
  arena?: () => Promise<typeof import("./stadium.ts").stadium>;
};
// Fetched only by whoever goes there.
const modelled: Record<string, () => Promise<{ models: Models }>> = {
  villeray: () => import("./villeray.ts"),
};
export const modelsOf = async (slug: string): Promise<Models> => (await modelled[slug]?.())?.models ?? { sites: [] };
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
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = inside(p),
      b = inside(q);
    if (a >= 0) {
      points.push(p);
      from.push(i);
    }
    if (a >= 0 === b >= 0) return;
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
      share(b, site, site.party);
      continue;
    }
    b.modelled = true;
    b.faces = [];
    b.front = b.front.map(() => -1);
  }
}

/** Keeps what lies beyond the wall between a building and its neighbours. */
function neighbours(site: Site, { side, at, next }: NonNullable<Site["party"]>) {
  const [ox, oz] = site.origin,
    t = (site.degrees * Math.PI) / 180,
    way = side === "left" ? -1 : 1;
  const beyond = ([x, z]: Point) =>
    way * ((x - ox) * Math.cos(t) + (z - oz) * Math.sin(t) - at);
  const cut = (rings: Point[][]) =>
    rings.map((r) => clipped(r, beyond).points).filter((r) => r.length > 2);
  const lower = (h: number) => (next && h > next.above ? next.h : h);
  return { beyond, cut, lower };
}

/** Cuts the modelled building out of a mapped roof and keeps its neighbours. */
function share(b: Roof, site: Site, party: NonNullable<Site["party"]>) {
  const { beyond, cut, lower } = neighbours(site, party);
  const front: number[] = [];
  let first = 0;
  b.rings = b.rings.flatMap((ring) => {
    const { points, from } = clipped(ring, beyond);
    if (points.length > 2) front.push(...from.map((i) => (i < 0 ? -1 : (b.front[first + i] ?? -1))));
    first += ring.length;
    return points.length > 2 ? [points] : [];
  });
  b.front = front;
  b.replaced = (p) => beyond(p) < 0;
  b.faces = b.faces.filter((f) => beyond([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]) > 0);
  // A wall that runs on in front of this building stops at the wall between.
  for (const f of b.faces) [f.a, f.b] = clipped([f.a, f.b], beyond).points.slice(0, 2);
  for (const f of b.faces)
    if (f.h && lower(f.h) !== f.h) Object.assign(f, { h: party.next!.h, floors: party.next!.floors });
  b.homes = b.homes?.flatMap((home) => {
    const rings = cut(home.rings);
    return rings.length ? [{ ...home, h: lower(home.h), rings }] : [];
  });
}

/** Leaves the modelled buildings and the fuel stations out of the roof parts that a neighbour's drawing carries. */
export function clearDrawings(drawings: Drawing[]) {
  clearRoofParts(drawings);
  for (const site of models.sites) {
    if (!site.party) continue;
    const { cut, lower } = neighbours(site, site.party);
    for (const d of drawings) {
      if (!site.roofs.includes(d.roof) || !d.remaining) continue;
      const parts = d.remaining.map((rings, i) => ({ rings: cut(rings), level: d.levels?.[i] })).filter((p) => p.rings.length);
      d.remaining = parts.map((p) => p.rings);
      if (d.levels) d.levels = parts.map((p) => lower(p.level!));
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
  const material = finishes(render, phone, snow);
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
