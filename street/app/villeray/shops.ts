import type { Roof, Point, Place } from "./geo";
export type Store = {
  key: string;
  name: string;
  address: string;
  category: string;
  kind: string;
  style: string;
  previous: boolean;
  food: boolean;
  fallback: boolean;
  a: Point;
  b: Point;
  faceA: Point;
  faceB: Point;
  roof: number;
  setback: number;
  photoDate?: string;
  reference?: string;
};
export type Shop = Store & {
  edge: string;
  plaque?: [number, number, number, number];
};
export type ShopPlace = Place & { shop: Shop; roof: Roof };
export function frontKey(a: Point, b: Point) {
  return [a, b].join("/");
}
export function shopPlaces(stores: Store[], roofs: Roof[]): ShopPlace[] {
  const ids = new Map(roofs.map((r) => [r.id, r]));
  return stores.map((s) => {
    const roof = ids.get(s.roof);
    if (!roof) throw Error("Missing roof for " + s.address);
    const x = (s.a[0] + s.b[0]) / 2,
      z = (s.a[1] + s.b[1]) / 2;
    const face = {
      a: s.a,
      b: s.b,
      year: roof.year,
      floors: roof.stories,
      use: "commercial",
      address: s.address,
      setback: s.setback,
    };
    return {
      x,
      z,
      face,
      roof,
      shop: { ...s, edge: frontKey(s.faceA, s.faceB) },
      name: s.name + " · " + s.address,
    };
  });
}
export function attachFronts(stores: Store[], roofs: Roof[]) {
  const ids = new Map(roofs.map((r) => [r.id, r]));
  for (const s of stores) {
    if (!s.fallback) continue;
    const b = ids.get(s.roof);
    if (
      !b ||
      !b.faces.length ||
      b.faces.some((f) => frontKey(f.a, f.b) === frontKey(s.faceA, s.faceB))
    )
      continue;
    b.faces.push({
      a: s.faceA,
      b: s.faceB,
      address: s.address,
      year: b.year,
      floors: b.stories,
      use: "commercial",
      setback: s.setback,
      projected: true,
    });
  }
}
/** The metres of a wall that another wall in the same plane covers. */
function covered({ a, b }: { a: Point; b: Point }, wall: { a: Point; b: Point }) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / w,
    uz = (b[1] - a[1]) / w;
  const [p, q] = [wall.a, wall.b].map(([x, z]) => ({ along: (x - a[0]) * ux + (z - a[1]) * uz, off: Math.abs((x - a[0]) * uz - (z - a[1]) * ux) }));
  return p.off < 0.3 && q.off < 0.3 ? Math.max(0, Math.min(w, Math.max(p.along, q.along)) - Math.max(0, Math.min(p.along, q.along))) : 0;
}
/** Whether a shop stands on this wall or on a part of it: the city can record a row of shops as one long wall over several short ones. */
export function alongside(shop: Pick<Store, "a" | "b">, wall: { a: Point; b: Point }) {
  return covered(shop, wall) > 0.5;
}
export function signTarget({ a, b, style }: Store, aspect: number): Point {
  const t = style === "vertical" && aspect < 1 ? 0.9 : 0.5;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
/** Metres from which a front `w` wide shows whole, with a margin on both sides. */
export function shopRange(w: number, aspect: number) {
  // The view is 48 degrees high.
  const wide = 2 * Math.tan((24 * Math.PI) / 180) * aspect;
  return Math.min(17, Math.max(9, (w + 1.4) / wide));
}

/** The shops that need a storefront even when their shared roof has a landmark. */
export function genericStores(shops: ShopPlace[], sites: readonly Pick<import("./landmarks").Site, "shopKeys">[]) {
  const modelled = new Set(sites.flatMap((site) => site.shopKeys ?? []));
  return modelled.size ? shops.filter((p) => !modelled.has(p.shop.key)) : shops;
}

// Keep observed openings in place when the sign has its own measured bounds,
// and leave out the generic shop front where the photos gave the real one.
export function visibleStores(
  shops: ShopPlace[],
  drawings: Pick<
    import("./facades").Drawing,
    "a" | "b" | "plaque" | "survey" | "read"
  >[],
) {
  const walls = new Map(drawings.map((d) => [frontKey(d.a, d.b), d.plaque]));
  const read = new Set(
    drawings
      .filter((d) => d.read)
      .map((d) => frontKey(...(d.survey ?? ([d.a, d.b] as [Point, Point])))),
  );
  const homes = drawings.filter((d) => d.read);
  // The wall of a shop without one of its own on the map is a guess, and the photos show what stands there.
  const mistaken = ({ fallback, faceA: a, faceB: b }: Shop) =>
    fallback && Math.max(0, ...homes.map((d) => covered({ a, b }, d))) > Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
  const shown = shops.filter((p) => !read.has(p.shop.edge) && !mistaken(p.shop));
  return shown.map((place) => {
    const plaque = walls.get(place.shop.edge);
    return plaque ? { ...place, shop: { ...place.shop, plaque } } : place;
  });
}
