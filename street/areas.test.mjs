import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { crowded, denser, mostCars, sized } from "./app/villeray/carLists.ts";
import { fuelStations, onForecourt } from "./app/villeray/fuelPlan.ts";
import { clearSites, models, modelsOf, siteSpruces } from "./app/villeray/landmarks/index.ts";
import { zonesOf } from "./app/villeray/neighbours.ts";
import { areaOf, areas, factsOf, plotOf, plots, settleIn, shiftOf, shownWith, startOf } from "./app/villeray/place.ts";
import { askEarly } from "./app/villeray/opening.ts";
import { stations } from "./app/villeray/stationPlan.ts";
import { zone, zoneOf } from "./app/villeray/zone.ts";
import { movedBy } from "./moved.mjs";

const [villeray, patrie] = areas;
const box = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];

test("a build step without area facts uses the whole map until the boundary is available", () => {
  const result = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import "./here.mjs";
    import { zone } from "./app/villeray/zone.ts";
    console.log(JSON.stringify(zone.outline));
  `], { cwd: new URL(".", import.meta.url), env: { ...process.env, AREA: patrie.slug, FACTS: "" }, stdio: "pipe" });
  const [w, h] = patrie.size;
  assert.deepEqual(JSON.parse(result), box(-w / 2, -h / 2, w, h));
});

test("a link says which area it shows, and shows the first without one", () => {
  assert.equal(areaOf("").slug, "villeray");
  assert.equal(areaOf("?area=petite-patrie&hour=14:00").slug, "petite-patrie");
  assert.equal(areaOf("?area=atlantis").slug, "villeray");
});

test("the map shows the areas that are released, and one more that a build names", () => {
  const slugs = (list) => list.map(({ slug }) => slug);
  const list = [{ slug: "a", released: true }, { slug: "b", released: true }, { slug: "c" }, { slug: "d" }];
  assert.deepEqual(slugs(shownWith(list)), ["a", "b"]);
  assert.deepEqual(slugs(shownWith(list, "c")), ["a", "b", "c"]);
  assert.deepEqual(slugs(shownWith(list, "b")), ["a", "b"]);
  assert.ok(areas[0].released, "the first area gives the page its origin");
  if (!process.env.AREA) {
    assert.deepEqual(slugs(plots), slugs(areas.filter((a) => a.released)));
    for (const { slug } of areas.filter((a) => !a.released)) assert.equal(areaOf(`?area=${slug}`), areas[0], slug);
  }
});

test("every area has a map of the size that the ground, its pictures and shaders count on", () => {
  for (const { size, slug } of areas) assert.deepEqual(size, [4096, 3584], slug);
  assert.equal(new Set(areas.map((a) => a.base)).size, areas.length);
});

test("a place keeps its spot in the city on the map of another area", () => {
  const [x, z] = shiftOf(villeray, patrie),
    [u, v] = shiftOf(patrie, villeray);
  assert.deepEqual([x + u, z + v], [0, 0]);
  // The middle of the second map lies east and south of that of the first.
  assert.ok(u > 0 && v > 0);
  assert.equal(villeray.origin[0] + 100, patrie.origin[0] + 100 + x);
  assert.equal(villeray.origin[1] - 50, patrie.origin[1] - (50 + z));
});

test("an area without anything written down about it has an outline and nothing else", async () => {
  await settleIn(await factsOf(patrie, async () => undefined));
  assert.equal(zone.name, "La Petite-Patrie");
  assert.ok(zone.away(0, 0) < -1700 && zone.away(2100, 0) > 0);
  assert.deepEqual([stations.length, fuelStations.length], [0, 0]);
  assert.ok(!onForecourt(509, -709));
  await settleIn(await factsOf(patrie, async () => Promise.reject(Error("offline"))));
  assert.equal(stations.length, 0);
});

test("the files of a plot lie in its own folder, and its visit starts in the metres of the page", () => {
  assert.equal(plotOf(villeray).base, "");
  assert.equal(plotOf(patrie).base, "/plots/petite-patrie");
  assert.deepEqual(startOf(villeray), villeray.start);
  assert.deepEqual(startOf(patrie), [patrie.start[0] + 1856, patrie.start[1] + 656]);
});

// Two areas with a border street of 30 metres that lies in both, and one without an outline.
const folders = ["west", "east", "bare"].map((slug) => ({ slug, base: "/" + slug }));
const written = async (path) => {
  if (path === "/west/place/zone.json") return { name: "West", outline: box(-500, -500, 515, 1000) };
  if (path === "/east/place/zone.json") return { name: "East", outline: box(-15, -500, 800, 1000) };
  throw Error("nothing at " + path);
};

test("the areas with an outline are known where they lie", async () => {
  const zones = await zonesOf(written, folders);
  assert.deepEqual(zones.map(({ plot }) => plot.slug), ["west", "east"]);
  assert.ok(zones[1].zone.away(700, 0) < 0);
});

test("what the page needs first is asked for early, in the folder of the area that the link names", () => {
  const asked = [];
  const old = [globalThis.location, globalThis.document, globalThis.screen];
  const root = { dataset: {} };
  globalThis.screen = { width: 390, height: 844 };
  globalThis.location = { search: "?area=petite-patrie" };
  globalThis.document = { documentElement: root, createElement: () => ({}), head: { append: (link) => asked.push(link.href) } };
  try {
    askEarly({ "petite-patrie": "/areas/petite-patrie" }, ["/district/district.bin", "/place/zone.json"]);
    assert.equal(root.dataset.elsewhere, "");
    globalThis.screen = { width: 1440, height: 900 };
    globalThis.location = { search: "?area=atlantis" };
    delete root.dataset.elsewhere;
    askEarly({ "petite-patrie": "/areas/petite-patrie" }, ["/district/homes.bin"]);
    assert.equal(root.dataset.elsewhere, undefined);
  } finally {
    [globalThis.location, globalThis.document, globalThis.screen] = old;
  }
  assert.equal(asked.pop(), "/cars/models.bin");
  assert.equal(asked.pop(), "/district/homes.bin");
  assert.equal(asked.pop(), "/cars/models-phone.bin");
  assert.ok(asked.length === 2 && asked.every((path) => path.startsWith("/areas/petite-patrie/")));
});

test("the light layer of the island knows the ground of every area, so that it can make way for each", () => {
  const { folder } = JSON.parse(readFileSync(new URL("app/villeray/island/version.json", import.meta.url), "utf8"));
  const { quarters } = JSON.parse(readFileSync(new URL(`public/island/${folder}/index.json`, import.meta.url), "utf8"));
  assert.deepEqual(areas.filter(({ quartier }) => !quarters.includes(quartier)).map(({ slug }) => slug), []);
});

/** What a file below `public` holds. */
const published = (path) => {
  const bytes = readFileSync(new URL(`public${path}`, import.meta.url));
  return JSON.parse(path.endsWith(".bin") ? gunzipSync(bytes) : bytes);
};

test("there is room for the parked cars of all areas that can stand at once, wherever somebody goes", async () => {
  const zones = await zonesOf(async (path) => published(path)),
    cars = new Map(zones.map(({ plot }) => [plot.slug, published(`${plot.base}/district/streetlife.bin`).cars]));
  // An area goes once it is 1,100 m behind.
  let most = 0;
  for (const { zone: { outline } } of zones)
    for (const [x, z] of outline.filter((_, i) => i % 12 === 0)) most = Math.max(most, zones.reduce((sum, { plot, zone }) => sum + (zone.away(x, z) < 1100 ? cars.get(plot.slug).length : 0), 0));
  // The plain city around them parks some thousands more.
  assert.ok(most + 6000 < mostCars, `${most} cars`);
  // Whoever arrives in a quiet area gets shapes for as many cars close by, and may go on to a busy one.
  const near = [...cars.values()].map((all) => crowded(all, [11, 48, 144, 384]).slice(0, sized));
  for (const level of near[0].keys()) {
    const many = near.map((levels) => levels[level]);
    assert.ok(Math.max(...many) <= Math.min(...many) * denser, `level ${level}: ${many}`);
  }
});

test("the models of an area stand on the mapped roofs they replace, on the page and in its own map", async () => {
  const slug = patrie.slug;
  const own = await factsOf(patrie, async () => undefined),
    plot = await factsOf(patrie, async () => undefined, plotOf(patrie).base);
  assert.deepEqual([own.middle, plot.middle], [[0, 0], [1856, 656]]);
  const [here, there] = [await modelsOf(slug, own.middle), await modelsOf(slug, plot.middle)];
  assert.ok(here.sites.length > 0);
  here.sites.forEach((site, i) => assert.deepEqual(there.sites[i].origin, [site.origin[0] + 1856, site.origin[1] + 656]));
  const map = JSON.parse(gunzipSync(readFileSync("public/areas/petite-patrie/district/district.bin")));
  const moved = movedBy(1856, 656)["district/district"](structuredClone(map));
  clearSites(map, here);
  clearSites(moved, there);
  moved.buildings.forEach((b, i) => {
    assert.ok(b.rings[0]?.length > 2, `roof ${b.id} has no outline left`);
    assert.deepEqual(b.rings.map((r) => r.length), map.buildings[i].rings.map((r) => r.length));
  });
});
