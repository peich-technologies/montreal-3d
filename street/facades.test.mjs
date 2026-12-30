import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  along,
  around,
  shellHoles,
  atStreet,
  height,
  places,
  inside,
} from "./app/villeray/geo.ts";
import {
  bindDrawings,
  frontageFrame,
  countAbove,
  cutsNearby,
  strides,
  wallRing,
} from "./app/villeray/facades.ts";
import {
  forecourtGeometry,
  pavementHeight,
  sidewalkRise,
} from "./app/villeray/slabs.ts";
import { streetEye } from "./app/villeray/observations.ts";
import { covers } from "./app/villeray/driving/town.ts";
import { Matrix4, Mesh, Raycaster, Vector3 } from "three";
import {
  facadeMeshes,
  flatTriangles,
  isShutter,
  yardSpans,
} from "./app/villeray/joinery.ts";
const asset = (name) =>
  JSON.parse(gunzipSync(readFileSync("public/district/" + name + ".bin")));
const district = asset("district");
const drawings = asset("facades");
const map = bindDrawings(district.buildings, drawings);
// Hand-checked fronts with balcony covers, hedges and twin paths.
const fronts = JSON.parse(readFileSync("fixtures/fronts.json"));
const front = (name) => fronts.find((d) => d.name.startsWith(name));
test("each drawing maps once, including paired fragments and shared roofs", () => {
  const bound = bindDrawings(district.buildings, fronts);
  // Each balcony cover joins the two walls beside it.
  assert.equal(bound.size, fronts.length + 2);
  assert.equal(new Set(bound.values()).size, fronts.length);
  assert.equal(new Set(map.values()).size, drawings.length);
  const stops = places(district, map);
  for (const d of drawings) {
    const matches = drawings.filter((other) => other.name === d.name);
    assert.ok(
      stops.some((p) => p.name === d.name && matches.includes(map.get(p.face))),
      d.name,
    );
    if (matches.length > 1) {
      const faces = [...map].filter(([, drawing]) => drawing === d);
      assert.equal(faces.length, 1);
      const [a, b] = d.survey ?? [d.a, d.b];
      for (const [p, q] of [
        [faces[0][0].a, a],
        [faces[0][0].b, b],
      ])
        assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02, d.name);
    }
    const m = frontageFrame(d, 2);
    const mid = atStreet(d.a, d.b, 0.21);
    const p = new Vector3().applyMatrix4(m);
    assert.ok(p.distanceTo(new Vector3(mid[0], 2, mid[1])) < 0.0001);
    const left = new Vector3(-1, 0, 0).applyMatrix4(m);
    assert.ok(
      Math.hypot(left.x - d.b[0], left.z - d.b[1]) <
        Math.hypot(left.x - d.a[0], left.z - d.a[1]),
    );
    assert.ok(m.determinant() > 0);
  }
});
test("a short wall the map left out is drawn beside its home, once", () => {
  const home = { address: "1 rue A", a: [4, 0], b: [0, 0] };
  const roofs = [{ id: 1, faces: [home] }];
  const piece = {
    name: "1 rue A",
    roof: 1,
    a: [5.5, 1],
    b: [4, 1],
    piece: true,
  };
  bindDrawings(roofs, [piece]);
  const bound = bindDrawings(roofs, [piece]);
  assert.equal(roofs[0].faces.length, 2);
  assert.deepEqual(bound.get(roofs[0].faces[1]), piece);
  assert.equal(bound.has(home), false);
});
test("a corner home is still visited from its front door", () => {
  const front = { address: "1 rue A", a: [4, 0], b: [0, 0] };
  const roof = {
    id: 1,
    center: [6, 5],
    addresses: ["1 rue A"],
    faces: [front],
    rings: [],
  };
  const side = {
    name: "1 rue A",
    roof: 1,
    a: [4, 10],
    b: [4, 0],
    piece: true,
    side: true,
  };
  const bound = bindDrawings([roof], [side]);
  assert.equal(places({ parks: [], buildings: [roof] }, bound)[0].face, front);
});
test("only the two covered balcony projections leave the rendered footprint", () => {
  const r = district.buildings.find((b) => b.id === 391);
  const ring = wallRing(r, bindDrawings(district.buildings, fronts));
  assert.equal(r.rings[0].length - ring.length, 4);
  for (const d of fronts.filter((d) => d.projection)) {
    const p = atStreet(d.a, d.b, 1);
    assert.ok(inside(p, r.rings));
    assert.ok(!inside(p, [ring]));
  }
});
test("all stops have a street camera and render finite boxes, rails and curved treads", () => {
  const { poles } = asset("streets");
  const built = covers(district.buildings.map((b) => b.rings));
  for (const [face, d] of map) {
    const f = { ...face, a: d.a, b: d.b };
    for (const aspect of [390 / 844, 1440 / 900]) {
      assert.ok(
        streetEye(
          f,
          d.height,
          aspect,
          district.trees,
          poles,
          (x, z) => !built(x, z),
        ),
        d.name,
      );
    }
  }
  const group = facadeMeshes(
    drawings,
    (x, z) => height(district.heights, x, z),
    undefined,
    district,
  );
  let boxes = 0,
    steps = 0;
  for (const m of group.children.flatMap((g) =>
    g.isMesh ? [g] : g.children,
  )) {
    if (m.isInstancedMesh) {
      boxes += m.count;
      assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    } else {
      if (m.name !== "approaches")
        steps += m.geometry.attributes.position.count;
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    }
  }
  assert.ok(boxes > 20000);
  assert.ok(steps > 10000);
});

// A home with several doors has a path to each; these checks follow the first.
const mainPath = (d) => ({ ...d, paths: undefined });
const onSidewalk = (x, z) =>
  pavementHeight(district.heights, x, z) + sidewalkRise;
const laid = new Map();
/** The main path of a home of the map as it is drawn, made once for the tests that look at it. */
const mainPathOf = (d) => {
  if (!laid.has(d)) laid.set(d, facadeMeshes([mainPath(d)], onSidewalk, undefined, district).getObjectByName("approaches"));
  return laid.get(d);
};
function pathVertices(d, terrain, data) {
  return verticesOf(facadeMeshes([d], terrain, undefined, data).getObjectByName("approaches"));
}
function verticesOf(path) {
  if (!path) return [];
  const positions = path.geometry.getAttribute("position");
  return Array.from({ length: positions.count }, (_, i) =>
    new Vector3().fromBufferAttribute(positions, i),
  );
}

test("approach slabs meet sloped terrain at the sidewalk", () => {
  const terrain = onSidewalk;
  const onWalk = covers(district.walk),
    insideWalk = (p) => onWalk(p.x, p.z);
  let count = 0;
  for (const d of drawings) {
    if (d.path == null) continue;
    count++;
    const frame = frontageFrame(d, terrain(...atStreet(d.a, d.b, 0)));
    const [x, y, z, w, h, depth] = d.boxes[d.path];
    const start = z - depth / 2;
    const vertices = verticesOf(mainPathOf(d));
    const point = (u, v) => new Vector3(u, y + h / 2, v).applyMatrix4(frame);
    if (!vertices.length) {
      // At a corner the sidewalk can already reach one side of the door.
      const sides = [x - w / 2, x, x + w / 2];
      assert.ok(
        sides.some((u) => insideWalk(point(u, start))),
        d.name,
      );
      continue;
    }
    const local = frame.clone().invert();
    for (const u of [x - w / 2, x, x + w / 2]) {
      const foot = point(u, start);
      foot.y = Math.max(foot.y, terrain(foot.x, foot.z) + 0.007);
      assert.ok(
        vertices.some((v) => v.distanceTo(foot) < 0.001),
        d.name,
      );
      const edge = vertices
        .map((v) => v.clone().applyMatrix4(local))
        .filter((v) => Math.abs(v.x - u) < 0.001)
        .sort((a, b) => b.z - a.z || b.y - a.y)[0];
      assert.ok(edge.z > start, d.name);
      const end = edge.clone().applyMatrix4(frame);
      assert.ok(insideWalk(point(u, edge.z + 0.002)), d.name);
      assert.ok(!insideWalk(point(u, edge.z - 0.002)), d.name);
      const rise = end.y - terrain(end.x, end.z);
      assert.ok(
        rise > 0 && rise < 0.05,
        d.name + " has " + rise + " m at the sidewalk",
      );
    }
  }
  assert.ok(count > 200);
});

test("mapped yard surfaces leave the entrance paths visible", () => {
  const terrain = onSidewalk;
  const yards = JSON.parse(
    gunzipSync(readFileSync("public/greenery/yards.bin")),
  );
  for (const d of drawings) {
    if (d.path == null) continue;
    const path = mainPathOf(d);
    if (!path) continue;
    const [mx, mz] = atStreet(d.a, d.b, 0);
    const yard = new Mesh(
      forecourtGeometry(yards, district.heights, mx, mz, 15),
    );
    const frame = frontageFrame(d, terrain(mx, mz));
    const [x, , z, w, , depth] = d.boxes[d.path];
    const inv = frame.clone().invert();
    const positions = path.geometry.getAttribute("position");
    const end = Math.min(
      ...Array.from(
        { length: positions.count },
        (_, i) =>
          new Vector3().fromBufferAttribute(positions, i).applyMatrix4(inv).z,
      ).filter((distance) => distance > z - depth / 2 + 0.001),
    );
    const start = z - depth / 2;
    for (const u of [x - w * 0.4, x, x + w * 0.4]) {
      for (let i = 0; i < 10; i++) {
        const point = new Vector3(
          u,
          15,
          start + ((end - start) * (i + 0.5)) / 10,
        ).applyMatrix4(frame);
        const ray = new Raycaster(point, new Vector3(0, -1, 0));
        const floor = ray.intersectObject(yard)[0];
        if (!floor) continue;
        const surface = ray.intersectObject(path)[0];
        // Two millimetres of lawn over the edge of a slab cannot be seen.
        assert.ok(surface && floor.distance > surface.distance - 0.004, d.name);
      }
    }
  }
});

const entry = {
  flight: [],
  wall: [],
  rods: [],
  a: [4, 0],
  b: [-4, 0],
  boxes: [[0, 0.1, 3, 2, 0.03, 4, "#ccbbaa"]],
  path: 0,
};
const walk = [
  [
    [-3, 3],
    [3, 6],
    [3, 8],
    [-3, 8],
  ],
];
const slope = (x, z) => x * 0.04 + z * 0.02;
test("the outer corners follow an oblique sidewalk while the stair edge stays square", () => {
  const vertices = pathVertices(entry, slope, { walk: [walk], road: [] });
  for (const x of [-1, 0, 1]) {
    const z = 4.5 + x / 2;
    const contact = vertices.find(
      (p) =>
        Math.abs(p.x - x) < 0.001 &&
        Math.abs(p.z - z) < 0.001 &&
        p.y > slope(x, z),
    );
    assert.ok(contact);
    assert.ok(contact.y - slope(x, z) < 0.02);
    assert.ok(
      vertices.some((p) => p.distanceTo(new Vector3(x, 0.115, 1.21)) < 0.001),
    );
  }
});
test("missing near sidewalks cannot send a path into the road or past the opposite curb", () => {
  assert.deepEqual(pathVertices(entry, slope, { walk: [], road: [] }), []);
  const road = [
    [
      [-4, 2],
      [4, 2],
      [4, 3],
      [-4, 3],
    ],
  ];
  assert.deepEqual(
    pathVertices(entry, slope, { walk: [walk], road: [road] }),
    [],
  );
  assert.ok(pathVertices(entry, slope, { walk: [road], road: [] }).length > 0);
});

test("awning boxes retain their angle, centre and length", () => {
  const tilt = -Math.PI / 6;
  const drawing = {
    ...entry,
    path: undefined,
    boxes: [[0, 2, 1, 3, 0.1, 2, "#ccbbaa", tilt]],
  };
  const matrix = new Matrix4();
  facadeMeshes(
    [drawing],
    () => 0,
    undefined,
    district,
  ).children[0].children[0].getMatrixAt(0, matrix);
  const edge = new Vector3(0, 0, 0.5).applyMatrix4(matrix);
  assert.ok(
    edge.distanceTo(new Vector3(0, 1.5, 1.21 + Math.cos(tilt))) < 0.001,
  );
});
test("ramp rails move with their own side of the slab", () => {
  const drawing = {
    ...entry,
    boxes: [[0, 0.3, 3, 2, 0.1, 4, "#ccbbaa"]],
    rods: [[[1, 1.35, 1], [1, 1, 5], 0.04, "#000000"]],
    rampRails: [0, 1],
  };
  const matrix = new Matrix4();
  facadeMeshes([drawing], slope, undefined, {
    walk: [walk],
    road: [],
  }).children[0].children[0].getMatrixAt(0, matrix);
  const start = new Vector3(0, -0.5, 0).applyMatrix4(matrix);
  const end = new Vector3(0, 0.5, 0).applyMatrix4(matrix);
  assert.ok(start.distanceTo(new Vector3(1, 1.35, 1.21)) < 0.001);
  assert.ok(end.distanceTo(new Vector3(1, 1 + slope(1, 5) + 0.007, 5)) < 0.001);
});

test("the posts of a balcony and a stair reach the ground of a sloping street", () => {
  const falling = (x) => -0.1 * x;
  const foot = (lowest) => {
    const matrix = new Matrix4();
    facadeMeshes([{ ...entry, path: undefined, paths: undefined, boxes: [], rods: [[[3, 2.5, 1], [3, lowest, 1], 0.04, "#000000"]] }], falling, undefined, { walk: [walk], road: [] })
      .children[0].children[0].getMatrixAt(0, matrix);
    return [-0.5, 0.5].map((y) => new Vector3(0, y, 0).applyMatrix4(matrix)).sort((p, q) => p.y - q.y)[0];
  };
  const low = foot(0);
  assert.ok(low.y < falling(low.x) - 0.05);
  assert.ok(low.y > falling(low.x) - 0.1);
  assert.ok(foot(1).y > 0.5, "the post of an upper balcony stays there");
});

test("a stair ends on stones where the street falls away under it, and on the ground where it does not", () => {
  const flight = [[[2, 0.4, 0.8], [3, 0.4, 0.8]], [[2, 0.2, 1], [3, 0.2, 1]], [[2, 0, 1.2], [3, 0, 1.2]]];
  const stones = (height) => {
    const found = [];
    const group = facadeMeshes([{ ...entry, full: true, path: undefined, paths: undefined, wall: [], yard: [], boxes: [], rods: [], flight }], height, undefined, { walk: [walk], road: [] });
    group.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      for (let i = 0; i < mesh.count; i++) {
        const matrix = new Matrix4();
        mesh.getMatrixAt(i, matrix);
        const [low, high] = [-0.5, 0.5].map((y) => new Vector3(0, y, 0).applyMatrix4(matrix).y);
        found.push([low, high]);
      }
    });
    return found;
  };
  assert.deepEqual(stones(() => 0), []);
  const falling = (x) => -0.15 * x;
  const found = stones(falling).sort((p, q) => q[1] - p[1]);
  assert.equal(found.length, 2, "two steps down where one is too high");
  assert.ok(found.every(([low]) => low < falling(3)));
  assert.ok(found[0][1] > -0.02 && found[0][1] <= 0);
});

test("a divided landing has two terrain-following walks and retains its survey match", () => {
  const d = front("7469"),
    neighbour = front("7465");
  assert.ok(neighbour.survey);
  assert.equal(bindDrawings(district.buildings, [neighbour]).size, 1);
  assert.ok(d.hedges.length >= 2);
  const frame = frontageFrame(d, 0).invert();
  const vertices = pathVertices(d, () => 0, district).map((v) =>
    v.applyMatrix4(frame),
  );
  for (const i of [d.path, ...d.paths]) {
    const [x, , z, , , length] = d.boxes[i];
    assert.ok(
      vertices.some(
        (v) => Math.abs(v.x - x) < 0.001 && v.z > z + length / 2 - 0.3,
      ),
    );
  }
});

test("district planting yields to the separate paved routes of a surveyed frontage", () => {
  const d = front("7473");
  const scene = facadeMeshes([d], () => 0, undefined, district);
  const forest = JSON.parse(
    gunzipSync(readFileSync("public/greenery/forest.bin")),
  );
  const [x, z] = forest.beds.find(
    ([a, b]) => Math.hypot(a - 295.36, b - 308.76) < 0.01,
  );
  assert.equal(scene.canPlant(x, z), false);
  const garden = new Vector3(-1.5, 0, 3.8).applyMatrix4(frontageFrame(d, 0));
  assert.equal(scene.canPlant(garden.x, garden.z), true);
  for (const i of [d.path, ...d.paths]) {
    const [u, , v] = d.boxes[i];
    const pt = new Vector3(u, 0, v).applyMatrix4(frontageFrame(d, 0));
    assert.equal(scene.canPlant(pt.x, pt.z), false);
  }
});

test("a recessed garage descends from both sidewalk corners without lowering the entrance", () => {
  const row = { ...entry, drive: [-1.9, 1.5, -0.85] };
  const scene = facadeMeshes([row], slope, undefined, {
    walk: [walk],
    road: [],
  });
  const surface = scene.getObjectByName("driveways");
  assert.ok(surface);
  const points = surface.geometry.attributes.position;
  const vertices = Array.from({ length: points.count }, (_, i) =>
    new Vector3().fromBufferAttribute(points, i),
  );
  for (const x of [-2.65, -1.15]) {
    const z = 4.5 + x / 2;
    assert.ok(
      vertices.some(
        (p) =>
          Math.abs(p.x - x) < 0.001 &&
          Math.abs(p.z - z) < 0.002 &&
          Math.abs(p.y - slope(x, z)) < 0.02,
      ),
    );
    assert.ok(
      vertices.some(
        (p) =>
          Math.abs(p.x - x) < 0.001 && p.z < 0.3 && Math.abs(p.y + 0.85) < 0.02,
      ),
    );
  }
  assert.equal(scene.canPlant(-1.9, 2), false);
  assert.equal(scene.cuts.length, 1);
  const base = facadeMeshes([entry], slope, undefined, {
    walk: [walk],
    road: [],
  });
  assert.equal(base.cuts.length, 0);
  assert.deepEqual(
    scene.getObjectByName("approaches").geometry.attributes.position.array,
    base.getObjectByName("approaches").geometry.attributes.position.array,
  );
});

test("a recess opens the solid wall behind its own part of the front", () => {
  const d = {
    a: [10, 0],
    b: [0, 0],
    insets: [[-3, 1, 3, 5.5, 1.5]],
  };
  // The shared shell wall runs the other way and past both ends of the front.
  const holes = shellHoles([-5, 0], [15, 0], [d], () => 20);
  assert.deepEqual(holes, [[7, 11, 23, 25.5]]);
  const parts = around(20, 19, 28, 28, holes);
  const area = parts.reduce((s, [u, v, b, l]) => s + (v - u) * (l - b), 0);
  assert.ok(Math.abs(area - (20 * 9 - 4 * 2.5)) < 1e-9);
  assert.deepEqual(
    shellHoles([-5, 3], [15, 3], [d], () => 20),
    [],
  );
});

test("a recess opens every wall that stands in it, however far it runs", () => {
  const d = {
    a: [10, 0],
    b: [0, 0],
    insets: [[-3, 1, 3, 5.5, 1.5]],
  };
  const open = (a, b) => shellHoles(a, b, [d], () => 0);
  // Starts inside the front and ends past it.
  assert.deepEqual(open([4, 0], [16, 0]), [[0, 2, 3, 5.5]]);
  // The city's own outline steps back there, but less than the recess.
  assert.deepEqual(open([0, -1], [10, -1]), [[2, 6, 3, 5.5]]);
  // Behind the back of the recess, and the sides of the building.
  assert.deepEqual(open([0, -1.8], [10, -1.8]), []);
  assert.deepEqual(open([4, 0], [4, -9]), []);
});

test("a section wall counts as covered only along the same rear wall", () => {
  assert.ok(along([0, 0], [10, 0], [2, 0.01], [7, 0]));
  assert.ok(along([0, 0], [10, 0], [-0.07, 0.07], [10.05, -0.05]), "corners kept to a tenth of a metre");
  assert.ok(!along([0, 0], [10, 0], [2, 0], [2, 5]));
  assert.ok(!along([0, 0], [10, 0], [8, 0], [14, 0]));
});
test("a yard fence leaves the walk open and drops leftovers", () => {
  const yard = (walks) => ({
    boxes: walks,
    paths: walks.map((_, i) => i),
    walls: [],
  });
  const walk = (x) => [x, 0, 2, 1, 0.1, 3, "#999999"];
  const spans = (...walks) =>
    yardSpans(-3, 3, yard(walks)).map((s) => s.map((v) => +v.toFixed(2)));
  assert.deepEqual(spans(), [[-3, 3]]);
  assert.deepEqual(spans(walk(0)), [
    [-3, -0.62],
    [0.62, 3],
  ]);
  assert.deepEqual(spans(walk(-2)), [[-1.38, 3]]);
});
test("a roof face keeps its whole area whichever way it leans", () => {
  const area = (points) =>
    flatTriangles(points.map((p) => new Vector3(...p))).reduce(
      (sum, [a, b, c]) =>
        sum + b.clone().sub(a).cross(c.clone().sub(a)).length() / 2,
      0,
    );
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
  near(
    area([
      [0, 0, 0],
      [4, 0, 0],
      [4, 3, -4],
      [0, 3, -4],
    ]),
    20,
  );
  near(
    area([
      [0, 0, 0],
      [0, 0, 4],
      [0, 3, 4],
      [0, 3, 0],
    ]),
    12,
  );
  near(
    area([
      [0, 0, 0],
      [4, 0, 0],
      [4, 0, 4],
      [2, 0, 4],
      [2, 0, 2],
      [0, 0, 2],
    ]),
    12,
  );
});

test("a narrow blue piece of a brick wall is a shutter, and brick stays brick", () => {
  assert.ok(isShutter([0.65, 0.97, 0, 0.95, "#A7B3C0"], 3));
  assert.ok(!isShutter([0.65, 0.97, 0, 0.95, "#655046"], 3), "brown brick");
  assert.ok(!isShutter([0, 5, 0, 0.95, "#A7B3C0"], 3), "a painted wall");
  assert.ok(!isShutter([0.65, 0.97, 0, 0.95, "#A7B3C0"], 7), "stucco");
  assert.ok(!isShutter([0.65, 0.97, 0, 0.95], 3), "the colour of the wall");
});

test("a basement door opens on a landing with steps up to the yard", () => {
  const row = { ...entry, drives: [[-1.9, 1.2, -0.85, 1.9]] };
  const surfaces = { walk: [walk], road: [] };
  const scene = facadeMeshes([row], () => 0, undefined, surfaces);
  const points = scene.getObjectByName("driveways").geometry.attributes.position;
  const vertices = Array.from({ length: points.count }, (_, i) =>
    new Vector3().fromBufferAttribute(points, i),
  );
  const levels = new Set(
    vertices.filter((p) => p.y <= 0.02).map((p) => p.y.toFixed(2)),
  );
  assert.ok(levels.has("-0.85"), "the landing");
  assert.ok(levels.size > 4, "steps between the landing and the yard");
  assert.ok(Math.max(...vertices.map((p) => p.z)) < 2.2, "ends in the yard");
  assert.equal(scene.cuts.length, 1);
});

test("every point of a sunken driveway finds its own cut", () => {
  const cuts = [
    [-300, 200, 0.6],
    [-296, 201, 0.6],
    [1500, -1200, 2.4],
  ].map(([x, z, a]) => ({
    axis: { x, y: z, z: Math.cos(a), w: Math.sin(a) },
    span: { x: 1.6, y: -0.09, z: 9, w: 11 },
  }));
  const { data, width } = cutsNearby(cuts).image;
  cuts.forEach(({ axis, span }, n) => {
    for (const u of [-1.59, 0, 1.59])
      for (const v of [0, 4, 8.9]) {
        const x = axis.x + u * axis.z - v * axis.w,
          z = axis.y + u * axis.w + v * axis.z;
        const at =
          (Math.floor(z / 4 + 448) * width + Math.floor(x / 4 + 512)) * 4;
        assert.ok(
          data.subarray(at, at + 4).includes(n + 1),
          `${n}: ${u}, ${v}`,
        );
      }
  });
});

test("only what is thick enough to show is counted", () => {
  const thick = [2, 1, 0.5, 0.5, 0.02];
  assert.equal(countAbove(thick, 0), 5);
  assert.equal(countAbove(thick, 0.5), 4);
  assert.equal(countAbove(thick, 3), 0);
});

test("a second outside stair starts where the first one has ended", () => {
  const edge = (y) => [
    [0, y, 1],
    [1, y, 1],
  ];
  const heights = [3, 2, 2, 0, 3.2, 1, 0];
  const steps = strides({ flight: heights.map(edge) });
  assert.deepEqual(
    steps.map(({ a, b }) => [a[0][1], b[0][1]]),
    [[3, 2], [2, 2], [2, 0], [3.2, 1], [1, 0]],
  );
  assert.deepEqual(steps.map((s) => s.first), [true, false, false, true, false]);
  assert.deepEqual(steps.map((s) => s.last), [false, false, true, false, true]);
  assert.deepEqual(strides({ flight: [] }), []);
});

test("driveways on a distant plot keep their own ground cells", () => {
  const middle = [2512, 2944];
  const cuts = Array.from({ length: 6 }, (_, i) => ({
    axis: { x: middle[0] + 8 * i, y: middle[1], z: 1, w: 0 },
    span: { x: 1, y: -0.09, z: 2, w: 2 },
  }));
  const { data, width, height } = cutsNearby(cuts, middle).image;
  for (let i = 0; i < cuts.length; i++) {
    const at = ((height / 2) * width + width / 2 + 2 * i) * 4;
    assert.equal(data[at], i + 1);
  }
});
