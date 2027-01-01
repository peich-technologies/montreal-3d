/**
 * Settles the shared modules in the area that AREA names (Villeray without it).
 * It has to be the first import of a script or test that asks them about a place.
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { areas, factsOf, plotOf, settleIn } from "./app/villeray/place.ts";

const slug = process.env.AREA ?? areas[0].slug;
export { areas };
export const area = areas.find((a) => a.slug === slug);
if (!area) throw Error(`areas.json has no area "${slug}"`);
/** Whether this is the first area, which some checks know street by street. */
export const pilot = area === areas[0];
/** The folder of the area's files: FILES, or its place below public. */
export const files = process.env.FILES
  ? pathToFileURL(`${resolve(process.env.FILES)}/`)
  : new URL(`public${area.base}/`, import.meta.url);
/** Where the page looks for them: a plot has its places in the frame of the first area. */
const base = files.pathname.endsWith(`${plotOf(area).base}/`) ? plotOf(area).base : area.base;
/** The area from whose middle those files count their metres. */
export const frame = base === area.base ? area : areas[0];
const missing = (error) => {
  if (error.code !== "ENOENT") throw error;
  return "null";
};
export const read = async (path) =>
  JSON.parse(await readFile(new URL(path.slice(base.length + 1), files), "utf8").catch(missing)) ?? undefined;

const problems = [],
  // A step of a build names in FACTS what it may know, so that nothing depends on what an earlier build left behind.
  told = process.env.FACTS?.split(" "),
  knows = (path) => !told || told.some((name) => path.endsWith(`/${name}.json`));
await settleIn(await factsOf(area, async (path) => {
  if (!knows(path)) return;
  return read(path).catch((error) => {
    problems.push(`${path}: ${error.message}`);
  });
}, base));
if (problems.length) throw Error(problems.join("\n"));
