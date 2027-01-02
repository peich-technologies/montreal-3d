// The published map as the page builds it: the settled town, every drawn and borrowed front, and
// what stands on the streets. Nothing here needs a browser.
import { files } from "../here.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("../app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (context.parentURL?.startsWith(root) && path.startsWith(".") && !/\.\w+$/.test(path)) path += ".ts";
    return next(path, context);
  },
});
const load = (name) => import(`../app/villeray/${name}.ts`);
export const code = {
  ...(await load("facades")),
  ...(await load("geo")),
  homes: await load("homes"),
  bearing: (await load("craft")).bearing,
  ...(await load("joinery")),
  ...(await load("planting")),
  ...(await load("shops")),
  ...(await load("slabs")),
  ...(await load("town")),
  ...(await load("typical")),
  ...(await load("yardBars")),
  ...(await load("forest")),
  ...(await load("terraces")),
  lanes: await load("lanes"),
  posts: await load("driving/posts"),
  stations: await load("stationPlan"),
  streets: (await load("bustle/streets")).streets,
  path: await load("bustle/path"),
  ...(await load("bustle/routes")),
  ...(await load("chores")),
  covers: (await load("driving/town")).covers,
  ...(await load("masonry")),
  sites: (await load("landmarks/index")).models.sites,
  siteSpruces: (await load("landmarks/index")).siteSpruces,
  clearDrawings: (await load("landmarks/index")).clearDrawings,
  withShops: (await load("shopFronts")).withShops,
  fuel: await load("fuelPlan"),
  siteSolids: (await load("driving/siteSolids")).siteSolids,
  works: { ...(await load("works/places")), ...(await load("works/setup")) },
  stands: await load("streetStands"),
  zone: (await load("zone")).zone,
  carModels: await load("carModels"),
  upperDoors: await load("upperDoors"),
};
hooks.deregister();

const here = new URL("../", import.meta.url);
const bytes = (name) => gunzipSync(readFileSync(new URL(`${name}.bin`, files)));
/** What every area has in common, such as the cars. */
export const shared = (name) => gunzipSync(readFileSync(new URL(`public/${name}.bin`, here)));
export const read = (name) => JSON.parse(bytes(name));

/** What stands across the edge, as the neighbours have it, from the file that ACROSS names. The rules count what is the area's own, so they leave it out. */
export const across = process.env.ACROSS && JSON.parse(readFileSync(process.env.ACROSS));
/** The lists of the streets with those from across the edge behind them. */
export const joined = (life) => (across ? { ...life, ...Object.fromEntries(Object.entries(across).map(([name, rows]) => [name, [...life[name], ...rows]])) } : life);

/** Every home with its details, and the complete homes that others borrow, as the page puts them together. */
function published() {
  const { homes, plans, version, lanes, tightYards } = read("district/homes");
  const patterns = new Map();
  // An area whose homes have no drawing of their own has no `homes` folder once it came through an archive.
  const folder = (name) => (existsSync(new URL(`district/${name}/`, files)) ? readdirSync(new URL(`district/${name}/`, files)) : []).filter((f) => f.startsWith(version)).map((f) => read(`district/${name}/${f.slice(0, -4)}`));
  for (const { homes: shells } of folder("shells")) for (const [i, shell] of shells) Object.assign(homes[i], shell);
  for (const [i, more] of read("district/patterns")) patterns.set(homes[i], { ...homes[i], ...more });
  const full = new Map(folder("homes").flatMap((square) => square.homes.map(([i, more]) => [homes[i], code.homes.complete(homes[i], more)])));
  return { homes, plans, patterns, full, lanes, tightYards };
}

/** Everything the audit needs, once. */
export function world() {
  const { settle, bindDrawings, borrowed, pavementHeight, sidewalkRise, height } = code;
  const stores = read("district/shops"),
    parks = read("district/parks"),
    life = read("district/streetlife");
  const { data } = settle(read("district/district"), stores, { outlines: parks.outlines, replaced: parks.replaced, shore: parks.shore });
  const { heights } = data;
  const ground = (x, z) => height(heights, x, z),
    road = (x, z) => pavementHeight(heights, x, z),
    step = (x, z) => road(x, z) + sidewalkRise;
  const { homes, plans: written, patterns, full, lanes, tightYards } = published();
  data.lanes = lanes;
  data.tightYards = tightYards;
  const bound = bindDrawings(data.buildings, homes),
    plans = code.readPlans(data, written, homes, patterns);
  const shown = [...new Set(bound.values())].map((d) => full.get(d) ?? d);
  const lent = all(borrowed(data, plans, step, ground), plans);
  return { data, parks, life, bound, plans, shown, lent, ground, road, step };
}
/** The borrowed homes of every square of the map. */
export function all(around, plans) {
  const size = 80, blocks = new Map();
  for (const { a, b } of plans.keys()) {
    const [i, j] = a.map((v, k) => Math.floor((v + b[k]) / 2 / size));
    blocks.set(i + "/" + j, [i, j]);
  }
  return [...blocks.values()].sort(([i, j], [u, v]) => i - u || j - v).flatMap(([i, j]) => around(i, j, size));
}
