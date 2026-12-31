import assert from "node:assert/strict";
import test from "node:test";
import { WebGLRenderTarget } from "three";
import { detailAt, frameArea, fullCoverage, pacing, pixelRatio, sharpness } from "./app/villeray/film.ts";

test("a moving frame only clears and resolves its own part of the sheet", () => {
  const sheet = new WebGLRenderTarget(643, 1392, { samples: 4 });
  for (const [w, h] of [[410, 874], [400, 850], [643, 1392]]) {
    frameArea(sheet, w, h);
    assert.deepEqual(sheet.viewport.toArray(), [0, 0, w, h]);
    assert.ok(sheet.scissor.equals(sheet.viewport));
    assert.equal(sheet.scissorTest, w !== 643);
    assert.deepEqual([sheet.width, sheet.height], [643, 1392]);
  }
  sheet.dispose();
});

test("a phone keeps the detail of a small window in either orientation", () => {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    assert.equal(pixelRatio(w, h, 3, true), 1.65);
    assert.equal(pixelRatio(w, h, 1, true), 1);
  }
  assert.equal(pixelRatio(1920, 1080, 1, false), 1);
  assert.equal(pixelRatio(800, 600, 3, false), 2);
});

test("large windows keep the buffers within the pixel budget even at full sharpness", () => {
  for (const [w, h, phone, budget] of [
    [430, 932, true, 900000],
    [1512, 982, false, 2400000],
    [3840, 2160, false, 2400000],
  ]) {
    const ratio = pixelRatio(w, h, 3, phone);
    const pixels = Math.floor(w * ratio) * Math.floor(h * ratio);
    assert.ok(pixels <= budget && pixels > budget * 0.995, String(pixels));
  }
});

const run = (pace, frames, each, from) => {
  let step;
  for (let i = 0; i < frames; i++) step = pace((from.now += each), true);
  return step;
};

test("a phone that can hold thirty frames keeps a sample for each screen point", () => {
  for (const density of [1, 1.2, 1.5, 1.65]) {
    const choose = pacing(sharpness.length),
      pace = (now) => choose(now, true, 0, 1000 / 60, fullCoverage(density)),
      clock = { now: 1000 };
    const step = run(pace, 120, 33.34, clock);
    assert.ok(sharpness[step] * density >= 1, String(density));
    assert.ok(sharpness[step + 1] * density < 1, String(density));
    assert.equal(run(pace, 120, 50, clock), sharpness.length - 1);
    assert.equal(run(pace, 600, 33.34, clock), step);
    assert.equal(run(pace, 600, 16.7, clock), 0);
  }
});

test("a picture that lags gives up sharpness, and gets it back on a 60 Hz phone", () => {
  const pace = pacing(3),
    clock = { now: 1000 };
  assert.equal(run(pace, 30, 16.7, clock), 0);
  assert.equal(run(pace, 5, 34, clock), 1);
  assert.equal(run(pace, 70, 16.7, clock), 0);
});

test("a sharpness that proved too much is tried less and less often", () => {
  const pace = pacing(2),
    clock = { now: 1000 };
  let sharp = 0;
  for (let i = 0; i < 3000; i++) {
    const step = pace(clock.now, true);
    clock.now += step ? 16.7 : 34;
    if (!step) sharp++;
  }
  assert.ok(sharp > 5 && sharp < 45, String(sharp));
});

test("lone hitches cost no sharpness", () => {
  const pace = pacing(3),
    clock = { now: 1000 };
  for (let i = 0; i < 20; i++) {
    run(pace, 1, 60, clock);
    assert.equal(run(pace, 20, 16.7, clock), 0);
  }
});

test("a page too busy to draw in time keeps its sharpness, for fewer pixels would not help", () => {
  const pace = pacing(3),
    clock = { now: 1000 };
  let step;
  for (let i = 0; i < 200; i++) step = pace((clock.now += 34), true, 27);
  assert.equal(step, 0);
  for (let i = 0; i < 6; i++) step = pace((clock.now += 34), true, 6);
  assert.equal(step, 1);
});

test("late frames here and there cost no sharpness for long, a chip that is always late does", () => {
  const drive = (late, seed) => {
    const pace = pacing(4),
      clock = { now: 1000 },
      dice = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(seed);
    let sharp = 0;
    for (let i = 0; i < 3000; i++) sharp += Number(pace((clock.now += dice() < late ? 34 : 14), true, 9) === 0);
    return sharp / 3000;
  };
  const drives = (late) => Array.from({ length: 20 }, (_, i) => drive(late, 977 * (i + 1))).reduce((a, b) => a + b) / 20;
  assert.ok(drives(0.08) > 0.9, String(drives(0.08)));
  assert.ok(drives(0.9) < 0.05, String(drives(0.9)));
});

test("a picture that stumbles at every third frame gives up sharpness, one at every tenth does not", () => {
  const drive = (every) => {
    const pace = pacing(9),
      clock = { now: 1000 };
    let step;
    for (let i = 0; i < 400; i++) step = pace((clock.now += i % every ? 16.7 : 25), true, 6);
    return step;
  };
  assert.ok(drive(3) >= 4, String(drive(3)));
  assert.equal(drive(10), 0);
});

test("street detail follows the moving frame's pixels while still views retain fine lines", () => {
  for (const [step, scale] of sharpness.entries()) {
    assert.equal(detailAt(step, false, true), 0.2);
    assert.equal(detailAt(step, true, false), 0.5);
    const visible = detailAt(step, true, true) * scale;
    assert.ok(visible >= 0.5 && visible <= 0.9);
  }
  assert.equal(detailAt(0, true, true), 0.5);
  assert.ok(detailAt(8, true, true) > 1);
});
