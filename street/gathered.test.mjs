import assert from "node:assert/strict";
import test from "node:test";
import { joinPieces, kept, pieceOf } from "./app/villeray/gathered.ts";
import { Kit } from "./app/villeray/kit.ts";

const post = (kit, x) => kit.stand(x, 0, 2).of({ colour: "#445566" }).tube([[0, 0, 0], [0, 2, 0]], 0.1);

test("pieces laid side by side make the same shape as one drawing", () => {
  const whole = post(post(new Kit(), 1), 7).geometry();
  const parts = joinPieces([1, 7].map((x) => post(new Kit(), x).piece()), Kit.kinds);
  for (const name of ["position", "normal", "color", "finish"]) assert.deepEqual([...parts.attributes[name].array], [...whole.attributes[name].array], name);
  assert.deepEqual([...parts.index.array], [...whole.index.array]);
});

test("a piece without triangles by number joins as well", () => {
  const flat = pieceOf({ position: [[0, 0, 0, 1, 0, 0, 0, 0, 1], 3] });
  const all = joinPieces([flat, flat], { position: 3 });
  assert.equal(all.attributes.position.count, 6);
  assert.equal(all.index, null);
  assert.equal(joinPieces([], { position: 3 }).attributes.position.count, 0);
});

test("what is asked for again is kept, and what is not goes", () => {
  const held = kept(),
    [a, b] = [{}, {}];
  held.keep(a, 1, "a");
  held.keep(b, 1, "b");
  held.turn();
  assert.equal(held.find(a, 1), "a");
  assert.equal(held.find(b, 2), undefined);
  held.turn();
  assert.equal(held.find(a, 1), "a");
  assert.equal(held.find(b, 1), undefined);
});
