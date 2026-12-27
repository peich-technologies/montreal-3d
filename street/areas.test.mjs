import assert from "node:assert/strict";
import { absent } from "./missing.mjs";
import test from "node:test";
import { fuelStations, onForecourt } from "./app/villeray/fuelPlan.ts";
import { models, siteSpruces } from "./app/villeray/landmarks/index.ts";
import { goesOn, wholeZone, zonesOf } from "./app/villeray/neighbours.ts";
import { areaOf, areas, factsOf, plotOf, plots, settleIn, shiftOf, shownWith, startOf } from "./app/villeray/place.ts";
import { askEarly } from "./app/villeray/opening.ts";
import { stations } from "./app/villeray/stationPlan.ts";
import { zone, zoneOf } from "./app/villeray/zone.ts";

const [villeray, patrie] = areas;
const box = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];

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
  assert.deepEqual([stations.length, fuelStations.length, models.sites.length, siteSpruces().length], [0, 0, 0, 0]);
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

test("the light stands where the detail ends, and not between two areas", async () => {
  const [, ...beside] = await zonesOf(written, folders);
  assert.ok(goesOn(beside, 0, 0));
  assert.ok(!goesOn(beside, -500, 0));
  assert.ok(!goesOn(beside, -250, -500));
});

test("someone who goes from one area into the next never leaves the detailed city", async () => {
  const zones = await zonesOf(written, folders),
    whole = wholeZone(() => zones);
  for (let x = -400; x <= 700; x += 5) assert.ok(whole.away(x, 0) < 0, `${x}`);
  assert.ok(whole.away(-520, 0) > 0 && whole.away(800, 0) > 0);
  // A gap that is no wider than a street belongs to it too.
  const apart = [box(0, 0, 100, 100), box(120, 0, 100, 100)].map((outline) => ({ zone: zoneOf({ name: "", outline }) }));
  assert.ok(wholeZone(() => apart).away(110, 50) < 0);
  assert.ok(wholeZone(() => apart).away(110, 150) > 0);
});

test("what the page needs first is asked for early, in the folder of the area that the link names", () => {
  const asked = [];
  const old = [globalThis.location, globalThis.document];
  const root = { dataset: {} };
  globalThis.location = { search: "?area=petite-patrie" };
  globalThis.document = { documentElement: root, createElement: () => ({}), head: { append: (link) => asked.push(link.href) } };
  try {
    askEarly({ "petite-patrie": "/areas/petite-patrie" }, ["/district/district.bin", "/place/zone.json"]);
    assert.equal(root.dataset.elsewhere, "");
    globalThis.location = { search: "?area=atlantis" };
    delete root.dataset.elsewhere;
    askEarly({ "petite-patrie": "/areas/petite-patrie" }, ["/district/homes.bin"]);
    assert.equal(root.dataset.elsewhere, undefined);
  } finally {
    [globalThis.location, globalThis.document] = old;
  }
  assert.equal(asked.pop(), "/district/homes.bin");
  assert.ok(asked.length === 2 && asked.every((path) => path.startsWith("/areas/petite-patrie/")));
});

test("a build to look at one area leaves out released ones whose files are not there, and a build for all stops at them", () => {
  const list = [{ slug: "a", released: true, base: "" }, { slug: "b", released: true, base: "/areas/b" }, { slug: "c", base: "/areas/c" }];
  assert.deepEqual(shownWith(list, "c").map(({ slug }) => slug), ["a", "b", "c"]);
  assert.deepEqual(shownWith(list, "c", "b").map(({ slug }) => slug), ["a", "c"]);
  const there = (base) => base !== "/areas/b";
  assert.equal(absent(list, "c", there), "b");
  assert.equal(absent(list, undefined, there), "", "nothing is left out in silence");
  // Its own files have to be there, whatever is set.
  assert.equal(absent(list, "b", there), "");
});
