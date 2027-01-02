import test from "node:test";
import assert from "node:assert/strict";
import { inPanes, twins } from "./clashes/panes.mjs";
import { world } from "./clashes/world.mjs";
import { pilot } from "./here.mjs";
import { bySize } from "./leftovers.mjs";

/** A street with one front of 8 m and a window of 1 by 2 m in it. */
const brick = "#803020";
const front = ({ boxes = [], parts = [], walls = [], more = {} } = {}) => ({
  name: "1 rue Test", a: [8, 0], b: [0, 0], height: 7, brick, iron: "#222222", rods: [], flight: [],
  wall: [[-4, -0.5, 0, 7, brick], [0.5, 4, 0, 7, brick], [-0.5, 0.5, 0, 2, brick], [-0.5, 0.5, 4, 7, brick], ...walls],
  boxes: [[0, 3, -0.14, 1, 2, 0.06, "#36424a"], ...boxes],
  parts: [["window", 0, 1, 0, 0, 0, 3, 0, 1, 2, 0, "sash", "#eeeeee", "one", "dark", 1, 1, 0, "stone"], ...parts],
  ...more,
});
const street = (...fronts) => ({ data: { buildings: [] }, shown: fronts, lent: [], bound: new Map(), step: () => 0, ground: () => 0 });
const seen = (d) => inPanes(street(d)).found.map(({ what, share }) => [what, share]);

test("a clear window shows nothing but its glass", () => assert.deepEqual(seen(front()), []));

test("what lies before the glass is named, with the share that it hides", () => {
  assert.deepEqual(seen(front({ boxes: [[0, 3, 0.02, 6, 0.44, 0.06, "#cccccc"]] })), [["trim", 0.25]]);
  assert.deepEqual(seen(front({ parts: [["cornice", 0, 0, 0, 0, 0, 4.1, 0, 8, 0.66, 0, "#cccccc"]] })), [["cornice", 0.25]]);
  assert.deepEqual(seen(front({ walls: [[-4, 0, 0, 7, brick]] })), [["wall", 0.5]]);
});

test("a sill and a lintel need a wall behind both ends", () => {
  const hanging = (d) => inPanes(street(d)).hanging.length;
  assert.equal(hanging(front()), 0);
  // The wall beside the window stands half a metre back.
  const back = front();
  back.wall[0] = [-4, -0.5, 0, 7, brick, -0.5, -0.8];
  back.wall[2] = [-0.3, 0.5, 0, 2, brick];
  assert.equal(hanging(back), 1);
});

test("two fronts on one wall are found, and neighbours are not", () => {
  const at = (from, to, name) => ({ ...front(), name, a: [to, 0], b: [from, 0] });
  assert.deepEqual(twins(street(at(0, 8, "1"), at(8, 16, "3"))), []);
  assert.deepEqual(twins(street(at(0, 8, "1"), at(6, 14, "3"))).map(({ over }) => over), [2]);
});

/**
 * Openings of which at least a fifth is hidden, by what hides it. What people hang before a window in a real street
 * (signs, air conditioners) is left out. `hanging` counts the ends of sills and lintels without a wall, `twins` the
 * fronts on one stretch of wall. These are ceilings: lower one when a rule gets better.
 */
const ceilings = pilot
  ? { cornice: 0, cap: 0, sill: 0, head: 0, downspout: 0, sheet: 0, trim: 27, wall: 43, building: 9, deck: 34, box: 8, "of the next home": 30, hanging: 124, twins: 34 }
  : { cornice: 0, cap: 0, sill: 0, head: 1, downspout: 0, sheet: 4, trim: 7, wall: 21, building: 32, deck: 5, box: 12, "of the next home": 30, hanging: 306, twins: 19 };
test("over the whole map, windows and doors stay clear", () => {
  const map = world(),
    { found, hanging, all } = inPanes(map);
  const counted = { hanging: hanging.length, twins: twins(map).length };
  for (const { what, share } of found) {
    const name = what.endsWith("of the next home") ? "of the next home" : what;
    if (share >= 0.2) counted[name] = (counted[name] ?? 0) + 1;
  }
  assert.ok(all > 1000);
  const over = Object.entries(ceilings).flatMap(([name, most]) => (counted[name] > bySize(most) ? [`${name}: ${counted[name]}, at most ${bySize(most)}`] : []));
  assert.deepEqual(over, []);
});
