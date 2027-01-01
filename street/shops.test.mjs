import { files, pilot } from "./here.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { alongside, shopPlaces, frontKey } from "./app/villeray/shops.ts";
import { search } from "./app/villeray/geo.ts";
const path = new URL("district/shops.bin", files);
test(
  "street address lookup and sign face use the same building",
  { skip: !existsSync(path) || !pilot },
  () => {
    const stores = JSON.parse(gunzipSync(readFileSync(path)));
    const roofs = JSON.parse(
      gunzipSync(readFileSync(new URL("district/district.bin", files))),
    ).buildings;
    const rows = shopPlaces(stores, roofs);
    assert.equal(rows.length, stores.length);
    const signed = search(rows, "Postes Canada 7468")[0];
    assert.equal(signed.roof.id, 44);
    assert.equal(signed.shop.style, "plaque");
    assert.equal(
      search(rows, "huis clos")[0].shop.address,
      "7659 rue Saint-Denis",
    );
    for (const r of rows) {
      assert.ok(r.roof);
      assert.equal(frontKey(r.shop.faceA, r.shop.faceB), r.shop.edge);
    }
  },
);
test("missing frontage geometry uses the signed wall without duplicating neighbours", async () => {
  const { attachFronts } = await import("./app/villeray/shops.ts");
  const r = { id: 1, faces: [{ a: [1, 0], b: [2, 0] }] };
  const s = {
    roof: 1,
    faceA: [0, 0],
    faceB: [1, 0],
    address: "7468 rue Drolet",
    fallback: true,
  };
  attachFronts([s, s], [r]);
  assert.equal(r.faces.length, 2);
  assert.equal(r.faces[1].address, s.address);
});
test("narrow screens frame the vertical blade at the end of the wall", async () => {
  const { signTarget } = await import("./app/villeray/shops.ts");
  const site = { a: [0, 1], b: [10, 1], style: "vertical" };
  assert.deepEqual(signTarget(site, 0.46), [9, 1]);
  assert.deepEqual(signTarget(site, 1.6), [5, 1]);
  assert.deepEqual(signTarget({ ...site, style: "raised" }, 0.46), [5, 1]);
});
test("the view of a shop takes in its whole front, on a phone too", async () => {
  const { shopRange } = await import("./app/villeray/shops.ts");
  const seen = (range, aspect) => 2 * Math.tan((24 * Math.PI) / 180) * aspect * range;
  for (const aspect of [0.46, 1, 1.5])
    for (const w of [3, 5, 6])
      assert.ok(seen(shopRange(w, aspect), aspect) >= w || shopRange(w, aspect) === 17);
  assert.ok(seen(shopRange(5.5, 0.46), 0.46) > 5.5);
  assert.ok(shopRange(3, 1.5) >= 9);
});

test("an inferred storefront cannot cover a reconstructed entrance", { skip: !pilot }, async () => {
  const { visibleStores } = await import("./app/villeray/shops.ts");
  const asset = (key) =>
    JSON.parse(gunzipSync(readFileSync(new URL(`district/${key}.bin`, files))));
  const shops = shopPlaces(asset("shops"), asset("district").buildings);
  const fitted = asset("facades");
  const visible = visibleStores(shops, fitted);
  const read = new Set(
    fitted.filter((d) => d.read).map((d) => frontKey(...(d.survey ?? [d.a, d.b]))),
  );
  assert.ok(shops.some((p) => read.has(p.shop.edge)));
  assert.ok(visible.every((p) => !read.has(p.shop.edge)));
  assert.deepEqual(visibleStores(shops, []), shops);
});
test("a shop front read from photos replaces the generic one", async () => {
  const { visibleStores } = await import("./app/villeray/shops.ts");
  const shops = [
    { shop: { key: "a", edge: "0,0/4,0" } },
    { shop: { key: "b", edge: "4,0/8,0" } },
  ];
  const wall = {
    a: [0, 1],
    b: [4, 1],
    survey: [
      [0, 0],
      [4, 0],
    ],
    read: true,
  };
  assert.deepEqual(visibleStores(shops, [wall]), [shops[1]]);
  assert.deepEqual(visibleStores(shops, [{ ...wall, read: false }]), shops);
});
test("a shop whose wall was guessed gives way to a home read from photos, but not beside it", async () => {
  // Found on 5206-5212 Clark, a home behind the front of the shop at 5200.
  const { visibleStores } = await import("./app/villeray/shops.ts");
  const at = (left, right, fallback) => ({ shop: { key: "a", edge: "none", fallback, faceA: [left, 0], faceB: [right, 0] } });
  const home = { a: [3, 0], b: [12, 0], read: true };
  assert.deepEqual(visibleStores([at(0, 12, true)], [home]), []);
  for (const shop of [at(0, 12, false), at(0, 4, true)]) assert.deepEqual(visibleStores([shop], [home]), [shop]);
  assert.equal(visibleStores([at(0, 12, true)], [{ ...home, read: false }]).length, 1);
});
test("a sign above an observed shop door stays clear of the apartment canopy", { skip: !pilot }, async () => {
  const { visibleStores } = await import("./app/villeray/shops.ts");
  const asset = (key) =>
    JSON.parse(gunzipSync(readFileSync(new URL(`district/${key}.bin`, files))));
  const shops = shopPlaces(asset("shops"), asset("district").buildings);
  const front = {
    a: [462.119, 443.961],
    b: [467.506, 447.408],
    plaque: [2.523, 3.34, 1.308, 0.54],
  };
  const store = visibleStores(shops, [front]).find(
    (p) => p.shop.address === "7318 avenue De Chateaubriand",
  );
  assert.ok(store?.shop.plaque);
  const [u, y, width, h] = store.shop.plaque;
  assert.ok(u - width / 2 > 1 && y - h / 2 > 2.7);
  assert.equal(store.shop.name, "Dépanneur Thilani");
  assert.equal(
    shops.find((p) => p.shop.key === store.shop.key).shop.plaque,
    undefined,
  );
});
test("a shop knows the short walls that it stands on, and not those around the corner or behind", () => {
  const shop = { a: [2, 0], b: [10, 0] };
  assert.ok(alongside(shop, { a: [-20, 0], b: [40, 0.02] }));
  assert.ok(alongside(shop, { a: [6, 0], b: [30, 0] }));
  assert.ok(!alongside(shop, { a: [10, 0], b: [30, 0] }), "the next wall");
  assert.ok(!alongside(shop, { a: [2, 0], b: [2, 12] }), "the corner");
  assert.ok(!alongside(shop, { a: [2, 3], b: [10, 3] }), "a wall further back");
});

test("a landmark takes only its own shop bays and leaves every address searchable", { skip: !pilot }, async () => {
  const { genericStores } = await import("./app/villeray/shops.ts");
  const asset = (name) => JSON.parse(gunzipSync(readFileSync(new URL(`district/${name}.bin`, files))));
  const shops = shopPlaces(asset("shops"), asset("district").buildings);
  const shared = [...Map.groupBy(shops, (p) => p.roof).values()].find((group) => group.length >= 3);
  const keys = shared.slice(0, 2).map((p) => p.shop.key);
  const before = shops.length;
  const generic = genericStores(shops, [{ shopKeys: keys }, {}]);
  assert.equal(generic.length, before - 2);
  assert.deepEqual(generic.filter((p) => p.roof === shared[0].roof), shared.slice(2));
  assert.equal(shops.length, before);
  for (const p of shared) assert.ok(search(shops, p.shop.address).includes(p));
  assert.equal(genericStores(shops, []), shops);
});
