import assert from "node:assert/strict";
import test from "node:test";
import { clear, furnish } from "./app/villeray/island/furnish.ts";

/** A street with a car and a lamp every ten metres, and a city that counts what stands on it. */
function town() {
  const cars = new Map(),
    lamps = new Map();
  const count = (all, one, by) => all.set(one[0], (all.get(one[0]) ?? 0) + by);
  const standing = (all) => [...all].flatMap(([x, times]) => Array(times).fill(x)).sort((a, b) => a - b);
  return {
    furnishers: {
      park(list) {
        const kept = new Set(list);
        list.forEach((car) => count(cars, car, 1));
        return (which) => kept.forEach((car) => which(car) && (kept.delete(car), count(cars, car, -1)));
      },
      light(list) {
        list.forEach((lamp) => count(lamps, lamp, 1));
        return () => list.forEach((lamp) => count(lamps, lamp, -1));
      },
    },
    cars: () => standing(cars),
    lamps: () => standing(lamps),
  };
}
const street = () => ({
  cars: [0, 10, 20, 30].map((x) => [x, 0, 0, 0, 0, 0]),
  lamps: [0, 10, 20, 30].map((x) => [x, 5, 0, 0]),
  parked: new Set(), leave: [], lit: [],
}); // prettier-ignore

test("each car and lamp stands once while detailed areas come and go", () => {
  const { furnishers, cars, lamps } = town(),
    one = street();
  const areas = [() => true, (x) => x > 5, (x) => x > 5, (x) => x < 25, () => false, () => true];
  for (const free of areas) {
    furnish(one, free, furnishers);
    const due = [0, 10, 20, 30].filter(free);
    assert.deepEqual(cars(), due);
    assert.deepEqual(lamps(), due);
  }
});

test("a tile that goes takes its cars and lamps along", () => {
  const { furnishers, cars, lamps } = town(),
    one = street();
  furnish(one, (x) => x > 5, furnishers);
  furnish(one, () => true, furnishers);
  clear(one);
  assert.deepEqual([cars(), lamps()], [[], []]);
});
