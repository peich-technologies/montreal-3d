// What cars, trucks and buses touch on their way through the streets.
import assert from "node:assert/strict";
import test from "node:test";
import { onTheWay } from "./clashes/traffic.mjs";
import { leftovers } from "./leftovers.mjs";

test("cars, trucks and buses find their way free, in the lanes and in the turns", () => {
  const met = onTheWay().map(({ vehicle, on, name, deep }) => `${vehicle} in a ${on}: ${name}, ${deep.toFixed(2)} m`);
  assert.ok(met.length <= leftovers.touched, met.join("\n"));
});
