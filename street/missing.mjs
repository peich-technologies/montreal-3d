// Which released areas a build to look at one area does without, because their files are not on this machine.
import { existsSync } from "node:fs";

const onDisk = (base) => existsSync(new URL(`public${base}/district/district.bin`, import.meta.url));
/** Their slugs, as one line. A build for visitors names no area of its own, and stops at a missing one. */
export const absent = (areas, own, there = onDisk) => (own ? areas.filter(({ released, slug, base }) => released && slug !== own && !there(base)).map(({ slug }) => slug) : []).join(" ");
