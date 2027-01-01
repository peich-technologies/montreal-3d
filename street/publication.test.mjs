import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { shown } from "./app/villeray/place.ts";

test("every released neighbourhood has a public photo credit", () => {
  for (const { base } of shown) {
    const file = `public${base}/district-sources.txt`;
    assert.match(readFileSync(file, "utf8"), /Mapillary/);
    assert.ok(readFileSync("app/villeray/Credits.tsx", "utf8").includes(`${base}/district-sources.txt`));
  }
});

test("a Git checkout publishes the static export on the primary domain", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(config.outputDirectory, "out");
  assert.equal(config.buildCommand, "sh publish.sh");
  for (const rule of config.redirects) assert.equal(new URL(rule.destination).origin, "https://montreal3d.org");
});

test("the credits disclose visit measurement in both languages", () => {
  const credits = readFileSync("app/villeray/Credits.tsx", "utf8");
  assert.match(credits, /Vercel Web Analytics/);
  assert.match(credits, /sans témoins/i);
  assert.match(credits, /without cookies/i);
});

test("the download and release recipe cover the Plateau districts", () => {
  const script = readFileSync("../map.sh", "utf8");
  assert.match(script, /releases\/download\/map\/map-plateau-3\.tar\.gz/);
  const recipe = readFileSync("README.md", "utf8");
  for (const { base } of shown) if (base) assert.ok(recipe.includes(base.slice(1) + "/district"), base);
});
