import assert from "node:assert/strict";
import { bicycle, builds } from "./app/villeray/bicycleShapes.ts";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";

// Node's TypeScript loader needs the extensions omitted by the web bundler.
const root = new URL("./app/villeray/", import.meta.url).href;
const hooks = registerHooks({
  resolve(path, context, next) {
    if (
      context.parentURL?.startsWith(root) &&
      path.startsWith(".") &&
      !/\.\w+$/.test(path)
    )
      return next(path + ".ts", context);
    return next(path, context);
  },
});
const { carModels, isWheel, lateShapes, parts, scale, stride, tones, unit } =
  await import("./app/villeray/carModels.ts");
const { mix, modelOf } = await import("./app/villeray/carMix.ts");
const { axlesOf } = await import("./app/villeray/driving/axles.ts");
const { across, bankDepth, bankEnd } =
  await import("./app/villeray/winterStreets.ts");
const { axisPoint, lanesOf, lengthOf } = await import("./app/villeray/axes.ts");
const { streets } = await import("./app/villeray/bustle/streets.ts");
const { headingAt, nearestOn, path, pointAt } = await import("./app/villeray/bustle/path.ts");
const { carToTake } = await import("./app/villeray/driving/ride.ts");
const { area, files } = await import("./here.mjs");
const { Kit } = await import("./app/villeray/kit.ts");
const { clearing } = await import("./app/villeray/clearing.ts");
const { stutters } = await import("./app/villeray/cityLamps.ts");
const make = await import("./app/villeray/furniture.ts");
hooks.deregister();

const read = (name) =>
  JSON.parse(
    gunzipSync(
      readFileSync(new URL(`district/${name}.bin`, files)),
    ),
  );
const life = read("streetlife");
/** Metres of streets. */
const roads = life.axes.reduce((sum, [points]) => sum + points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), 0);

const packed = (name) => {
  const pack = gunzipSync(
    readFileSync(new URL(`./public/cars/${name}.bin`, import.meta.url)),
  );
  return pack.buffer.slice(pack.byteOffset, pack.byteOffset + pack.byteLength);
};
/** The models of a first file, with the shapes that a second one brings. */
const modelsIn = (first, second) => {
  const late = new Map([...lateShapes(packed(second))].map(({ name, levels }) => [name, levels]));
  return carModels(packed(first)).map((m) => ({ ...m, late: !m.levels, levels: m.levels ?? late.get(m.name) }));
};
const models = modelsIn("models", "more"),
  phoneModels = modelsIn("models-phone", "more-phone");
/** How many whole numbers make a metre of a model. */
const metre = ({ grow = 1 }) => scale / grow;
/** Every corner of the triangles of one level as [x, y, z, part, a, b, u, v]. */
const corners = ({ vertices: v, clear, rest }) => {
  assert.equal(stride, 8);
  const found = [];
  // Written out, since this runs for millions of corners.
  for (const list of [clear, rest])
    for (let k = 0; k < list.length; k++) {
      const i = list[k] * 8;
      found.push([v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], v[i + 5], v[i + 6], v[i + 7]]);
    }
  return found;
};

test("cars stand on the ground and keep their size at every level", () => {
  assert.deepEqual(
    models.slice(0, 8).map((m) => m.name),
    ["hatch", "sedan", "crossover", "suv", "minivan", "pickup", "van", "citycar"],
  );
  for (const model of [...models, ...phoneModels]) {
    const { name, size, levels } = model;
    assert.equal(levels.length, 5);
    let finer = Infinity;
    for (const level of levels) {
      const list = corners(level);
      assert.equal(level.clear.length % 3, 0, name);
      assert.equal(level.rest.length % 3, 0, name);
      assert.ok(list.length < finer, `${name} gets lighter with distance`);
      finer = list.length;
      const ends = [0, 1, 2].map((k) => {
        let low = Infinity,
          high = -Infinity;
        for (const v of list) {
          // Only a taxi wears its lamp.
          if (v[3] === parts.taxi) continue;
          low = Math.min(low, v[k] / metre(model));
          high = Math.max(high, v[k] / metre(model));
        }
        return [low, high];
      });
      assert.ok(
        Math.abs(ends[0][1] - ends[0][0] - size[0]) < size[0] * 0.06,
        `${name} ${ends[0]}`,
      );
      // The rails and ladders on a fire engine go first.
      assert.ok(Math.abs(ends[1][1] - size[2]) < size[2] * (name === "firetruck" ? 0.14 : 0.08), name);
      assert.ok(ends[1][0] > -0.03 && ends[1][0] < 0.2, name);
      assert.ok(ends[2][1] - ends[2][0] < size[1] + 0.05, name);
    }
    assert.ok(finer <= 30 * 3, name);
  }
});

test("a model that comes later fits the room that is kept for it", () => {
  for (const { name, late, rooms, levels } of [...models, ...phoneModels]) {
    assert.deepEqual(
      levels.map(({ vertices, clear, rest }) => [vertices.length / stride, clear.length, rest.length]),
      rooms,
      name,
    );
    if (late) assert.ok(levels.every(({ vertices }) => vertices.length / stride < 65536), name);
  }
});

test("the street begins with the models it knows, and every later one has one of them to stand in", () => {
  for (const list of [models, phoneModels]) {
    assert.ok(list.length <= 32, "the shader counts to 32");
    for (const { late, instead, name } of list)
      if (late) assert.ok(list.some((m) => m.name === instead && !m.late), name);
  }
});

test("common cars are common, rare ones rare, and large ones only drive", () => {
  const has = (name) => models.some((m) => m.name === name);
  const parked = {},
    moving = {};
  const kinds = life.cars.map((c) => models[c[3]].name);
  kinds.forEach((kind, i) => {
    const luck = (i * 0.618034) % 1;
    for (const [tally, moves] of [[parked, false], [moving, true]]) {
      const name = modelOf(kind, moves, luck, has);
      assert.ok(has(name), name);
      tally[name] = (tally[name] ?? 0) + 1;
    }
  });
  const large = ["bus", "schoolbus", "boxtruck", "garbage", "dump", "firetruck", "ambulance", "police"];
  for (const name of large) {
    assert.ok(!parked[name], `${name} stands at a kerb`);
    assert.ok(moving[name] > 0, `no ${name} on its way`);
  }
  const share = (...names) => names.reduce((sum, name) => sum + (parked[name] ?? 0), 0) / kinds.length;
  const special = share("supercar", "fastback", "beetle");
  assert.ok(special > 0.0005 && special < 0.01, `${special} are special`);
  assert.ok(share("supercar") < 0.001);
  assert.ok(Object.keys(parked).length > 18, `${Object.keys(parked)}`);
  for (const [name, count] of Object.entries(parked)) assert.ok(count < kinds.length * 0.2, `${name} ${count}`);
});

test("a kind gives the share of a model that a phone leaves out to the others", () => {
  const has = (name) => phoneModels.some((m) => m.name === name);
  for (const kind in mix)
    for (let luck = 0; luck < 1; luck += 0.001) assert.ok(has(modelOf(kind, luck > 0.5, luck, has)), kind);
});

test("each level keeps to its triangles, on phones to about half", () => {
  const most = (list, level) =>
    Math.max(...list.map(({ levels }) => (levels[level].clear.length + levels[level].rest.length) / 3));
  const limits = [44000, 11500, 3300, 2050, 40];
  limits.forEach((limit, level) => assert.ok(most(models, level) < limit, `${level}: ${most(models, level)}`));
  assert.ok(most(phoneModels, 0) < 22000, `${most(phoneModels, 0)}`);
});

const heavy = ["bus", "schoolbus", "boxtruck", "garbage", "dump", "firetruck", "ambulance"];

test("heavy vehicles stand on twin rear wheels under the back, with their headlights on the front", () => {
  for (const list of [models, phoneModels])
    for (const name of heavy) {
      const model = list.find((m) => m.name === name);
      assert.ok(model, name);
      const [length, , height] = model.size;
      assert.ok(length > 6 && height > 2.7, `${name} ${model.size}`);
      assert.equal(model.cab.entry, name.endsWith("bus") ? "right" : undefined, name);
      assert.ok(model.lamps > 0.6 && model.lamps < 1.2, `${name} ${model.lamps}`);
      const back = corners(model.levels[1]).filter((v) => v[3] === parts.tyre && v[0] < 0);
      const sides = back.map((v) => Math.abs(v[2]) / metre(model));
      // Two tyres beside each other are over twice as wide as the one in front.
      assert.ok(Math.max(...sides) - Math.min(...sides) > 0.38, name);
    }
});

test("every colour that a heavy vehicle wears is on the list, and its choices are within four", () => {
  for (const { name, levels } of [...models, ...phoneModels])
    for (const level of levels)
      for (const v of corners(level)) {
        if (v[3] === parts.plate) continue;
        const extra = v[7],
          tone = extra & 31;
        if (tone < 30) assert.ok(tone <= tones.length, `${name} wears ${tone}`);
        assert.ok(extra >> 5 <= 4, `${name} ${extra >> 5}`);
      }
});

test("every model faces ahead at every level: its red lamps are all behind", () => {
  for (const { name, levels } of [...models, ...phoneModels])
    levels.forEach((level, n) => {
      const red = corners(level).filter((v) => v[3] === parts.red || v[3] === parts.bulb);
      if (n < 3) assert.ok(red.length, `${name} ${n}`);
      assert.ok(red.every((v) => v[0] < 0), `${name} ${n}`);
    });
});

/** The normal of a vertex as the shader unfolds it. */
const facingOf = ([, , , , a, b]) => {
  let [x, z] = [a / unit, b / unit];
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0)
    [x, z] = [(1 - Math.abs(z)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (z < 0 ? -1 : 1)];
  const long = Math.hypot(x, y, z);
  return [x / long, y / long, z / long];
};
test("the painted body is one clean surface at every level, without patches of its inside", () => {
  for (const model of [...models, ...phoneModels]) {
    const { name, levels } = model;
    levels.slice(0, 4).forEach((level, n) => {
      const list = corners(level);
      let all = 0,
        astray = 0,
        dark = 0;
      for (let i = 0; i < list.length; i += 3) {
        const three = list.slice(i, i + 3);
        if (three[0][3] !== parts.paint && three[0][3] !== parts.coat) continue;
        const [p, q, r] = three.map((v) => v.slice(0, 3).map((x) => x / metre(model)));
        const u = q.map((x, k) => x - p[k]),
          w = r.map((x, k) => x - p[k]);
        const way = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const area = Math.hypot(...way);
        if (!area) continue;
        all += area;
        const agree = three.map((v) => facingOf(v).reduce((sum, x, k) => sum + (x * way[k]) / area, 0));
        if (Math.min(...agree) < 0.3) astray += area;
        if (n > 1 && three.reduce((sum, v) => sum + v[6] / unit, 0) / 3 < 0.45) dark += area;
      }
      assert.ok(astray / all < [0.06, 0.12, 0.2, 0.3][n], `${name} ${n}: ${(astray / all).toFixed(2)} faces elsewhere`);
      // The bed of a pickup is a dark hollow.
      assert.ok(dark / all < (name.endsWith("pickup") ? 0.12 : 0.06), `${name} ${n}: ${(dark / all).toFixed(2)} lies in the dark`);
    });
  }
});

test("near cars have glass, lamps, wheels, a plate and an inside", () => {
  for (const { name, levels, size, tint } of [...models, ...phoneModels])
    for (const level of levels.slice(0, 2)) {
      const seen = new Set(corners(level).map((v) => v[3]));
      // Nobody sees what is behind windows that are nearly black from the bonnet on.
      const shut = tint && tint[0] > size[0] / 2 && tint[1] >= 0.9;
      assert.ok(seen.has(parts.paint) || seen.has(parts.coat), `${name} body`);
      for (const part of ["glass", "tyre", "rim", "plate", ...(shut ? [] : ["inside"])])
        assert.ok(seen.has(parts[part]), `${name} ${part}`);
      assert.ok(["red", "bulb"].some((part) => seen.has(parts[part])), `${name} has tail lamps`);
      assert.ok(["lamp", "lens"].some((part) => seen.has(parts[part])), `${name} has head lamps`);
    }
});

test("light passes only through windows and lenses, and only wheels turn", () => {
  for (const model of models) {
    const [front, rear, radius, aside] = axlesOf(model);
    assert.ok(front - rear > 2 && radius > 0.28 && radius < (model.size[0] > 6 ? 0.56 : 0.45) && aside > 0.6, model.name);
    const { vertices, clear } = model.levels[0],
      { tandem = 0 } = model;
    for (let k = 0; k < clear.length; k += 3)
      assert.ok([parts.glass, parts.lens, parts.red].includes(vertices[clear[k] * stride + 3]));
    for (let i = 0; i < vertices.length; i += stride) {
      if (!isWheel(vertices[i + 3])) continue;
      const [x, y] = [vertices[i] / metre(model), vertices[i + 1] / metre(model)];
      const axle = x > 0 ? front : tandem && x < rear - tandem / 2 ? rear - tandem : rear;
      const far = Math.hypot(x - axle, y - radius);
      assert.ok(far < radius * 1.04, `${model.name}: ${far} from the axle`);
    }
  }
});

test("a plate hangs only at the back", () => {
  for (const { name, levels } of models)
    for (const v of corners(levels[0]))
      if (v[3] === parts.plate) assert.ok(v[0] < 0, name);
});

test("a car that stands in for another is as long and as wide, or a little less", () => {
  const parked = new Set(Object.values(mix).flatMap((shares) => Object.keys(shares)));
  for (const { name, instead, size } of models) {
    if (!instead || !parked.has(name)) continue;
    const other = models.find((m) => m.name === instead);
    assert.ok(size[0] < other.size[0] + 0.35 && size[1] < other.size[1] + 0.15, `${name} ${size}, ${other.size}`);
  }
});

test("the cars of a phone weigh about what they did", () => {
  const bytes = (name) => readFileSync(new URL(`./public/cars/${name}.bin`, import.meta.url)).length;
  assert.ok(bytes("models-phone") < 1700e3, `${bytes("models-phone")}`);
  assert.ok(bytes("models") < 2700e3, `${bytes("models")}`);
  assert.ok(bytes("more-phone") < 1700e3, `${bytes("more-phone")}`);
  assert.ok(bytes("more") < 3000e3, `${bytes("more")}`);
});

test("plain faces of a far car look outwards", () => {
  for (const { name, levels, size } of models) {
    const list = corners(levels.at(-1)).map((v) => v.slice(0, 3));
    const middle = [0, (size[2] / 2) * scale, 0];
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = list.slice(i, i + 3);
      const u = b.map((v, k) => v - a[k]),
        v = c.map((w, k) => w - a[k]);
      const n = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      // A side faces away from the middle of the car, a top faces up.
      const out = n[0] * a[0] + n[2] * a[2] + Math.max(0, n[1]) * middle[1];
      assert.ok(out > 0, `${name} ${i / 3}`);
    }
  }
});

test("snowbanks are deep in the middle, thin at the rims and never even", () => {
  const crests = [];
  for (let s = 0; s < 200; s += 0.5) {
    const depths = across.map((v) => bankDepth(s, v, 3, 0));
    assert.ok(depths.every((d) => Number.isFinite(d) && d < 1.6));
    assert.ok(depths[0] < 0.08 && depths.at(-1) < 0.08);
    crests.push(Math.max(...depths));
  }
  const mean = crests.reduce((a, b) => a + b) / crests.length;
  assert.ok(mean > 0.2 && mean < 0.9, `${mean}`);
  assert.ok(Math.max(...crests) - Math.min(...crests) > 0.2);
});

test("a snowbank sinks to nothing where it stops", () => {
  assert.equal(bankEnd(-0.2), 0);
  let before = 0;
  for (let far = 0; far < 3; far += 0.1) {
    const full = bankEnd(far);
    assert.ok(full >= before && full - before < 0.08);
    before = full;
  }
  assert.equal(before, 1);
  for (const v of across) assert.equal(bankDepth(12, v, 3, 1, 0), 0);
});

test("lanes stay on the road and axes are walked at true distance", () => {
  for (const [right, left, main, oneway] of [
    [4.5, 4.5, 0, 0],
    [4, 4, 0, 1],
    [8, 8, 1, 0],
    [6.5, 6.5, 1, 1],
  ])
    for (const lane of lanesOf(right, left, main, oneway))
      assert.ok(lane < right && lane > -left);
  const line = [
    [0, 0],
    [3, 0],
    [3, 4],
  ];
  assert.equal(lengthOf(line), 7);
  assert.deepEqual(axisPoint(line, 5, 0), [3, 2]);
});

/** The traffic lane that runs closest to a place, and how it lies there. Also one that the traffic of the map keeps out of, because something reaches into it: a street for both ways stays one. */
const laneNear = (() => {
  const { lanes } = streets({ axes: life.axes.map((row) => row.slice(0, 9)), signals: life.signals, stops: life.stops });
  const cell = 10,
    grid = new Map();
  for (const { drive } of lanes)
    for (let s = 0; s <= drive.long; s += 1) {
      const [x, z] = pointAt(drive, s);
      const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push([x, z, headingAt(drive, s)]);
    }
  return (x, z) => {
    let best;
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const [u, v, heading] of grid.get(`${Math.floor(x / cell) + i},${Math.floor(z / cell) + j}`) ?? []) {
          const away = Math.hypot(u - x, v - z);
          if (!best || away < best.away) best = { away, heading };
        }
    return best;
  };
})();
test("cars along a street are parked the way the traffic beside them drives", () => {
  let along = 0;
  const against = [];
  for (const [x, z, heading, , , moving] of life.cars) {
    const lane = laneNear(x, z);
    // Farther away than the next lane are the lots and the yards behind the houses.
    if (moving || !lane || lane.away > 5) continue;
    const agree = Math.cos(heading - lane.heading);
    // Cars in bays stand at an angle.
    if (Math.abs(agree) < 0.8) continue;
    along++;
    if (agree < 0) against.push([x, z]);
  }
  assert.ok(along > 0.09 * roads, `${along} cars along ${roads} m of streets`);
  assert.deepEqual(against, []);
});

test("a visit starts in a car on the road that faces along the traffic, with free road ahead", () => {
  const rows = life.cars.filter((c) => !c[5]).map(([x, z, heading, model]) => [x, 0, z, heading, model, 0, 0, 0]);
  const near = (x, z, limit) => rows.flatMap((r, i) => (Math.hypot(r[0] - x, r[2] - z) < limit ? [i] : []));
  const onRoad = (x, z) => (laneNear(x, z)?.away ?? Infinity) < 5;
  const car = carToTake({ nearby: near, row: (i) => rows[i] }, ...area.start, 60, onRoad);
  const [x, , z, heading] = rows[car];
  const lane = laneNear(x, z);
  assert.ok(Math.cos(heading - lane.heading) > 0.9);
  const ahead = near(x, z, 9).filter((i) => {
    const [u, , v] = rows[i];
    const [dx, dz] = [u - x, v - z];
    return (
      dx * Math.cos(heading) - dz * Math.sin(heading) > 2 &&
      Math.abs(dx * Math.sin(heading) + dz * Math.cos(heading)) < 1.6
    );
  });
  assert.deepEqual(ahead, []);
});

test("no two cars overlap", () => {
  const near = new Map();
  for (const [x, z, h] of life.cars) {
    const cell = [Math.floor(x / 6), Math.floor(z / 6)];
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const [u, v] of near.get(`${cell[0] + i},${cell[1] + j}`) ?? [])
          assert.ok(Math.hypot(u - x, v - z) > 1.7, `${x}, ${z}`);
    const key = cell.join();
    near.set(key, [...(near.get(key) ?? []), [x, z, h]]);
  }
});

test("street data points at things that exist", () => {
  assert.ok(life.cars.length > 0.12 * roads, `${life.cars.length} cars, ${roads} m of streets`);
  for (const car of life.cars) assert.ok(models[car[3]]);
  for (const wire of life.wires) {
    assert.ok(life.poles[wire[0]]);
    if (wire.length === 2) assert.ok(life.poles[wire[1]]);
  }
  for (const [, , a, , b] of life.plates)
    assert.ok(life.names[a] && life.names[b]);
});

test("furniture is sound and rises from the ground", () => {
  const steel = { colour: "#888" };
  const things = {
    lamp: (k) => make.lamp(k, true, true, true),
    pole: (k) => make.hydroPole(k, true, 0.4, true),
    signal: (k) => make.signalPole((h) => k.stand(0, 0, 0, h), [0, 0, 0, 1, 1, 1.6, 0], true),
    "walking signal": (k) => make.signalPole((h) => k.stand(0, 0, 0, h), [0, 0, 0, -1, 1], true),
    hydrant: (k) => make.hydrant(k),
    bin: (k) => make.bin(k, 1, 0.3),
    mailbox: (k) => make.mailbox(k),
    shelter: (k) => make.shelter(k),
    ...Object.fromEntries(builds.map((build) => [`${build} bicycle`, (k) => bicycle(k, build, steel)])),
  };
  for (const [name, draw] of Object.entries(things)) {
    const kit = new Kit();
    draw(kit.stand(0, 0, 0));
    const count = kit.positions.length / 3;
    assert.ok(kit.indices.length > 0, name);
    assert.ok(
      kit.indices.every((i) => i < count),
      name,
    );
    assert.ok([...kit.positions, ...kit.normals].every(Number.isFinite), name);
    const low = Math.min(...kit.positions.filter((_, i) => i % 3 === 1));
    assert.ok(low > -0.12 && low < 0.1, `${name} ${low}`);
  }
});

test("a visitor set down before a front sees it past the parked cars", () => {
  const view = clearing(
    [0, 0],
    [
      [-5, -12],
      [5, -12],
    ],
  );
  assert.ok(view.car(0, -6, 0), "between the eye and the front");
  assert.ok(view.car(3, 1, 0), "beside the eye");
  assert.ok(!view.car(12, -6, 0), "farther along the kerb");
  assert.ok(view.thing(1, -3));
  assert.ok(!view.thing(9, -3));
  assert.ok(!view.left(5, 5));
  assert.ok(view.left(12, 12));
});

test("a visitor who walks on from where they were set down never sees the inside of a car", () => {
  const eye = { x: 0, z: 0 };
  const view = clearing([0, 0], undefined, eye);
  assert.ok(!view.car(8, 0, 0), "a car further on stays");
  eye.x = 6.5;
  assert.ok(view.car(8, 0, 0), "until they walk into it");
});

test("islands are outlines with area, and gaps never overlap them", () => {
  // As many as a map of 600 blocks has at the least, and fewer on a smaller one.
  const size = Math.min(1, life.axes.length / 600);
  assert.ok(life.islands.length > 10 * size && life.gaps.length > 50 * size, `${life.islands.length} islands and ${life.gaps.length} gaps on ${life.axes.length} blocks`);
  const area = (ring) =>
    Math.abs(
      ring.reduce((sum, [x, z], i) => {
        const [u, v] = ring[(i + 1) % ring.length];
        return sum + x * v - u * z;
      }, 0) / 2,
    );
  for (const [outer, ...beds] of life.islands) {
    assert.ok(area(outer) > 1);
    assert.ok(beds.reduce((sum, b) => sum + area(b), 0) < area(outer));
  }
});

test("cycle lanes move the traffic lanes, and no car stands in one", () => {
  assert.deepEqual(lanesOf(7, 7, 1, 0, [-2, 1]), [-2, 1]);
  let paths = 0;
  // Cars by squares of eight metres, which is wider than any cycle lane.
  const squares = Map.groupBy(life.cars, ([x, z]) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`);
  const around = (x, z) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => squares.get(`${Math.floor(x / 8) + i},${Math.floor(z / 8) + j}`) ?? []));
  for (const [points, right, left, a, b, , , , bikes] of life.axes) {
    if (!bikes || a === null) continue;
    for (const [side, half, wide] of [
      [1, right, bikes[0]],
      [-1, left, bikes[1]],
    ]) {
      if (!wide) continue;
      assert.ok(wide < 16);
      paths++;
      for (let s = a + 3; s < b - 3; s += 1.5) {
        const [x, z] = axisPoint(points, s, side * (half - wide / 2));
        const near = around(x, z).find(
          ([u, v]) => Math.hypot(u - x, v - z) < wide / 2,
        );
        assert.ok(!near, `a car stands on the path at ${x}, ${z}`);
      }
    }
  }
  // Painted ones run beside the parked cars. Those with posts or a kerb of their own lie at the side of the road, but for the ones through a park.
  const streets = life.axes.map(([points, right, left]) => ({ line: path(points), half: Math.max(right, left) }));
  const guarded = read("streets").routes.filter(({ kind, points }) => {
    const [x, z] = pointAt(path(points), path(points).long / 2);
    return kind === "protected" && streets.some(({ line, half }) => nearestOn(line, x, z).off < half);
  }).length;
  assert.ok(guarded > 0 && paths > 0.8 * guarded, `${paths} at the kerb, ${guarded} protected routes in a roadway`);
});

test("a lamp that was knocked over flickers twice, goes out for good, and its glass is dark", () => {
  let turns = 0;
  for (let t = 0.01; t < 3; t += 0.01) if (stutters(t) !== stutters(t - 0.01)) turns++;
  assert.equal(turns, 4);
  assert.ok(!stutters(0) && !stutters(1));
  const glow = (...more) => {
    const kit = new Kit();
    make.lamp(kit, true, true, true, ...more);
    return Math.max(...kit.finish.filter((_, i) => i % 3 === 2));
  };
  assert.ok(glow() > 0);
  assert.equal(glow(false), 0);
});
