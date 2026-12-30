import { inside, type District } from "./geo.ts";
import type { Town } from "./homes.ts";
import { clearStations } from "./fuelPlan.ts";
import { clearSites, modelsOf } from "./landmarks/index.ts";
import { comeIn, settleIn, type Facts } from "./place.ts";
import type { FuelStation } from "./fuelPlan.ts";
import type { Models } from "./landmarks/index.ts";
import { unpacked } from "./unpacked.ts";
import {
  attachFronts,
  frontKey,
  shopPlaces,
  type ShopPlace,
  type Store,
} from "./shops.ts";
import type { Park } from "./park";

type Arriving = Promise<ArrayBuffer | undefined>;
/** The packed map files, on their way. Each is read as soon as it is here. */
export type TownFiles = {
  /** What is known about the area. Without it, that of the area one is in already holds. */
  facts?: Promise<Facts | undefined>;
  district: Arriving;
  shops: Arriving;
  grounds?: Arriving;
  homes?: Arriving;
};
/** What the parks and sports grounds take from the rest of the map. */
export type Grounds = Pick<Park, "outlines" | "replaced" | "shore">;
export type Settled = {
  data: District;
  fields?: Grounds;
  shops: ShopPlace[];
  /** The walls that carry a shop. */
  edges: Set<string>;
};

async function read<A>(file?: Arriving): Promise<A | undefined> {
  const bytes = await file;
  return bytes && unpacked(new Response(bytes));
}
async function needed<A>(file: Arriving): Promise<A> {
  const found = await read<A>(file);
  if (!found) throw Error("Map unavailable");
  return found;
}

// The city moves benches and tables around, so some records sit on a playing field.
const played = [
  "clay",
  "sand",
  "green court",
  "blue court",
  "red court",
  "slate court",
  "rink",
  "pool",
];

/** Fits the parts of the map together: the same on the page, in its workers and in a build. */
export function settle(
  data: District,
  stores: Store[],
  fields?: Grounds,
  /** What stands here instead of a mapped roof. Without it, whatever does in the area one is in. */
  own: { models?: Pick<Models, "sites">; fuelStations?: readonly FuelStation[] } = {},
): Settled {
  data.heights.middle = data.middle;
  data.jarry ??= { pond: [], paths: [], items: {} };
  clearSites(data, own.models);
  const kept = clearStations(data, stores, own.fuelStations);
  if (fields) {
    // Stadiums and park shelters have their own drawing instead of a block.
    const drawn = new Set(fields.replaced);
    data.buildings = data.buildings.filter((b) => !drawn.has(b.id));
    const courts = played.flatMap((kind) => fields.outlines[kind] ?? []);
    const { items } = data.jarry;
    for (const kind of Object.keys(items) as (keyof typeof items)[])
      items[kind] = items[kind]!.filter(
        ([x, z]) => !courts.some((rings) => inside([x, z], rings)),
      );
  }
  attachFronts(kept, data.buildings);
  const shops = shopPlaces(kept, data.buildings);
  const edges = new Set(shops.map((r) => r.shop.edge));
  for (const r of shops)
    if (r.shop.style === "raised") edges.add(frontKey(r.shop.faceB, r.shop.b));
  for (const { shop, roof } of shops) for (const f of roof.faces) if (frontKey(f.a, f.b) === shop.edge) f.shop = true;
  return { data, fields, shops, edges };
}

const nobody = (): Town => ({
  version: "",
  squares: [],
  blocks: [],
  homes: [],
  lent: [],
  plans: [],
  cuts: [],
  hedges: [],
  walks: [],
});
/** Reads the map of the one area that this thread is about. Without their file the homes are not drawn. */
export async function settleTown(files: TownFiles) {
  const [data, stores, fields, town] = await Promise.all([
    needed<District>(files.district),
    read<Store[]>(files.shops),
    read<Grounds>(files.grounds),
    read<Town>(files.homes),
    files.facts?.then((facts) => facts && settleIn(facts)),
  ]);
  data.lanes = town?.lanes;
  data.tightYards = town?.tightYards;
  return { ...settle(data, stores ?? [], fields), town: town ?? nobody() };
}
/** Reads the map of an area that comes up beside others. */
export async function joinTown(files: TownFiles & { facts: Promise<Facts> }) {
  const [data, stores, fields, town, facts] = await Promise.all([
    needed<District>(files.district),
    read<Store[]>(files.shops),
    read<Grounds>(files.grounds),
    read<Town>(files.homes),
    files.facts,
  ]);
  data.lanes = town?.lanes;
  data.tightYards = town?.tightYards;
  const models = await modelsOf(facts.area.slug, facts.middle);
  comeIn(facts);
  const own = { models, fuelStations: facts.fuelStations?.stations ?? [], stations: facts.bixiStations ?? [] };
  return { ...settle(data, stores ?? [], fields, own), town: town ?? nobody(), facts, ...own };
}
