// What hangs on the homes where nobody could use it: galleries and stairs in the way through a back lane, and
// doors on upper floors that open onto nothing.
import { code, read, world } from "./world.mjs";

/** How high a truck reaches, and how far into a lane something may stand before it is in the way. */
const tall = 3.2,
  most = 0.05;

const known = new WeakMap();
/** What hangs on the walls and the doors in them, for every block of a map. It takes a while and serves both counts. */
function backs(map) {
  if (!known.has(map)) {
    const built = code.masonry(map.data, read("district/roofs"), new Map(), map.bound, map.plans, false);
    known.set(map, built.places.map(built.backs));
  }
  return known.get(map);
}

/** The parts of the galleries that stand in a lane: what each is, where, and how deep in. */
export function inLanes(map = world()) {
  const { life, ground } = map;
  const lanes = life.alleys.map(([, , , ring]) => ring),
    onLane = code.covers(lanes.map((ring) => [ring]));
  const found = [];
  for (const { things } of backs(map))
    for (const { kind, x, y, z, turn, size, street } of things) {
      if (street || !["deck", "rail", "post", "flight"].includes(kind) || y - ground(x, z) > tall) continue;
      const wide = kind === "post" ? 0.11 : size[0],
        deep = kind === "post" ? 0.11 : kind === "rail" ? 0.05 : size[2],
        [c, s] = [Math.cos(turn), Math.sin(turn)];
      // Drawn in by what is allowed on every side.
      const [w, d] = [wide, deep].map((v) => Math.max(0, v / 2 - most));
      const hit = [-1, -0.5, 0, 0.5, 1].some((u) => [-1, 0, 1].some((v) => onLane(x + u * w * c + v * d * s, z - u * w * s + v * d * c)));
      if (hit) found.push({ kind, at: [x, z] });
    }
  return found;
}

/** Every door over the ground floor, and those of them that nothing leads to: in the walls that are only guessed, and on the fronts. */
export function upperDoors(map = world()) {
  const { upstairs, looseDoors } = code.upperDoors,
    loose = [];
  let all = 0;
  for (const { things, doors } of backs(map)) {
    const decks = things.filter(({ kind }) => kind === "deck");
    for (const { x, y, z, out, rise } of doors) {
      if (rise < upstairs) continue;
      all++;
      const held = decks.some((t) => {
        const [u, v] = [x + out[0] * 0.4 - t.x, z + out[1] * 0.4 - t.z],
          [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
        return Math.abs(t.y + t.size[1] - y) < 0.35 && Math.abs(u * c - v * s) < t.size[0] / 2 + 0.05 && Math.abs(u * s + v * c) < t.size[2] / 2 + 0.05;
      });
      if (!held) loose.push({ on: "wall", at: [x, z] });
    }
  }
  for (const d of [...map.shown, ...map.lent]) {
    all += (d.parts ?? []).filter((p) => p[0] === "door" && p[6] - p[9] / 2 > upstairs).length;
    for (const _ of looseDoors(d)) loose.push({ on: d.name, at: d.a });
  }
  return { all, loose };
}
