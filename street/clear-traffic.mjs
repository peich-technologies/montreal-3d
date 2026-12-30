// Route background traffic away from permanent obstacles after placing the street furniture.
// The street surface, pedestrian crossings and player controls are independent of these lanes.
import { files } from "./here.mjs";
import { gzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { around } from "./clashes/room.mjs";
import { onTheWay, roadside } from "./clashes/traffic.mjs";
import { Space } from "./clashes/solids.mjs";
import { placed } from "./clashes/things.mjs";
import { code } from "./clashes/world.mjs";

const lists = placed();
const { life } = lists;
for (const row of life.axes) if (row[9]) row.length = 9;
const { map, space, inside } = roadside();
map.life.axes = life.axes;
const hits = onTheWay(lists, { map, space, inside });
const fixed = new Set(["building", "window", "post", "rail", "hand", "tread", "tree", "sign"]);
let blocked = 0,
  moved = 0;
for (const { axis, offset, kind, on, vehicle, deep } of hits) {
  if (vehicle !== "car" || !fixed.has(kind) || deep < 0.1) continue;
  if (on !== "lane" && kind !== "building") continue;
  const row = life.axes[axis];
  if (row[5]) continue;
  const closed = (row[9] ??= []);
  if (closed.includes(offset)) continue;
  closed.push(offset);
  blocked++;
}

// The painted dividers and raised islands carry posts. Shift a post along its own
// surface just far enough to clear every vehicle body, including the tail of a turning bus.
const posts = hits.filter((h) => h.kind === "bollard");
const swept = new Space();
if (posts.length) {
  onTheWay(lists, { map, space, inside }, ([x, z], box) => {
    if (posts.some(({ at }) => Math.hypot(x - at[0], z - at[1]) < 16)) swept.put(box);
  });
}
const island = code.covers(life.islands.map(([ring]) => [ring]));
const road = code.covers([...map.data.road, ...map.data.junction]);
const spots = [...around(1.5, 1.5, 0.1)].filter(([x, z]) => Math.hypot(x, z) <= 1.5);
for (const post of life.bollards) {
  const [x, z] = post;
  if (!posts.some(({ name }) => name.endsWith(" " + x + "," + z))) continue;
  const raised = island(x, z);
  for (const [u, v] of spots) {
    const p = Math.round((x + u) * 100) / 100,
      q = Math.round((z + v) * 100) / 100;
    if (raised !== island(p, q) || (!raised && !road(p, q))) continue;
    if (life.bollards.some((other) => other !== post && Math.hypot(other[0] - p, other[1] - q) < 0.6)) continue;
    const foot = (s) => s.upright("bollard", "foot", [p, map.road(p, q), q], [0.3, 1, 0.3]);
    if (swept.met(foot, () => 0).length || space.met(foot, () => 0).length) continue;
    post[0] = p;
    post[1] = q;
    moved++;
    break;
  }
}
console.log(blocked, "obstructed lanes of", life.axes.length, "streets,", moved, "bollards clear of traffic");
writeFileSync(new URL("district/streetlife.bin", files), gzipSync(JSON.stringify(life), { level: 9 }));
