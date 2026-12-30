import assert from "node:assert/strict";
import test from "node:test";
import { streets } from "./app/villeray/bustle/streets.ts";

test("a blocked lane keeps its opposite lane and the street itself", () => {
  const axis = [
    [
      [0, 0],
      [65, 0],
    ],
    4,
    4,
    null,
    null,
    0,
    0,
    null,
    null,
    [1.75],
  ];
  const city = streets({
    axes: [
      axis,
      [
        [
          [-65, 0],
          [0, 0],
        ],
        4,
        4,
        null,
        null,
        0,
        0,
      ],
      [
        [
          [0, 0],
          [0, 65],
        ],
        4,
        4,
        null,
        null,
        0,
        0,
      ],
    ],
    signals: [],
    stops: [],
  });
  assert.equal(city.ends.length, 3);
  assert.deepEqual(
    city.lanes.filter((lane) => lane.axis === 0).map((lane) => [lane.from, lane.to]),
    [[1, 0]],
  );
});
