import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { live, openingScript, recall } from "./app/villeray/keepsake.ts";

const shelfOf = (items = {}) => {
  const held = new Map(Object.entries(items));
  return {
    held,
    getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => void held.set(k, v),
    removeItem: (k) => void held.delete(k),
  };
};
const kept = JSON.stringify({ address: "/?season=winter", picture: "data:x" });
/** What the page opens on, run as the browser runs it: on its own. */
function opening(search, type, items) {
  const style = new Map(),
    dataset = {};
  vm.runInNewContext(openingScript, {
    document: { documentElement: { dataset, style: { setProperty: (k, v) => style.set(k, v) } } },
    location: { pathname: "/", search, hash: "" },
    performance: { getEntriesByType: () => [{ type }] },
    sessionStorage: shelfOf(items),
  });
  return [dataset.opening, style.get("--kept")];
}

test("a first visit opens on the front picture, a link on none of its own", () => {
  assert.deepEqual(opening("", "navigate", {}), ["front", undefined]);
  assert.deepEqual(opening("?at=1,2,3", "navigate", {}), ["linked", undefined]);
});

test("a reloaded tab, or one the phone closed, opens on its last view", () => {
  const items = { "villeray-keepsake": kept };
  const back = ["kept", "url(data:x)"];
  assert.deepEqual(opening("?season=winter", "reload", items), back);
  assert.deepEqual(
    opening("?season=winter", "navigate", { ...items, "villeray-alive": "1" }),
    back,
  );
  // Following the same link again starts afresh, and so does another address.
  assert.equal(opening("?season=winter", "navigate", items)[0], "linked");
  assert.equal(opening("", "reload", items)[0], "front");
  assert.equal(opening("", "reload", { "villeray-keepsake": "{" })[0], "front");
});

test("a tab counts as alive until it is left", () => {
  const shelf = shelfOf(),
    window = new EventTarget(),
    stop = new AbortController();
  live(shelf, window, stop.signal);
  assert.equal(shelf.held.get("villeray-alive"), "1");
  window.dispatchEvent(new Event("pagehide"));
  assert.ok(!shelf.held.has("villeray-alive"));
  window.dispatchEvent(new Event("pageshow"));
  assert.ok(shelf.held.has("villeray-alive"));
  stop.abort();
  assert.equal(recall(shelf), undefined);
});

test("flight can resume before the first picture, even when a reload interrupts takeoff", async () => {
  const { remember, forget } = await import("./app/villeray/keepsake.ts");
  const shelf = shelfOf();
  const view = { address: "/", season: "summer", hour: 14, stance: { eye: [120, 240, 310], target: [45, 6, 80] } };
  remember(shelf, view);
  assert.deepEqual(recall(shelf), view);
  assert.deepEqual(opening("", "reload", Object.fromEntries(shelf.held)), ["kept", undefined]);
  assert.equal(opening("?start=other", "reload", Object.fromEntries(shelf.held))[0], "linked");
  forget(shelf);
  assert.equal(recall(shelf), undefined);
});

test("a drive that the phone cut short goes on where it was, once", async () => {
  const { remember, takeSeat } = await import("./app/villeray/keepsake.ts");
  const shelf = shelfOf();
  const view = { address: "/?area=petite-patrie", season: "winter", hour: 21, stance: { eye: [1100, 60, 900], yaw: 1, pitch: 0 }, seat: [1100, 900] };
  remember(shelf, view);
  assert.equal(opening("?area=petite-patrie", "navigate", { ...Object.fromEntries(shelf.held), "villeray-alive": "1" })[0], "kept");
  assert.deepEqual(takeSeat(shelf), [1100, 900]);
  // A place that the page cannot stand up again must not be tried over and over.
  assert.equal(takeSeat(shelf), undefined);
  assert.equal(opening("?area=petite-patrie", "reload", Object.fromEntries(shelf.held))[0], "linked");
});

test("a view of the map holds no seat and stays", async () => {
  const { remember, takeSeat } = await import("./app/villeray/keepsake.ts");
  const shelf = shelfOf();
  remember(shelf, { address: "/", season: "summer", stance: { eye: [1, 2, 3], target: [4, 5, 6] } });
  assert.equal(takeSeat(shelf), undefined);
  assert.ok(recall(shelf));
});
