import assert from "node:assert/strict";
import test from "node:test";
import { streetEnds } from "./border.mjs";

const side = (x, lines) => ({
  quarter: [
    [
      [x, 0],
      [x + 200, 0],
      [x + 200, 400],
      [x, 400],
    ],
  ],
  lists: { axes: lines.map((line) => ({ line })) },
});

test("an underpass joins at the next crossing, while a cul-de-sac ends before the tracks", () => {
  const west = side(-200, [
    [
      [-120, 50],
      [85, 50],
    ],
    [
      [-90, 120],
      [-14, 120],
    ],
  ]);
  const east = side(0, [
    [
      [85, 50],
      [160, 50],
    ],
  ]);
  const ends = streetEnds(west, east);
  assert.equal(ends.joined, 1);
  assert.deepEqual(ends.alone, []);
});

test("an unfinished crossing is detected both at the cut and well into the next district", () => {
  const west = side(-200, [
    [
      [-150, 100],
      [0, 100],
    ],
    [
      [-150, 200],
      [120, 200],
    ],
  ]);
  assert.deepEqual(streetEnds(west, side(0, [])).alone, [
    [0, 100],
    [120, 200],
  ]);
});

test("two aligned stubs on opposite approaches do not count as a crossing", () => {
  const west = side(-200, [
    [
      [-120, 50],
      [-14, 50],
    ],
  ]);
  const east = side(0, [
    [
      [14, 50],
      [160, 50],
    ],
  ]);
  assert.deepEqual(streetEnds(west, east).alone, [
    [-14, 50],
    [14, 50],
  ]);
});
