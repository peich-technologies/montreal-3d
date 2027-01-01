import { area, areas, files, pilot } from "./here.mjs";
import { leftovers } from "./leftovers.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { peopleModels } from "./app/villeray/bustle/peopleModels.ts";
import { crews } from "./app/villeray/works/crew.ts";
import { snowyDay, today, worksFor } from "./app/villeray/works/feed.ts";
import { pointAt } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { Vector3 } from "three";
import * as shapes from "./app/villeray/works/shapes.ts";
import { activeOn, permitsFrom, placed, tradeOf } from "./app/villeray/works/records.ts";
import { axisPoint } from "./app/villeray/axes.ts";
import { clears, heavy, inSite, layout, onSite, wallsOf } from "./app/villeray/works/setup.ts";
import { passing } from "./app/villeray/works/passing.ts";
import { covers } from "./app/villeray/driving/town.ts";
import { onGround } from "./app/villeray/stationPlan.ts";
import { zone } from "./app/villeray/zone.ts";
import { leftOver, offOf, plainName, shuts, sitesOf, streetNames } from "./app/villeray/works/places.ts";

const PROJ = [
  [-73.62285621176679, 45.5502100208634, -92.706, -595.886],
  [-73.61465652545563, 45.5437170666133, 546.501, 126.632],
  [-73.6, 45.56, 1693.28, -1681.383],
];
const permit = {
  id: "a1",
  permit_permit_id: "OCC-1",
  duration_start_date: "2026-12-20T19:00:00Z",
  duration_end_date: "2026-12-24T18:59:59Z",
  reason_category: "Autre",
  organizationname: "Telecon ",
  longitude: "-73.62285621176679",
  latitude: "45.5502100208634",
};
const impact = {
  id_request: "a1",
  name: "rue Chambord ",
  fromname: "rue Jarry Est ",
  toname: "boulevard Crémazie Est ",
  streetimpactwidth: "6-9 mètres",
  streetimpacttype: "Rue barrée",
  sidewalk_blockedtype: "Barré",
  backsidewalk_blockedtype: "Obstrué (un passage piéton de 1,5 m est conservé)",
  bikepath_blockedtype: "Aucun impact / non applicable",
};

test("a place in degrees lands where the city's own grid has it", { skip: !pilot }, () => {
  // Worked out with PROJ, from EPSG:4617 to EPSG:2950, less 295300 east and from 5045000 north.
  for (const [lon, lat, x, z] of PROJ) {
    const [u, v] = placed(lon, lat, area.origin);
    assert.ok(Math.hypot(u - x, v - z) < 0.02, `${u} ${v} for ${x} ${z}`);
  }
});

test("a permit and what it takes of the street become one record", () => {
  const [p] = permitsFrom([permit], [impact, { ...impact, id_request: "other" }], area.origin);
  assert.equal(p.id, "OCC-1");
  assert.equal(p.by, "Telecon");
  assert.deepEqual(p.impacts, [
    {
      street: "rue Chambord",
      from: "rue Jarry Est",
      to: "boulevard Crémazie Est",
      width: 9,
      lane: "closed",
      walk: "closed",
      far: "narrowed",
      bike: false,
    },
  ]);
});

test("the first and last days are those of Montréal, in winter and in summer", () => {
  const [p] = permitsFrom([permit], [], area.origin);
  assert.deepEqual([p.start, p.end], ["2026-12-21", "2026-12-24"]);
  const [s] = permitsFrom(
    [{ ...permit, duration_start_date: "2025-08-04T20:00:00Z", duration_end_date: "2025-08-08T19:59:59Z" }],
    [],
    area.origin,
  );
  assert.deepEqual([s.start, s.end], ["2025-08-05", "2025-08-08"]);
  assert.ok(activeOn(s, "2025-08-05") && activeOn(s, "2025-08-08"));
  assert.ok(!activeOn(s, "2025-08-04") && !activeOn(s, "2025-08-09"));
});

test("a record without a place or dates is left out", () => {
  assert.deepEqual(permitsFrom([{ ...permit, longitude: null }, { ...permit, duration_end_date: "" }], [], area.origin), []);
});

test("the kind of work comes from the city's words, and only then from the firm's name", () => {
  const of = (reason, by = "") => tradeOf({ reason, by });
  assert.deepEqual(of("Égouts et aqueducs - Excavation"), { trade: "sewer", guessed: false });
  assert.deepEqual(of("Égouts et aqueducs - Inspection et nettoyage"), { trade: "inspection", guessed: false });
  assert.deepEqual(of("Construction/rénovation sans excavation", "Les Pavages X"), { trade: "building", guessed: false });
  assert.deepEqual(of("Autre", "Les Pavages Céka"), { trade: "paving", guessed: true });
  assert.deepEqual(of("Autre", "Artelia Canada"), { trade: "other", guessed: false });
  assert.equal(of("S-2 Infrastructure souterraine mineure ou équipement hors-sol - Réseaux de gaz").trade, "gas");
});

const plan = [
  // A street of 100 m to the east, 10 m wide, and its next block, between two streets to the south.
  [[[0, 0], [100, 0]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
  [[[100, 0], [200, 0]], 5, 5, undefined, undefined, 0, 0, undefined, undefined],
  [[[0, 0], [0, 90]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
  [[[100, 0], [100, 90]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
  [[[200, 0], [200, 90]], 5, 5, undefined, undefined, 0, 1, undefined, undefined],
];
const names = [
  { name: "Rue Première Est", lines: [[[0, 0], [200, 0]]] },
  { name: "Av. des Ormes", lines: [[[0, 0], [0, 90]]] },
  { name: "Rue D'Iberville", lines: [[[100, 0], [100, 90]]] },
  { name: "Boul. Crémazie Est", lines: [[[200, 0], [200, 90]]] },
];
const usual = {
  street: "rue Première Est",
  from: "avenue des Ormes",
  to: "rue D'Iberville",
  width: 3,
  lane: "parking",
  walk: "narrowed",
  far: "",
  bike: false,
};
const listed = (...permits) => ({
  date: "2025-08-08",
  permits: permits.map((p, i) => ({
    id: "p" + i,
    start: "2025-08-01",
    end: "2025-08-30",
    reason: "Toiture - Rénovation",
    by: "",
    x: 50,
    z: 4,
    ...p,
    impacts: (p.impacts ?? [{}]).map((o) => ({ ...usual, ...o })),
  })),
});
const put = (...permits) => sitesOf(listed(...permits), plan, names, () => true);

test("names of streets agree however they are written", () => {
  for (const [a, b] of [
    ["Av. De Chateaubriand", "avenue De Chateaubriand"],
    ["Boul. Crémazie Ouest", "boulevard Crémazie Est"],
    ["Rue De La Roche", "De La Roche"],
    ["Rue L.-O.-David", "rue L.-O.-David"],
    ["17e Av.", "17e avenue"],
    ["1re Av.", "1re Avenue Nord"],
    ["Ch. de la Côte-Sainte-Catherine", "chemin de la Côte-Sainte-Catherine"],
    ["Croissant Robert", "croissant Robert"],
  ])
    assert.equal(plainName(a), plainName(b));
  assert.notEqual(plainName("Rue Saint-André"), plainName("Rue Saint-Denis"));
  assert.notEqual(plainName("39e Rue"), plainName("39e Av."));
});

test("works beside a kerbed island end there, and close that side to cars", () => {
  const wall = (x, z) => Math.abs(z) < 1.2;
  const { sites } = sitesOf(listed({ impacts: [{ width: 6, lane: "traffic" }] }), plan, names, () => true, () => false, wall);
  const [s] = sites;
  assert.ok(s.outer <= s.right - 1.2 && s.outer > 0, `${s.outer}`);
  assert.ok(shuts(s, s.side));
  // A sidewalk is only closed where there is one.
  const lined = (z0) => sitesOf(listed({ impacts: [{ walk: "closed", far: "closed" }] }), plan, names, () => true, () => false, (x, z) => Math.abs(z - z0) < 1).sites[0];
  assert.deepEqual([lined(-5.8).walk, lined(-5.8).far], ["closed", ""]);
  assert.deepEqual([lined(5.8).walk, lined(5.8).far], ["", "closed"]);
});

test("works on one roadway of a boulevard leave the other one alone, where only paint lies between them", () => {
  // Two roadways of 8 m, 9 m apart, and each was measured to the far kerb of both.
  const pair = [
    [[[0, 0], [100, 0]], 4, 13, undefined, undefined, 1, 1, undefined, undefined],
    [[[100, -9], [0, -9]], 4, 13, undefined, undefined, 1, 1, undefined, undefined],
  ];
  const called = [{ name: names[0].name, lines: pair.map(([points]) => points) }];
  for (const z of [2, -2]) {
    const [site] = sitesOf(listed({ z, impacts: [{ width: 12, lane: "both" }] }), pair, called, () => true).sites;
    assert.equal(site.axis, 0);
    assert.deepEqual([site.right, site.left], [4, 4.5]);
    for (const d of [site.inner, site.outer]) assert.ok(offOf(site, d) >= -4.5, `${offOf(site, d)}`);
  }
  // A street with one roadway keeps its width.
  assert.deepEqual([put({}).sites[0].right, put({}).sites[0].left], [5, 5]);
});

test("a site stands on the side of the street where the record has its point", () => {
  const [[right], [left]] = [put({}), put({ z: -4 })].map((r) => r.sites);
  assert.deepEqual([right.axis, right.side, left.side], [0, 1, -1]);
  assert.ok(Math.abs((right.from + right.to) / 2 - 50) < 0.1);
  assert.equal(right.inner, 0);
  assert.ok(right.outer > 2 && right.outer <= 3);
  assert.equal(right.walk, "narrowed");
});

test("works that leave the street open leave room for a car", () => {
  const [s] = put({ impacts: [{ width: 12, lane: "both" }] }).sites;
  assert.ok(leftOver(s) >= 3.29);
  assert.ok(!shuts(s, 1));
});

test("on a street for both ways, narrow works turn away those on their own side", () => {
  const [s] = put({ x: 150, impacts: [{ from: "rue D'Iberville", to: "boulevard Crémazie Est", width: 6, lane: "both" }] }).sites;
  assert.equal(s.axis, 1);
  assert.deepEqual([shuts(s, 1), shuts(s, -1)], [true, false]);
});

test("a closed street is closed from the first to the last crossing that is named", () => {
  const one = put({ impacts: [{ lane: "closed", width: 9 }] }).sites[0];
  assert.deepEqual(one.blocks, [0]);
  const two = put({ impacts: [{ lane: "closed", width: 9, to: "boulevard Crémazie Est" }] }).sites[0];
  assert.deepEqual(two.blocks, [0, 1]);
  assert.ok(shuts(two, 1) && shuts(two, -1));
});

test("a closed stretch never turns back along the other roadway of its street", () => {
  // Two roadways that part at 100 and lead to one crossing at 200, beyond which the street goes on.
  const halves = [
    [[[200, 0], [150, -8], [100, -8]], 5, 5, undefined, undefined, 1, 1],
    [[[100, 8], [150, 8], [200, 0]], 5, 5, undefined, undefined, 1, 1],
    [[[200, 0], [300, 0]], 5, 5, undefined, undefined, 1, 0],
    [[[100, -8], [100, -90]], 5, 5, undefined, undefined, 0, 0],
    [[[100, 8], [100, 90]], 5, 5, undefined, undefined, 0, 0],
  ];
  const called = [
    { name: "Boul. Long", lines: [[[100, -8], [150, -8], [200, 0]], [[100, 8], [150, 8], [200, 0]], [[200, 0], [300, 0]]] },
    { name: "Rue Nord", lines: [[[100, -8], [100, -90]]] },
    { name: "Rue Sud", lines: [[[100, 8], [100, 90]]] },
  ];
  const works = listed({ x: 150, z: 10, impacts: [{ street: "Boul. Long", from: "Rue Nord", to: "Rue Sud", lane: "closed", width: 9 }] });
  for (const order of [halves, halves.toReversed()]) assert.equal(sitesOf(works, order, called, () => true).sites[0].blocks.length, 1);
});

test("other streets of a permit get the middle of their own block", () => {
  const { sites } = put({
    impacts: [{}, { street: "rue D'Iberville", from: "rue Première", to: "rue Nulle Part" }, { street: "rue Inconnue" }],
  });
  assert.equal(sites.length, 1);
});

test("permits that would stand on each other share one site", () => {
  const { sites } = put({}, { x: 52 }, { x: 48 }, { x: 51 }, { x: 50, end: "2025-08-07" });
  assert.equal(sites.reduce((n, s) => n + s.permits.length, 0), 4);
  for (const a of sites) for (const b of sites) if (a !== b) assert.ok(a.to < b.from || b.to < a.from);
});

test("a record without a street stays out, and says why", () => {
  assert.equal(put({ impacts: [] }).left[0].why, "alley");
  assert.equal(put({ impacts: [{ street: "autoroute 40" }], z: 300 }).left[0].why, "no block");
});

const at = (s, u, d) => axisPoint(s.points, s.from + u, offOf(s, d));
test("cones lead around the works, and everything stays on the part that is taken", () => {
  for (const reason of ["Égouts et aqueducs - Excavation", "Trottoirs - Construction", "Toiture - Rénovation", "Forage", "Réseaux routier", "Autre", "Égouts et aqueducs - Inspection"])
    for (const width of [3, 6]) {
      const [s] = put({ reason, impacts: [{ width, lane: "both", walk: "" }] }).sites;
      const w = layout(s, plan);
      assert.ok(w.things.filter((t) => t.kind === "cones" || t.kind === "drums").length >= 6);
      for (const t of [...w.things.filter((t) => !t.raised), ...w.cars, ...w.crew]) {
        const { fromKerb } = inSite(s, t.x, t.z);
        assert.ok(fromKerb > 0 && fromKerb < s.outer, `${reason} ${t.kind ?? t.model ?? t.job} ${fromKerb}`);
      }
      // Machines fit with their whole width.
      for (const [a, b, c, d] of wallsOf(w))
        for (const p of [[a, b], [c, d]]) assert.ok(inSite(s, ...p).fromKerb < s.outer + 0.05, `${reason} ${width}`);
    }
});

test("nothing stands in anything else", () => {
  for (const reason of ["Égouts et aqueducs - Excavation", "Trottoirs - Construction", "Toiture - Rénovation", "Forage", "Gaz", "Puits", "Construction avec excavation", "Réseaux routier", "Autre", "Égouts et aqueducs - Inspection"])
    for (const width of [3, 6]) {
      const [s] = put({ reason, impacts: [{ width, lane: "both" }] }).sites;
      const w = layout(s, plan);
      const long = { pickup: 2.9, van: 2.9 };
      const solid = [
        ...w.things.filter((t) => t.kind in heavy && t.kind !== "fence").map((t) => ({ ...t, half: heavy[t.kind] })),
        ...w.things.filter((t) => t.kind === "pits").map((t) => ({ ...t, half: [t.size[0] / 2, t.size[1] / 2] })),
        ...w.cars.map((t) => ({ ...t, kind: t.model, half: [long[t.model], 1] })),
      ].map((t) => {
        const turned = Math.abs(Math.sin(t.heading)) > 0.7;
        return { ...t, half: turned ? [t.half[1], t.half[0]] : t.half };
      });
      for (const a of solid)
        for (const b of solid)
          if (a !== b)
            assert.ok(
              Math.abs(a.x - b.x) > a.half[0] + b.half[0] - 0.1 || Math.abs(a.z - b.z) > a.half[1] + b.half[1] - 0.1,
              `${reason} ${width}: ${a.kind} in ${b.kind}`,
            );
    }
});

test("parked cars make way for the works and for the traffic beside them", () => {
  const [s] = put({ impacts: [{ width: 6, lane: "both" }] }).sites;
  const u = (s.to - s.from) / 2;
  assert.ok(clears(s, ...at(s, u, 1.1)) && clears(s, ...at(s, u, 9)));
  assert.ok(!clears(s, ...at(s, u + 40, 1.1)));
  const [narrow] = put({}).sites;
  assert.ok(!clears(narrow, ...at(narrow, u, 9)));
});

test("a closed street has barricades at both ends of every block", () => {
  const [s] = put({ impacts: [{ lane: "closed", width: 9, to: "boulevard Crémazie Est" }] }).sites;
  const { things } = layout(s, plan);
  const near = (x) => things.filter((t) => t.kind === "barricades" && Math.abs(t.x - x) < 1);
  for (const x of [12, 88, 112, 188]) assert.ok(near(x).length >= 2);
  assert.equal(things.filter((t) => t.board === "closed").length, 4);
});

test("every shape stands on the ground, faces outward and keeps to its room", () => {
  const all = { ...shapes, standing: () => shapes.standing("closed"), diamond: () => shapes.standing("worker") };
  for (const [name, make] of Object.entries(all)) {
    const g = make();
    const p = g.attributes.position,
      n = g.attributes.normal,
      index = g.index.array;
    let wrong = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, index[i + k]));
      const face = b.sub(a).cross(c.sub(a));
      if (face.length() < 1e-9) continue;
      const own = [0, 1, 2].reduce((sum, k) => sum.add(new Vector3().fromBufferAttribute(n, index[i + k])), new Vector3());
      if (face.dot(own) < 0) wrong++;
    }
    assert.ok(wrong < index.length / 200, `${name}: ${wrong} of ${index.length / 3} face inward`);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y > -0.04 && g.boundingBox.min.y < 0.1, `${name} ${g.boundingBox.min.y}`);
    assert.ok(index.length / 3 < 5200, `${name} has ${index.length / 3} triangles`);
    assert.ok(![...n.array, ...g.attributes.uv.array].some(Number.isNaN), name);
  }
});

const answers = (permits, impacts) => {
  const asked = [];
  const get = async (url) => {
    const query = new URL(url).searchParams;
    asked.push(JSON.parse(query.get("filters")));
    return Response.json({ success: true, result: { records: asked.length === 1 ? permits : impacts } });
  };
  return { get, asked };
};
const never = new AbortController().signal;
const kept = async (snowy) => ({ date: snowy ? "2026-02-01" : "2025-08-08", permits: [] });

/** The degrees of the middle of an area's map, closed in on by the way back. */
const middleOf = ({ origin }) => {
  let [longitude, latitude] = [-73.6, 45.5];
  for (let i = 0; i < 9; i++) {
    const [x, z] = placed(longitude, latitude, origin);
    longitude -= x / 78000;
    latitude += z / 111100;
  }
  return { longitude: String(longitude), latitude: String(latitude) };
};

test("the middle of every area is found in degrees", () => {
  for (const area of areas) {
    const { longitude, latitude } = middleOf(area);
    assert.ok(Math.hypot(...placed(Number(longitude), Number(latitude), area.origin)) < 0.01, area.slug);
  }
});

test("the present season asks the city, and only about the works that are on the map", async () => {
  const here = { ...permit, ...middleOf(area) };
  const { get, asked } = answers([here, { ...here, id: "far", longitude: "-73.9" }, { ...here, id: "old", duration_end_date: "2026-12-01T18:59:59Z" }], [impact]);
  const { listed, live } = await worksFor(true, kept, area, (x) => Math.abs(x) < 2000, never, { day: "2026-12-22", get });
  assert.ok(live);
  assert.deepEqual(listed.permits.map((p) => [p.id, p.impacts.length]), [["OCC-1", 1]]);
  assert.deepEqual(asked[1].id_request, ["a1"]);
});

test("the other season, a slow city and a broken answer all get the works that were kept", async () => {
  const all = () => true;
  const { get, asked } = answers([permit], [impact]);
  const other = await worksFor(false, kept, area, all, never, { day: "2026-12-22", get });
  assert.deepEqual([other.live, other.listed.date, asked.length], [false, "2025-08-08", 0]);
  const slow = (_, { signal }) => new Promise((_, no) => signal.addEventListener("abort", () => no(signal.reason)));
  // Node lets go of a timer of this kind, so something else has to keep it awake.
  const awake = setTimeout(() => {}, 2000);
  assert.equal((await worksFor(true, kept, area, all, never, { day: "2026-12-22", get: slow, patience: 20 })).live, false);
  clearTimeout(awake);
  const broken = async () => new Response("<html>", { status: 200 });
  assert.equal((await worksFor(true, kept, area, all, never, { day: "2026-12-22", get: broken })).listed.date, "2026-02-01");
});

test("the day is that of Montréal", () => {
  assert.equal(today(new Date("2026-12-26T03:00:00Z")), "2026-12-25");
  assert.ok(snowyDay("2026-12-25") && !snowyDay("2026-07-01"));
});

const grid = { axes: [
  [[[0, 0], [100, 0]], 5, 5, undefined, undefined, 0, 1],
  [[[100, 0], [200, 0]], 5, 5, undefined, undefined, 0, 1],
  [[[200, 0], [300, 0]], 5, 5, undefined, undefined, 0, 1],
  [[[0, -100], [0, 0]], 5, 5, undefined, undefined, 0, 1],
  [[[0, 0], [0, 100]], 5, 5, undefined, undefined, 0, 1],
  [[[200, 0], [200, 100]], 5, 5, undefined, undefined, 0, 1],
], signals: [], stops: [] };
const closing = (more) => ({ takes: () => false, at: () => false, shut: () => false, barred: () => false, ...more });

test("nobody drives into a closed street, nor into one that only leads there", () => {
  const all = streets(grid);
  const some = streets(grid, undefined, closing({ shut: (axis) => axis === 1 }));
  assert.equal(all.lanes.length, 6);
  // The block before the closed one leads nowhere else.
  assert.deepEqual(some.lanes.map((l) => l.id).sort(), [2, 3, 4, 5]);
  for (const l of some.lanes) for (const t of l.turns) assert.ok(some.lanes.includes(t.into) && some.turnings.includes(t));
  assert.ok(some.lanes.find((l) => l.id === 3).turns.length === 1);
});

test("cars steer around works that leave room", () => {
  const takes = (x, z, room) => x > 40 - room && x < 60 + room && z > -0.5 - room && z < 5 + room;
  const { lanes } = streets(grid, takes, closing({ takes, at: (axis) => axis === 0 }));
  const { points } = lanes.find((l) => l.id === 0).drive;
  assert.ok(points.every(([x, z]) => !takes(x, z, 1)));
  assert.ok(points.some(([, z]) => z < -1.5));
});

test("on a wide street the lanes on the side of the works find the way past them too", () => {
  // One way, 14 m from kerb to kerb, and the works leave 3.7 m on the left.
  const wide = [[[[0, 0], [250, 0]], 8.7, 5.3, 7, 243, 1, 1, [-0.9, 3.7], undefined]];
  const takes = (x, z, room) => x > 110 - room && x < 140 + room && z > -1.6 - room;
  const { lanes } = streets({ axes: wide, signals: [], stops: [] }, takes, closing({ takes, at: () => true }));
  assert.equal(lanes.length, 2);
  for (const { drive } of lanes) for (let s = 0; s < drive.long; s += 1) assert.ok(!takes(...pointAt(drive, s), 0.5), String(pointAt(drive, s)));
});

test("the crews hold the tool of their job, and step out of the way of a car", () => {
  const packed = gunzipSync(readFileSync(new URL("./public/people/crew.bin", import.meta.url)));
  const models = peopleModels(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength));
  assert.equal(models.bones, 23);
  for (const job of ["dig", "rake", "watch", "talk", "paddle"]) assert.ok(models.people.some((p) => p.job === job), job);
  const mine = crews(models, () => 0);
  const [s] = put({ reason: "Égouts et aqueducs - Excavation" }).sites;
  const site = layout(s, plan);
  mine.send([site]);
  const before = mine.figures(site.x, site.z, 60);
  assert.equal(before.length, site.crew.length);
  const { x, z } = before[0];
  const car = { x: x - 1, z: z + 0.4, heading: 0, long: 2.2, wide: 0.9 };
  for (let i = 0; i < 60; i++) mine.advance(0.05, car);
  const after = mine.figures(site.x, site.z, 60)[0];
  assert.ok(Math.abs(after.z - car.z) > 2.9);
  for (let i = 0; i < 60; i++) mine.advance(0.05);
  const back = mine.figures(site.x, site.z, 60)[0];
  assert.ok(Math.hypot(back.x - x, back.z - z) < 1e-6);
});

test("the crews go home in the evening, though not before someone's eyes", () => {
  const packed = gunzipSync(readFileSync(new URL("./public/people/crew.bin", import.meta.url)));
  const models = peopleModels(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength));
  const mine = crews(models, () => 0);
  const [s] = put({ reason: "Égouts et aqueducs - Excavation" }).sites;
  const site = layout(s, plan),
    many = () => mine.figures(site.x, site.z, 60).length;
  mine.send([site]);
  const pass = (from, to, seen) => {
    for (let hour = from; hour < to; hour += 1 / 60) mine.keepHours(hour, () => seen);
  };
  pass(12, 20, true);
  assert.equal(many(), site.crew.length, "someone looked all the time");
  pass(20, 20.1, false);
  assert.equal(many(), 0);
  mine.send([site]);
  assert.equal(many(), 0, "a site that comes at night is empty");
  pass(20.1, 24, false);
  pass(0, 6.5, false);
  assert.equal(many(), 0);
  pass(6.5, 8, false);
  assert.equal(many(), site.crew.length);
  mine.keepHours(23, () => true);
  assert.equal(many(), 0, "the clock was set on");
});

const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`district/${name}.bin`, files))));
const real = read("streetlife"),
  called = read("streets").names;
const raised = covers(real.islands.map(([kerb]) => [kerb]));
for (const season of ["summer", "winter"])
  test(`the ${season}'s real works stand in their streets, and the traffic keeps clear of them`, () => {
    const listed = JSON.parse(readFileSync(new URL(`place/${season}.json`, files)));
    const known = streetNames(real.axes, called).plain;
    const { sites, left } = sitesOf(listed, real.axes, called, (x, z) => zone.away(x, z) < 0, (x, z, room) => onGround(x, z, room, (s) => s[season]), raised);
    for (const s of sites)
      for (let u = s.from; u <= s.to; u++)
        for (let d = s.inner + 0.2; d < s.outer; d += 0.4) assert.ok(!raised(...axisPoint(s.points, u, offOf(s, d))), s.id);
    // What stands in an alley or on a street without a name here, such as a highway, stays out by design. A permit for many streets is still one.
    const stood = new Set(sites.flatMap((s) => s.permits.map(({ permit }) => permit.id))),
      inStreets = listed.permits.filter(({ impacts }) => impacts.length).length;
    assert.ok(stood.size >= inStreets * 0.75, `${stood.size} of ${inStreets}`);
    const lost = new Map(left.filter(({ permit }) => !stood.has(permit.id) && permit.impacts.some(({ street }) => known.includes(plainName(street)))).map(({ permit, why }) => [permit.id, why]));
    assert.ok(lost.size <= Math.max(1, listed.permits.length * 0.17), JSON.stringify([...lost]));
    for (const s of sites) for (const { impact } of s.permits) assert.equal(known[s.axis], plainName(impact.street));
    const works = sites.map((s) => layout(s, real.axes));
    const rules = passing(works);
    const free = streets(real),
      { lanes } = streets(real, rules.takes, rules);
    // Only a few streets are lost, and each lane that is left leads on as before. A block that is shut takes the lanes along with it that lead nowhere else: on the Plateau one street in eleven.
    assert.ok(lanes.length > free.lanes.length * 0.9, `${lanes.length} of ${free.lanes.length}`);
    const before = new Map(free.lanes.map((l) => [l.id, l]));
    for (const l of lanes) assert.ok(l.turns.length || !before.get(l.id).turns.length, `lane ${l.id} leads nowhere`);
    let touching = 0;
    for (const l of lanes) for (let at = 0; at <= l.drive.long; at += 0.25) if (sites.some((s) => onSite(s, ...pointAt(l.drive, at), 0.85))) touching += 0.25;
    assert.ok(touching <= leftovers.lanesInWorks, `${touching} m of lanes in works`);
  });
