import { arch, facing, between, reach, rect, type Finish, type Frame, type Kit, type P2 } from "../../kit.ts";
import { flatRoof, saddle, masonry, steps, type Dressing, type Light } from "../../parts.ts";

export const stone: Finish = ["limestone", "#c9c1b1"];
export const buff: Finish = ["ashlar", "#dfd3bc"];
export const grey: Finish = ["rockface", "#968f87"];
export const gravel: Finish = ["gravel", "#686764"];
export const zinc: Finish = ["metal", "#979e9f"];
export const iron: Finish = ["paint", "#393935"];
export const oak: Finish = ["boards", "#5c392e"];
export const glass: Finish = ["glass", "#38464d"];
export const sashes: Dressing = { frame: iron, glass, sill: stone, depth: 0.21 };

export const centres = (n: number, spacing: number, mid = 0) =>
  Array.from({ length: n }, (_, i) => mid + spacing * (i - (n - 1) / 2));

export function lights(xs: number[], ys: number[], w: number, h: number, style: Omit<Light, "at"> = {}): Light[] {
  return ys.flatMap(y => xs.map((x): Light => ({ at: [x, y, w, h], ...style })));
}

export function trim(kit: Kit, wall: Frame, lights: Light[], width = 0.23, finish = stone) {
  if (kit.far) return;
  for (const { at, head } of lights)
    kit.band(wall, arch(...at, head ?? "flat", kit.sides(14)), 0, width, 0, 0.14, finish, { closed: true, bevel: 0.016 });
}

// The risers span from the threshold to the local sidewalk, even on a sloping street.
export function entry(kit: Kit, wall: Frame, x: number, w: number, h: number, rise = 0.35, apron = w + 0.5,
  head: Light["head"] = "flat", wood = oak): Light {
  const [u, , v] = wall.at(x, 0, 0.65 + rise * 1.7);
  const y = kit.ground(u, v) + rise;
  const n = Math.max(1, Math.round(rise / 0.17));
  kit.block(wall, x, apron, y - rise - 1, y, -0.03, 0.67, stone);
  steps(kit, wall.move(0, 0, 0.66), x - apron / 2, x + apron / 2, y, n, rise / n, 0.29, stone);
  return { at: [x, y, w, h], head, door: { leaves: w > 1.5 ? 2 : 1, wood, lights: 0.6 }, transom: Math.max(0, h - 2.4) };
}

type Elevation = (wall: Frame, width: number, i: number) => Light[];

// Each edge has its own centred frame. Deep returns stay part of the plan.
export function wing(kit: Kit, plan: P2[], top: number, finish: Finish, bays: Elevation,
  { dress = sashes, coping = stone, roof = gravel, base = -4 } = {}) {
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length], width = reach(p, q);
    const wall = between(p, q).move(width / 2, 0);
    masonry(kit, wall, rect(-width / 2, base, width / 2, top), finish, bays(wall, width, i), dress);
  });
  flatRoof(kit, plan, top, roof, coping, { thick: 0.21, parapet: 0.32 });
}

/** The longitudinal section follows the spine of a nave, from the apse to the front. */
export function nave(kit: Kit, x: number, half: number, back: number, front: number, eave: number, ridge: number,
  stonework: Finish, roof: Finish, windows: Light[], sideLights: Light[]) {
  const section: P2[] = [[-half, -4], [half, -4], [half, eave], [0, ridge], [-half, eave]];
  const wall = facing(x, front);
  masonry(kit, wall, section, stonework, windows, { ...sashes, frame: stone });
  kit.panel(facing(x, back, 180), section, stonework);
  const d = (front - back) / 2;
  for (const s of [-1, 1]) {
    const side = facing(x + s * half, front - d, s * 90);
    masonry(kit, side, rect(-d, -4, d, eave), stonework, sideLights, { ...sashes, frame: stone });
    kit.block(side, 0, d * 2, eave - .33, eave, -.03, .23, stone);
  }
  saddle(kit, wall, half, eave, ridge, back - front - .16, .17, roof, { over: .16, seams: .91 });
}
