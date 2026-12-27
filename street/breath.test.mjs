import assert from "node:assert/strict";
import test from "node:test";
import { breath, inTurns, spare } from "./app/villeray/breath.ts";

const spin = (ms) => {
  const until = performance.now() + ms;
  while (performance.now() < until);
};
/** Runs three jobs at once beside frames of 40 ms, and tells how long they held the page after each frame. */
async function beside(jobs, steps) {
  const held = [0];
  let drawn = 0;
  globalThis.requestAnimationFrame = (then) => {
    const at = 40 * (Math.floor(performance.now() / 40) + 1);
    return setTimeout(() => {
      if (at > drawn) {
        drawn = at;
        held.push(0);
      }
      then(at);
    }, at - performance.now());
  };
  function* work() {
    for (let k = 0; k < steps; k++) {
      const from = performance.now();
      spin(2);
      held[held.length - 1] += performance.now() - from;
      yield;
    }
  }
  await Promise.all(Array.from({ length: jobs }, () => inTurns(work(), new AbortController().signal)));
  delete globalThis.requestAnimationFrame;
  return held.slice(1);
}

test("all the work beside the frames shares one part of each, however many jobs there are", async () => {
  spare.share = 0.3;
  const held = await beside(3, 20);
  spare.share = 1;
  const whole = held.slice(1, -1);
  assert.ok(whole.length > 4, `done after ${whole.length} frames`);
  // A share of 12 ms, and the step that was under way when it ended.
  assert.ok(whole.every((ms) => ms < 17), whole.map((ms) => ms.toFixed(1)).join());
  assert.ok(whole.reduce((a, b) => a + b) / whole.length > 7);
});
test("under the cover of the opening nothing waits for a frame", async () => {
  const from = performance.now(),
    turn = breath(1);
  for (let k = 0; k < 20; k++) await turn.take();
  assert.ok(performance.now() - from < 200);
});
