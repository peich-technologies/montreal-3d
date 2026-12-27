// columns.mjs <folder> : writes the map files of a finished build in columns, which halves what a visit downloads.
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateRawSync, gunzipSync, gzipSync } from "node:zlib";
import { inColumns, toColumns } from "./app/villeray/columns.ts";

const weigh = (bytes) => deflateRawSync(bytes, { level: 6 }).length;
// What was written in columns once is kept for the next build.
const kept = "node_modules/.cache/columns/";
mkdirSync(kept, { recursive: true });
const method = readFileSync("app/villeray/columns.ts");
let before = 0,
  after = 0;
// The car models are stored as numbers already, and no visit asks for the complete drawings.
for (const file of globSync(process.argv[2] + "/{,plots/*/}{district,greenery,around}/**/*.bin")) {
  if (file.endsWith("facades.bin")) continue;
  const packed = readFileSync(file);
  const known = kept + createHash("sha256").update(method).update(packed).digest("hex");
  let best;
  if (existsSync(known)) best = readFileSync(known);
  else {
    const bytes = gunzipSync(packed);
    if (inColumns(bytes)) continue;
    const columns = gzipSync(toColumns(JSON.parse(bytes), weigh), { level: 9 });
    best = columns.length < packed.length ? columns : packed;
    writeFileSync(known, best);
  }
  writeFileSync(file, best);
  before += packed.length;
  after += best.length;
}
console.log(`map files: ${before} bytes, ${after} in columns`);
