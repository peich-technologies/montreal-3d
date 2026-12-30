import assert from "node:assert/strict";
import test from "node:test";
import { clearSites, placed } from "./app/villeray/landmarks/index.ts";
import { Kit } from "./app/villeray/landmarks/kit.ts";
import { kindIndex, underRoof } from "./app/villeray/landmarks/finishes.ts";
import { royal } from "./app/villeray/landmarks/plateau/royal.ts";

function build(level, ground) {
  const kit = new Kit(level, ground);
  royal.build(kit);
  return kit.geometry();
}

test("Mont-Royal occupies its surveyed glass walls and leaves the kiosk and forecourt open", () => {
  const data = { buildings: [{ id: 776, faces: [], rings: [] }, { id: 1216 }] };
  clearSites(data, { sites: [royal] });
  const [station, kiosk] = data.buildings;
  assert.equal(station.modelled, true);
  assert.equal(kiosk.modelled, undefined);
  assert.equal(station.rings.length, 1);
  const ring = station.rings[0];
  const area = Math.abs(ring.reduce((sum, [x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    return sum + x * b - z * a;
  }, 0)) / 2;
  assert.ok(area > 498 && area < 529, String(area));
  for (const [x, z] of [[604.1, -704.0], [624.55, -689.0]]) {
    assert.ok(ring.some(([a, b]) => Math.hypot(x - a, z - b) < 0.6), `${x}, ${z}`);
  }
});

test("a pair of doors on Berri and at the back, two pairs facing avenue du Mont-Royal", () => {
  const ground = (u, v) => u * 0.008 + v * 0.012;
  const { position, finish } = build(0, ground).attributes;
  const doors = [[4.1, 12.0], [7.55, 12.0], [-7.94, -6.87], [-4.19, -12.2]];
  for (const [u, v] of doors) {
    const [x, z] = placed(royal)(u, v);
    let stripes = 0;
    for (let i = 0; i < position.count; i++) {
      const a = position.getX(i), b = position.getZ(i);
      if (Math.hypot(a - u, b - v) > 1.3 || Math.abs(position.getY(i) - ground(u, v) - 1.16) > 0.24) continue;
      if (finish.getX(i) > 0.8 && finish.getY(i) > 0.5 && finish.getZ(i) < 0.2) stripes++;
    }
    assert.ok(stripes >= 6, `missing yellow safety stripes at ${x}, ${z}`);
  }
});

for (const level of [0, 1, 2]) {
  test(`the planted monitor, sloping roof and paved square survive at detail level ${level}`, () => {
    const { position, normal, finish } = build(level).attributes;
    assert.ok(position.count / 3 < [12000, 5000, 1200][level], String(position.count / 3));
    let west = 0, front = 0, ridge = 0, paving = 0;
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i), y = position.getY(i), v = position.getZ(i);
      assert.ok(Number.isFinite(y) && Math.hypot(u, v) <= royal.radius);
      if (u > 12 && v < -10) west = Math.max(west, y);
      if (v > 12.8 && u < 12.5) front = Math.max(front, y);
      if (finish.array[i * 4 + 3] === kindIndex.gravel && u < 2 && v > 1) ridge = Math.max(ridge, y);
      if (v > 19 && normal.getY(i) > 0.95 && u < 10) paving++;
    }
    assert.ok(west > 3.8 && west < 4.6, String(west));
    assert.ok(front > 5.2 && front < 6.1, String(front));
    assert.ok(ridge > front + 1 && ridge < 7.9, String(ridge));
    assert.ok(paving > 0);
  });
}

test("the close view has a lit hall set back behind transparent glass", () => {
  const geometry = build(0);
  const { finish, position } = geometry.attributes;
  assert.ok(geometry.userData.clear < position.count);
  const lit = [];
  for (let i = 0; i < geometry.userData.clear; i++) {
    if (finish.array[i * 4 + 3] % underRoof === kindIndex.hall && Math.abs(position.getX(i)) < 6 && Math.abs(position.getZ(i)) < 4) lit.push(i);
  }
  assert.ok(lit.length > 6, "no lit interior behind the glass");
});

test("the métro marker faces the avenue near the Berri corner", () => {
  const { position, finish } = build(0).attributes;
  const blue = [];
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 3 && finish.getZ(i) > 0.6 && finish.getX(i) < 0.15) blue.push(i);
  }
  assert.ok(blue.some((i) => Math.abs(position.getX(i) + 8.5) < 1 && position.getZ(i) > 32));
});
