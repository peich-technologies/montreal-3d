import assert from "node:assert/strict";
import { test } from "node:test";
import { chores } from "./app/villeray/chores.ts";

function* job(log, name, steps, wait = 0) {
  for (let i = 0; i < steps; i++) {
    const end = performance.now() + wait;
    while (performance.now() < end);
    log.push(name + i);
    yield;
  }
  log.push(name + " done");
}

test("long work stops when its time is over and goes on in the next turn", () => {
  const log = [],
    work = chores();
  work.give("a", job(log, "a", 4, 3));
  assert.equal(work.advance(4), false);
  assert.ok(log.length < 4);
  assert.ok(work.waiting());
  let turns = 0;
  while (!work.advance(4)) turns++;
  assert.ok(turns < 4);
  assert.equal(log.at(-1), "a done");
  assert.equal(work.waiting(), false);
});

test("what runs is finished, then only the latest of what was asked meanwhile", () => {
  const log = [],
    work = chores();
  work.give("a", job(log, "a", 2));
  work.advance(0);
  work.give("a", job(log, "b", 2));
  work.give("a", job(log, "c", 1));
  for (let i = 0; work.waiting() && i < 20; i++) work.advance(1);
  assert.deepEqual(log, ["a0", "a1", "a done", "c0", "c done"]);
});

test("work of different names is all done", () => {
  const log = [],
    work = chores();
  work.give("a", job(log, "a", 1));
  work.give("b", job(log, "b", 1));
  assert.equal(work.advance(1000), true);
  assert.deepEqual(log, ["a0", "a done", "b0", "b done"]);
});

test("what a part of the city still had to do goes with it, the rest is done", () => {
  const work = chores(),
    did = [];
  const chore = function* (name) {
    yield;
    did.push(name);
  };
  for (const name of ["here snow", "there snow", "there marks", "ground"]) work.give(name, chore(name));
  work.drop("there ");
  while (work.waiting()) work.advance(5);
  assert.deepEqual(did, ["here snow", "ground"]);
});
