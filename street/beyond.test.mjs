// What a plot knows of the streets of its neighbours, and draws the same whether or not they are up.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { plots } from "./app/villeray/place.ts";
import { beyondOf } from "./beyond.mjs";

const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve: (path, context, next) =>
    context.parentURL?.startsWith(root) && /^\.\.?\//.test(path) && !/\.(ts|json)$/.test(path) ? next(path + ".ts", context) : next(path, context),
});
const { nothingBeyond, withBeyond } = await import("./app/villeray/beyond.ts");
const { allWayStops, crossingsOf } = await import("./app/villeray/crossroads.ts");
const { signPlan } = await import("./app/villeray/signPosts.ts");
const { sitesOf } = await import("./app/villeray/works/places.ts");
const { worksOf } = await import("./app/villeray/works/season.ts");
const { passing } = await import("./app/villeray/works/passing.ts");
const { winterStreets } = await import("./app/villeray/winterStreets.ts");
const { placed: placedAt } = await import("./app/villeray/works/records.ts");
const { snowyDay, today } = await import("./app/villeray/works/feed.ts");
const { zoneOf } = await import("./app/villeray/zone.ts");
hooks.deregister();

const road = (from, to, oneway = 0) => [[from, to], 5, 5, 12, 88, 0, oneway];
// A crossing at 0, 0 on the edge between two maps: the west and the south are ours. The ends of their
// streets are a centimetre off, on the other side of a rounded number.
const ours = [road([-100, 0.049], [0, 0.049]), road([0, 100], [0, 0.049], 1)],
  theirs = [road([0, 0.058], [100, 0.058]), road([0.008, 0.052], [0, -100], 1)];

test("streets of two maps meet at one crossing", () => {
  assert.equal(crossingsOf(ours).length, 0);
  const [crossing, ...others] = crossingsOf([...ours, ...theirs]);
  assert.equal(others.length, 0);
  assert.equal(crossing.arms.length, 4);
});

const life = {
  ...nothingBeyond(),
  axes: ours,
  names: ["Rue Une", "Rue Deux"],
  plates: [[-7, 7, 0, 0, 1, Math.PI / 2]],
  stops: [[-8, 5, Math.PI], [5, 8, -Math.PI / 2]],
};
const beyond = { ...nothingBeyond(), axes: theirs, stops: [[8, -5, 0]] };
const wayside = { signs: [], boards: [], lines: [] };

test("signs at a crossing on the edge know the streets and stops on both sides", () => {
  const alone = signPlan(life, wayside),
    plan = signPlan(life, wayside, beyond);
  assert.deepEqual([alone.tabs.size, plan.tabs.size], [0, 2]);
  assert.equal(plan.names.length, 1);
  assert.deepEqual(plan.posts, alone.posts, "a plot hangs its own plates only");
  const [, second] = plan.names[0].flags;
  assert.ok(Math.abs(second.way - Math.PI / 2) < 0.01, "the one-way street goes north");
  assert.equal(alone.names[0].flags[1].way, undefined);
});

/** How high the snow lies around a place 50 m along the first street, on its right (1) or left (-1). */
const banks = (data, side = 1) => {
  let made;
  const group = winterStreets(data, () => 0, () => [], () => false, { value: 1 }, {}, false, { give: (_, chore) => (made = [...chore]) });
  group.focus(-50, 0);
  assert.ok(made);
  const { array } = group.children[0].geometry.attributes.position;
  let high = 0;
  for (let i = 0; i < array.length; i += 3) if (Math.abs(array[i] + 50) < 2 && array[i + 2] * side > 0 && array[i + 2] * side < 8) high = Math.max(high, array[i + 1]);
  return high;
};

test("no snow bank lies where another street runs right beside, also one of the next map", () => {
  const beside = (z) => road([-100, z], [0, z]);
  assert.ok(banks(life, 1) > 0.1 && banks(life, -1) > 0.1);
  for (const data of [{ ...life, axes: [ours[0], beside(9)] }, { ...life, axes: [ours[0]], others: [beside(9)] }]) {
    assert.ok(banks(data, 1) < 0.02);
    assert.ok(banks(data, -1) > 0.1, "the other side keeps its bank");
  }
  // Two metres of kerbed median between the roadways keep theirs.
  assert.ok(banks({ ...life, axes: [ours[0]], others: [beside(12.05)] }, 1) > 0.1);
});

test("the snow bank leaves a bus stop of the other side free", () => {
  const other = { ...beyond, buses: [[-50, 6, 0, 0]] };
  assert.ok(banks(life) > 0.1);
  assert.ok(banks(withBeyond(life, other)) < 0.02);
  assert.equal(withBeyond(life, other).axes, life.axes);
});

const names = [
  { name: "Rue Une", lines: [[[-100, 0], [100, 0]]] },
  { name: "Rue Deux", lines: [[[0, 100], [0, -100]]] },
  { name: "Rue Ouest", lines: [[[-100, 0], [-100, 100]]] },
  { name: "Rue Est", lines: [[[100, 0], [100, 100]]] },
];
const sides = [road([-100, 0.049], [-100, 100]), road([100, 0.058], [100, 100])];
const permit = (id, x, z, more) => ({
  id, start: "2025-08-01", end: "2025-08-30", reason: "Toiture", by: "", x, z,
  impacts: [{ street: "rue Une", from: "rue Ouest", to: "rue Deux", width: 3, lane: "parking", walk: "", far: "", bike: false, ...more }],
});
const maps = [
  { axes: [...ours, sides[0]], other: [...theirs, sides[1]] },
  { axes: [...theirs, sides[1]], other: [...ours, sides[0]] },
];
const placed = (permits) =>
  maps.map(({ axes, other }) => sitesOf({ date: "2025-08-08", permits }, axes, names, () => true, undefined, undefined, other));

test("works on a shared street belong to the map that has the street, wherever their point lies", () => {
  const [a, b] = placed([permit("west", -50, -4), permit("east", 50, 4, { from: "rue Deux", to: "rue Est" })]);
  assert.deepEqual([a, b].map(({ sites }) => sites.map((s) => s.id)), [["west"], ["east"]]);
  assert.deepEqual([a, b].map(({ left }) => left.length), [0, 0], "nothing is reported as lost that the other map shows");
});

test("a street that is closed across the edge is closed on both maps, and set up on one", () => {
  const [a, b] = placed([permit("long", -50, 0, { to: "rue Est", lane: "closed", width: 9 })]);
  assert.deepEqual([a.sites.length, b.sites.length], [1, 0]);
  assert.deepEqual([a.closed, b.closed], [[], [0]]);
  const works = passing([], b.closed);
  assert.ok(works.shut(0, 1) && works.shut(0, -1) && !works.shut(1, 1));
  assert.ok(!works.at(0));
});

test("permits just over the edge count where a neighbour is, and nowhere else", async (t) => {
  const square = (x, z) => [[x, z], [x + 200, z], [x + 200, z + 200], [x, z + 200]];
  const zone = zoneOf({ name: "", outline: square(-200, 0) });
  t.mock.method(globalThis, "fetch", async (address) =>
    String(address).startsWith("http") ? Response.error() : Response.json({ date: "2025-08-08", permits: [permit("own", -30, 4), permit("outside", -70, -4)] }),
  );
  const near = { ...nothingBeyond(), axes: maps[0].other, zones: [square(-60, -200)], summer: [permit("next", -55, -4)] };
  const at = { base: "", origin: [0, 0], boroughs: [] };
  const { sites } = await worksOf(false, maps[0].axes, names, () => false, at, zone, new AbortController().signal, [], near);
  assert.deepEqual(sites.flatMap(({ site }) => site.permits.map((p) => p.permit.id)).sort(), ["next", "own"]);
});

test("a permit that both maps hear of from the city stands on one of them", async (t) => {
  // Two places on the edge, a few metres to either side of the middle of the street.
  const origin = [295300, 5045000],
    [lon, lat] = [-73.62285621176679, 45.5502100208634];
  const [x, z] = placedAt(lon, lat, origin);
  const move = ([points, ...rest]) => [points.map(([u, v]) => [u + x + 50, v + z]), ...rest],
    moved = maps.map(({ axes, other }) => ({ axes: axes.map(move), other: other.map(move) })),
    called = names.map(({ name, lines }) => ({ name, lines: lines.map((line) => move([line])[0]) }));
  const day = today();
  const rows = [-4, 4].map((off, i) => ({
    id: `r${i}`, permit_permit_id: `P${i}`, duration_start_date: `${Number(day.slice(0, 4)) - 1}-01-01T20:00:00Z`, duration_end_date: `${Number(day.slice(0, 4)) + 1}-01-01T20:00:00Z`,
    reason_category: "Toiture", organizationname: "", longitude: String(lon), latitude: String(lat + off / 111000),
  }));
  const impacts = rows.map(({ id }) => ({ id_request: id, name: "rue Une", fromname: "rue Ouest", toname: "rue Deux", streetimpactwidth: "0-3 mètres", streetimpacttype: "Voie de stationnement" }));
  t.mock.method(globalThis, "fetch", async (address) => {
    const asked = new URL(address).searchParams.get("resource_id");
    return Response.json({ success: true, result: { records: asked.startsWith("cc41") ? rows : impacts } });
  });
  const outlines = [[z, z + 300], [z - 300, z]].map(([north, south]) => [[x - 300, north], [x + 300, north], [x + 300, south], [x - 300, south]]);
  const shown = await Promise.all(
    moved.map(async ({ axes, other }, i) => {
      const beyond = { ...nothingBeyond(), axes: other, zones: [outlines[1 - i]] };
      const area = { base: "", origin, boroughs: ["one"] };
      const { sites, live } = await worksOf(snowyDay(day), axes, called, () => false, area, zoneOf({ name: "", outline: outlines[i] }), new AbortController().signal, [], beyond);
      assert.ok(live);
      return sites.flatMap(({ site }) => site.permits.map((p) => p.permit.id)).sort();
    }),
  );
  assert.deepEqual(shown, [["P0", "P1"], []]);
});

test("a plot learns of what lies along its edge, and of nothing far away", () => {
  const map = (axes, more) => ({ ...nothingBeyond(), plates: [], axes, ...more });
  const far = road([600, 0], [700, 0]);
  const found = beyondOf(map(ours), [
    map([...theirs, far], { stops: [[8, -5, 0], [600, 5, 0]], names: [names[0], { name: "Rue Loin", lines: [[[600, 0], [700, 0]]] }], summer: [permit("a", 40, 0), permit("b", 650, 0)] }),
  ]);
  assert.deepEqual(found.axes, theirs);
  assert.deepEqual(found.stops, [[8, -5, 0]]);
  assert.deepEqual(found.names.map(({ name }) => name), ["Rue Une"]);
  assert.deepEqual(found.summer.map(({ id }) => id), ["a"]);
});

const file = (plot, name) => new URL(`public${plot.base}/${name}.bin`, import.meta.url);
const read = (plot, name) => JSON.parse(gunzipSync(readFileSync(file(plot, name))));
const built = plots.filter((plot) => existsSync(file(plot, "district/beyond")));

test("where areas meet, signs come out as on one map of the whole city", { skip: built.length < 2 }, () => {
  const lives = built.map((plot) => read(plot, "district/streetlife"));
  const all = (name) => lives.flatMap((life) => life[name]);
  const whole = allWayStops(all("stops"), crossingsOf(all("axes")));
  let first = 0;
  for (const [i, plot] of built.entries()) {
    const life = lives[i],
      faces = JSON.parse(readFileSync(new URL(`public${plot.base}/signs/faces.json`, import.meta.url)));
    const plan = signPlan(life, read(plot, "signs/wayside"), read(plot, "district/beyond"));
    const together = signPlan({ ...life, axes: all("axes"), stops: life.stops }, wayside, { ...nothingBeyond(), stops: lives.filter((l) => l !== life).flatMap((l) => l.stops) });
    plan.names.forEach(({ at, flags }, k) =>
      flags.forEach((flag, n) => {
        const other = together.names[k].flags[n];
        assert.equal(flag.out, other.out, `${flag.name} at ${at}`);
        // The halves of a street may bend a little where they meet.
        assert.ok(flag.way === other.way || Math.cos(flag.way - other.way) > 0.9, `the way of ${flag.name} at ${at}`);
      }),
    );
    assert.deepEqual(life.stops.map((s) => plan.tabs.get(s)), whole.slice(first, (first += life.stops.length)));
    for (const tab of plan.tabs.values()) assert.ok(faces["stops " + tab], `${plot.slug} has no picture of ${tab}`);
  }
});
