import { pack } from "./freight.ts";
import type { Heights } from "./grid.ts";
import type { PainterTasks } from "./roadworks.ts";
import { pavementHeight } from "./slabs.ts";
import { marksIn, type Marked } from "./streetMarks.ts";
import { serve } from "./tasks.ts";

let data: Marked, heights: Heights;
serve<PainterTasks>({
  async open(marked, { numbers, middle, cells }) {
    data = marked;
    heights = Object.assign(numbers as unknown as number[], { middle, cells });
    return [undefined];
  },
  async paint(squares) {
    const { load, transfer } = pack(marksIn(data, (x, z) => pavementHeight(heights, x, z), new Set(squares)));
    return [load, transfer];
  },
});
