// beyond.mjs : writes district/beyond.bin for every plot, the first area's too: what of the other areas lies along its edge. A plot
// works out its snow banks, signs and street works with it, so that they do not depend on which neighbours are up. Runs after plots.mjs,
// whose files all count their metres from one origin.
import "./leave-out.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { lengthOf, axisPoint, passes } from "./app/villeray/axes.ts";
import { plots } from "./app/villeray/place.ts";

/**
 * Metres from the streets and corners of a plot within which its rules look for something.
 * A street: up to the next crossing or two, where the city's list says that works end.
 * A thing: from the middle of the widest street over its sidewalk, or across a crossing to its stops.
 */
const streetReach = 150,
  thingReach = 40;
const things = ["stops", "signals", "lamps", "hydrants", "buses", "post", "bikeSigns", "trees"];

/** What of some maps lies along the edge of another one. */
export function beyondOf(own, others) {
  const corners = [...own.plates, ...own.stops].map(([x, z]) => [[x, z]]);
  const lines = [...own.axes.map(([points]) => points), ...corners];
  const boxes = lines.map((line) => [0, 1].flatMap((k) => [Math.min(...line.map((p) => p[k])), Math.max(...line.map((p) => p[k]))]));
  const near = ([x, z], reach) =>
    lines.some((line, i) => {
      const [west, east, north, south] = boxes[i];
      return x > west - reach && x < east + reach && z > north - reach && z < south + reach && passes(line, [x, z], reach);
    });
  const all = (name) => others.flatMap((other) => other[name] ?? []);
  const axes = all("axes").filter(([points]) => points.some((p) => near(p, streetReach)));
  // Streets take their names from the line at their middle.
  const middles = [...axes, ...own.axes].map(([points]) => axisPoint(points, lengthOf(points) / 2, 0));
  const names = all("names").flatMap(({ name, lines }) => {
    const kept = lines.filter((line) => middles.some((p) => passes(line, p, 13)));
    return kept.length ? [{ name, lines: kept }] : [];
  });
  return {
    ...Object.fromEntries(things.map((name) => [name, all(name).filter((row) => near(row, thingReach))])),
    islands: all("islands").filter(([kerb]) => kerb.some((p) => near(p, thingReach))),
    cuts: all("cuts").filter(({ axis }) => near(axis, thingReach)),
    axes,
    names,
    zones: all("zones").filter((outline) => outline.some((p) => near(p, streetReach))),
    ...Object.fromEntries(["summer", "winter"].map((season) => [season, all(season).filter(({ x, z }) => near([x, z], streetReach))])),
  };
}

function mapOf({ base }) {
  const at = (file) => new URL(`public${base}/${file}`, import.meta.url);
  if (!existsSync(at("district/streetlife.bin"))) return;
  const packed = (name) => JSON.parse(gunzipSync(readFileSync(at(`${name}.bin`))));
  const list = (name) => (existsSync(at(`place/${name}.json`)) ? JSON.parse(readFileSync(at(`place/${name}.json`))) : {});
  const life = packed("district/streetlife");
  return {
    ...Object.fromEntries([...things, "plates", "islands", "axes"].map((name) => [name, life[name]])),
    trees: packed("district/district").trees.map(([x, z]) => [x, z]),
    names: packed("district/streets").names.map(({ name, lines }) => ({ name, lines })),
    cuts: packed("district/homes").cuts,
    zones: [list("zone").outline ?? []],
    summer: list("summer").permits,
    winter: list("winter").permits,
  };
}

if (process.argv[1] === import.meta.filename) {
  const maps = plots.map((plot) => [plot, mapOf(plot)]).filter(([, map]) => map);
  for (const [plot, own] of maps) {
    const found = beyondOf(own, maps.filter(([other]) => other !== plot).map(([, map]) => map));
    const bytes = gzipSync(JSON.stringify(found));
    writeFileSync(new URL(`public${plot.base}/district/beyond.bin`, import.meta.url), bytes);
    console.log(plot.slug, Object.entries(found).map(([name, rows]) => `${rows.length} ${name}`).join(", "), `${(bytes.length / 1000).toFixed(1)} kB`);
  }
}
