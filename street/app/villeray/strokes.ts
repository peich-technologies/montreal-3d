/** What the last number of a stroke says. From "sharrow" on, all but the lines are symbols. */
export const paints = [
  "white",
  "yellow",
  "sharrow",
  "blue",
  "green",
  "surface",
  "bicycle",
  "diamond",
  "arrow",
  "turn",
  "path",
  "ground",
] as const;
const symbols: ReadonlySet<string> = new Set(["sharrow", "bicycle", "diamond", "arrow", "turn"]);
/** Whether a stroke of that paint is a symbol, which has one place, a heading and a size. */
export const isSymbol = (paint: number) => symbols.has(paints[paint]);
