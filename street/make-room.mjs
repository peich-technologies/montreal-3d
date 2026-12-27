// Lets nothing that the map places by itself stand inside something else. It corrects the published
// lists in their place and changes nothing the second time. It asks the homes that `homes.mjs` wrote
// for their driveways, so it runs after it.
import { area, areas, files } from "./here.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

// `share.py` leaves what stands across the edge in the area's work folder, and ACROSS names another file.
const acrossFile = process.env.ACROSS ?? new URL(`../runs/areas/${area.slug}/work/beside.json`, import.meta.url).pathname;
if (existsSync(acrossFile)) process.env.ACROSS = acrossFile;
// Without the things across the edge it would set some of ours into them, and change lists that were right.
else if (areas.some((other) => other !== area && existsSync(new URL(`public${other.base}/district/homes.bin`, import.meta.url))))
  throw Error(`${acrossFile} is missing, which says what the neighbours have along the edge. The step "share" of neighbourhood.build_area writes it.`);
// These read ACROSS as they load.
const { besideWalls } = await import("./clashes/crowns.mjs"),
  { room } = await import("./clashes/room.mjs"),
  { placed } = await import("./clashes/things.mjs"),
  { onTheWay, roadside } = await import("./clashes/traffic.mjs"),
  { read, world } = await import("./clashes/world.mjs");

const map = world(),
  forest = read("greenery/forest");
const { lists, told } = room(map, placed());
// A long truck or a bus swings wide in a turn. Whoever parked in its way is gone, and a bin with them.
// Without them the lanes lie a little differently, so the traffic drives once more.
const side = roadside(map);
for (let round = 0; round < 4; round++) {
  const hit = new Set(onTheWay(lists, side).flatMap(({ kind, name }) => (["car", "bin"].includes(kind) ? [name.split(" ").at(-1)] : [])));
  if (!hit.size) break;
  for (const kind of ["cars", "bins"]) {
    const before = lists.life[kind];
    lists.life[kind] = before.filter(([x, z]) => !hit.has(`${x},${z}`));
    const gone = before.length - lists.life[kind].length;
    if (gone) told[`${kind} in the way of traffic left out`] = (told[`${kind} in the way of traffic left out`] ?? 0) + gone;
  }
}
const write = (name, value) => {
  const file = new URL(`${name}.bin`, files),
    bytes = gzipSync(JSON.stringify(value), { level: 9 });
  if (!bytes.equals(readFileSync(file))) writeFileSync(file, bytes);
};
write("district/streetlife", lists.life);
write("district/lanes", lists.lanes);
write("greenery/yard-trees", lists.yardTrees);
write("greenery/forest", { ...forest, beds: lists.beds, besideWalls: besideWalls(map, forest.records) });
console.log("Room made:", Object.entries(told).map(([what, many]) => `${many} ${what}`).join(", ") || "nothing stood in anything");
