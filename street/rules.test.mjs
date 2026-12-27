// Runs the rules of the map in every other area that is on this machine: trees off the asphalt, cars
// that face along the traffic, nobody on a median, shelters on the sidewalk, and what stands in what.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import test from "node:test";
import { areas } from "./app/villeray/place.ts";

const rules = ["bustle", "clashes", "clearWays", "curb", "fields", "forecourts", "forest", "fuel", "room", "shops", "signs", "stations", "streetLife", "works", "zone"];
// Node 22 writes another form than this one when nobody looks at its output.
const failures = (out) => out.slice(out.indexOf("failing tests:"));

for (const { slug, base } of areas.slice(1))
  test(`the rules of the map hold in ${slug}`, { skip: !existsSync(new URL(`public${base}/district/homes.bin`, import.meta.url)) }, async () => {
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    const [failed, out] = await new Promise((done) =>
      execFile(process.execPath, ["--test", "--test-reporter=spec", "--test-concurrency=2", ...rules.map((name) => `${name}.test.mjs`)], { cwd: new URL(".", import.meta.url), env: { ...env, AREA: slug }, maxBuffer: 1e8 }, (error, stdout) => done([error, stdout])),
    );
    assert.ok(!failed, failures(out));
  });
