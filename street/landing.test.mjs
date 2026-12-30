import assert from "node:assert/strict";
import test from "node:test";
import { frontDoor, linkTo } from "./app/villeray/landing.ts";
import { areas } from "./app/villeray/place.ts";
import { forget, recall } from "./app/villeray/keepsake.ts";

const door = (search, hash = "") => frontDoor({ search, hash });

test("a visit without a place starts at the wheel", () => {
  assert.ok(door(""));
  assert.ok(door("?season=winter"));
});

test("a link to a place opens on that place", () => {
  for (const search of ["?q=7462+henri-julien", "?at=1,2,3", "?at=1,2,3&view=street", "?shop=a", "?tree=1,2", "?facades=3"])
    assert.ok(!door(search), search);
  assert.ok(!door("", "#overview"));
});

test("the address of another area keeps how it looks, and leaves behind what was asked for", () => {
  const [villeray, patrie] = areas;
  const there = linkTo(patrie, "https://a.ca/?at=1,2,3&view=street&season=winter#overview");
  assert.equal(there, "https://a.ca/?season=winter&area=petite-patrie");
  assert.equal(linkTo(villeray, there), "https://a.ca/?season=winter");
  assert.ok(door(new URL(there).search));
});

test("who drove away does not come back to an older view", () => {
  const held = new Map([["villeray-keepsake", JSON.stringify({ address: "/" })]]);
  const shelf = {
    getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => void held.set(k, v),
    removeItem: (k) => void held.delete(k),
  };
  assert.equal(recall(shelf).address, "/");
  forget(shelf);
  assert.equal(recall(shelf), undefined);
});

test("a starting point keeps its neighbourhood and disappears on travel", async () => {
  const { startingPoints, startLink, startingAt } = await import("./app/villeray/startingPoints.ts");
  assert.equal(startingPoints.length, 11);
  for (const point of startingPoints) {
    const link = new URL(startLink(point, "https://a.ca/?season=winter&lang=en&at=1,2,3#overview"));
    assert.equal(link.searchParams.get("season"), "winter");
    assert.equal(link.searchParams.get("lang"), "en");
    assert.ok(door(link.search, link.hash));
    assert.equal(startingAt(point.area, link.search), point);
    assert.ok(!new URL(linkTo(areas[0], link.href)).searchParams.has("start"));
  }
  assert.equal(startingAt(areas[0], "?start=market").name, "Rue Saint-Denis");
  assert.equal(startingAt(areas[1], "?start=unknown").name, "Rue Beaubien Est");
});

test("every starting point has its own preview, including the streets without a slide", async () => {
  const { startingPoints, landmarks, startLink } = await import("./app/villeray/startingPoints.ts");
  const { default: sharp } = await import("sharp");
  const images = new Set();
  for (const point of startingPoints) {
    assert.ok(point.image, point.name);
    const file = `public/opening/${point.image}-thumb.webp`;
    const { width, height } = await sharp(file).metadata();
    assert.deepEqual([width, height], [200, 125], file);
    images.add(point.image);
    const link = new URL(startLink(point, "https://a.ca/?start=market"));
    assert.equal(link.searchParams.has("start"), landmarks.includes(point));
  }
  assert.equal(images.size, startingPoints.length);
});

test("every landmark has a wide view and a portrait view", async () => {
  const { landmarks } = await import("./app/villeray/startingPoints.ts");
  const { default: sharp } = await import("sharp");
  for (const { image } of landmarks) {
    for (const [suffix, width, height] of [
      ["", 1680, 1050], ["@2x", 3360, 2100],
      ["-phone", 720, 1215], ["-phone@2x", 1440, 2430],
    ]) {
      const file = `public/opening/${image}${suffix}.webp`;
      const data = await sharp(file).metadata();
      assert.deepEqual([data.width, data.height], [width, height], file);
    }
  }
});

test("both halves of the Plateau share a menu and start on their own streets", async () => {
  const { districts, startingPoints } = await import("./app/villeray/startingPoints.ts");
  const { areaOf, plotOf } = await import("./app/villeray/place.ts");
  const { zoneOf } = await import("./app/villeray/zone.ts");
  const { readFileSync } = await import("node:fs");
  const { gunzipSync } = await import("node:zlib");
  const plateau = startingPoints.filter(({ area }) => area.name === "Le Plateau-Mont-Royal");
  assert.equal(plateau.length, 4);
  assert.equal(districts.filter((name) => name === "Le Plateau-Mont-Royal").length, 1);
  assert.equal(new Set(plateau.map(({ area }) => area.slug)).size, 2);
  for (const { area, name, seat } of plateau) {
    assert.equal(areaOf("?area=" + area.slug), area);
    const { base } = plotOf(area);
    const zone = zoneOf(JSON.parse(readFileSync("public" + base + "/place/zone.json")));
    assert.ok(zone.contains(...seat), name);
    const life = JSON.parse(gunzipSync(readFileSync("public" + base + "/district/streetlife.bin")));
    assert.ok(life.cars.some(([x, z]) => Math.hypot(seat[0] - x, seat[1] - z) < 2), name);
  }
});
