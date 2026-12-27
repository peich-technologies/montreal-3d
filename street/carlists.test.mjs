import assert from "node:assert/strict";
import test from "node:test";
import { carLists, crowded } from "./app/villeray/carLists.ts";

const dice = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(5);
const town = (many) => {
  const rows = new Float32Array(many * 8);
  for (let n = 0; n < many; n++) rows.set([dice() * 3000 - 1500, dice() * 9, dice() * 3000 - 1500, dice() * 6], n * 8);
  return rows;
};
const limits = [9, 26, 75, 240, 3400];
// Looks along x with a wide angle, as a frustum with room for the ball does.
const ahead = (eye) => ({
  sees: (x, y, z, r) => Math.abs(z - eye.z) - r < (x - eye.x + r) * 0.8 + r && x - eye.x > -r,
});
/** Each car by itself. */
function plainly(rows, eye, sight, awake, driven, hidden, casting, close) {
  const found = limits.map(() => ({ going: [], seen: [], beside: [], rest: [] }));
  for (let n = 0; n < rows.length / 8; n++) {
    const [x, y, z, h] = rows.subarray(n * 8, n * 8 + 4);
    const d = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
    const level = n === driven ? 0 : limits.findIndex((l) => d < l * l);
    if (level < 0 || (d < 900 && hidden?.(x, z, h))) continue;
    if (awake.has(n)) {
      if (n === driven || sight.sees(x, y, z, 12)) found[level].going.push(n);
    } else if (sight.sees(x, y, z, 6)) found[level].seen.push(n);
    else if (d < casting * casting) found[level][d < close * close ? "beside" : "rest"].push(n);
  }
  return found;
}
const told = (lists) =>
  lists.levels.map(({ going, seen, beside, rest }) =>
    Object.fromEntries(
      Object.entries({ going, seen, beside, rest }).map(([k, l]) => [k, [...l.cars.subarray(0, l.count)].sort((a, b) => a - b)]),
    ),
  );

test("cars sorted by the square are the ones that each would find by itself", () => {
  const rows = town(4000),
    lists = carLists(rows, limits),
    awake = new Map([3, 77, 1200].map((n) => [n, [0, 0]]));
  for (let k = 0; k < 12; k++) {
    const eye = { x: dice() * 2000 - 1000, y: 5, z: dice() * 2000 - 1000 },
      casting = k % 2 ? 700 : Infinity,
      hidden = k % 3 ? undefined : (x) => x > eye.x;
    // One on its way goes far from where it stood.
    rows[77 * 8] = eye.x + 30;
    rows[77 * 8 + 2] = eye.z;
    for (const n of awake.keys()) lists.stray(n);
    lists.sort(eye, ahead(eye), awake, 3, hidden, casting, 120);
    assert.deepEqual(told(lists), plainly(rows, eye, ahead(eye), awake, 3, hidden, casting, 120));
  }
});

test("a car that was pushed is still found where it came to rest", () => {
  const rows = town(500),
    lists = carLists(rows, limits),
    eye = { x: 0, y: 0, z: 0 };
  lists.stray(9);
  rows.set([20, 0, 0], 9 * 8);
  lists.sort(eye, { sees: (x) => x > 0 && x < 40 }, new Map(), -1, undefined, Infinity, 120);
  assert.ok(told(lists)[1].seen.includes(9));
});

test("few squares are looked at by the car", () => {
  const rows = town(6000),
    lists = carLists(rows, limits),
    eye = { x: 0, y: 5, z: 0 };
  let asked = 0;
  const { sees } = ahead(eye);
  lists.sort(eye, { sees: (...a) => (asked++, sees(...a)) }, new Map(), -1, undefined, 700, 120);
  assert.ok(asked < 4000, String(asked));
});

test("a level has room for every car that can come within its distance", () => {
  const rows = town(9000);
  const cars = Array.from({ length: 9000 }, (_, n) => [rows[n * 8], rows[n * 8 + 2]]);
  const rooms = crowded(cars, limits);
  assert.equal(rooms.at(-1), 9000);
  assert.ok(rooms[2] < 900, `${rooms}`);
  for (let k = 0; k < 400; k++) {
    const [x, z] = cars[Math.floor(dice() * 9000)];
    limits.forEach((limit, l) => {
      const here = cars.filter(([u, v]) => Math.hypot(u - x, v - z) < limit).length;
      assert.ok(here <= rooms[l], `${here} within ${limit} m, room for ${rooms[l]}`);
    });
  }
});

test("a car that is drawn by itself still casts its shadow with the others", () => {
  const rows = Float32Array.from([5, 0, 0, 0, 0, 0, 0, 0]),
    lists = carLists(rows, limits),
    eye = { x: 0, y: 0, z: 0 };
  lists.sort(eye, ahead(eye), new Set([0]), -1, undefined, 700, 40, 0);
  const [{ going, seen, beside }] = lists.levels;
  assert.deepEqual([going.count, seen.count, beside.count], [0, 0, 1]);
});

/** One parked car straight ahead, and an eye that drives towards it. */
const approach = () => {
  const lists = carLists(Float32Array.from([100, 0, 0, 0, 0, 0, 0, 0]), limits);
  const at = (away, crossing) => {
    lists.sort({ x: 100 - away, y: 0, z: 0 }, { sees: () => true }, new Map(), -1, undefined, 700, 120, -1, 1, crossing);
    return { seen: lists.levels.findIndex(({ seen }) => seen.count), casts: lists.levels.findIndex(({ beside }) => beside.count), turning: [...lists.turning] };
  };
  return { lists, at };
};
test("a car in sight keeps its shape until its crossing starts, and is drawn apart meanwhile", () => {
  const { lists, at } = approach();
  assert.deepEqual(at(27), { seen: 2, casts: -1, turning: [] });
  assert.deepEqual(at(25), { seen: 2, casts: -1, turning: [0] });
  assert.deepEqual(lists.cross(0), [2, 1]);
  const crossing = new Set([0]);
  assert.deepEqual(at(24.5, crossing), { seen: -1, casts: 1, turning: [] });
  assert.deepEqual(at(24, new Set()), { seen: 1, casts: -1, turning: [] });
});
test("a car goes back to its plainer shape only when it is well out of reach", () => {
  const { at } = approach();
  assert.equal(at(25).seen, 1);
  assert.deepEqual(at(28), { seen: 1, casts: -1, turning: [] });
  assert.deepEqual(at(30).turning, [0]);
});
test("after a jump every car has its own level at once", () => {
  const { at } = approach();
  at(90);
  assert.deepEqual(at(20), { seen: 1, casts: -1, turning: [] });
});
test("out of sight a car changes at once", () => {
  const lists = carLists(Float32Array.from([100, 0, 0, 0, 0, 0, 0, 0]), limits);
  const look = (away, seen) => lists.sort({ x: 100 - away, y: 0, z: 0 }, { sees: () => seen }, new Map(), -1, undefined, 700, 120);
  look(27, false);
  look(25, false);
  assert.equal(lists.turning.length, 0);
  assert.equal(lists.levels[1].beside.count, 1);
});
test("cars look as large from further away in a taller picture", () => {
  const lists = carLists(Float32Array.from([30, 0, 0, 0, 0, 0, 0, 0]), limits);
  lists.sort({ x: 0, y: 0, z: 0 }, { sees: () => true }, new Map(), -1, undefined, 700, 120, -1, 1.5);
  assert.equal(lists.levels[1].seen.count, 1);
});

test("cars that come later are found like the first, and those that are gone never again", () => {
  const rows = town(3000),
    some = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
  const lists = carLists(rows, limits, some(0, 1000)),
    eye = { x: 0, y: 5, z: 0 };
  const sorted = () => {
    lists.sort(eye, ahead(eye), new Map(), -1, undefined, Infinity, 120);
    return lists.levels.flatMap(({ going, seen, beside, rest }) => [going, seen, beside, rest].flatMap((l) => [...l.cars.subarray(0, l.count)])).sort((a, b) => a - b);
  };
  assert.deepEqual(sorted(), some(0, 1000));
  lists.park(some(1000, 3000));
  assert.deepEqual(sorted(), some(0, 3000));
  lists.stray(500);
  lists.stray(1500);
  lists.remove(new Set(some(0, 1200)));
  assert.deepEqual(sorted(), some(1200, 3000));
  // Another car gets the number of one that had driven off.
  lists.park([500]);
  assert.deepEqual(sorted(), [500, ...some(1200, 3000)]);
});
