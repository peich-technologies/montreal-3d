// Imported first by the steps of a build: tells `place.ts` which released areas are not on this machine (MISSING).
import areas from "./app/villeray/areas.json" with { type: "json" };
import { absent } from "./missing.mjs";

process.env.MISSING = absent(areas, process.env.AREA);
if (process.env.MISSING) console.log(`Left out, as their files are not here: ${process.env.MISSING}`);
