import type { Site } from "../../index.ts";
import { facing, rect, type Finish, type Kit } from "../../kit.ts";

export const granite: Finish = ["limestone", "#aaa79e"];
export const bronze: Finish = ["patina", "#49665b"];
export const dark: Finish = ["metal", "#393937"];
export const front = facing(0, 0);

export function artwork(
  name: string,
  origin: Site["origin"],
  degrees: number,
  radius: number,
  draw: (kit: Kit, base: number) => void,
): Site {
  return { name, origin, degrees, radius, roofs: [], build: (kit) => draw(kit, kit.ground(0, 0)) };
}

export function plinth(k: Kit, base: number, w: number, d: number, h: number, stone = granite) {
  k.slab(front, rect(-w / 2, base - 0.3, w / 2, base + h), -d / 2, d / 2, stone, { back: true });
}

export function box(
  k: Kit,
  x: number,
  w: number,
  y: number,
  top: number,
  back: number,
  face: number,
  material: Finish,
  bevel = 0.012,
) {
  k.slab(front, rect(x - w / 2, y, x + w / 2, top), back, face, material, { back: true, bevel });
}
