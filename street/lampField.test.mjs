import test from "node:test";
import assert from "node:assert/strict";
import { DataUtils } from "three";
import { atOnce } from "./app/villeray/chores.ts";
import { fieldSize, half, headOf, frameOf, lampField, poolOf, wide } from "./app/villeray/lampField.ts";

const read = (field, x, z) => {
  const at = (v) => ((Math.floor(v) % fieldSize) + fieldSize) % fieldSize;
  const i = (at(z) * fieldSize + at(x)) * 4;
  return [0, 1, 2, 3].map((k) => DataUtils.fromHalfFloat(field.picture[i + k]));
};
const settle = (field, x, z) => {
  let n = 0;
  for (let gap; (gap = field.missing(x, z)); n++) atOnce(field.fill(...gap.tile));
  return n;
};

test("numbers keep their value in sixteen bits", () => {
  for (const v of [0, 1, -1, 0.1, -0.0123, 3.7, 31.25, 0.00002])
    assert.ok(Math.abs(DataUtils.fromHalfFloat(half(v)) - v) <= Math.abs(v) * 0.001 + 1e-6, String(v));
});

test("a lamp lights the road before it more than the homes behind, and further along than across", () => {
  assert.equal(poolOf(0, 0, 7.55), 1);
  assert.ok(poolOf(0, 8, 7.55) > 1.3 * poolOf(0, -8, 7.55));
  assert.ok(poolOf(10, 0, 7.55) > 1.3 * poolOf(0, 10, 7.55));
  assert.equal(poolOf(31, 0, 7.55), 0);
  assert.ok(poolOf(0, 0, 9.15) < 1);
});

test("the light flows from the head of the lamp, wherever its pole faces", () => {
  for (const heading of [0, 1.1, -2.4]) {
    const lamp = [10, 20, heading, 0, 1],
      field = lampField([lamp], () => 32),
      { x, z } = headOf(lamp);
    settle(field, 0, 0);
    const [, below, , ground] = read(field, x, z);
    assert.ok(below > 0.97 && Math.abs(ground - 32) < 0.05);
    const [east, , south] = read(field, x + 6, z);
    assert.ok(east < -0.1 && Math.abs(south) < 0.12);
    assert.ok(read(field, x, z - 6)[2] > 0.1);
    assert.equal(read(field, x + 60, z)[1], 0);
  }
});

test("the near picture follows a drive with a few tiles at a time, and stays right", () => {
  const lamps = Array.from({ length: 40 }, (_, i) => [i * 34, 5, Math.PI / 2, 0, 1]);
  const field = lampField(lamps, () => 0);
  assert.equal(settle(field, 0, 0), 64);
  assert.equal(field.missing(20, 0), undefined);
  assert.equal(settle(field, 64, 0), 8);
  settle(field, 700, 0);
  const { x, z } = headOf(lamps[20]);
  assert.ok(read(field, x, z)[1] > 0.95);
});

test("light from a shop window is added, and taken back", () => {
  const field = lampField([], () => 0);
  settle(field, 0, 0);
  field.spill([[5, 5, 0, 0.6]]);
  assert.ok(settle(field, 0, 0) <= 4);
  assert.ok(read(field, 7, 5)[1] > 0.1);
  assert.equal(read(field, 3, 5)[1], 0);
  field.spill([]);
  settle(field, 0, 0);
  assert.equal(read(field, 7, 5)[1], 0);
});

test("the wide map shows every lamp where it stands", () => {
  const lamp = [-1200, 900, 0.3, 1, 0],
    field = lampField([lamp], () => 5);
  for (const _ of field.survey());
  const { x, z } = headOf(lamp);
  const { size, steps } = wide,
    at = (n) => field.picture.subarray((fieldSize * fieldSize + n) * 4);
  let best = 0;
  for (let i = 0; i < size * size; i++) if (at(i)[1] > at(best)[1]) best = i;
  assert.ok(Math.abs((best % size) + 0.5 - (x / steps[0] + size / 2)) < 1);
  assert.ok(Math.abs(Math.floor(best / size) + 0.5 - (z / steps[1] + size / 2)) < 1);
  // The height of the ground keeps the light off the roofs.
  assert.equal(at(best)[3], half(5));
});

test("a lamp that is knocked over goes out, and its light stays until the new picture is there", () => {
  const lamps = [
    [10, 20, 0, 0, 1],
    [10, 60, 0, 0, 1],
  ];
  const field = lampField(lamps, () => 0),
    { x, z } = headOf(lamps[0]),
    other = headOf(lamps[1]);
  settle(field, 0, 0);
  const lit = read(field, x, z)[1],
    away = field.missing(500, 0).away;
  const out = new Set([lamps[0]]);
  assert.equal(field.darken(out), true);
  assert.equal(field.darken(out), false, "nothing new");
  assert.equal(field.missing(0, 0).away, Infinity, "the picture still reaches as far");
  assert.equal(field.missing(500, 0).away, away);
  assert.equal(read(field, x, z)[1], lit);
  const tiles = settle(field, 0, 0);
  assert.ok(tiles >= 1 && tiles <= 4, `${tiles} tiles`);
  assert.ok(read(field, x, z)[1] < 0.1);
  assert.ok(read(field, other.x, other.z)[1] > 0.95);
  // A lamp that falls while its tile is being worked out is not forgotten.
  out.clear();
  field.darken(out);
  const half_ = field.fill(...field.missing(0, 0).tile);
  half_.next();
  out.add(lamps[0]);
  field.darken(out);
  while (!half_.next().done);
  settle(field, 0, 0);
  assert.ok(read(field, x, z)[1] < 0.1);
  out.clear();
  field.darken(out);
  settle(field, 0, 0);
  assert.equal(read(field, x, z)[1], lit);
});

test("the light of the whole district reaches the chip even when nearer light is ready first", async () => {
  const { fillLampMap } = await import("./app/villeray/cityLights.ts");
  const map = fillLampMap(new Uint16Array(fieldSize * 2 * fieldSize * 4));
  map.addUpdateRange(0, 64 * 4);
  const rows = new Set(map.updateRanges.filter(({ count }) => count === fieldSize * 4).map(({ start }) => start / 4 / fieldSize));
  assert.equal(rows.size, 2 * fieldSize);
});

test("it tells whether light is still missing, so that a page at rest goes on until all of it is there", async () => {
  const { cityLamps } = await import("./app/villeray/cityLamps.ts");
  const lit = cityLamps(() => 0, 0);
  const settled = () => {
    let n = 0;
    for (; lit.waiting(); n++) lit.follow(0, 0, 0);
    return n;
  };
  assert.equal(settled(), 1);
  lit.join([[200, 20, 0, 0]], [], true);
  assert.ok(settled() > 64);
  const { leave } = lit.join([[10, 20, 0, 0]], [], true);
  assert.ok(lit.waiting() && settled() > 0);
  leave();
  assert.ok(lit.waiting());
  lit.dispose();
});

test("from high up the light of a part that comes up goes before the tiles around the viewer", async () => {
  const { cityLamps } = await import("./app/villeray/cityLamps.ts");
  const { cityLights } = await import("./app/villeray/cityLights.ts");
  const rows = (x) => Array.from({ length: 300 }, (_, i) => [x + (i % 20) * 40, Math.floor(i / 20) * 60, 0, 0]);
  /** How many turns until the wide map reaches both parts, seen from so far. */
  const turns = (away) => {
    const lit = cityLamps(() => 0, 0);
    lit.join(rows(0));
    while (cityLights.lampWide.value[0] !== 380) lit.follow(0, 0, 0, away);
    lit.join(rows(3000));
    let n = 0;
    for (; cityLights.lampWide.value[0] !== 1880; n++) lit.follow(0, 0, 0, away);
    lit.dispose();
    return n;
  };
  assert.ok(turns(3000) < turns(50) / 2);
});

test("light of shops that changes keeps showing until the new one is worked out", () => {
  const field = lampField([], () => 0);
  for (let next; (next = field.missing(0, 0)); ) for (const _ of field.fill(...next.tile));
  field.spill([[5, 5, 0, 1]]);
  const next = field.missing(0, 0);
  assert.ok(next, "the tile is worked out anew");
  assert.equal(next.away, Infinity, "and what is there stays good meanwhile");
  for (let more; (more = field.missing(0, 0)); ) for (const _ of field.fill(...more.tile));
  assert.equal(field.missing(0, 0), undefined);
});

test("lamps of another part of the city come and go while the light of the others stays", () => {
  const mine = [[10, 20, 0, 0, 1]],
    more = [[40, 20, 0, 0, 1], [2000, 20, 0, 0, 1]];
  const field = lampField(mine, () => 0),
    own = headOf(mine[0]),
    other = headOf(more[0]);
  settle(field, 0, 0);
  const before = read(field, own.x, own.z)[1];
  field.join(more);
  assert.equal(field.missing(0, 0).away, Infinity, "what is there stays good meanwhile");
  settle(field, 0, 0);
  assert.ok(read(field, other.x, other.z)[1] > 0.95);
  for (const _ of field.survey([1500, 0]));
  const { size, steps } = wide,
    far = headOf(more[1]),
    i = Math.floor((far.x - 1500) / steps[0] + size / 2),
    j = Math.floor(far.z / steps[1] + size / 2);
  assert.ok(field.picture[((fieldSize + j) * fieldSize + i) * 4 + 1] > 0);
  field.leave(more);
  settle(field, 0, 0);
  assert.equal(read(field, own.x, own.z)[1], before);
  assert.ok(read(field, 60, 20)[1] < 0.05);
});

test("lamps that only count close by are in the near map and not in the wide one", () => {
  const field = lampField([], () => 0),
    lamp = [10, 20, 0, 0, 1],
    { x, z } = headOf(lamp);
  field.join([lamp], [], true);
  settle(field, 0, 0);
  for (const _ of field.survey());
  assert.ok(read(field, x, z)[1] > 0.9);
  assert.ok(field.picture.subarray(fieldSize * fieldSize * 4).every((v, k) => k % 4 === 3 || !v));
  field.leave([lamp]);
  settle(field, 0, 0);
  assert.equal(read(field, x, z)[1], 0);
});

test("the wide map reaches every lamp of the parts that stand, however far apart, and is as sharp as that allows", () => {
  const few = frameOf([[10, 20, 0, 0], [30, 60, 0, 0]]);
  assert.deepEqual(few.middle, [20, 40]);
  assert.deepEqual(few.steps, [...wide.steps]);
  const lamps = [
      [-1880, -1510, 0, 0, 1],
      [-1880, 2130, 0, 0, 1],
      [3700, -1510, 0, 0, 1],
      [3700, 2130, 0, 0, 1],
      [900, 300, 0, 0, 1],
    ],
    { middle, steps } = frameOf(lamps);
  const field = lampField(lamps, () => 0);
  for (const _ of field.survey(middle, steps));
  const light = lamps.map((lamp) => {
    const { x, z } = headOf(lamp),
      i = Math.floor((x - middle[0]) / steps[0] + wide.size / 2),
      j = Math.floor((z - middle[1]) / steps[1] + wide.size / 2);
    assert.ok(i > 1 && i < wide.size - 2 && j > 1 && j < wide.size - 2, `${x}, ${z}`);
    let sum = 0;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) sum += DataUtils.fromHalfFloat(field.picture[((fieldSize + Math.min(511, Math.max(0, j + b))) * fieldSize + Math.min(511, Math.max(0, i + a))) * 4 + 1]) || 0;
    return sum;
  });
  // A larger point holds the mean of what falls on it, so no lamp is brighter for where it stands.
  assert.ok(Math.max(...light) < 1.15 * Math.min(...light), light.join());
});
