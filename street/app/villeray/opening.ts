import { plots } from "./place.ts";

/**
 * Runs in the page's head, on its own. It asks for what the view needs before anything else while
 * its code is still on the way, which goes first: reading the files begins as they arrive. Another
 * area than the first is not named until the page knows it.
 */
export function askEarly(others: Record<string, string>, first: readonly string[]) {
  const base = others[new URLSearchParams(location.search).get("area") ?? ""] ?? "";
  if (base) document.documentElement.dataset.elsewhere = "";
  for (const path of first) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "fetch";
    link.fetchPriority = "low";
    link.crossOrigin = "anonymous";
    link.href = base + path;
    document.head.append(link);
  }
}
const first = [
  ...["district", "shops", "grounds", "homes"].map((name) => `/district/${name}.bin`),
  ...["zone", "bixiStations", "fuelStations"].map((name) => `/place/${name}.json`),
];
const others = Object.fromEntries(plots.slice(1).map(({ slug, base }) => [slug, base]));
export const earlyScript = `(${askEarly})(${JSON.stringify(others)},${JSON.stringify(first)})`;
