// Which solids are compared, and how deep one may stand in the other before anybody sees it.
import { clashes, doubled, Solids } from "./solids.mjs";
import { drawPlaced, front, landmarks, placed, rears, stationsOfFuel, street, walls, works } from "./things.mjs";
import { world } from "./world.mjs";

const line = new Set(["lane fence", "lane hedge", "yard fence", "yard hedge", "park fence"]);
export const isLine = (kind) => line.has(kind);
const leaves = new Set(["shrub", "bed", "lane hedge", "yard hedge"]),
  opening = new Set(["window", "door"]),
  edge = new Set(["cap", "cornice"]);
const pair = (a, b) => [a, b].sort().join(" x ");
/** Two parts of one front that must not meet, and how deep they may: most others are joined on purpose. */
const within = new Map(
  Object.entries({
    "hand x rail": 0.1,
    "rail x tread": 0.1,
    "hand x yard fence": 0.05,
    "tread x yard fence": 0.05,
    "porch x yard fence": 0.1,
    "post x yard fence": 0.05,
    "hand x yard hedge": 0.1,
    "tread x yard hedge": 0.1,
    "porch x yard hedge": 0.1,
    "deck x yard hedge": 0.1,
    "yard fence x yard fence": 0.05,
    "bay x tread": 0.1,
    "tread x window": 0.05,
    "door x tread": 0.05,
    "deck x window": 0.05,
    "deck x door": 0.05,
    "door x rail": 0.1,
    "post x tread": 0.09,
    "porch x tread": 0.12,
    "porch x shrub": 0.12,
    "bay x shrub": 0.12,
    "deck x shrub": 0.12,
    "shrub x tread": 0.12,
    "hand x shrub": 0.12,
    "rail x shrub": 0.12,
    "post x shrub": 0.12,
  }).map(([k, v]) => [k.split(" x ").sort().join(" x "), v]),
);

const answers = [new Map(), new Map()];
/** Metres that one may stand in the other, or nothing where the two may meet as they like. */
export function allowed(a, b, own) {
  // There are a few dozen kinds, and millions of questions about them.
  const known = answers[own ? 1 : 0];
  let row = known.get(a);
  if (!row) known.set(a, (row = new Map()));
  if (!row.has(b)) row.set(b, between(a, b, own));
  return row.get(b);
}
function between(a, b, own) {
  if (own) return within.get(pair(a, b));
  if (a === "works" || b === "works") {
    // Both seasons are here at once, and parked cars leave before the works come.
    const other = a === "works" ? b : a;
    return ["works", "car", "car on the road", "bixi", "shrub", "bed"].includes(other) ? undefined : 0.08;
  }
  // Leaves grow into leaves and around whatever stands among them.
  if (leaves.has(a) && leaves.has(b) && !(line.has(a) && line.has(b))) return;
  if (!(line.has(a) && line.has(b)) && (leaves.has(a) || leaves.has(b))) {
    const other = leaves.has(a) ? b : a;
    if (a === "bed" || b === "bed" || a === "shrub" || b === "shrub") return ["tree", "yard tree", "sign", "lane fence", "yard fence", "park fence", "park thing"].includes(other) ? undefined : 0.12;
    return (a === "yard hedge" || b === "yard hedge") && ["tree", "yard tree", "sign"].includes(other) ? undefined : 0.1;
  }
  // Fences meet at their corners, and must only not stand in each other along their length.
  if (line.has(a) && line.has(b)) return 0.02;
  // The edges of two roofs in a row end where they meet.
  if (edge.has(a) && edge.has(b)) return 0.03;
  if ((edge.has(a) || edge.has(b)) && (a === "porch" || b === "porch")) return;
  // A wire hangs on its poles.
  if (pair(a, b) === "pole x wire" || pair(a, b) === "wire x wire" || a === "wire" || b === "wire") return opening.has(a) || opening.has(b) ? 0.02 : undefined;
  if (a === b && a === "gallery") return;
  if (a === "park thing" && b === a) return 0.1;
  return 0.05;
}

/** Whether these are the low wall of a yard and the bars set on top of it, by the names of their solids. */
export const onItsWall = (...names) => names.some((n) => n.endsWith(" low_wall")) && names.some((n) => /_fence$/.test(n));

/** How deep each kind may stand in a building. What hangs on a front begins inside its wall. */
const inWalls = { tread: 0.35, rail: 0.35, deck: 0.35, porch: 0.35, cooler: 0.5, post: 0.2 };
const unwalled = new Set(["awning", "cap", "cornice", "window", "door", "bay", "hand", "gallery", "shrub", "bed", "lane fence", "lane hedge", "yard fence", "yard hedge", "fuel shop", "fuel roof", "landmark", "works"]);

/** Every clash by its class: how deep, the names of the two, and where on the map. */
export function audit(lists = placed()) {
  const map = world(),
    solids = new Solids();
  map.shown.forEach((d, i) => front(solids, d, `home ${i}`, map));
  map.lent.forEach((d, i) => front(solids, d, `lent ${i}`, map));
  street(solids, map);
  stationsOfFuel(solids, map);
  landmarks(solids, map);
  for (const season of ["summer", "winter"]) works(solids, map, season);
  rears(solids, map);
  drawPlaced(solids, lists, map);
  const worst = new Map();
  /** Of all the parts of two things that meet, only the deepest counts. */
  function note(name, key, deep, names, at) {
    const old = worst.get(name + key);
    if (!old || old.deep < deep) worst.set(name + key, { name, deep, names, at });
  }
  for (const { i, j, deep } of clashes(solids, allowed)) {
    if (isLine(solids.kinds[i]) && isLine(solids.kinds[j]) && !doubled(solids, i, j)) continue;
    const own = solids.owners[i] === solids.owners[j];
    if (own && onItsWall(solids.names[i], solids.names[j])) continue;
    const who = (k) => (solids.owners[k] === "rear" ? solids.names[k] : solids.owners[k]);
    const [x, , z] = solids.middle(solids.reach(i)[0] < solids.reach(j)[0] ? i : j);
    note(pair(solids.kinds[i], solids.kinds[j]) + (own ? " of one home" : ""), [who(i), who(j)].sort().join(), deep, [solids.names[i], solids.names[j]], [x, z]);
  }
  const inside = walls(map);
  for (let i = 0; i < solids.count; i++) {
    const kind = solids.kinds[i];
    if (unwalled.has(kind)) continue;
    for (const p of solids.samples(i, 0.8)) {
      const { deep } = inside(p);
      if (deep > (inWalls[kind] ?? 0.05)) note(`${kind} x building`, solids.owners[i], deep, [solids.names[i], "a building"], [p[0], p[2]]);
    }
  }
  const found = new Map();
  for (const { name, ...clash } of worst.values()) {
    if (!found.has(name)) found.set(name, []);
    found.get(name).push(clash);
  }
  return found;
}
