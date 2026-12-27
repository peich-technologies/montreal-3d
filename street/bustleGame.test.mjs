// The streets around someone who plays: who comes, who is hit, and how it all goes back.
import { litPlaces, bearing, castFrom, corner, dents, far, feet, kennel, life, lively, moves, mown, pileup, ram, ride, shapes, staged, unseen, unzipped, walkers } from "./bustling.mjs";
import test from "node:test";
import { atOnce } from "./app/villeray/chores.ts";
import assert from "node:assert/strict";

test("a car that is badly hit stays where it is with its hazard lights on, and is whole after the game", () => {
  const { all, fleet, target, go, away, rows, before } = ram(3, 17);
  go(3);
  away();
  assert.ok(fleet.marks.harm(target).total > 0.3);
  let blinking = 0;
  go(25, () => (blinking += fleet.row(target)[5] > 64 ? 1 : 0));
  assert.ok(blinking > 1200, String(blinking));
  assert.equal(all.speedOf(target), undefined, "never drives on");
  all.rest();
  fleet.marks.mendAll();
  assert.deepEqual([...fleet.row(target)], [...before.subarray(target * 8, target * 8 + 8)]);
});

test("a parked car that was shoved is put back once nobody sees it", () => {
  const { all, fleet, ground, restless, before } = lively(5);
  fleet.marks = dents(16);
  const far = fleet.nearby(...corner, 400).find((n) => !life.cars[n][5] && Math.hypot(fleet.row(n)[0] - corner[0], fleet.row(n)[2] - corner[1]) > 200);
  const pile = pileup(fleet, ground, () => 1, all.speedOf);
  all.start(...corner);
  const row = fleet.row(far);
  pile.leave(far, { vx: 3, vz: 0, spin: 1 });
  let moved = 0;
  for (let t = 0; t < 8; t += 1 / 60) {
    pile.advance(1 / 60);
    if (pile.awake.size) moved = Math.max(moved, Math.abs(row[0] - before[far * 8]));
    all.advance(1 / 60, ...corner, undefined, unseen, pile);
  }
  assert.ok(moved > 0.3 && !restless.includes(far));
  assert.deepEqual([...row], [...before.subarray(far * 8, far * 8 + 8)]);
});

test("the streets fill up around a driver, and are as before when the game ends", () => {
  const { all, rows, before, fleet } = lively(9);
  all.start(...corner);
  for (let t = 0; t < 20; t += 1 / 30) all.advance(1 / 30, ...corner, undefined, unseen);
  const cars = [...all.moving()];
  assert.ok(cars.length > 38, `${cars.length} cars`);
  const figures = all.figures();
  assert.ok(figures.length > 40, `${figures.length} people`);
  assert.equal(all.bicycles().length, figures.filter((f) => f.move === "ride").length);
  for (const n of cars) {
    const [x, , z] = fleet.row(n);
    assert.ok(Math.hypot(x - corner[0], z - corner[1]) < 320);
  }
  all.rest();
  assert.deepEqual([...rows], [...before]);
});

test("when more of the city comes up, everyone goes on where they are", () => {
  const { all, fleet } = lively(9);
  all.start(...corner);
  for (let t = 0; t < 20; t += 1 / 30) all.advance(1 / 30, ...corner, undefined, unseen);
  const spots = () => ({
    cars: new Map([...all.moving()].map((n) => [n, [fleet.row(n)[0], fleet.row(n)[2], fleet.row(n)[3]]])),
    people: new Map(all.figures().map((f) => [f.slot, [f.x, f.z, f.heading]])),
  });
  // The streets nearby stay, others come and go, and all of them get other numbers.
  const near = life.axes.filter(([points]) => Math.hypot(points[0][0] - corner[0], points[0][1] - corner[1]) < 900).reverse();
  const change = atOnce(all.relay({ ...life, axes: near }, undefined, ...corner));
  const before = spots(),
    clock = all.clock();
  change();
  assert.deepEqual(spots(), before);
  assert.equal(all.clock(), clock);
  let furthest = 0;
  for (let k = 0, last = spots(); k < 300; k++) {
    all.advance(1 / 30, ...corner, undefined, unseen);
    const now = spots();
    if (k === 0) assert.ok(now.cars.size >= before.cars.size - 1 && now.people.size >= before.people.size - 2, `${now.cars.size} of ${before.cars.size}, ${now.people.size} of ${before.people.size}`);
    for (const kind of ["cars", "people"])
      for (const [n, [x, z]] of now[kind]) {
        const was = last[kind].get(n);
        if (was && k < 60) furthest = Math.max(furthest, Math.hypot(x - was[0], z - was[1]));
      }
    last = now;
  }
  assert.ok(furthest < 0.75, `someone jumps ${furthest.toFixed(2)} m`);
});

test("life goes on when only a few streets are left of many", () => {
  const { all } = lively(9);
  all.start(...corner);
  // Corners of the streets around still wait here for their sidewalks to be laid.
  all.advance(1 / 30, ...corner, undefined, unseen);
  const few = [...life.axes].sort(([a], [b]) => Math.hypot(a[0][0] - corner[0], a[0][1] - corner[1]) - Math.hypot(b[0][0] - corner[0], b[0][1] - corner[1])).slice(0, 3);
  atOnce(all.relay({ ...life, axes: few }, undefined, ...corner))();
  for (let k = 0; k < 300; k++) all.advance(1 / 30, ...corner, undefined, unseen);
});

test("cars that go with their part of the city leave, except those on their way", () => {
  const { all, fleet, restless } = lively(9);
  all.start(...corner);
  for (let t = 0; t < 5; t += 1 / 30) all.advance(1 / 30, ...corner, undefined, unseen);
  const moving = new Set(all.moving());
  const busy = all.release(restless);
  assert.deepEqual(new Set(busy), new Set([...moving].filter((n) => restless.includes(n))));
  assert.ok(busy.length > 20 && busy.length < restless.length);
  all.enlist(restless.filter((n) => !moving.has(n)));
  for (let t = 0; t < 5; t += 1 / 30) all.advance(1 / 30, ...corner, undefined, unseen);
  all.rest();
  assert.ok(busy.every((n) => fleet.row(n)[0] > 1e5));
});

test("a child holds the hand of who they walk with, and nobody's feet leave the ground", () => {
  const foot = ["L Foot", "R Foot"].map(moves.bone);
  let led = 0,
    held = 0,
    kinds = new Set();
  const wanted = ["walk", "idle", "talk", "ride"];
  // One visit shows a child or two, and who that is falls out otherwise with every change to the traffic. So four are
  // counted together. At a quiet corner nobody may stop to talk, so the next lights have a look too.
  for (const [visit, place] of [corner, ...litPlaces.slice(0, 7), corner, corner, corner].entries()) {
    if (visit > 3 && led > 100 && wanted.every((move) => kinds.has(move))) break;
    const { all } = lively(21 + (visit > 7 ? visit : 0));
    const moved = bearing(moves, shapes);
    all.start(...place);
    for (let t = 0; t < 40; t += 1 / 30) {
      all.advance(1 / 30, ...place, undefined, unseen);
      const drawn = moved.advance(all.figures(), 1 / 30, { x: place[0], z: place[1] });
      const of = new Map(drawn.map((d) => [d.of.slot, d]));
      for (const { of: p, person } of drawn) {
        kinds.add(p.move);
        const at = person.own.places(person.pose);
        const low = Math.min(...foot.map((k) => at[k * 3 + 1])) * person.tall;
        if (p.move !== "ride" && p.move !== "run") assert.ok(low > 0 && low < 0.2, `${p.move} with a foot at ${low} m`);
        const mate = of.get(p.led);
        if (!mate || p.move !== "walk" || mate.of.move !== "walk") continue;
        led++;
        const a = moved.hand(person, 1),
          b = moved.hand(mate.person, 0);
        if (Math.hypot(...a.map((v, k) => v - b[k])) < 0.12) held++;
      }
    }
  }
  if (process.env.SHOW) console.log(held, "of", led);
  assert.ok(led > 100 && held / led > 0.8, `${held} of ${led}`);
  for (const move of wanted) assert.ok(kinds.has(move), move);
});

test("nobody appears where someone looks", () => {
  const { all, fleet } = lively(13);
  const sees = (x, y, z) => x > corner[0];
  all.start(...corner);
  let last = new Map(),
    popped = 0;
  for (let t = 0; t < 60; t += 1 / 30) {
    all.advance(1 / 30, ...corner, undefined, sees);
    const now = new Map();
    for (const n of all.moving()) {
      const [x, , z] = fleet.row(n);
      now.set(n, [x, z]);
      const p = last.get(n);
      const far = Math.hypot(x - corner[0], z - corner[1]);
      if (t > 1 && x > corner[0] + 7 && far < 225 && (!p || Math.hypot(p[0] - x, p[1] - z) > 2))
        popped++;
    }
    last = now;
  }
  assert.equal(popped, 0);
});

test("a car that the driver hits is pushed, and drives on later", () => {
  const { all, fleet, ground } = lively(3);
  const mine = fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]);
  const at = ride(fleet, mine, ground, () => 1, all.speedOf);
  all.start(at.me.x, at.me.z);
  all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
  const target = [...all.moving()].find((n) => {
    const v = all.speedOf(n);
    return v && Math.hypot(...v) > 3;
  });
  const go = { pedal: 1, wheel: 0, handbrake: false };
  // Set right behind it, at speed.
  const [x, , z, h] = fleet.row(target);
  const c = Math.cos(h),
    s = -Math.sin(h);
  Object.assign(at.me, { x: x - c * 5.2, z: z - s * 5.2, heading: h, vx: c * 16, vz: s * 16 });
  let hard = 0;
  for (let t = 0; t < 0.8; t += 1 / 60) {
    hard = Math.max(hard, at.advance(1 / 60, go).knock);
    all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
  }
  assert.ok(hard > 3 && hard < 16, `hit at ${hard} m/s`);
  assert.ok(at.pushed.has(target));
  assert.equal(all.speedOf(target), undefined, "no longer drives by itself");
  // The driver backs away for good.
  Object.assign(at.me, { x: x - c * 40, z: z - s * 40, vx: 0, vz: 0 });
  let again = false;
  for (let t = 0; t < 40 && !again; t += 1 / 60) {
    at.advance(1 / 60, { ...go, pedal: 0, handbrake: true });
    all.advance(1 / 60, at.me.x, at.me.z, at, unseen);
    again = Boolean(all.speedOf(target));
  }
  assert.ok(again, "drives on");
});

test("a car of the traffic waits for someone at its door, and its driver walks away", () => {
  const { all, fleet } = lively(6);
  all.start(...corner);
  const go = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) all.advance(1 / 60, ...corner, undefined, unseen);
  };
  go(1);
  const near = [...all.movers]
    .filter(({ kind }) => kind === "car")
    .sort((a, b) => Math.hypot(a.x - corner[0], a.z - corner[1]) - Math.hypot(b.x - corner[0], b.z - corner[1]))
    .slice(0, 2)
    .map(({ slot }) => slot);
  const [taken, left] = near;
  near.forEach(all.halt);
  const [x, , z] = fleet.row(taken);
  const before = new Set(all.figures().map((f) => `${f.x},${f.z}`));
  assert.ok(all.oust(taken, [x + 1.4, z]));
  const out = all.figures().find((f) => Math.hypot(f.x - x - 1.4, f.z - z) < 0.01);
  assert.ok(out && !before.has(`${out.x},${out.z}`), "the driver stands beside the car");
  go(20);
  assert.ok(Math.hypot(fleet.row(taken)[0] - x, fleet.row(taken)[2] - z) < 0.01, "it waits");
  assert.ok(all.speedOf(left), "the other one drives on");
  assert.equal(all.oust(fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]), [0, 0]), false, "nobody sits in a parked car");
});

test("dogs walk on the ground beside whoever leads them, without sliding", () => {
  const pack = castFrom(unzipped("dogs.bin"));
  const seen = [];
  // Who takes a dog along is a matter of luck, so where one visit shows fewer than two, more visits follow.
  for (let seed = 6; seed < 12 && new Set(seen.map(({ from }) => from)).size < 2; seed++) {
    const { all } = lively(seed),
      trot = kennel(pack);
    all.start(...corner);
    for (let t = 0; t < 30; t += 1 / 60) {
      all.advance(1 / 60, ...corner, undefined, unseen);
      const walkers = new Map(all.figures().map((f) => [f.slot, f]));
      for (const { from, person } of trot.advance(all.dogs(), 1 / 60)) {
        const at = person.own.places(person.pose),
          owner = walkers.get(from);
        // The ends of the four legs, in the street.
        const c = Math.cos(person.heading),
          s = Math.sin(person.heading);
        const feet = [9, 12, 17, 20].map((k) => {
          const [u, h, v] = [0, 1, 2].map((j) => at[k * 3 + j] * person.tall);
          return [person.x + u * c + v * s, h, person.z + v * c - u * s];
        });
        if (t > 3) assert.ok(Math.hypot(person.x - owner.x, person.z - owner.z) < 2.2, "keeps to its owner");
        seen.push({ from: `${seed} ${from}`, t, feet, x: person.x, z: person.z });
      }
    }
  }
  assert.ok(new Set(seen.map(({ from }) => from)).size > 1);
  let slid = 0,
    went = 0;
  const last = new Map();
  for (const s of seen) {
    const p = last.get(s.from);
    if (p) {
      const step = s.feet.map(([x, , z], k) => Math.hypot(x - p.feet[k][0], z - p.feet[k][2]));
      slid += Math.min(...step);
      went += Math.hypot(s.x - p.x, s.z - p.z);
    }
    last.set(s.from, s);
  }
  assert.ok(went > 20 && slid / went < 0.35, `${slid} of ${went} m`);
});

test("whoever is hit by a car falls, gets up and walks on shaken", staged, () => {
  const { fell, knocks, figures } = mown(3, 6, 16, (f) => f.move === "walk" && f.who.age === "adult" && !f.with && !f.led);
  assert.ok(knocks.some(({ what, speed }) => what === "body" && speed > 2.4 && speed < 8.5), JSON.stringify(knocks.map((k) => k.what)));
  const [slot, shares] = [...fell][0];
  assert.ok(shares[0] === -1 && Math.max(...shares) > 0.9, "falls first, and then gets up");
  const after = figures.find((f) => f.slot === slot);
  assert.ok(after && !after.fall && ["bruised", "idle", "angry", "dust"].includes(after.move), after?.move);
});

test("after a hard hit someone stays on the ground, and others come to help", staged, () => {
  const { fell, knocks, figures } = mown(3, 14, 22, (f, all) =>
    f.move === "walk" && f.who.age === "adult" && !f.with && !f.led &&
    all.filter((g) => g !== f && g.move === "walk" && g.who.age !== "child" && Math.hypot(g.x - f.x, g.z - f.z) < 14).length > 1);
  const hard = knocks.find(({ speed }) => speed > 8.5);
  assert.ok(hard, "hit hard");
  const victim = figures.find((f) => f.slot === hard.slot);
  assert.ok(victim?.fall?.clip && victim.fall.share < 0.4, "sits on the ground");
  assert.ok(fell.get(hard.slot).length > 60);
  const near = figures.filter((f) => f !== victim && Math.hypot(f.x - victim.x, f.z - victim.z) < 4);
  assert.ok(near.some(({ move }) => ["crouch", "call", "film", "idle"].includes(move)), near.map((f) => f.move).join());
});

test("whoever sits in the street is pushed along by the next car, not driven through", staged, () => {
  const { all, me, drive, figures, knocks } = mown(3, 14, 12, (f) => f.move === "walk" && f.who.age === "adult" && !f.with && !f.led);
  const { slot } = knocks[0];
  const victim = () => all.figures().find((f) => f.slot === slot);
  const { x, z, fall } = victim();
  assert.equal(fall?.clip, "rise back");
  Object.assign(me, { x: x - 5, z, heading: 0, vx: 7, vz: 0 });
  let least = 9;
  for (let t = 0; t < 1.6; t += 1 / 60) {
    drive();
    all.advance(1 / 60, me.x, me.z, { me, car: 0, pile: undefined }, unseen);
    const v = victim();
    if (v.fall && !v.fall.clip) least = Math.min(least, v.fall.share);
  }
  assert.equal(least, 0, "falls again");
  assert.ok(figures.length);
});

test("a player on foot is run down by a car that slides, once, and the others look up", staged, () => {
  const { all, fleet, ground } = lively(3);
  fleet.marks = dents(16);
  const pile = pileup(fleet, ground, () => 1, all.speedOf);
  const mine = fleet.nearby(...corner, 60).find((n) => !life.cars[n][5]);
  const [x, , z, h] = fleet.row(mine);
  const at = [x + Math.cos(h) * 6, z - Math.sin(h) * 6];
  all.start(...at);
  all.advance(1 / 60, ...at, undefined, unseen, pile);
  pile.leave(mine, { vx: Math.cos(h) * 9, vz: -Math.sin(h) * 9, spin: 0 });
  const knocks = [];
  for (let t = 0; t < 1.8; t += 1 / 60) {
    pile.advance(1 / 60);
    all.advance(1 / 60, ...at, undefined, unseen, pile);
    knocks.push(...all.knocks().filter(({ what }) => what === "player"));
  }
  assert.equal(knocks.length, 1);
  assert.ok(knocks[0].speed > 4 && Math.hypot(knocks[0].vx, knocks[0].vz) > 4);
});

test("whoever has left a bicycle no longer casts the shadow of one", () => {
  const moved = bearing(moves, shapes);
  const { all } = lively(3);
  all.start(...corner);
  all.advance(1 / 60, ...corner, undefined, unseen);
  const rider = all.figures().find(({ move }) => move === "ride");
  const shown = (p) => moved.advance([p], 1 / 60, { x: p.x, z: p.z })[0].person.riding;
  assert.equal(shown(rider), true);
  assert.equal(shown({ ...rider, move: "idle", balance: undefined }), false);
});

test("a cyclist who is hit falls off, and the bicycle lies in the street", () => {
  const { knocks, all, fell, me } = mown(3, 9, 9, (f) => f.move === "ride");
  const hit = knocks.find(({ what }) => what === "bicycle");
  assert.ok(hit && fell.has(hit.slot));
  const lies = all.bicycles().filter(({ roll }) => Math.abs(roll ?? 0) > 1.2);
  assert.ok(lies.length && Math.hypot(lies[0].x - hit.x, lies[0].z - hit.z) < 14);
  const c = Math.cos(me.heading),
    s = -Math.sin(me.heading),
    [dx, dz] = [lies[0].x - me.x, lies[0].z - me.z];
  assert.ok(Math.abs(dx * c + dz * s) > me.long || Math.abs(dz * c - dx * s) > me.wide, "lies beside the car");
});
