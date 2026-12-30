// Finish the edges of freshly built districts before plots.mjs. Earlier districts take precedence
// for parked cars. A road cut short by one extract may still be whole in the other.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import sharp from "sharp";
import { plots } from "./app/villeray/place.ts";
import { covers } from "./app/villeray/driving/town.ts";
import { net, sharedEdge, together } from "./border.mjs";
import { lengthOf } from "./app/villeray/axes.ts";

const selected = new Set(process.argv.slice(2));
if (!selected.size || [...selected].some((s) => !plots.some((p) => p.slug === s)))
  throw Error("Name the new districts");
const { plan } = together();
const paved = covers([...plan.road, ...plan.junction, ...plan.walk]);
const occupied = [];
const maps = plots.map(({ area, middle: [x, z] }) => {
  const folder = "public" + area.base + "/district/";
  const load = (file) => JSON.parse(gunzipSync(readFileSync(folder + file + ".bin")));
  const save = (file, data) => writeFileSync(folder + file + ".bin", gzipSync(JSON.stringify(data), { level: 9 }));
  const move = ([a, b]) => [a + x, b + z];
  const quarter = load("district").boundary.map((line) => line.map(move));
  const life = load("streetlife");
  return { area, folder, load, save, move, quarter, life, x, z, fresh: selected.has(area.slug) };
});

for (const m of maps) {
  if (m.fresh) {
    const near = net(occupied);
    m.life.cars = m.life.cars.filter((p) => !near(m.move(p), 2.1).length);
    const lanes = m.load("lanes");
    for (const kind of ["fences", "edges"]) {
      lanes[kind] = lanes[kind].filter(([x, z, a, b]) => {
        const count = Math.ceil(Math.hypot(a - x, b - z) / 0.2);
        for (let i = 0; i <= count; i++) {
          const u = x + m.x + ((a - x) * i) / count,
            v = z + m.z + ((b - z) * i) / count;
          if (paved(u, v) && paved(u + 0.25, v) && paved(u - 0.25, v) && paved(u, v + 0.25) && paved(u, v - 0.25))
            return false;
        }
        return true;
      });
    }
    m.save("lanes", lanes);
  }
  for (const p of m.life.cars) occupied.push({ at: m.move(p) });
}

// Match surveyed vertices in the same direction, never the far side of a divided road.
const key = ([x, z]) => x.toFixed(2) + "," + z.toFixed(2);
for (const m of maps) {
  const starts = new Map();
  for (const other of maps)
    if (other !== m && (other.fresh || m.fresh)) {
      for (const [points] of other.life.axes) {
        const line = points.map(other.move).map(key);
        const start = line[0];
        if (!starts.has(start)) starts.set(start, []);
        starts.get(start).push(line);
      }
    }
  for (const row of m.life.axes) {
    const points = row[0],
      line = points.map(m.move).map(key);
    const part = starts.get(line[0])?.find((p) => p.length < line.length && p.every((v, i) => v === line[i]));
    if (!part) continue;
    row[0] = points.slice(part.length - 1);
    row[3] = 0;
    row[4] = Math.max(0, row[4] - lengthOf(points.slice(0, part.length)));
    m.changed = true;
    console.log(m.area.slug, "shared road", part[0], part.at(-1));
  }
  if (m.fresh || m.changed) m.save("streetlife", m.life);
}

// At a seam the older map has no survey past its edge. Extend the new map's surface
// values across that gap and fade back to the older measurements over the next few metres.
for (const old of maps.filter((m) => !m.fresh)) {
  const neighbours = maps
    .filter((m) => m.fresh)
    .map((m) => ({ m, edge: sharedEdge(old, m) }))
    .filter(({ edge }) => edge.length);
  if (!neighbours.length) continue;
  for (const name of ["ground", "cover"]) {
    const decode = (map) =>
      sharp(map.folder + name + ".webp")
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    const {
      data,
      info: { width, height, channels },
    } = await decode(old);
    for (const { m, edge } of neighbours) {
      const { data: next } = await decode(m);
      const mask = new Map();
      for (const [x, z] of edge) {
        for (let j = -18; j <= 18; j++)
          for (let i = -18; i <= 18; i++) {
            const weight = Math.min(1, (18 - Math.hypot(i, j)) / 12);
            const a = Math.floor(x) - old.x + width / 2 + i,
              b = Math.floor(z) - old.z + height / 2 + j;
            const p = b * width + a;
            if (weight > (mask.get(p) ?? 0) && a >= 0 && b >= 0 && a < width && b < height) mask.set(p, weight);
          }
      }
      for (const [p, w] of mask) {
        const x = (p % width) + old.x - m.x,
          z = Math.floor(p / width) + old.z - m.z;
        if (x < 0 || z < 0 || x >= width || z >= height) continue;
        for (let k = 0; k < channels; k++) {
          const i = p * channels + k;
          data[i] = Math.round(data[i] * (1 - w) + next[(z * width + x) * channels + k] * w);
        }
      }
    }
    for (const divisor of [1, 2, 4]) {
      const suffix = divisor === 1 ? "" : divisor === 2 ? "-phone" : "-first";
      await sharp(data, { raw: { width, height, channels } })
        .resize(divisor === 4 ? 768 : width / divisor)
        .webp({ quality: name === "ground" ? 78 : 88 })
        .toFile(old.folder + name + suffix + ".webp");
    }
  }
}
