// Runs the tests of the viewer, several files at the same time: all of them, or those that are named.
//   node tests.mjs                        what `npm test` does
//   node tests.mjs clashes zone           two of them
//   TEST_JOBS=2 node tests.mjs            with so many processes, else one less than the machine has
import { readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { run } from "node:test";
import { spec } from "node:test/reporters";

const folder = fileURLToPath(new URL(".", import.meta.url)),
  jobs = Number(process.env.TEST_JOBS) || Math.max(1, availableParallelism() - 1),
  asked = process.argv.slice(2).map((name) => `${name.replace(/\.test\.mjs$/, "")}.test.mjs`);
/** Those that take long begin first, so that nobody waits for one of them at the end. The rules bring a process of their own for every file and area. */
const long = ["rules", "clashes", "facades", "homes", "bustleLights", "bustleWalks", "bustleGame", "craft", "surfaces", "backs", "clashesDriven", "border", "landmarks", "clashesGrown", "bustle", "streetLife"].map((name) => `${name}.test.mjs`);
const place = (name) => (long.indexOf(name) + long.length + 1) % (long.length + 1);
const files = (asked.length ? asked : readdirSync(folder).filter((name) => name.endsWith(".test.mjs")).sort()).sort((a, b) => place(a) - place(b));

/** Room for what a test makes and forgets again. With the little that Node gives, clearing up took a fifth of the time. */
const roomy = "--max-semi-space-size=32";

process.chdir(folder);
process.env.TEST_JOBS = String(Math.max(1, jobs - 1));
let failed = false;
run({ files: files.map((name) => folder + name), concurrency: jobs, execArgv: [roomy] })
  .on("test:fail", ({ todo }) => (failed ||= todo === undefined || todo === false))
  .on("end", () => (process.exitCode = failed ? 1 : 0))
  .compose(new spec())
  .pipe(process.stdout);
