import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { art1, art2 } from "./app/villeray/landmarks/plateau/art/index.ts";
import { carve, placed } from "./app/villeray/landmarks/index.ts";

// Heights include the support. Ranges allow for the local ground and finials.
const works = [
  [1, "Neuf couleurs au vent", 16.4, 17],
  [1, "Obélisque en hommage à Charles de Gaulle", 17.7, 17.95],
  [1, "Delos", 1.25, 1.85],
  [1, "Évolution de joie", 2.4, 2.7],
  [1, "Heinrich Streubel", 2.55, 3.1],
  [1, "Isabelle la Catholique", 2.85, 3.1],
  [2, "Fontaine du square Saint-Louis", 4.45, 4.82],
  [2, "Émile Nelligan", 2.65, 2.8],
  [2, "Louis-Octave Crémazie", 2.9, 3.5],
  [2, "Mihai Eminescu", 2.36, 2.55],
  [1, "Dollard des Ormeaux", 7.98, 8.05],
  [1, "Louis-Hippolyte", 6.93, 7.12],
  [1, "Debout", 3.41, 3.82],
  [1, "Cénotaphe", 4.1, 4.75],
  [2, "Colonne", 6.92, 7.2],
  [2, "malheureux magnifique", 3.3, 3.6],
  [2, "Ashapmouchouan", 4, 4.32],
  [1, "place Roy", 0.9, 1.1],
  [1, "belvédère Léo-Ayotte", 0.9, 1.1],
  [2, "chien du Québec", 0.95, 1.25],
  [2, "Notre souffle", 1.92, 2.31],
  [2, "Ballet", 0.99, 1.45],
  [2, "Jardin du Crépuscule", 2.35, 3.1],
  [2, "Jeanne Mance", 4.65, 5.85],
  [2, "Andrea Rovere", 1.08, 1.5],
  [1, "Fontaines (Myriam Dion)", 8.12, 8.48],
  [2, "parc Lahaie", 3.25, 4.3],
  [2, "parc du Portugal", 4.75, 6.5],
  [2, "parc Devonshire", 0.88, 1.85],
  [2, "Dragon Flowers", 3.13, 3.98],
];

test("Plateau outdoor artworks are distinct and do not remove buildings", () => {
  const sites = [...art1, ...art2];
  assert.equal(sites.length, works.length);
  assert.equal(new Set(sites.map((s) => s.name)).size, works.length);
  for (const site of sites) assert.deepEqual(site.roofs, []);
});

for (const [i, sites] of [
  [1, art1],
  [2, art2],
]) {
  const slug = "le-plateau-mont-royal-" + i;
  const dir = (process.env.AREA === slug && process.env.FILES) || "public/areas/" + slug;
  const file = dir + "/district/district.bin";
  const district = existsSync(file) && JSON.parse(gunzipSync(readFileSync(file)));
  const heights = district ? district.heights : Array(513 * 449).fill(0);

  for (const [part, title, low, high] of works) {
    if (part !== i) continue;
    test(title + " has a grounded silhouette at all three distances", () => {
      const site = sites.find((s) => s.name.includes(title));
      assert.ok(site);
      const count = [];
      for (const tier of [0, 1, 2]) {
        const kit = carve(site, tier, heights);
        const g = kit.geometry();
        const { position, normal, uv } = g.attributes;
        count.push(position.count / 3);
        assert.ok(position.count > 0 && position.count % 3 === 0);
        assert.ok(position.array.every(Number.isFinite) && uv.array.every(Number.isFinite));
        assert.equal(position.count, normal.count);
        g.computeBoundingBox();
        const { min, max } = g.boundingBox;
        const ground = kit.ground(0, 0);
        assert.ok(min.y < ground + 0.04);
        // Independently grounded parts can stand well above or below the origin.
        const distributed = /^(Les leçons|Notre souffle|Jardin du Crépuscule|Fontaines)/.test(site.name);
        let tallest = distributed ? 0 : max.y - ground;
        for (let j = 0; j < position.count; j++) {
          const x = position.getX(j),
            z = position.getZ(j);
          if (distributed) {
            tallest = Math.max(tallest, position.getY(j) - kit.ground(x, z));
          }
          assert.ok(Math.hypot(x, z) <= site.radius);
          assert.ok(placed(site)(x, z).every(Number.isFinite));
        }
        assert.ok(tallest >= low && tallest <= high, String(tallest));
        g.dispose();
      }
      assert.ok(count[0] > count[1] && count[1] > count[2] && count[0] <= 12000 && count[2] <= 1600, count.join(" / "));
    });
  }
}
