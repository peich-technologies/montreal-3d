// Drives a car, a truck and a bus along every lane and every turn of the map, and lists what stands
// in their way. They go as the page moves them: on two points of their way, one ahead and one behind.
import { Space } from "./solids.mjs";
import { drawPlaced, front, placed, shapes, street, walls } from "./things.mjs";
import { code, joined, read, world } from "./world.mjs";

const { pointAt } = code.path;
/** Length, width and height, and which lanes each of them uses. */
export const sizes = {
  car: [4.8, 1.9, 1.5],
  truck: [10.3, 2.4, 3.2],
  bus: [12.2, 2.57, 3.1],
};
/** How near something may come before anybody sees it touch. */
const most = 0.05;

/** The lanes and turns, laid around what is parked as the page lays them. */
export function laid(life, lists) {
  const parked = new Space(),
    flat = { ground: () => 0, road: () => 0, step: () => 0 };
  parked.put((solids) => {
    const draw = shapes(flat);
    lists.life.cars.forEach((row, i) => row[5] || draw.car(solids, row, `car ${i}`));
  });
  const posts = new Space();
  posts.put((solids) => {
    for (const kind of ["lamps", "signals", "stops", "bikeSigns", "buses", "hydrants", "poles"])
      for (const [x, z] of life[kind]) solids.upright("post", "post", [x, 0, z], [0.2, 3, 0.2]);
    for (const { x, z } of read("district/streets").poles) solids.upright("post", "post", [x, 0, z], [0.1, 3, 0.1]);
  });
  const raised = code.covers(life.islands.map(([kerb]) => [kerb]));
  const taken = (x, z, room) =>
    [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([a, b]) => raised(x + a, z + b)) ||
    code.stations.onGround(x, z, room) ||
    [parked, posts].some((space) => space.met((s) => s.upright("way", "way", [x, 0, z], [room * 2, 3, room * 2]), () => 0).length > 0);
  return code.streets(life, taken);
}

/** What stays where it is along every way, whatever is parked there: the homes, the streets and the walls. */
export function roadside(here = world()) {
  const map = { ...here, life: joined(here.life) },
    space = new Space();
  space.put((solids) => {
    map.shown.forEach((d, i) => front(solids, d, `home ${i}`, map));
    map.lent.forEach((d, i) => front(solids, d, `lent ${i}`, map));
    street(solids, map);
  });
  return { map, space, inside: walls(map) };
}

/**
 * Every thing that a vehicle touches on its way: which vehicle, what, how deep, and where. Whoever asks
 * several times about the same map hands in its `roadside`.
 */
export function onTheWay(own = placed(), { map, space, inside } = roadside(), trace) {
  const lists = { ...own, life: joined(own.life) };
  const parked = space.put((solids) => drawPlaced(solids, { ...lists, yardTrees: [], beds: [], lanes: { fences: [], things: [] } }, map));
  const network = laid(map.life, lists),
    served = code.atOnce(code.busLanes(network.lanes, map.life.buses));
  const found = new Map();
  let lane;
  const note = (vehicle, on, name, kind, deep, x, z) => {
    const key = `${vehicle} ${name}`,
      old = found.get(key);
    if (!old || old.deep < deep) found.set(key, { vehicle, on, name, kind, deep, at: [x, z], axis: lane.axis, offset: lane.offset });
  };
  const drive = (vehicle, on, spot, long, from) => {
    const [length, wide, tall] = sizes[vehicle],
      reach = length * 0.275;
    for (let s = from; s < long; s += 1) {
      const [x, z] = spot(s - reach),
        [u, v] = spot(s + reach);
      const mid = [(x + u) / 2, (z + v) / 2],
        heading = Math.atan2(z - v, u - x),
        y = map.road(...mid) + 0.35;
      const box = (solids) => solids.upright(vehicle, "way", [mid[0], y, mid[1]], [length, tall - 0.35, wide], heading);
      trace?.(mid, box);
      const { solids } = space;
      for (const [j, deep] of space.met(box, (kind) => (["car on the road", "shrub", "wire"].includes(kind) ? undefined : most)))
        note(vehicle, on, solids.names[j], solids.kinds[j], deep, ...mid);
      const count = solids.count;
      box(solids);
      for (const p of solids.samples(count, 1.2)) {
        const { deep, id } = inside(p);
        if (deep > most) note(vehicle, on, `building ${id}`, "building", deep, ...mid);
      }
      solids.drop(count);
    }
  };
  for (const vehicle of Object.keys(sizes)) {
    const half = [sizes[vehicle][0] / 2, sizes[vehicle][1] / 2];
    for (lane of network.lanes) {
      if (!code.suits(half, lane, served)) continue;
      drive(vehicle, "lane", (s) => pointAt(lane.drive, s), lane.drive.long, half[0]);
      const gladly = lane.turns.map((t) => code.liking(t, half)),
        best = Math.max(...gladly);
      lane.turns.forEach((turn, i) => {
        // A turn that a large one takes once in fifty times is not one of its ways.
        if (code.isLarge(half) && gladly[i] < best / 50) return;
        const way = turn.drive;
        drive(
          vehicle,
          "turn",
          (s) => (s < 0 ? pointAt(lane.drive, lane.drive.long + s) : s > way.long ? pointAt(turn.into.drive, s - way.long) : pointAt(way, s)),
          way.long + half[0],
          -half[0] * 0.5,
        );
      });
    }
  }
  space.take(parked);
  return [...found.values()].sort((a, b) => b.deep - a.deep);
}
