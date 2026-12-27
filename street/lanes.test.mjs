import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { laneWear } from "./app/villeray/laneWear.ts";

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
const { clumps, fenceGeometry, fenceKinds, litter } =
  await import("./app/villeray/lanes.ts");
hooks.deregister();

const slope = (x) => 40 + x / 10;

test("Every kind of fence follows the ground to its own height", () => {
  fenceKinds.forEach((_, kind) => {
    const { shape: g } = fenceGeometry(
      [[0, 0, 12, 0, kind, 1.8, 0.5, 0]],
      slope,
    );
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const up = p.getY(i) - slope(p.getX(i));
      assert.ok(up > -0.1 && up < 1.85, `${fenceKinds[kind]} at ${up}`);
      assert.ok(Math.abs(p.getZ(i)) < 0.5);
    }
    assert.ok(Math.max(...g.index.array) < p.count);
    g.dispose();
  });
});

test("Weeds grow in clumps on the lane side of a lot line, the same every time", () => {
  const edge = [0, 0, 30, 0, 0, 1, 1];
  const found = clumps(edge);
  assert.deepEqual(found, clumps(edge));
  assert.ok(found.length > 10);
  assert.ok(found.every(([x, z]) => x >= 0 && x <= 30 && z > 0 && z < 0.6));
  const gaps = found.slice(1).map(([x], i) => x - found[i][0]);
  assert.ok(Math.max(...gaps) > 3 * Math.min(...gaps));
});

test("Cracks, patches and drains stay on the lane whichever way its outline runs", () => {
  const ring = [
    [0, 0],
    [80, 0],
    [80, 5],
    [0, 5],
  ];
  for (const outline of [ring, [...ring].reverse()]) {
    const { bands, drains } = laneWear(outline, 2, false);
    assert.ok(drains.length > 0);
    for (const [x, z] of drains) {
      assert.ok(x > 0 && x < 80);
      assert.ok(Math.abs(z - 2.5) < 0.5, "a drain lies along the middle");
    }
    assert.ok(new Set(bands.map((b) => b.kind)).size === 4);
    for (const { path } of bands)
      for (const [x, z] of path)
        assert.ok(x > -0.5 && x < 80.5 && z > -0.2 && z < 5.2, `${x}, ${z}`);
  }
});

test("Earth gathers on the open side of a joint, on the ground, and fades out", () => {
  const into = { position: [], color: [], index: [] };
  litter([[0, 0, 12, 0, 0, 1, 0]], slope, into);
  const { position: p, color: c } = into;
  assert.ok(Math.max(...into.index) < p.length / 3);
  for (let i = 0; i < p.length / 3; i++) {
    assert.ok(p[3 * i + 2] > -0.1 && p[3 * i + 2] < 1.2);
    assert.ok(Math.abs(p[3 * i + 1] - slope(p[3 * i])) < 0.03);
    if (i % 3 === 2) assert.equal(c[4 * i + 3], 0);
  }
});
