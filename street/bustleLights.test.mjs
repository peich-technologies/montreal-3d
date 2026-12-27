// Watches people at the crossings with lights for some minutes.
import { atLights, crossings, dice, drawnFigures, feet, life, litPlaces, ours, paved, roadway, town, walkers } from "./bustling.mjs";
import { leftovers } from "./leftovers.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { crossingsAtLights } from "./walking-signals.mjs";
import { blind, cycle, figureOf, walkLeft } from "./app/villeray/bustle/lights.ts";
import { footways } from "./app/villeray/bustle/footways.ts";
import { headingAt, path, pointAt } from "./app/villeray/bustle/path.ts";
import { streets } from "./app/villeray/bustle/streets.ts";

test("everyone who crosses at a light sees a walking signal on the other side that tells of their own crossing", () => {
  const ways = crossingsAtLights(feet, life.axes).filter(({ from, to }) => ours(from, to));
  // Of a crossroads at the end of the area it may have one street, and the neighbour the others. So the streets at lights count.
  const arms = [...town.turns.keys()].filter((n) => ours(town.nodes[n])).reduce((sum, n) => sum + town.arms[n].length, 0);
  assert.ok(ways.length > 0.95 * arms, `${ways.length} beside ${arms} streets at lights`);
  const blind = [],
    wrong = [];
  for (const { from, to, shore, legs } of ways) {
    const { turn, group } = legs.findLast(({ way }) => way.across?.turn).way.across;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]),
      heading = Math.atan2(from[1] - to[1], to[0] - from[0]);
    const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    let clock = 0;
    while (figureOf(turn, 1 - group, clock) !== "walk" || figureOf(turn, 1 - group, clock + 3) !== "walk") clock += 1;
    const seen = (at) =>
      drawnFigures(...to, at)
        .map((f) => ({ ...f, ahead: (f.x - from[0]) * ux + (f.z - from[1]) * uz - long, aside: Math.abs((f.z - from[1]) * ux - (f.x - from[0]) * uz), square: -Math.cos(f.facing - heading) }))
        .filter((f) => f.ahead > -shore - 3 && f.ahead < 9.5 && f.aside < 5.5 && f.square > 0.7)
        .sort((a, b) => b.square - a.square);
    const go = seen(clock + 1),
      stop = seen(clock + 1 + cycle / 2);
    const place = [...from, ...to].map(Math.round).join();
    if (!go.length) blind.push(place);
    else if (!go[0].white || !stop[0].hand) wrong.push(place);
  }
  assert.ok(blind.length <= leftovers.withoutFigure, blind.join("  "));
  assert.deepEqual(wrong, []);
});

/** How much of the room for five people there is behind the kerb where a crossing begins, of nine places. */
const roomAt = ({ path: line, across }) => {
  const [x, z] = pointAt(line, across.kerbs[0]),
    heading = headingAt(line, across.kerbs[0] + 2),
    [c, s] = [Math.cos(heading), -Math.sin(heading)];
  return [0.4, 1, 1.6].flatMap((behind) => [-1.5, 0, 1.5].filter((aside) => paved(x - c * behind - s * aside, z - s * behind + c * aside))).length;
};
/** Five people who come to a crossing one after the other when its figure has just gone out, and its clock. */
function fiveAt(way) {
  const { turn, group } = way.across,
    people = walkers(feet, dice(9));
  let clock = 0;
  while (walkLeft(turn, 1 - group, clock) > 0 || walkLeft(turn, 1 - group, clock - 0.2) === 0) clock += 0.1;
  const five = Array.from({ length: 5 }, (_, i) => people.add(i, i, way, -i * 0.8, false));
  const run = (seconds, each = () => {}) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      people.advance(1 / 30, (clock += 1 / 30), [], []);
      each(clock);
    }
  };
  return { five, run };
}

test("nobody who waits at a crossing walks on the spot behind the others, and all look over the street", () => {
  const away = [];
  let waited = 0;
  for (const way of crossings().filter(({ across, path }) => across.turn && path.long < 16 && across.kerbs[0] > 1)) {
    const { five, run } = fiveAt(way);
    run(14);
    for (const w of five) {
      waited++;
      if (!w.stand?.there || Math.cos(w.heading - w.stand.heading) < 0.85) away.push([w.x, w.z].map(Math.round).join());
    }
  }
  assert.ok(waited > 0.4 * town.turns.size, `${waited} wait at ${town.turns.size} lights`);
  assert.deepEqual(away, []);
});

test("nobody who waits at a crossing stands on the road", () => {
  const wet = [];
  for (const way of crossings().filter(({ across, path }) => across.turn && path.long < 16 && across.kerbs[0] > 1)) {
    const { five, run } = fiveAt(way);
    run(18);
    for (const w of five) if (!w.goes && w.stand && roadway(w.x, w.z)) wet.push([w.x, w.z].map(Math.round).join());
  }
  assert.deepEqual(wet, []);
});

test("people wait behind the kerb in a loose group that faces the signal, and set out when the white figure shows", () => {
  // The first with the most room. Not every area has a corner with all of it.
  const way = crossings().filter((way) => way.across.turn && way.path.long < 16 && way.across.kerbs[0] > 1).reduce((a, b) => (roomAt(b) > roomAt(a) ? b : a));
  const { turn, group } = way.across;
  const { five: group5, run } = fiveAt(way);
  run(14);
  const across = headingAt(way.path, way.across.kerbs[0] + 2);
  for (const w of group5) {
    assert.ok(!w.goes && paved(w.x, w.z), "waits on the sidewalk");
    assert.ok(Math.cos(w.heading - across) > 0.85, "faces the other side");
    for (const o of group5) assert.ok(o === w || Math.hypot(o.x - w.x, o.z - w.z) > 0.5, "stands apart");
  }
  assert.ok(new Set(group5.map((w) => w.stand.aside)).size > 2, "side by side");
  const set = new Map();
  run(cycle / 2 + 6, (clock) => {
    for (const w of group5) {
      if (w.goes && !set.has(w)) set.set(w, figureOf(turn, 1 - group, clock));
    }
  });
  assert.deepEqual([...set.values()], Array(5).fill("walk"));
});

test("whoever has to wait for a second light halfway over a street stands on an island or a sidewalk there", () => {
  const bare = new Set();
  let halts = 0;
  life.axes.forEach((_, axis) => {
    for (let k = 0; k < 4; k++)
      for (let on of feet.from(axis * 4 + k))
        for (; on.then; on = on.then) {
          const [one, other] = [on.way.across, on.then.way.across];
          if (!(one?.turn || other?.turn) || (one.turn === other.turn && one.group === other.group)) continue;
          const at = pointAt(on.way.path, on.back ? 0 : on.way.path.long);
          if (!ours(at)) continue;
          halts++;
          if (roadway(...at)) bare.add(at.map(Math.round).join());
        }
  });
  if (process.env.SHOW) console.log(halts, "halts");
  assert.deepEqual([...bare], []);
});

test("two halves of a boulevard whose lights change together are crossed in one go where no island lies between", () => {
  // Two one-way halves, 17 m apart, and a side street that ends at the first. The lights at the second hang along the boulevard alone.
  const axes = [
    [[[0, 200], [0, 0]], 7.5, 7, 1, 190, 1, 1], [[[0, 0], [0, -200]], 7.5, 7, 10, 200, 1, 1],
    [[[17, 8], [17, 200]], 7.5, 7, 1, 192, 1, 1], [[[17, -200], [17, 8]], 7.5, 7, 1, 207, 1, 1],
    [[[-100, 0], [0, 0]], 5, 5, 0, 90, 0, 0],
  ];
  const road = (x, z) => (x > -7 && x < 24) || (x < 0 && Math.abs(z) < 5),
    pavement = (x, z) => !road(x, z) && x > -110 && x < 27;
  const ways = (island) => {
    const on = (x, z) => road(x, z) && !(island && x > 7 && x < 10);
    const plan = { axes, crosswalks: [] },
      laid = streets({ axes, signals: [[-8, -6, 0, 1, 1], [25, 14, -Math.PI / 2, 1, 1]], stops: [] }),
      way = footways(plan, laid, pavement, () => true, undefined, on);
    assert.equal(laid.turns.size, 2);
    const long = [];
    axes.forEach((_, axis) => {
      for (let k = 0; k < 4; k++) for (const first of way.from(axis * 4 + k)) if (first.way.across && first.way.ends.some((e) => e < 0)) long.push(first.way.path.long + first.then.way.path.long);
        else if (first.way.across && first.way.path.long > 28) long.push(-first.way.path.long);
    });
    return long;
  };
  const [bare, raised] = [ways(false), ways(true)];
  assert.ok(bare.length > 0 && bare.every((l) => l < 0), `in one go: ${bare}`);
  assert.ok(raised.length > 0 && raised.every((l) => l > 0), `with a halt: ${raised}`);
});

test("nobody waits on the road, however full the corner is", () => {
  let on = 0,
    stood = 0,
    came = 0;
  for (const way of crossings().filter(({ across, path }) => across.turn && Math.min(...across.kerbs) > 0.8 && path.long > 8).filter((_, i) => i % 5 === 0))
    for (const back of [false, true]) {
      const { turn, group } = way.across;
      const people = walkers(feet, dice(9));
      let clock = 0;
      while (walkLeft(turn, 1 - group, clock) > 0 || walkLeft(turn, 1 - group, clock - 0.2) === 0) clock += 0.1;
      for (let i = 0; i < 9; i++) people.add(i, i, way, 0, back);
      came += 9;
      for (let t = 0; t < 12; t += 1 / 15) people.advance(1 / 15, (clock += 1 / 15), [], []);
      for (const { stand } of people.all) {
        if (!stand) continue;
        stood++;
        if (roadway(stand.x, stand.z)) on++;
      }
    }
  if (process.env.SHOW) console.log({ came, stood, on });
  assert.ok(came > 0 && stood > 0.75 * came, `${stood} of ${came} wait`);
  assert.equal(on, 0, `${on} of ${stood} wait on the road`);
});

test("nobody steps onto the road against the walking signal", () => {
  const tally = atLights().red;
  if (process.env.SHOW) console.log(litPlaces.length, "places", tally);
  assert.ok(tally.starts > 40, `${tally.starts} crossings`);
  // Some cut a corner over the kerb, and at a skew corner it is unclear which street someone crosses.
  assert.ok(tally.late <= 0.09 * tally.starts, `${tally.late} of ${tally.starts} set out late`);
  assert.ok(tally.against < 0.02 * tally.on, `${tally.against} of ${tally.on} s against the signal`);
  assert.ok(tally.facing < 0.03 * tally.on, `${tally.facing} of ${tally.on} s before cars with a green light`);
});

test("hardly anyone on foot is inside a car", () => {
  const tally = atLights().inside;
  if (process.env.SHOW) console.log("inside", tally.inside.toFixed(1), "of", tally.on.toFixed(0), "s", tally.who.size, "people");
  assert.ok(tally.inside < 0.002 * tally.on, `${tally.inside.toFixed(1)} of ${tally.on.toFixed(0)} s`);
});
