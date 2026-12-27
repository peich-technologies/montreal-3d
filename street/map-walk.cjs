const { open } = require("./browser.cjs");
const assert = require("node:assert/strict");
const base = process.argv[2];
async function run() {
  const browser = await open();
  try {
    const page = await browser.newPage({
      viewport: { width: 1024, height: 800 },
      hasTouch: true,
    });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => r.status() >= 400 && errors.push(r.status() + " " + r.url()));
    await page.goto(base + "/villeray.html#overview");
    const canvas = page.locator('canvas[aria-label="Villeray 3D map"]');
    await page.locator('figure').waitFor({ state: "hidden" });
    assert.equal(await page.title(), "Montréal 3D · Villeray");
    assert.equal(
      await page.getByRole("heading", { level: 1 }).textContent(),
      "Montréal 3D",
    );
    await page.getByText(/^Villeray/).first().waitFor();
    const position = async () =>
      (await canvas.getAttribute("data-center")).split(",").map(Number);
    const pause = () => page.waitForTimeout(480);
    const names = async () =>
      (await page.locator("canvas[data-names]").getAttribute("data-names"))
        .split("|")
        .filter(Boolean);
    assert.deepEqual(await names(), [], "no names from far away");
    const from = await position();
    await page.mouse.move(510, 400);
    await page.mouse.down();
    await page.mouse.move(460, 410, { steps: 5 });
    await page.mouse.up();
    await pause();
    const to = await position();
    assert.ok(to[0] > from[0]);
    assert.equal(to[2], from[2]);
    const range = () => canvas.evaluate((el) => Number(el.dataset.range));
    const wide = await range();
    await page.mouse.move(605, 460);
    await page.mouse.wheel(0, -120);
    await pause();
    assert.ok((await range()) < wide * 0.8);
    const d = await range();
    await page.mouse.dblclick(460, 395);
    await pause();
    assert.ok((await range()) < d * 0.7);
    await page.mouse.move(500, 460);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(570, 380, { steps: 4 });
    await page.mouse.up({ button: "right" });
    await pause();
    assert.notEqual((await position())[2], to[2]);
    await page.getByRole("button", { name: "Reset north" }).click();
    await pause();
    assert.equal((await position())[2], from[2]);
    for (const [key, axis, sign] of [
      ["w", 1, -1],
      ["s", 1, 1],
      ["a", 0, -1],
      ["d", 0, 1],
    ]) {
      const before = await position();
      await page.keyboard.down(key);
      await page.waitForTimeout(400);
      await page.keyboard.up(key);
      await pause();
      const after = await position();
      const moved = after[axis] - before[axis];
      assert.ok(
        Math.sign(moved) === sign && Math.abs(moved) > 1,
        `${key} moved ${moved}`,
      );
      assert.equal(after[2], before[2]);
    }
    const session = await page.context().newCDPSession(page);
    const send = (type, xy) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: xy.map(([x, y], id) => ({ x, y, id })),
      });
    const start = await position();
    await send("touchStart", [[520, 405]]);
    await send("touchMove", [[460, 405]]);
    await send("touchEnd", []);
    await pause();
    assert.ok((await position())[0] > start[0]);
    const before = await range();
    await send("touchStart", [
      [420, 400],
      [580, 400],
    ]);
    await send("touchMove", [
      [360, 400],
      [640, 400],
    ]);
    await send("touchEnd", []);
    await pause();
    assert.ok((await range()) < before * 0.7);
    await page.getByRole("button", { name: "Search addresses" }).click();
    await page.getByRole("textbox").fill("7413 rue Drolet");
    await page.keyboard.press("Enter");
    await pause();
    for (const name of ["Zoom in", "Zoom out", "Whole neighbourhood"])
      assert.equal(await page.getByRole("button", { name }).count(), 0, name);
    await page.mouse.move(500, 460);
    for (let i = 0; i < 40 && (await range()) < 4000; i++) {
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(60);
    }
    assert.ok((await range()) >= 4000, "the wheel should reach the overview");
    await pause();
    await page.setViewportSize({ width: 390, height: 844 });
    await pause();
    const overhead = page.getByRole("button", { name: "Tilt to 3D" });
    const oblique = page.getByRole("button", { name: "View from above" });
    if (await oblique.isVisible()) await oblique.click();
    await overhead.waitFor();
    const focus = await position(),
      distance = await range();
    const swipe = async (start, dy) => {
      await send("touchStart", [
        [107, start],
        [257, start + 16],
      ]);
      // One finger may cross the movement threshold before the other.
      await send("touchMove", [
        [107, start + 9 * Math.sign(dy)],
        [257, start + 16],
      ]);
      await page.waitForTimeout(80);
      for (let i = 1; i <= 6; i++) {
        const y = start + (i * dy) / 6;
        await send("touchMove", [
          [107 + i, y],
          [257 - i, y + 16 + i],
        ]);
      }
      await send("touchEnd", []);
      await pause();
    };
    await swipe(480, -120);
    assert.ok(await oblique.isVisible(), "two fingers up should tilt the map");
    assert.deepEqual(
      await position(),
      focus,
      "tilt should preserve the center and compass",
    );
    assert.equal(await range(), distance);
    await swipe(350, 170);
    assert.ok(
      await overhead.isVisible(),
      "two fingers down should return to overhead",
    );
    assert.deepEqual(await position(), focus);
    assert.equal(await range(), distance);
    await send("touchStart", [
      [110, 400],
      [270, 400],
    ]);
    await send("touchMove", [
      [110, 353],
      [270, 447],
    ]);
    await send("touchEnd", []);
    await pause();
    assert.notEqual(
      (await position())[2],
      focus[2],
      "twist still rotates after tilting",
    );
    assert.ok(await overhead.isVisible());
    const forward = page.getByRole("button", { name: "Forward" });
    const street = async () => {
      await page.goto(base + "/villeray.html?q=7413+drolet&view=street");
      await page.locator('figure').waitFor({ state: "hidden" });
      await forward.waitFor();
      await page.waitForTimeout(500);
    };
    await street();
    // A search also finds what lies in the next area, up or not.
    await page.getByRole("button", { name: "Search addresses" }).click();
    await page.getByRole("textbox").fill("rue beaubien");
    await page.getByRole("button", { name: /Beaubien Est La Petite-Patrie|rue Beaubien E/ }).first().waitFor();
    await street();
    await page.mouse.move(195, 420);
    await page.mouse.wheel(0, -300);
    await pause();
    assert.ok(await forward.isVisible(), "zooming in stays in the street");
    assert.deepEqual(await names(), []);
    await page.mouse.wheel(0, 200);
    await forward.waitFor({ state: "hidden" });
    assert.ok((await range()) > 20, "the wheel should leave the street");
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 100);
      await pause();
    }
    assert.ok((await names()).includes("Av. Henri-Julien"));
    await street();
    await send("touchStart", [[195, 400]]);
    await send("touchMove", [[230, 400]]);
    await send("touchEnd", []);
    await pause();
    assert.ok(await forward.isVisible(), "one finger looks around");
    await send("touchStart", [
      [60, 400],
      [330, 400],
    ]);
    for (const inset of [40, 80])
      await send("touchMove", [
        [60 + inset, 400],
        [330 - inset, 400],
      ]);
    await send("touchEnd", []);
    await forward.waitFor({ state: "hidden" });
    assert.ok((await range()) > 20, "a pinch should leave the street");
    await page.goto(base + "/villeray.html?facades=3");
    await page.getByRole("button", { name: "Next façade" }).waitFor();
    await page.waitForTimeout(500);
    await page.mouse.wheel(0, 200);
    await page
      .getByRole("button", { name: "Next façade" })
      .waitFor({ state: "hidden" });
    assert.equal(new URL(page.url()).searchParams.get("facades"), null);
    assert.deepEqual(errors, []);
    console.log(
      "Mouse and touch pan, two-finger tilt, twist, pinch, wheel, double-click, rotation, north reset and leaving the street passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
