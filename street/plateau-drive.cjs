// Drive between districts in a running build. Pass the origin of the built game.
const { open } = require("./browser.cjs");
const assert = require("node:assert/strict");
const { zoneOf } = require("./app/villeray/zone.ts");

const patrie = "petite-patrie";
const fontaine = "le-plateau-mont-royal-1";
const mileEnd = "le-plateau-mont-royal-2";

async function cross(browser, from, to, at) {
  const page = await browser.newPage({ viewport: { width: 1140, height: 740 } });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  const outline = (slug) => zoneOf(require("./public/plots/" + slug + "/place/zone.json"));
  const centre = async () => {
    const value = await page.locator("canvas[data-center]").first().getAttribute("data-center");
    return value.split(",").slice(0, 2).map(Number);
  };
  try {
    const url = new URL("/", process.argv[2]);
    url.search = new URLSearchParams({ area: from, at: at + ",32", hour: "14" });
    await page.goto(url.href);
    await page.waitForFunction(
      () => Number(document.querySelector("canvas[data-city][data-waiting=no]")?.dataset.frames) >= 8,
    );
    await page.getByRole("button", { name: "Conduire", exact: true }).click();
    await page.waitForSelector("canvas[data-start]");
    const start = await page.locator("canvas[data-start]").getAttribute("data-start");
    assert.ok(outline(from).contains(...start.split(",").map(Number)), from);
    await page.keyboard.down("w");
    const destination = outline(to);
    const deadline = Date.now() + 18000;
    while (destination.away(...(await centre())) > -5) {
      if (Date.now() > deadline) throw Error("Did not reach " + to + " from " + start);
      await page.waitForTimeout(200);
    }
    await page.keyboard.up("w");
    assert.deepEqual(errors, []);
    console.log(from, "to", to, "from", start);
  } finally {
    await page.close();
  }
}

async function run() {
  const browser = await open();
  try {
    await cross(browser, patrie, fontaine, "1096.78,-157.48");
    await cross(browser, mileEnd, fontaine, "489.65,-905.75");
    await cross(browser, fontaine, patrie, "-1349.21,-179.11");
    await cross(browser, fontaine, mileEnd, "-1041.58,7.38");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
