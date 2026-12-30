// plots.mjs : lays the files of every area that the map shows but the first out in the frame of the first, below public/plots, where the page finds
// them. The page counts the metres of the whole city from one origin. What the homes of an area need is worked out there anew.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { areas, plotOf, shiftOf, shown } from "./app/villeray/place.ts";
import { movedBy } from "./moved.mjs";

rmSync("public/plots", { recursive: true, force: true });
for (const area of shown.slice(1)) {
  const from = `public${area.base}/`,
    to = `public${plotOf(area).base}/`;
  for (const [name, move] of Object.entries(movedBy(...shiftOf(area, areas[0])))) {
    const packed = !name.startsWith("place/"),
      file = `${name}.${packed ? "bin" : "json"}`;
    mkdirSync(dirname(to + file), { recursive: true });
    if (!existsSync(from + file)) {
      // Nobody has drawn a home there from photographs yet.
      if (name === "district/facades") writeFileSync(to + file, gzipSync("[]"));
      continue;
    }
    const bytes = readFileSync(from + file);
    const moved = JSON.stringify(move(JSON.parse(packed ? gunzipSync(bytes) : bytes)));
    writeFileSync(to + file, packed ? gzipSync(moved) : moved);
  }
  for (const folder of ["district", "greenery", "signs"])
    for (const name of readdirSync(from + folder))
      if (/\.(webp|json)$/.test(name)) copyFileSync(`${from}${folder}/${name}`, `${to}${folder}/${name}`);
  const env = { ...process.env, AREA: area.slug, FILES: to, ACROSS: "" };
  for (const script of ["homes.mjs", "plot-yards.mjs"]) execFileSync("node", [script], { env, stdio: "inherit" });
}
