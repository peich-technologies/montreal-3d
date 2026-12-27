// Which homes stand in the stairs, balconies and porches of the home next door, and on which side.
import { left, right } from "../app/villeray/withinLot.ts";
import { covers } from "../app/villeray/driving/town.ts";
import { allowed } from "./audit.mjs";
import { clashes, Solids } from "./solids.mjs";
import { front } from "./things.mjs";

const parts = new Set(["tread", "hand", "rail", "deck", "post", "porch", "door", "window", "bay"]);

const hanging = new Set(["tread", "rail", "deck", "post", "porch"]);
/** How high a truck reaches. */
const tall = 3.2;
/** The parts of the fronts that stand in a back lane, with a place where each does. */
export function* overLanes(solids, { lanes = [], ground }) {
  if (!lanes.length) return;
  const onLane = covers(lanes.map((ring) => [ring]));
  for (let i = 0; i < solids.count; i++) {
    if (!hanging.has(solids.kinds[i])) continue;
    const at = solids.samples(i, 0.5).find(([x, y, z]) => onLane(x, z) && y - ground(x, z) < tall);
    if (at) yield { i, at };
  }
}

/** The sides of each home that somebody next door stands in or that reach into a back lane, and with how many of its parts. */
export function crowded(fronts, map) {
  const solids = new Solids();
  fronts.forEach((d, i) => front(solids, d, i, map));
  const found = new Map();
  const both = (a, b, own) => (own || !parts.has(a) || !parts.has(b) ? undefined : allowed(a, b, own));
  const note = (k, x, z) => {
    const d = fronts[solids.owners[k]],
      [a, c] = d.a,
      [b, e] = d.b;
    // How far along the wall, as the drawing measures it.
    const along = (x - (a + b) / 2) * (a - b) + (z - (c + e) / 2) * (c - e);
    const { sides, many } = found.get(d) ?? { sides: 0, many: 0 };
    found.set(d, { sides: sides | (along < 0 ? left : right), many: many + 1 });
  };
  for (const { i, j } of clashes(solids, both)) {
    const [x, , z] = solids.middle(solids.reach(i)[0] < solids.reach(j)[0] ? i : j);
    for (const k of [i, j]) note(k, x, z);
  }
  for (const { i, at: [x, , z] } of overLanes(solids, map)) note(i, x, z);
  return found;
}

/** Whether parts of a home stand in its own stairs, on flat ground. Such a drawing is not lent on. */
export function tangled(drawing) {
  const solids = new Solids();
  front(solids, drawing, 0, { data: { heights: [], walk: [], road: [], junction: [], buildings: [] }, step: () => 0, ground: () => 0 });
  const own = (a, b) => (parts.has(a) && parts.has(b) ? allowed(a, b, true) : undefined);
  return !clashes(solids, own).next().done;
}
