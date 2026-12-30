import { files } from "./here.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { longestName, nameLines, plate, plateStrips } from "./app/villeray/nameplates.ts";
import { allWayStops, crossingsOf, oneWayAt } from "./app/villeray/crossroads.ts";
import { busParts, busStack } from "./app/villeray/busSign.ts";
import sharp from "sharp";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve: (path, context, next) =>
    next(context.parentURL?.startsWith(root) && path.startsWith(".") && !path.endsWith(".ts") ? path + ".ts" : path, context),
});
const { Placards } = await import("./app/villeray/placards.ts");
const { Kit } = await import("./app/villeray/kit.ts");
const { busPlate, hangNames, hangSigns, parkBoard, signPlan } = await import("./app/villeray/signPosts.ts");
hooks.deregister();

const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`${name}.bin`, files))));
const life = read("district/streetlife"),
  wayside = read("signs/wayside"),
  faces = JSON.parse(readFileSync(new URL("signs/faces.json", files)));

test("a plate says the kind of way, its particle and its side above the name", () => {
  const said = {
    "Rue Boyer": [["Rue"], "Boyer"],
    "Avenue des Belges": [["Avenue des"], "Belges"],
    "Rue de Liège Ouest": [["Rue de", "ouest"], "Liège"],
    "Rue De Castelnau Est": [["Rue", "est"], "De Castelnau"],
    "Avenue de l'Esplanade": [["Avenue de l'"], "Esplanade"],
    "Rue du Mile End": [["Rue du"], "Mile End"],
    "Rue Le Gardeur": [["Rue"], "Le Gardeur"],
    "Rue D'Iberville": [["Rue"], "D'Iberville"],
    "Croissant Robert": [["Croissant"], "Robert"],
    "Côte du Vésinet": [["Côte du"], "Vésinet"],
    "Autoroute Métropolitaine Est": [[], "Autoroute Métropolitaine Est"],
  };
  for (const [name, lines] of Object.entries(said)) assert.deepEqual(nameLines(name), lines);
  for (const name of life.names) {
    const [small, large] = nameLines(name);
    assert.equal([...small.slice(0, 1), large, ...small.slice(1)].join(" ").toLowerCase().replace("' ", "'"), name.toLowerCase());
  }
});

test("the parts of a plate fill it, with the emblem beside the post", () => {
  for (const wide of [0.2, longestName])
    for (const left of [true, false]) {
      const strips = plateStrips(wide, left);
      assert.equal(strips[0].from, 0);
      strips.slice(1).forEach((s, i) => assert.equal(s.from, strips[i].to));
      assert.ok(Math.abs(strips.at(-1).to - plate.width) < 1e-9);
      assert.equal(strips.at(left ? 0 : -1).part, "emblem");
    }
});

// Streets that meet at 0, 0: x runs east and z south.
const road = (from, to, oneway = 0) => [[from, to], 5, 5, 0, 0, 0, oneway];
const cross = [road([-50, 0], [0, 0]), road([0, 0], [50, 0]), road([0, 50], [0, 0], 1), road([0, 0], [0, -50], 1)];

test("a tab shows who else stops, only where all do", () => {
  const crossings = crossingsOf(cross);
  assert.equal(crossings.length, 1);
  // Facing the west, the east and the south, where traffic comes from.
  const west = [-8, 5, Math.PI],
    east = [8, -5, 0],
    south = [5, 8, -Math.PI / 2];
  // From the west one sees the way out to the north on the left and the way in on the right.
  assert.deepEqual(allWayStops([west, east, south], crossings), ["oss", "sso", "sos"]);
  assert.deepEqual(allWayStops([west, east], crossings), [undefined, undefined]);
});

test("arrows follow one-way streets only", () => {
  const [crossing] = crossingsOf(cross);
  assert.equal(oneWayAt(crossing, 0), undefined);
  assert.ok(Math.abs(oneWayAt(crossing, -Math.PI / 2) - Math.PI / 2) < 1e-9);
});

test("the district has crossings where everyone stops and one-way streets", () => {
  const crossings = crossingsOf(life.axes);
  const tabs = allWayStops(life.stops, crossings);
  // An area of industry has few stop signs on many blocks, so the signs are what to count by.
  assert.ok(life.stops.length > 0 && tabs.filter(Boolean).length > life.stops.length / 4, `${tabs.filter(Boolean).length} on ${life.stops.length} signs`);
});

test("a bus plate stacks its lines without gaps and keeps room for three", () => {
  const { tall, parts } = busStack(["193 Est"]);
  assert.equal(parts.length, 2 + busParts.rows);
  assert.ok(Math.abs(tall - busParts.head - busParts.foot - 3 * busParts.row) < 1e-9);
  assert.ok(Math.abs(parts.at(-1).at - busParts.foot / 2) < 1e-9);
  assert.equal(busStack(["1", "2", "3", "4"]).parts.length, 6);
});

test("every sign of the district has its face, and every post stands", () => {
  const plan = signPlan(life, wayside);
  // The viewer tolerates incomplete sheets. A build must supply every face it asks for.
  const sheet = new Proxy(faces, {
    get(target, name) {
      assert.ok(Object.hasOwn(target, name), `Missing sign face: ${name}`);
      return target[name];
    },
  });
  const kit = new Kit(),
    plates = new Placards(sheet);
  for (const post of plan.names) hangNames(kit.stand(...[post.at[0], 0, post.at[1]]), plates, post, true);
  for (const s of plan.signs) hangSigns(kit.stand(s[0], 0, s[1]), plates, s, 1);
  for (const [x, z, facing, face] of plan.boards) parkBoard(kit.stand(x, 0, z, facing), plates, facing, face);
  for (const b of life.buses) busPlate(kit.stand(b[0], 0, b[1], b[2]), plates, plan.calls.get(b) ?? [], b[2]);
  for (const tab of plan.tabs.values()) assert.ok(faces["stops " + tab], tab);
  assert.ok(plates.positions.every(Number.isFinite) && plates.uvs.every((v) => v >= 0 && v <= 1));
  assert.ok(plan.calls.size > 0.85 * life.buses.length, "most stops know their lines");
});

test("both faces of a name plate can be read, and hang over the same place", () => {
  const plates = new Placards(faces);
  const post = { at: [0, 0], on: "own", flags: [{ name: "Rue Boyer", out: 0, way: 0 }] };
  hangNames(new Kit().stand(0, 0, 0), plates, post, false);
  const [emblem] = [faces.emblem.area];
  let shown = 0;
  for (let i = 0; i < plates.uvs.length / 2; i += 3) {
    const at = (k) => plates.positions.slice((i + k) * 3, (i + k) * 3 + 3);
    const uv = (k) => plates.uvs.slice((i + k) * 2, (i + k) * 2 + 2);
    const [a, b, c] = [at(0), at(1), at(2)];
    // The front of each triangle looks the way its normal says.
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    assert.ok(cross * plates.normals[i * 3 + 2] > 0);
    for (const [p, [u, v]] of [a, b, c].map((p, k) => [p, uv(k)]))
      // The edges of its picture are sums, which end in another last digit than the number they stand for.
      if (u > emblem[0] - 1e-9 && u < emblem[0] + emblem[2] + 1e-9 && 1 - v > emblem[1] - 1e-9 && 1 - v < emblem[1] + emblem[3] + 1e-9) {
        assert.ok(p[0] < 0.4, "the emblem hangs beside the post");
        shown++;
      }
  }
  assert.equal(shown, 12);
});

test("no two name plates hang over the same place", () => {
  const plates = signPlan(life, wayside).names.flatMap(({ at, flags }) => flags.map(({ name, out }) => ({ name, out, x: at[0] + Math.cos(out) * 0.55, z: at[1] - Math.sin(out) * 0.55 })));
  const met = plates.flatMap((p, i) =>
    plates.slice(i + 1).filter((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.45 && Math.abs(Math.sin(p.out - q.out)) < 0.34).map((q) => `${p.name} and ${q.name} at ${p.x.toFixed()},${p.z.toFixed()}`),
  );
  assert.deepEqual(met, []);
});

test("one corner has one post with its two names, and streets that go the same way lead off on either side of it", () => {
  const corner = (x, z, turn) => [x, z, 0, 0, 1, turn];
  const plan = (plates) => signPlan({ ...life, axes: [], signals: [], stops: [], lamps: [], buses: [], names: ["Rue A", "Rue B"], plates }, { ...wayside, lines: [], signs: [], boards: [] }).names;
  const twice = [[0, 0, 0, 0, 1, 1.57], [0.4, 0.9, 1, 1.57, 0, 0], [6, 0, 0, 0, 1, 1.57]];
  assert.deepEqual(plan(twice).map(({ at }) => at), [[0, 0], [6, 0]]);
  const [{ flags }] = plan([corner(0, 0, 0.2)]);
  assert.ok(Math.cos(flags[0].out - flags[1].out) < -0.9);
  const [square] = plan([corner(0, 0, 1.2)]);
  assert.deepEqual(square.flags.map(({ out }) => out), [0, 1.2]);
});

test("two corners less than two metres apart name each street once, and no plate lies over another", () => {
  // The shape of a real corner, moved to the origin: two streets go nearly the same way, and a third one is on both posts.
  const plates = [[0, 0, 0, 2.55, 1, -2.14], [-0.42, -1.91, 0, -0.51, 2, -0.6]];
  const { names } = signPlan({ ...life, axes: [], signals: [], stops: [], lamps: [], buses: [], names: ["Rue A", "Rue B", "Rue C"], plates }, { ...wayside, lines: [], signs: [], boards: [] });
  assert.deepEqual(names.flatMap(({ flags }) => flags.map(({ name }) => name)).sort(), ["Rue A", "Rue B", "Rue C"]);
  const at = names.flatMap(({ at, flags }) => flags.map(({ out }) => [at[0] + Math.cos(out) * 0.55, at[1] - Math.sin(out) * 0.55, out]));
  for (const [i, p] of at.entries()) for (const q of at.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.45 || Math.abs(Math.sin(p[2] - q[2])) > 0.34);
});

test("the sheet takes no more of the graphics memory than it is worth", async () => {
  for (const [name, most] of [["faces", 2048], ["faces-phone", 1448]]) {
    const { width, height } = await sharp(fileURLToPath(new URL(`signs/${name}.webp`, files))).metadata();
    assert.ok(width === most && height === most);
  }
});

test("a sign whose picture is not on the sheet of its area leaves its post bare", () => {
  const plates = new Placards({});
  hangSigns(new Kit().stand(0, 0, 0), plates, [0, 0, "own", [["stop", 0]]], 1);
  hangNames(new Kit().stand(0, 0, 0), plates, { at: [0, 0], on: "own", flags: [{ name: "Rue Boyer", out: 0, way: 0 }] }, false);
  busPlate(new Kit().stand(0, 0, 0), plates, [], 0);
  assert.equal(plates.positions.length, 0);
});
