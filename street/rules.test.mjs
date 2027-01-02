// Runs the rules of the map in every other area that is on this machine: trees off the asphalt, cars
// that face along the traffic, nobody on a median, shelters on the sidewalk, and what stands in what.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import test from "node:test";
import { areas } from "./app/villeray/place.ts";

// Those that take longest first.
const rules = ["clashes", "bustleLights", "bustleWalks", "bustleGame", "backs", "clashesDriven", "bustle", "clashesGrown", "clearWays", "curb", "fields", "forecourts", "forest", "fuel", "panes", "room", "shops", "signs", "stations", "streetLife", "works", "zone"];
// Node 22 writes another form than this one when nobody looks at its output.
const failures = (out) => out.slice(out.indexOf("failing tests:"));
const built = areas.slice(1).filter(({ base }) => existsSync(new URL(`public${base}/district/homes.bin`, import.meta.url)));

/** One file of the rules in one area: whether it failed, and what it said. */
const hold = (name, slug) => {
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  return new Promise((done) =>
    execFile(process.execPath, [...process.execArgv.filter((a) => a.startsWith("--max")), "--test-reporter=spec", `${name}.test.mjs`], { cwd: new URL(".", import.meta.url), env: { ...env, AREA: slug }, maxBuffer: 1e8 }, (error, stdout) => done({ slug, failed: Boolean(error), out: `${name}\n${failures(stdout)}` })),
  );
};
// All areas share these processes, so that none waits for another one.
const left = rules.flatMap((name) => built.map(({ slug }) => [name, slug])),
  found = [];
const work = async () => {
  for (let next; (next = left.shift()); ) found.push(await hold(...next));
};
const all = Promise.all(Array.from({ length: Number(process.env.TEST_JOBS) || 2 }, work));

for (const area of areas.slice(1))
  test(`the rules of the map hold in ${area.slug}`, { skip: !built.includes(area) }, async () => {
    await all;
    const own = found.filter(({ slug }) => slug === area.slug);
    assert.equal(own.length, rules.length);
    assert.equal(own.filter(({ failed }) => failed).map(({ out }) => out).join("\n"), "");
  });
