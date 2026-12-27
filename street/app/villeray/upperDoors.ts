import type { Drawing } from "./facades";
import { withoutBoxes } from "./shopPortraits.ts";

type Part = NonNullable<Drawing["parts"]>[number];
type Box = Drawing["boxes"][number];

/** A door whose sill is higher than this over the ground needs something to step out on. */
export const upstairs = 1.8;
/** How far a balcony may lie above or below the sill of its door, and beside its frame. */
const level = 0.7,
  beside = 0.15;

/** The doors of a front that nobody could step out of: no balcony, porch, stair or railing before them, and no recess around them. */
export function looseDoors(d: Drawing): Part[] {
  const parts = d.parts ?? [];
  return parts.filter((part) => {
    if (part[0] !== "door") return false;
    const [x, y, z, , h] = part.slice(5) as number[],
      sill = y - h / 2;
    if (sill < upstairs || z < -0.4) return false;
    const by = (at: number, wide: number, high: number) => Math.abs(at - x) < wide / 2 + beside && Math.abs(high - sill) < level;
    return !(
      parts.some((p) => (p[0] === "deck" && by(+p[5], +p[8], +p[6])) || (p[0] === "rail" && by((+p[5] + +p[8]) / 2, Math.abs(+p[5] - +p[8]), Math.min(+p[6], +p[9])))) ||
      d.boxes.some(([at, middle, out, wide, tall, deep]) => out + deep / 2 > 0.45 && by(at, wide, middle + tall / 2)) ||
      d.flight.some((step) => step.some(([at, high]) => by(at, 2.3, high)))
    );
  });
}

/** A window in the place of a door on an upper floor, and the wall below its sill. */
export function asWindow(part: Part, d: Pick<Drawing, "brick" | "surface">): { window: Part; wall: Box } {
  const [x, y, z, w, h, turn, , frame] = part.slice(5) as number[];
  const raised = Math.min(0.85, h * 0.4);
  return {
    window: ["window", 0, 0, 0, 0, x, y + raised / 2, z, w, h - raised, turn, w > 1.05 ? "pair" : "sash", frame] as unknown as Part,
    wall: [x, y - h / 2 + raised / 2, z - 0.14, w, raised, 0.28, d.brick, 0, turn, d.surface ?? 0],
  };
}

/** The same front with a window wherever a door on an upper floor would open onto nothing. */
export function withoutLooseDoors(d: Drawing): Drawing {
  const loose = new Set(looseDoors(d));
  if (!loose.size) return d;
  const gone = new Set<number>(),
    walls: Box[] = [];
  const parts = d.parts!.map((part) => {
    if (!loose.has(part)) return part;
    for (let i = part[1]; i < part[2]; i++) gone.add(i);
    const { window, wall } = asWindow(part, d);
    walls.push(wall);
    return window;
  });
  const kept = withoutBoxes({ ...d, parts }, gone);
  return { ...kept, boxes: [...kept.boxes, ...walls] };
}
