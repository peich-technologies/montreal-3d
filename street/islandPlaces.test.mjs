import assert from "node:assert/strict";
import test from "node:test";
import { namedStreets, signName } from "./app/villeray/island/names.ts";
import { boroughs, gazetteer, houseAt } from "./app/villeray/island/places.ts";

test("a place tells its borough, and water has none", () => {
  const at = boroughs({ names: ["Anjou", "Verdun"], corner: [-128, -64], step: 64, wide: 4, runs: [2, 0, 1, 1, 1, 2, 4, 2] });
  assert.equal(at(-100, -10), undefined);
  assert.equal(at(10, -10), "Anjou");
  assert.equal(at(100, -10), "Verdun");
  assert.equal(at(-100, 10), "Verdun");
  assert.equal(at(-500, 10), undefined);
  assert.equal(at(500, -10), undefined);
  assert.equal(at(0, 5000), undefined);
});

// Two streets of one name in two boroughs, and one that crosses the first.
const rows = [
  ["Rue de l'Église", 1, 0, [[0, 0, 100, 0, 100, 0]], [100, 0, 10, 100, 200, 0]],
  ["Rue de l'Église", 2, 0, [[5000, 0, 100, 0]], [100, 5000, 0, 100, 100, 0]],
  ["100e Avenue", 1, 5, [[50, -100, 0, 200]], [10, 50, -100]],
];
const find = gazetteer(rows, ["Anjou", "Verdun"]);

test("a street is found in every borough that has one, the nearest first", () => {
  assert.deepEqual(find("eglise", [5000, 0]).map(({ where }) => where), ["Verdun", "Anjou"]);
  const [one] = find("rue de l'eglise", [0, 0]);
  assert.deepEqual([one.where, one.x, one.z], ["Anjou", 100, 0]);
});

test("a house number lies between the numbers that are known, on the street itself", () => {
  const [house] = find("150 rue de l'eglise", [0, 0]);
  assert.deepEqual([house.name, house.where, house.x, house.z], ["150 Rue de l'Église", "Anjou", 100, 0]);
  assert.deepEqual(find("9999 rue de l'eglise", [0, 0]), []);
  assert.deepEqual(houseAt([100, 0, 10], 105), [0, 10]);
  assert.equal(houseAt([], 5), undefined);
});

const line = (x) => [[x, 0, 100, 0]];
const named = (...streets) => gazetteer(streets.map(([name, place, x]) => [name, place, 0, line(x), []]), ["Anjou", "Verdun", "Lachine"]);
const say = (found) => found.map(({ name, where }) => `${name}, ${where}`);

test("the street that was named comes before those that only begin like it, and each name once before one again", () => {
  const ask = named(["Rue Notre-Dame-de-Lourdes", 1, 0], ["Rue Notre-Dame Est", 1, 900], ["Rue Notre-Dame Est", 2, 1000], ["Rue Notre-Dame Ouest", 1, 2000], ["Rue Notre-Dame", 3, 9000]);
  assert.deepEqual(say(ask("rue Notre-Dame", [0, 0])), ["Rue Notre-Dame Est, Anjou", "Rue Notre-Dame Ouest, Anjou", "Rue Notre-Dame, Lachine", "Rue Notre-Dame Est, Verdun", "Rue Notre-Dame-de-Lourdes, Anjou"]);
  assert.deepEqual(say(ask("notre dame est", [0, 0])), ["Rue Notre-Dame Est, Anjou", "Rue Notre-Dame Est, Verdun"]);
  assert.deepEqual(say(ask("notre-dame O", [0, 0])), ["Rue Notre-Dame Ouest, Anjou"]);
  assert.deepEqual(say(ask("Notre-Dame Street West", [0, 0])), ["Rue Notre-Dame Ouest, Anjou"]);
});

test("a street is found by the ways people write it", () => {
  const ask = named(["Rue Saint-Denis", 1, 0], ["Rue Sainte-Catherine Ouest", 1, 500], ["1re Avenue", 2, 900], ["2e Avenue", 2, 950], ["Avenue Saint-Germain", 1, 100], ["Rue Main", 3, 5000]);
  for (const words of ["st-denis", "St. Denis", "rue st denis", "saint denis"]) assert.deepEqual(say(ask(words, [0, 0])), ["Rue Saint-Denis, Anjou"], words);
  assert.deepEqual(say(ask("ste-catherine o", [0, 0])), ["Rue Sainte-Catherine Ouest, Anjou"]);
  for (const words of ["1ere avenue", "1ère Avenue", "1re av."]) assert.deepEqual(say(ask(words, [0, 0])), ["1re Avenue, Verdun"], words);
  assert.deepEqual(say(ask("2ieme avenue", [0, 0])), ["2e Avenue, Verdun"]);
  // A word counts from its beginning, and from its middle only where nothing else is found.
  assert.deepEqual(say(ask("main", [0, 0])), ["Rue Main, Lachine"]);
  assert.deepEqual(say(ask("germ", [0, 0])), ["Avenue Saint-Germain, Anjou"]);
  assert.deepEqual(say(ask("enis", [0, 0])), ["Rue Saint-Denis, Anjou"]);
});

test("a street whose name begins with a number is no house", () => {
  assert.deepEqual(find("100e avenue", [0, 0]).map(({ name }) => name), ["100e Avenue"]);
});

test("a corner is found, and what a detailed map knows is left to it", () => {
  const [corner] = find("eglise et 100e avenue", [0, 0]);
  assert.deepEqual([corner.x, corner.z, corner.where], [50, 0, "Anjou"]);
  assert.deepEqual(find("150 rue de l'eglise", [0, 0], (x) => x < 1000).map(({ where }) => where), ["Verdun"]);
});

test("a street is found where the map is detailed too, and tells that it is just what was asked for", () => {
  const all = () => true;
  assert.deepEqual(find("eglise", [0, 0], all).map(({ where, asked }) => [where, asked]), [["Anjou", true], ["Verdun", true]]);
  assert.deepEqual(find("eg", [0, 0], all), []);
  assert.deepEqual(find("egl", [0, 0], all).map(({ asked }) => asked), [false, false]);
  assert.equal(find("150 rue de l'eglise", [0, 0])[0].asked, false);
});

test("the letters on the map name each street once, by the tile that holds its middle", () => {
  const names = ["Avenue du Parc", "Voie Non-nommée", "Boulevard Rosemont", ""];
  const tile = {
    names: new TextEncoder().encode(names.join("\n")),
    axisPoints: Uint16Array.of(2, 2, 2, 2, 2),
    axisX: Int16Array.of(0, 1000, 2000, 1000, 0, 5, 0, 7, 0, 9),
    axisZ: Int16Array.of(0, 0, 0, 0, 5, 5, 6, 6, 7, 7),
    axisClass: Uint8Array.of(6, 0, 0, 128 + 6, 0),
    axisName: Uint16Array.of(0, 0, 1, 2, 3),
  };
  assert.deepEqual(namedStreets(tile, { unit: 0.1 }), [{ name: "Av. du Parc", rank: 2, lines: [[[200, 0], [100, 0], [0, 0]]] }]);
  assert.equal(signName("Boulevard Saint-Laurent"), "Boul. Saint-Laurent");
});
