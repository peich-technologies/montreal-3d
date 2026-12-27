import "./here.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (
      context.parentURL?.startsWith(root) &&
      path.startsWith(".") &&
      !/\.\w+$/.test(path)
    )
      path += ".ts";
    return next(path, context);
  },
});
const { area, footprint, heights, layRoof, overhung, shared, Sheets } =
  await import("./app/villeray/roofs.ts");
const { Dresser } = await import("./app/villeray/walls.ts");
const { lanesBefore } = await import("./app/villeray/masonry.ts");
const { Panels, frameOf } = await import("./app/villeray/panels.ts");
const { sites } = await import("./app/villeray/landmarks/sites.ts");
const { Color } = await import("three");
hooks.deregister();

const files = ["district", "roofs"].map((n) => `public/district/${n}.bin`);

/** Metres from a point to the nearest edge of the rings, negative outside them. */
function depth([x, z], rings) {
  let least = Infinity,
    within = false;
  for (const ring of rings)
    ring.forEach(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      const run = (c - a) ** 2 + (d - b) ** 2 || 1;
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * (c - a) + (z - b) * (d - b)) / run),
      );
      least = Math.min(
        least,
        Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z),
      );
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a)
        within = !within;
    });
  return within ? least : -least;
}

/** The level roofs, stains and repairs of one sheet that lie in the same plane and differ in colour. */
function fighting(sheet) {
  const p = sheet.corners.shape().attributes.position.array,
    normals = sheet.corners.shape().attributes.normal.array,
    tones = sheet.corners.shape().attributes.tone.array,
    index = sheet.index;
  const flat = [];
  for (let i = 0; i < index.length; i += 3) {
    const corners = [...index.slice(i, i + 3)];
    const y = p[corners[0] * 3 + 1];
    if (
      normals[corners[0] * 4 + 1] < 120 ||
      corners.some((k) => p[k * 3 + 1] !== y)
    )
      continue;
    const ring = corners.map((k) => [p[k * 3], p[k * 3 + 2]]);
    const xs = ring.map((q) => q[0]),
      zs = ring.map((q) => q[1]);
    if (Math.abs(area(ring)) > 1e-4)
      flat.push({
        y,
        ring,
        tone: corners
          .map((k) => tones.subarray(k * 4, k * 4 + 4).join())
          .join(),
        x0: Math.min(...xs),
        x1: Math.max(...xs),
        z0: Math.min(...zs),
        z1: Math.max(...zs),
      });
  }
  flat.sort((a, b) => a.x0 - b.x0);
  let both = 0;
  flat.forEach((a, i) => {
    for (let j = i + 1; j < flat.length && flat[j].x0 < a.x1; j++) {
      const b = flat[j];
      if (
        Math.abs(a.y - b.y) > 0.001 ||
        a.tone === b.tone ||
        a.z0 >= b.z1 ||
        b.z0 >= a.z1
      )
        continue;
      const part = shared(a.ring, b.ring);
      if (part.length) both += Math.abs(area(part));
    }
  });
  return both;
}

test(
  "Everything on every roof stands within its own level, clear of the parapet and of modelled buildings, and no two colours share a plane",
  { skip: !files.every(existsSync) },
  () => {
    const [data, records] = files.map((f) =>
      JSON.parse(gunzipSync(readFileSync(f))),
    );
    const drawn = new Set(
      sites.filter((s) => !s.party).flatMap((s) => s.roofs),
    );
    const closed = overhung(data.buildings.filter((b) => drawn.has(b.id)));
    const volumes = data.buildings
      .filter((b) => !drawn.has(b.id))
      .flatMap((b, owner) =>
        (b.homes ?? [{ h: b.h, rings: b.rings }]).map(({ h, rings }) => ({
          roof: b,
          owner,
          base: 0,
          h,
          rings,
          layer: "always",
        })),
      );
    const above = heights(volumes);
    const wrong = [],
      flickering = [];
    let count = 0;
    const kinds = new Set();
    for (const v of volumes) {
      const things = [];
      const sheet = new Sheets();
      layRoof(v, records[v.roof.id], sheet, { above, things, closed });
      const both = fighting(sheet);
      if (both > 0.3) flickering.push([v.roof.id, Math.round(both * 10) / 10]);
      for (const t of things) {
        count++;
        kinds.add(t.kind);
        const least = t.kind === "chimney" ? -0.03 : 0.34;
        const corners = footprint(t);
        if (
          corners.some((p) => depth(p, v.rings) < least || closed(...p)) ||
          closed(t.x, t.z)
        )
          wrong.push([
            v.roof.id,
            t.kind,
            t.x,
            t.z,
            Math.min(...corners.map((p) => depth(p, v.rings))),
          ]);
      }
    }
    assert.ok(count > 10000, `${count} things`);
    for (const kind of ["plant", "skylight", "duct", "drain", "vent"])
      assert.ok(kinds.has(kind), kind);
    assert.deepEqual(wrong.slice(0, 12), [], `${wrong.length} of ${count}`);
    flickering.sort((a, b) => b[1] - a[1]);
    assert.deepEqual(
      flickering.slice(0, 12),
      [],
      `${flickering.length} of ${volumes.length} roofs flicker`,
    );
  },
);

test("Every rear stair starts on a deck and ends on a deck or on the ground", () => {
  let flights = 0;
  for (let seed = 1; seed < 400; seed++) {
    const things = [];
    const turned = seed % 2 ? 1 : -1;
    const run = 4 + (seed % 9);
    new Dresser({ add() {} }, things).rear(
      {
        a: [0, 0],
        b: [run, 0],
        out: [0, turned],
        foot: 20,
        top: 20 + 6 + (seed % 7),
        clear: -Infinity,
        color: new Color("#884433"),
        surface: 1,
        owner: 0,
        seed: seed * 31,
        room: 10,
      },
      true,
    );
    const decks = things.filter((t) => t.kind === "deck");
    for (const t of things.filter((t) => t.kind === "flight")) {
      flights++;
      const [, rise, long] = t.size;
      const end = (side) => [
        t.x + side * Math.sin(t.turn) * (long / 2 + 0.15),
        t.z + side * Math.cos(t.turn) * (long / 2 + 0.15),
      ];
      const lands = ([x, z], y) =>
        decks.some(
          (d) =>
            Math.abs(d.y + d.size[1] - y) < 0.06 &&
            Math.abs(x - d.x) < d.size[0] / 2 &&
            Math.abs(z - d.z) < d.size[2] / 2,
        );
      assert.ok(lands(end(-1), t.y + rise), `top of a stair, seed ${seed}`);
      assert.ok(
        t.y <= 20.001 || lands(end(1), t.y),
        `foot of a stair, seed ${seed}`,
      );
      assert.ok(end(1)[0] > 0 && end(1)[0] < run, "within its own yard");
    }
  }
  assert.ok(flights > 200, `${flights} stairs`);
});

test("a drawn door keeps the colour of its leaf from afar", () => {
  const panels = new Panels();
  const wall = { a: [0, 0], b: [8, 0], out: [0, -1], foot: 0, top: 9, clear: 0, color: new Color("#884433"), surface: 1, owner: 0, seed: 3, room: 5 };
  const door = (leaf) => ["door", 0, 0, 0, 0, 0, 1.2, 0, 0.9, 2.1, 0, "small", "#d6d5cf", leaf, "small"];
  new Dresser(panels, []).drawn({ a: [0, 0], b: [8, 0], wall: [], boxes: [], parts: [door("#33312f")] }, wall, false);
  assert.equal(panels.corners.shape().attributes.tone.array[3], frameOf("#33312f"));
});

test("a borrowed front stays between its plain wall and the windows drawn over it", () => {
  const wall = { a: [0, 0], b: [8, 0], out: [0, -1], foot: 0, top: 9, clear: 0, color: new Color("#884433"), surface: 1, owner: 0, seed: 3, room: 5 };
  const openings = Array.from({ length: 12 }, (_, i) => ["window", 0, 0, 0, 0, i / 2.5 - 3, 1.5, 0, 0.4, 1.2, 0, "sash", "#d6d5cf"]);
  const panels = new Panels();
  new Dresser(panels, []).drawn({ a: [0, 0], b: [8, 0], brick: "#884433", wall: [[-4, 4, 0, 3, "#ffffff"]], boxes: [], parts: openings }, wall, true);
  const { array } = panels.corners.shape().attributes.position;
  const depths = Array.from({ length: panels.count }, (_, i) => -array[12 * i + 2]);
  // The plain wall stands 6 cm behind the front, and the glass drawn in full 5 cm before it.
  assert.ok(Math.min(...depths) > -0.03 && Math.max(...depths) < 0.03);
  const windows = depths.slice(0, 12);
  assert.ok(windows.every((d, i) => i === 0 || Math.abs(d - windows[i - 1]) > 0.001), windows.join());
});

test("the posts of a gallery share no face with its deck", () => {
  const wall = { a: [0, 0], b: [8, 0], out: [0, -1], foot: 0, top: 9, clear: 0, color: new Color("#884433"), surface: 1, room: 6 };
  let met = 0;
  for (let seed = 1; seed < 30; seed++) {
    const things = [];
    new Dresser({ add() {} }, things).rear({ ...wall, seed }, true);
    for (const p of things.filter((t) => t.kind === "post"))
      for (const d of things.filter((t) => t.kind === "deck" && t.y < p.y + p.size[1] && t.y + t.size[1] > p.y))
        for (const s of [-1, 1]) {
          assert.ok(Math.abs(p.x + s * 0.05 - (d.x + (s * d.size[0]) / 2)) > 0.001, `${seed}`);
          assert.ok(Math.abs(p.z + s * 0.05 - (d.z + (s * d.size[2]) / 2)) > 0.001, `${seed}`);
          met++;
        }
  }
  assert.ok(met > 20);
});

/** Every door of a wall that is higher than a step or two, and whether a deck lies before it. */
const loose = ({ things, doors }) =>
  doors
    .filter(({ rise }) => rise > 1.8)
    .filter(
      ({ x, y, z, out }) =>
        !things.some((t) => {
          const [u, v] = [x + out[0] * 0.4 - t.x, z + out[1] * 0.4 - t.z],
            [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
          return t.kind === "deck" && Math.abs(t.y + t.size[1] - y) < 0.35 && Math.abs(u * c - v * s) < t.size[0] / 2 + 0.05 && Math.abs(u * s + v * c) < t.size[2] / 2 + 0.05;
        }),
    );

test("a door over the ground floor opens onto a gallery or a balcony, or it is a window", () => {
  let upper = 0;
  for (const kind of ["rear", "street", "tower"])
    for (const room of [0, 1.2, 2, 3, 10])
      for (let seed = 1; seed < 160; seed++) {
        const things = [],
          doors = [];
        const wall = { a: [0, 0], b: [3 + (seed % 9), 0], out: [0, seed % 2 ? 1 : -1], foot: 0, top: 6 + (seed % 7), clear: -Infinity, color: new Color("#884433"), surface: 1, seed: seed * 31, room };
        new Dresser({ add() {} }, things, doors)[kind](wall, seed % 3 > 0);
        upper += doors.filter(({ rise }) => rise > 1.8).length;
        assert.deepEqual(loose({ things, doors }), [], `${kind} ${room} ${seed}`);
        // And nothing that hangs there reaches over the ground that it has.
        for (const t of things.filter((t) => kind === "rear" && t.kind !== "pipe")) {
          const deep = Math.abs(t.z) + (t.kind === "post" ? 0.11 : Math.abs(Math.cos(t.turn)) < 0.5 ? t.size[0] : t.kind === "rail" ? 0.05 : t.size[2]) / 2;
          assert.ok(deep < Math.max(0.1, room), `${t.kind} ${deep} of ${room}`);
        }
      }
  assert.ok(upper > 500, `${upper} doors`);
});

test("the room behind a home ends where its back lane begins", () => {
  const lane = [[-50, 3], [90, 3], [90, 7], [-50, 7]];
  const before = lanesBefore([lane]);
  assert.ok(Math.abs(before([0, 0], [8, 0], [0, 1]) - 3) < 1e-9);
  assert.equal(before([0, 0], [8, 0], [0, -1]), 10, "it lies behind this wall");
  assert.ok(Math.abs(before([0, 9], [8, 9], [0, -1]) - 2) < 1e-9);
  assert.equal(before([0, 4], [8, 4], [0, 1]), 0, "the wall itself reaches into it");
  assert.equal(lanesBefore([])([0, 0], [8, 0], [0, 1]), 10);
  // A lane that runs into the wall at a slant, and one that begins at its corner.
  assert.ok(lanesBefore([[[6, -20], [6, 0.5], [30, 24], [30, -20]]])([0, 0], [8, 0], [0, 1]) < 0.6);
  assert.ok(lanesBefore([[[7.9, -9], [7.9, 9], [12, 9], [12, -9]]])([0, 0], [8, 0], [0, 1]) < 0.1);
});
