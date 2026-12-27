import assert from "node:assert/strict";
import test from "node:test";
import { layout } from "./layout.mjs";

const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

test("a row that has room left takes what does not fit at the end of the last one", () => {
  // Wide ones leave 40 pixels of every row empty, and the small ones that come later fit in there.
  const things = [...Array(3).fill([60, 30]), ...Array(6).fill([20, 10])].map(([w, h], i) => ({ name: `${i}`, w, h }));
  const placed = layout(things, 100);
  assert.equal(Math.max(...placed.map((p) => p.y + p.h)), 90);
  placed.forEach((a, i) => placed.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `${a.name} over ${b.name}`)));
  assert.ok(placed.every((p) => p.x >= 0 && p.x + p.w <= 100));
});

test("narrow things fill the ends of rows of their own height, whatever their names are", () => {
  const things = [["a", 40], ["b", 70], ["c", 30], ["d", 60]].map(([name, w]) => ({ name, w, h: 20 }));
  assert.equal(Math.max(...layout(things, 100).map((p) => p.y + p.h)), 40);
});

test("small things settle under short ones beside a tall one", () => {
  const things = [[40, 60], [60, 20], [60, 20], [60, 20]].map(([w, h], i) => ({ name: `${i}`, w, h }));
  assert.equal(Math.max(...layout(things, 100).map((p) => p.y + p.h)), 60);
});

test("what finds no room is named", () => {
  assert.throws(() => layout([{ name: "first", w: 90, h: 60 }, { name: "second", w: 90, h: 50 }], 100), /second finds no room/);
  assert.throws(() => layout([{ name: "long", w: 120, h: 6 }], 100), /long finds no room/);
});
