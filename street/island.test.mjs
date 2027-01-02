import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { bodies, decks, ground, kinds, levelAt, plans, shownParts, side } from "./app/villeray/island/shapes.ts";
import { namesOf, ownerOf, tileOf } from "./app/villeray/island/tiles.ts";
import { dressing, standing, stuffs } from "./app/villeray/island/dressing.ts";
import { buildingLook } from "./app/villeray/island/looks.ts";
import { corners, paint } from "./app/villeray/island/cover.ts";

const read = () => {
  const bytes = gunzipSync(readFileSync(new URL("island-example.bin", import.meta.url)));
  return tileOf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};
const tile = read();
const { near } = plans;

/** Every triangle of a shape, in metres, with the direction it says it faces. */
function* triangles({ position, normal, index, scale }) {
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((v) => position[index[t + k] * 4 + v] * scale[v]));
    const u = b.map((v, i) => v - a[i]),
      w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const long = Math.hypot(...n);
    yield { corners: [a, b, c], area: long / 2, faces: n.map((v) => v / long), says: [0, 1, 2].map((v) => normal[index[t] * 4 + v] / 127), first: index[t] };
  }
}

test("a tile gives back what was packed", () => {
  assert.deepEqual([...tile.floor], [10, 12]);
  assert.deepEqual([...tile.x.subarray(0, 4)].sort((a, b) => a - b), [100, 100, 180, 180]);
  assert.deepEqual(namesOf(tile), ["Rue Émile"]);
  assert.equal(tile.heights.length, 67 * 67);
  assert.ok(Math.abs(levelAt(tile, near, 12, 100) - 0.15) < 1e-9);
});

test("another file is refused", () => {
  assert.throws(() => tileOf(new Uint32Array([1, 2, 3]).buffer), /Not a tile/);
});

test("walls and roofs face outwards and close over the house", () => {
  const shape = bodies(tile, near);
  let top = 0;
  for (const { faces, says, area } of triangles(shape)) {
    assert.ok(area > 0);
    assert.ok(faces[0] * says[0] + faces[1] * says[1] + faces[2] * says[2] > 0.97, `${faces} ${says}`);
    top += area * faces[1];
  }
  // Seen from above, the roofs cover both footprints once.
  assert.ok(Math.abs(top - (96 + 120)) < 0.5, String(top));
  assert.equal(shape.high, (12 + 60 + 25) / 10);
  assert.ok([...shape.look].filter((_, i) => i % 4 === 0).some((v) => v >> 4 === side.roof));
});

test("a building over the edge of a square counts where the middle of its surface is", () => {
  const over = { ...tile, x: tile.x.slice(), z: tile.z.slice() },
    many = tile.corners[0];
  // Its first corner lies beyond the tile.
  [[5000, 20600], [5300, 20600], [5300, 20000], [5000, 20000]].forEach(([x, z], k) => ((over.x[k] = x), (over.z[k] = z)));
  assert.equal(many, 4);
  const { parts, position, index, scale } = bodies(over, plans.middle);
  const reaches = parts.find(({ start, count }) => Array.from(index.subarray(start, start + count)).some((v) => position[v * 4 + 2] * scale[2] > 2050));
  assert.equal(reaches.square, 1 + 4 * 3);
});

test("what belongs to a detailed quarter steps aside, and so does what only touches it", () => {
  const shape = bodies(tile, near);
  assert.equal(shape.parts.length, 2);
  const all = shownParts(shape.parts, new Set());
  assert.deepEqual(all, [[0, shape.index.length]]);
  assert.deepEqual(shownParts(shape.parts, new Set([5])), []);
  assert.deepEqual(shownParts(shape.parts, new Set([4])), all);
  assert.equal(ownerOf(3, 5, new Set([5])), 5);
  assert.equal(ownerOf(3, 5, new Set([3, 5])), 3);
  assert.equal(ownerOf(3, 0, new Set([5])), 0);
});

test("the ground covers the square once and lies on its nodes", () => {
  const shape = ground(tile, near);
  let flat = 0;
  for (const { faces, corners: c, area } of triangles(shape)) {
    if (c.every(([x, y, z]) => Math.abs(y - levelAt(tile, near, x, z)) < 0.006)) flat += area * faces[1];
  }
  assert.ok(Math.abs(flat - 512 * 512) < 1);
  const half = shownParts(shape.parts, new Set([5]));
  const left = half.reduce((n, [, count]) => n + count, 0);
  assert.ok(left > shape.index.length * 0.49 && left < shape.index.length * 0.51);
});

test("a deck hangs together, faces up and stands on pillars where it is high", () => {
  const shape = decks(tile, near);
  let top = 0;
  for (const { faces, says, area } of triangles(shape)) {
    assert.ok(faces[0] * says[0] + faces[1] * says[1] + faces[2] * says[2] > 0.6);
    if (faces[1] > 0.5) top += area;
  }
  assert.ok(Math.abs(top - 100 * 12) < 15, String(top));
  assert.ok(shape.low < 1);
});

test("a deck stays where a detailed area stands, which has none of its own", () => {
  const shape = decks({ ...tile, deckHome: tile.deckHome.map(() => 5), deckTouch: tile.deckTouch.map(() => 3) }, near);
  assert.deepEqual(shownParts(shape.parts, new Set([3, 5])), [[0, shape.index.length]]);
});

test("a deck of a coarse tile leaves when the finer tile around its middle stands", () => {
  // 100 m long from the second square of 512 m into the third, most of it in the third.
  const one = { deckPoints: Uint16Array.of(2), deckX: Int16Array.of(10000, 11000), deckZ: Int16Array.of(6000, 6000), deckY: Int16Array.of(80, 80), deckRise: Uint8Array.of(0, 0), deckKind: Uint8Array.of(0), deckWidth: Uint8Array.of(60), deckHome: Uint8Array.of(0), deckTouch: Uint8Array.of(0) };
  const shape = decks({ ...tile, ...one }, plans.middle);
  const none = new Set();
  assert.equal(shownParts(shape.parts, none, new Set([0, 1, 5])).length, 1);
  assert.equal(shownParts(shape.parts, none, new Set([6])).length, 0);
});

test("the ground is painted from the lowest to the uppermost, holes left open", () => {
  const said = [];
  const brush = new Proxy({}, {
    set: (o, k, v) => ((o[k] = v), k === "fillStyle" && said.push(v), true),
    get: (o, k) => o[k] ?? ((...a) => said.push(k + (k === "fill" ? a[0] : ""))),
  });
  paint(brush, tile, near, 512, 512);
  assert.equal(said[0], corners.yard);
  assert.ok(said.indexOf(corners.water) < said.indexOf(corners.road));
  assert.equal(said.filter((s) => s === "fillevenodd").length, 2);
  // The pond and its island are two rings of one picture.
  assert.equal(said.filter((s) => s === "closePath").length, 3);
});

/** The example with a roadway 9 m wide between two sidewalks, a house front with room before it and an arterial street. */
function street(over = {}) {
  const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; // prettier-ignore
  const rings = (...boxes) => ({ many: Uint16Array.from(boxes, () => 4), x: Int16Array.from(boxes.flat().map((p) => p[0])), z: Int16Array.from(boxes.flat().map((p) => p[1])) });
  const road = rings(box(0, 1000, 5120, 1090)),
    walk = rings(box(0, 975, 5120, 1000), box(0, 1090, 5120, 1115));
  // The front of a house of three storeys that looks south at the street, 6 m from the sidewalk.
  return {
    ...tile,
    roadRings: road.many, roadX: road.x, roadZ: road.z, walkRings: walk.many, walkX: walk.x, walkZ: walk.z,
    axisPoints: Uint16Array.of(2), axisX: Int16Array.of(0, 5120), axisZ: Int16Array.of(1045, 1045), axisClass: Uint8Array.of(0), axisWay: Uint8Array.of(1), axisWidth: Uint8Array.of(45),
    floor: Int16Array.of(20), low: Int16Array.of(-8), tall: Uint16Array.of(100), kind: Uint8Array.of(0), storeys: Uint8Array.of(3), flags: Uint8Array.of(2),
    home: Uint8Array.of(5), touch: Uint8Array.of(0), rings: Uint8Array.of(1), corners: Uint16Array.of(4), faces: Uint8Array.of(2, 1, 1, 1),
    x: Int16Array.of(1000, 1080, 1080, 1000), z: Int16Array.of(915, 915, 800, 800),
    ...over,
  }; // prettier-ignore
}
const placesOf = (shape, wanted = () => true) => {
  const out = [];
  for (let k = 0; k < shape.position.length; k += 4)
    if (wanted(shape.look[k + 3])) out.push([0, 1, 2].map((v) => shape.position[k + v] * shape.scale[v]));
  return out;
};

test("cars stand on the roadway beside the kerb, lamps beside it, and the middle stays free", () => {
  const shape = dressing(street(), near);
  const glass = placesOf(shape, (s) => s === stuffs.glass);
  assert.ok(glass.length > 100, String(glass.length));
  for (const [, , z] of glass) assert.ok((z > 100 && z < 102.4) || (z > 106.6 && z < 109), String(z));
  const lit = placesOf(shape, (s) => s === stuffs.lamp);
  assert.ok(lit.length >= 4 * 12);
  for (const [, , z] of lit) assert.ok(z > 100 && z < 109, String(z));
  assert.deepEqual([...dressing(street(), near).position], [...shape.position]);
});

test("a quiet street has no lines, a large one has a yellow one in its middle", () => {
  const isLine = (s) => s === stuffs.line;
  assert.equal(placesOf(dressing(street(), near), isLine).length, 0);
  const lines = placesOf(dressing(street({ axisClass: Uint8Array.of(6 + 128) }), near), isLine);
  assert.ok(lines.length > 100);
  for (const [, , z] of lines) assert.ok(Math.abs(z - 104.5) < 0.2, String(z));
});

test("a front with room before it gets stairs to its second storey, one on the sidewalk none", () => {
  const steps = (over) => {
    const { triangles: found } = { triangles: placesOf(dressing(street({ axisPoints: new Uint16Array(), ...over }), near), (s) => s === stuffs.rail) };
    return found.filter(([, , z]) => z > 91.5 && z < 97.5);
  };
  // Not every front has them, so try some along the street.
  let with_ = 0;
  for (let d = 0; d < 20; d++) with_ += Number(steps({ x: Int16Array.of(1000, 1080, 1080, 1000).map((v) => v + d * 90) }).length > 0);
  assert.ok(with_ > 12, String(with_));
  for (let d = 0; d < 20; d++) assert.equal(steps({ x: Int16Array.of(1000, 1080, 1080, 1000).map((v) => v + d * 90), z: Int16Array.of(974, 974, 860, 860) }).length, 0);
});

test("no balcony hangs over the sidewalk or right beside it", () => {
  // The south walls of six houses of rent, with so many decimetres of ground between them and the sidewalk at z = 975.
  const rails = (room) => {
    let found = 0;
    for (let d = 0; d < 6; d++) {
      const x = [1000, 1200, 1200, 1000].map((v) => v + d * 210);
      const shape = dressing(street({ axisPoints: new Uint16Array(), kind: Uint8Array.of(kinds.indexOf("walkup")), x: Int16Array.from(x), z: Int16Array.of(975 - room, 975 - room, 800, 800) }), near);
      const places = placesOf(shape, (s) => s === stuffs.rail);
      found += places.length;
      for (const [, , z] of places) assert.ok(z <= 97.5, `${z} with ${room} dm`);
    }
    return found;
  };
  assert.ok(rails(30) > 0);
  for (const room of [2, 8, 11, 13, 16, 20]) assert.equal(rails(room), 0, `${room} dm`);
});

test("a wall that looks out over the edge of its tile has no balcony, as the next tile holds the street there", () => {
  // The south walls of houses of rent, one well within the tile and one half a metre from its edge.
  const rails = (z) =>
    [0, 1, 2, 3, 4, 5].reduce((sum, d) => {
      const x = [1000, 1200, 1200, 1000].map((v) => v + d * 210);
      return sum + placesOf(dressing(street({ axisPoints: new Uint16Array(), kind: Uint8Array.of(kinds.indexOf("walkup")), x: Int16Array.from(x), z: Int16Array.of(z, z, z - 150, z - 150) }), near), (s) => s === stuffs.rail).length;
    }, 0);
  assert.ok(rails(3000) > 0);
  assert.equal(rails(5115), 0);
});

test("what stands along the streets steps aside with the quarter it stands in", () => {
  const shape = dressing(street(), near);
  // The example's eastern half is quarter 5.
  assert.deepEqual([...new Set(shape.parts.map((p) => p.home))].sort(), [0, 5]);
  const [[start, count]] = shownParts(shape.parts, new Set([5]));
  for (let k = start; k < start + count; k++) assert.ok(shape.position[shape.index[k] * 4] * shape.scale[0] < 262);
});

test("the page gets the parked cars and the lamps as its own lists, and then draws no cars twice", () => {
  const some = street(),
    { cars, lamps } = standing(some, near);
  assert.ok(cars.length > 20 && lamps.length > 10, `${cars.length} ${lamps.length}`);
  for (const [x, z, heading, model, paint, moving] of cars) {
    assert.ok(x > 0 && x < 512 && ((z > 100 && z < 102.4) || (z > 106.6 && z < 109)), String(z));
    // On a street for both ways each looks along its own side.
    assert.ok(Math.abs(Math.cos(heading) - (z > 104.5 ? 1 : -1)) < 1e-6);
    assert.ok(model >= 0 && model < 8 && paint >= 0 && paint < 11 && moving === 0);
  }
  // Every lamp stands beside the roadway and reaches over it.
  for (const [, z, heading] of lamps) assert.ok(z < 100 ? -Math.sin(heading) > 0.99 : z > 109 && -Math.sin(heading) < -0.99);
  assert.equal(placesOf(dressing(some, near, { cars: false }), (s) => s === stuffs.glass).length, 0);
});

test("nobody parks on a bank beside the street", () => {
  const flat = street(),
    [across] = [Math.round(Math.sqrt(flat.heights.length))];
  // West of the middle the ground falls by a quarter of its length along the street.
  const heights = Int16Array.from(flat.heights, (_, k) => Math.max(0, across / 2 - (k % across)) * 200);
  const spots = standing(street({ heights }), near).cars.map(([x]) => x);
  assert.ok(spots.filter((x) => x > 270).length > 10);
  assert.equal(spots.filter((x) => x < 240).length, 0);
});

test("a wall of any width has bays of some width, as the light of its windows is divided by it", () => {
  const shader = { uniforms: {}, vertexShader: "#include <begin_vertex>", fragmentShader: "" };
  buildingLook({ value: 0 }).onBeforeCompile(shader);
  // The lines that share out a wall read the same in both languages.
  const [from, to] = ["float floors =", "frame = vec4("].map((words) => shader.vertexShader.indexOf(words));
  assert.ok(from > 0 && to > from);
  const lines = shader.vertexShader.slice(from, to).replace(/\bfloat /g, "let ");
  const share = new Function("wide", "tall", "look", "plan", "faces", `const { max, min, floor } = Math, vec4 = (...v) => v; let cut; ${lines} return cut;`);
  // Walls are stored in whole decimetres.
  for (let long = 1; long < 400; long++)
    for (const tall of [0.1, 0.7, 3, 12]) {
      const [bay, storey, bays] = share(long * 0.1, tall, { w: 2 }, { x: 2.9, y: 0, z: 0.5, w: 0.78 }, 1);
      assert.ok(bay > 0.01 && storey > 0.01 && bays >= 1, `${long} dm: ${bay} by ${storey}`);
      if (long > 17) assert.ok(Math.abs(bay * bays - (long * 0.1 - 0.7)) < 1e-9, "the bays fill the wall");
    }
});
