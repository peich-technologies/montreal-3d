// Divide the drawn homes into the files the viewer loads: what the page needs of all of them at
// once, their shells by blocks of buildings, the homes that others borrow from, and the details of
// each square. What only the drawings decide is worked out here: who borrows from whom, and what
// their paths and driveways take from the ground.
import { area, files } from "./here.mjs";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { bindDrawings } from "./app/villeray/facades.ts";
import { height } from "./app/villeray/geo.ts";
import { complete, divide, outline, quads, shells, sketch } from "./app/villeray/homes.ts";
import { joinery } from "./app/villeray/joinery.ts";
import { areas, shiftOf } from "./app/villeray/place.ts";
import { clearDrawings } from "./app/villeray/landmarks/index.ts";
import { withShops } from "./app/villeray/shopFronts.ts";
import { frontKey } from "./app/villeray/shops.ts";
import { pavementHeight, sidewalkRise } from "./app/villeray/slabs.ts";
import { settle } from "./app/villeray/town.ts";
import { clearStairs } from "./app/villeray/stairways.ts";
import { abroad, borrowed, borrowedShops, flush, models, typicalDrawings, typicals, writePlans } from "./app/villeray/typical.ts";
import { clearOpenings } from "./app/villeray/openings.ts";
import { looseDoors, upstairs, withoutLooseDoors } from "./app/villeray/upperDoors.ts";
import { roofWithinLot, withinLot } from "./app/villeray/withinLot.ts";
import { crowded, overLanes, overWalls, tangled } from "./clashes/neighbours.mjs";
import { Space, Solids } from "./clashes/solids.mjs";
import { front, gallery } from "./clashes/things.mjs";
import { all, code } from "./clashes/world.mjs";

const folder = fileURLToPath(new URL("district/", files));
// More patterns would slow the first visit and hardly change a street.
const most = 200;
const readIn = (from) => (name) => JSON.parse(gunzipSync(readFileSync(from + name + ".bin")));
const read = readIn(folder);
const packed = readFileSync(folder + "facades.bin");
const stores = read("shops");
const portraits = JSON.parse(gunzipSync(readFileSync("shop-portraits.bin")));
const drawings = JSON.parse(gunzipSync(packed)).map((d) => withoutLooseDoors(roofWithinLot(clearStairs(withShops(clearOpenings(d), stores, portraits.drawn)), 0.04)));
// The same walls with plain shop fronts, which decide who lends to whom.
const common = JSON.parse(gunzipSync(packed)).map((d) => withoutLooseDoors(roofWithinLot(withShops(clearOpenings(d), stores))));
const place = read("district"),
  { buildings } = place;
const records = read("roofs");
const { outlines: grounds, replaced, shore } = read("parks");
clearDrawings(drawings);

/** The drawn homes of the first area, which lend to every other. */
function neighbours() {
  if (area === areas[0]) return [];
  const read = readIn(fileURLToPath(new URL(`public${areas[0].base}/district/`, import.meta.url)));
  const stores = read("shops"),
    { buildings } = read("district");
  // The files of a plot count their metres from the origin of the first area already.
  const [x, z] = shiftOf(areas[0], area),
    [east, south] = place.middle ?? [0, 0],
    shifted = [x + east, z + south];
  const drawn = read("facades").map((d) => withoutLooseDoors(roofWithinLot(clearStairs(withShops(clearOpenings(d), stores))))).filter((d) => !tangled(d));
  return abroad(models(buildings, bindDrawings(buildings, drawn)), shifted);
}
let guests = neighbours();

const uses = new Map();
for (const { sections } of typicals({ buildings }, bindDrawings(buildings, common), undefined, undefined, guests).values())
  for (const { model } of sections)
    if (model) uses.set(model.drawing.name, (uses.get(model.drawing.name) ?? 0) + 1);
// What stands in its own stairs would do so on every home that borrows it.
for (const d of drawings) if (uses.has(d.name) && tangled(d)) uses.delete(d.name);
// A raised door with nothing before it would open onto the air where a taller home borrows it.
for (const d of drawings) if (looseDoors(d, upstairs * 0.75).length) uses.delete(d.name);
const lenders = new Set(
  [...uses].sort((p, q) => q[1] - p[1]).slice(0, most).map(([name]) => name),
);
guests = guests.filter(({ drawing }) => lenders.has(drawing.name));

const lanes = read("streetlife").alleys.map(([, , , ring]) => ring);
const { data, edges, fields } = settle(read("district"), stores, { outlines: grounds, replaced, shore });
const step = (x, z) => pavementHeight(data.heights, x, z) + sidewalkRise,
  ground = (x, z) => height(data.heights, x, z);
/** The files of these homes, and who borrows what of them. */
function lay(drawings) {
  const { outlines, squares } = divide(drawings, "", stores, portraits.plain);
  const own = outlines.homes;
  // Guests come after the homes that stand here.
  const homes = [...own, ...guests.map(({ drawing }) => outline(drawing))];
  const lending = Object.values(squares)
    .flatMap((s) => s.homes)
    .filter(([i]) => lenders.has(drawings[i].name));
  const patterns = new Map(lending.map(([i, more]) => [homes[i], complete(homes[i], more)]));
  guests.forEach(({ drawing }, i) => {
    lending.push([own.length + i]);
    patterns.set(homes[own.length + i], drawing);
  });
  const bound = bindDrawings(data.buildings, homes);
  const plans = typicals(data, bound, (f) => edges.has(frontKey(f.a, f.b)), patterns, guests);
  return { squares, own, homes, lending, patterns, bound, plans };
}
/** A borrowed home is known by where it stands. */
const standsAt = ({ a }) => a.map((v) => v.toFixed(3)).join();
const lentBy = (plans) => all(borrowed(data, plans, step, ground), plans);
/** Which homes stand in the stairs, balconies and porches of the next one. */
const meeting = (drawings, { homes, bound, plans }) => {
  const shown = new Set(bound.values());
  return crowded([...drawings.filter((_, i) => shown.has(homes[i])), ...lentBy(plans)], { data, step, ground, lanes, bound });
};
const sections = (plans) =>
  [...plans].flatMap(([face, plan]) => typicalDrawings(face, plan, 8).map((d, i) => ({ plan, i, key: standsAt(d) })));
const count = (met) => new Map([...met].map(([d, { many }]) => [standsAt(d), many]));

// Where two homes meet, both draw back to their own lots. A borrowed one that still stands in the
// next is turned around, if that leaves it freer.
const met = meeting(drawings, lay(drawings)),
  asked = new Map([...met].map(([d, { sides }]) => [standsAt(d), sides]));
const drawn = drawings.map((d) => withinLot(d, met.get(d)?.sides ?? 0));
const laid = lay(drawn);
for (const { plan, i, key } of sections(laid.plans))
  if (asked.has(key)) (plan.sides ??= plan.sections.map(() => 0))[i] = asked.get(key);
const tight = count(meeting(drawn, laid)),
  turned = sections(laid.plans).filter(({ plan, i, key }) => tight.has(key) && plan.sections[i].model);
const turn = ({ plan, i }) => {
  plan.sections[i] = { model: plan.sections[i].model, mirror: !plan.sections[i].mirror };
};
turned.forEach(turn);
const after = count(meeting(drawn, laid));
turned.filter(({ key }) => (after.get(key) ?? 0) >= tight.get(key)).forEach(turn);
/** Borrowed fronts that need a flat alternative once fitted to their lot. */
function reaching({ bound, plans }) {
  const fronts = lentBy(plans),
    solids = new Solids(),
    map = { data, step, ground, bound, lanes };
  fronts.forEach((d, i) => front(solids, d, i, map));
  const stuck = new Set([...overWalls(solids, fronts, map), ...overLanes(solids, map)].map(({ i }) => standsAt(fronts[solids.owners[i]])));
  // Stretching a borrowed front to its lot can bring the railing into the steps.
  for (const d of fronts) if (d.flight.length && tangled(d)) stuck.add(standsAt(d));
  return stuck;
}
// Such a wall borrows the same home without its balconies and stairs, or the most similar one that can do without.
const flat = new Map(sections(laid.plans).flatMap(({ plan, i }) => {
  const { model } = plan.sections[i],
    bare = model && flush(model);
  return bare ? [[model.drawing.name, bare]] : [];
}));
const unlike = (m, n) => Math.abs(m.width - n.width) + 2 * Math.abs(m.drawing.height - n.drawing.height);
const stuck = reaching(laid);
for (const { plan, i, key } of sections(laid.plans)) {
  if (!stuck.has(key)) continue;
  const { model } = plan.sections[i];
  if (!model) continue;
  const bare = flush(model) ?? [...flat.values()].sort((m, n) => unlike(m, model) - unlike(n, model))[0];
  if (bare) plan.sections = plan.sections.map(({ mirror }) => ({ model: bare, mirror }));
}
const { squares, own, homes, lending, patterns, bound, plans } = laid;
const { cuts, hedges, walks } = joinery(
  [...new Set(bound.values())],
  step,
  data,
  borrowed(data, plans, step, ground),
).outlines();
// Test the whole staircase and deck, including the landing that projects beyond the wall.
function tightYards() {
  const space = new Space(), occupied = new Set();
  const shown = new Set(bound.values());
  const fronts = [...drawn.filter((_, i) => shown.has(homes[i])), ...lentBy(plans)];
  space.put((s) => fronts.forEach((d, i) => front(s, d, i, { data, step, ground })));
  const openings = new Set(["window", "door", "deck"]);
  const inspect = (wall, parts) => {
    if (space.met((s) => gallery(s, parts), (kind) => openings.has(kind) ? 0.02 : undefined).length) occupied.add(wall);
  };
  const scene = code.masonry({ ...data, lanes }, records, new Map(), bound, plans, false, inspect);
  for (const key of scene.places) scene.things(key);
  return [...occupied];
}
const blocks = shells(own, data.buildings, records);
// Tenths of a millimetre are fine enough for the edge of a path.
const fine = (value) =>
  JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v)));
const town = {
  squares: Object.keys(squares),
  blocks: Object.keys(blocks),
  homes: homes.map(sketch),
  lent: borrowedShops(data, plans, step, ground).map(sketch),
  plans: writePlans(data, plans, homes, patterns),
  cuts: fine(cuts.map(quads)),
  hedges: fine(hedges),
  walks: fine(walks),
  lanes,
  tightYards: tightYards(),
};
const version = createHash("sha256")
  .update(JSON.stringify([drawn, portraits.plain, town, records]))
  .digest("hex")
  .slice(0, 10);

const write = (name, value) => {
  const bytes = gzipSync(JSON.stringify(value), { level: 9 });
  writeFileSync(folder + name + ".bin", bytes);
  return bytes.length;
};
const total = (sizes) => sizes.reduce((sum, n) => sum + n, 0);
const divided = (name, files) => {
  rmSync(folder + name, { recursive: true, force: true });
  mkdirSync(folder + name);
  return Object.entries(files).map(([key, file]) => write(`${name}/${version}-${key}`, file));
};
write("grounds", fields);
const borrowedFrom = write(
  "patterns",
  lending.map(([i]) => [i, { ...patterns.get(homes[i]), name: undefined }]),
);
const shelled = divided("shells", blocks),
  sizes = divided("homes", squares);
console.log(
  `${drawings.length} fronts: ${write("homes", { version, ...town })} bytes for all,`,
  `${lending.length} patterns of ${uses.size} homes borrowed from ${borrowedFrom} bytes,`,
  `${shelled.length} blocks of shells ${total(shelled)} bytes,`,
  `${sizes.length} squares, largest ${Math.max(0, ...sizes)} of ${total(sizes)} bytes`,
);
