import assert from "node:assert/strict";
import test from "node:test";
import { edgesOf, sunkIn } from "./clashes/outline.mjs";

/** The same question answered the long way: the nearest of all edges, by the plain formula. */
function plainly([x, z], rings) {
  let least = Infinity,
    within = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = ring[j],
        [c, d] = ring[i];
      const run = (c - a) ** 2 + (d - b) ** 2 || 1;
      const t = Math.min(1, Math.max(0, ((x - a) * (c - a) + (z - b) * (d - b)) / run));
      least = Math.min(least, Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z));
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) within = !within;
    }
  return within ? least : 0;
}

test("a point is as deep in an outline as its nearest wall is far, and not at all in a court or outside", () => {
  const house = edgesOf([[[0, 0], [10, 0], [10, 8], [0, 8]], [[4, 3], [6, 3], [6, 5], [4, 5]]]);
  assert.equal(sunkIn(house, 1, 4), 1);
  assert.equal(sunkIn(house, 3.5, 4), 0.5);
  assert.equal(sunkIn(house, 5, 4), 0);
  assert.equal(sunkIn(house, 12, 4), 0);
});

test("the depth is the same to the last digit as that of the plain formula", () => {
  let seed = 7;
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let within = 0;
  for (let k = 0; k < 60; k++) {
    // A ragged ring around a point, with a small one in it, a doubled corner, and straight walls along both axes.
    const [u, v] = [luck() * 4000 - 2000, luck() * 3600 - 1800];
    const ring = (n, r) => Array.from({ length: n }, (_, i) => [u, v].map((m, s) => Math.round((m + r * (0.6 + 0.4 * luck()) * [Math.cos, Math.sin][s]((i * 2 * Math.PI) / n)) * 10) / 10));
    const outer = ring(5 + (k % 40), 20);
    const rings = [[...outer, outer.at(-1), [outer.at(-1)[0], outer[0][1]]], ring(5, 4)];
    const edges = edgesOf(rings);
    for (let i = 0; i < 200; i++) {
      const p = [u + luck() * 50 - 25, v + luck() * 50 - 25];
      const deep = sunkIn(edges, ...p);
      assert.equal(deep, plainly(p, rings));
      if (deep) within++;
    }
  }
  assert.ok(within > 1000);
});
