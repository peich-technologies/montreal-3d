// Holds every two areas that share an edge to one city: nothing in both files, nothing that is the
// neighbour's, streets that go on, one ground. `neighbourhood/seam.py` has the rule.
import assert from "node:assert/strict";
import test from "node:test";
import { away, borders, endsOf, halfWay, loose, middle, net, onStreets, outside, pavedOn, sharedEdge, strayed, stripes, together, within } from "./border.mjs";
import { groupFor, walkingOnly } from "./app/villeray/bustle/lights.ts";
import { footways } from "./app/villeray/bustle/footways.ts";
import { streets } from "./app/villeray/bustle/streets.ts";
import { sidewalkThings, trunks } from "./app/villeray/driving/posts.ts";
import { drivenTown } from "./app/villeray/driving/town.ts";
import { crossingsAtLights, facingThem } from "./walking-signals.mjs";

const found = await borders();
const counts = (lists) => Object.fromEntries(Object.entries(lists).map(([kind, at]) => [kind, at.length]));

test("a place is found in its quarter, and a thing at its middle", () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.ok(within([5, 5], square) && !within([15, 5], square));
  assert.equal(away([5, 13], [[0, 10], [10, 10]]), 3);
  assert.deepEqual(halfWay([[0, 0], [2, 0], [10, 0]]), [5, 0]);
  assert.deepEqual(middle(square), { at: [5, 5], size: 100 });
});

test("a painted crossing that reaches over the edge is one thing, and belongs where its middle is", () => {
  // Stripes from 0 to 12 m along x, with an edge at 9: four of them lie beyond it.
  const lines = Array.from({ length: 13 }, (_, x) => [x, -2, x, 2, 0.4]);
  const rows = stripes([{ lines }], ([x, z]) => [x + 100, z]);
  assert.deepEqual(rows.map(({ at }) => at[0]), lines.map(([x]) => x + 100));
  const beyond = ([x]) => x > 109;
  assert.equal(strayed(rows, beyond).length, 0);
  assert.equal(strayed(rows, ([x]) => x > 103).length, 13);
  assert.equal(strayed([{ at: [111, 0] }], beyond).length, 1);
});

test("a street that goes on in a third area does not end where the edge of two others does", () => {
  const [p, q, r] = [
    [[[0, 0], [50, 0]]],
    [[[50, 0], [90, 0]], [[50, 0.01], [50, 60]]],
    [[[90, 0], [200, 0]]],
  ].map((lines) => ({ lists: { axes: lines.map((line) => ({ line })) } }));
  const all = [p, q].flatMap(endsOf);
  assert.deepEqual(loose(all, [p, q]).map(({ at }) => at), [[0, 0], [90, 0], [50, 60]]);
  assert.deepEqual(loose(all, [p, q, r]).map(({ at }) => at), [[0, 0], [50, 60]]);
});

test("a street that ends where its pavement does ends in truth, and one on pavement lacks its other part", () => {
  const road = (x) => x > -50 && x < 62;
  assert.ok(!pavedOn([[0, 0], [60, 0]], false, road), "a dead end before the tracks");
  assert.ok(pavedOn([[0, 0], [40, 0]], false, road), "a missing link in a crossroads");
  assert.ok(pavedOn([[0, 0], [60, 0]], true, road));
});

for (const { between, twice, astray, ends, traffic, heights, pictures } of found) {
  const where = between.join(" and ");
  test(`nothing is in the files of both ${where}`, () => assert.deepEqual(counts(twice), {}));
  test(`${where} hold nothing of each other's`, () => assert.deepEqual(counts(astray), {}));
  test(`streets go on from ${where}`, () => {
    assert.deepEqual(ends.beside, []);
    assert.deepEqual(ends.alone, [], "ends that stand alone");
    // Along a park or the bank no street may meet the edge at all.
    assert.ok(!ends.all || ends.joined + ends.facing > ends.all / 2, `${ends.joined} joined and ${ends.facing} across a median, of ${ends.all}`);
    assert.ok(!traffic.twice || traffic.twice < 0.05 * (traffic.metres[0] + traffic.metres[1]), `${traffic.twice} m of traffic twice`);
  });
  test(`${where} stand on the same ground`, () => {
    assert.equal(heights.worst, 0);
    assert.ok(pictures.ground.mean < 5, `ground ${pictures.ground.mean}`);
    assert.ok(pictures.cover.mean < 5, `cover ${pictures.cover.mean}`);
  });
}

test("an edge is found along every part of a quarter that lies in several", () => {
  const box = (x, z) => [[x, z], [x + 10, z], [x + 10, z + 10], [x, z + 10]];
  const edge = sharedEdge({ quarter: [box(0, 0)] }, { quarter: [box(50, 0), box(10, 0)] });
  assert.ok(edge.length >= 5 && edge.every(([x]) => Math.abs(x - 10) <= 1));
});

test("what two quarters do not share begins where their edge ends", () => {
  const box = (x) => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];
  const [p, q] = [{ quarter: [box(0)] }, { quarter: [box(10)] }];
  const rest = outside(sharedEdge(p, q), p, q);
  assert.ok(rest.length > 20 && rest.every(([x]) => Math.abs(x - 10) > 2));
  assert.ok(rest.some(([x]) => x === 0) && rest.some(([x]) => x === 20));
});

const joined = found.length ? together() : undefined;
const town = joined && streets(joined.life);
// Whoever crosses at lights sees a walking signal that tells of their own crossing.
const crossings = joined && (() => {
  const { life, plan } = joined;
  const { paved, under } = drivenTown({ ...plan, unwalked: life.unwalked }, () => [], [...trunks(plan.trees), ...sidewalkThings(life).posts]);
  return crossingsAtLights(footways(life, town, paved, paved, undefined, (x, z) => under(x, z) === "road"), life.axes);
})();

for (const { between } of found)
  test(`on the joined map the streets between ${between.join(" and ")} work as one`, () => {
    const { life, plan } = joined;
    const [p, q] = between.map((slug) => ({ quarter: plan.boundary[plan.slugs.indexOf(slug)] }));
    const edge = sharedEdge(p, q),
      along = net(edge.map((at) => ({ at }))),
      near = ([x, z], reach) => along([x, z], reach).some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < reach);
    const ways = crossings.filter(({ from, to }) => near(from, 20) || near(to, 20));
    const poles = [...town.turns.values()].flatMap((turn) => turn.signals.map((row) => ({ row, turn })));
    const lost = ways.filter((way) => !facingThem(way, poles).includes(true));
    // A way over Jean-Talon beside Saint-Denis, 35 m from its lights, has no place for a post.
    assert.ok(lost.length <= 2, lost.map(({ from, to }) => [...from, ...to].map(Math.round).join()).join("  "));
    // A post with nothing but a walking signal has lights to go with, and streets that cross take turns.
    const own = life.signals.filter((s) => walkingOnly(s) && near(s, 40));
    assert.deepEqual(own.filter((s) => ![...town.turns.values()].some(({ signals }) => signals.includes(s))), []);
    const together = [...town.turns].filter(([n, turn]) => near(town.nodes[n], 40) && town.arms[n].some((a) => town.arms[n].some((b) => Math.abs(Math.cos(a.heading - b.heading)) < 0.3 && groupFor(turn, a.heading) === groupFor(turn, b.heading))));
    assert.deepEqual(together.map(([n]) => town.nodes[n]), [], "streets that cross go together");
    // No car stands in another one, or at a lamp, a signal or a hydrant.
    const cars = life.cars.filter((c) => near(c, 24));
    const touching = cars.flatMap((c, i) => [
      ...cars.slice(i + 1).filter((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) < 2),
      ...["lamps", "signals", "hydrants", "stops"].flatMap((kind) => life[kind].filter((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) < 0.9)),
    ]);
    assert.deepEqual(touching, []);
    // Drivers find a way on from every lane, but where the street leaves both areas.
    const dead = town.lanes.filter((l) => !l.turns.length && near(l.drive.points?.at(-1) ?? [1e9, 0], 12));
    assert.ok(dead.length <= 4, `${dead.length} lanes end`);
  });

test("no fence, weeds or things of a back lane stand on a roadway or a sidewalk of any area", { skip: found.length === 0 }, () => {
  const standing = onStreets(together().plan);
  const where = Object.entries(standing).map(([kind, at]) => `${at.length} ${kind} (${at.slice(0, 40).map((p) => p.map(Math.round).join()).join(" ")})`);
  assert.deepEqual(counts(standing), { fences: 0, edges: 0, things: 0 }, where.join("; "));
});
