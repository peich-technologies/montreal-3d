// Block boundaries can split borrowed façades differently in city coordinates.
// Settle the yards against those homes without changing the street network.
import { files } from "./here.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { room } from "./clashes/room.mjs";
import { placed } from "./clashes/things.mjs";
import { world } from "./clashes/world.mjs";

const base = placed();
const { lists } = room(world(), base);

function update(name, before, after, field) {
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  const file = new URL(name + ".bin", files);
  const rows = field ? { ...JSON.parse(gunzipSync(readFileSync(file))), [field]: after } : after;
  writeFileSync(file, gzipSync(JSON.stringify(rows), { level: 9 }));
}

update("district/lanes", base.lanes.fences, lists.lanes.fences, "fences");
update("greenery/yard-trees", base.yardTrees, lists.yardTrees);
update("greenery/forest", base.beds, lists.beds, "beds");
update("district/streetlife", base.life, { ...base.life, cars: lists.life.cars, bins: lists.life.bins });
