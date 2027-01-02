import type { Drawing } from "./facades";
import type { Face } from "./geo";
import { clearOpenings } from "./openings.ts";

type Parts = NonNullable<Drawing["parts"]>;
// Many homes stand on a lot no wider than a room. One part of the front carries
// the windows, and a second one, usually set back, carries the doors.
// The long side of a corner home has narrower windows.
export type Role = "windows" | "doors" | "side";
export type Narrow = {
  like: Drawing;
  // The brick the photos show, where it differs from that home.
  seen?: Face["seen"];
  role: Role;
  room: number;
};

const storey = 3.4;
const look = (d: Drawing, kind: string) => d.parts?.find((p) => p[0] === kind);

// A narrow stretch of front in the materials of the home it belongs to.
export function narrow(
  { like, role, room }: Narrow,
  name: string,
  a: [number, number],
  b: [number, number],
  height: number,
): Drawing {
  const width = Math.hypot(a[0] - b[0], a[1] - b[1]),
    half = width / 2;
  const frame = String(look(like, "window")?.[12] ?? "#e8e2d6");
  const door = like.parts?.find((p) => p[0] === "door" && p[11] !== "slider"),
    head = look(like, "head"),
    rail = look(like, "rail"),
    deck = look(like, "deck"),
    cap = look(like, "cap");
  const wall: Drawing["wall"] = [],
    boxes: Drawing["boxes"] = [[0, 0.18, 0.01, width, 0.36, 0.04, "#928373"]],
    rods: Drawing["rods"] = [],
    parts: Parts = [];
  const floors = Math.max(1, Math.round((height - 0.5) / storey));
  const raised = role === "doors" && room > 1.6 ? 0.54 : 0.18;
  const tall = (height - 0.45 - raised) / floors;
  const balcony = Math.min(1.3, room - 0.5);

  const opening = (kind: string, u: number, foot: number, w: number, h: number, ...rest: (string | number)[]) => {
    const at = boxes.length,
      y = foot + h / 2;
    boxes.push([u, y, -0.14, w, h, 0.06, kind === "door" ? String(rest[2]) : "#36424a"]);
    parts.push([kind, at, at + 1, 0, 0, u, y, 0, w, h, 0, ...rest]);
    if (head && width > w + 0.5)
      parts.push(["head", 0, 0, 0, 0, u, foot + h, 0, w, h, 0, ...head.slice(11)]);
  };
  const railing = (p: [number, number, number], q: [number, number, number]) => {
    const at = rods.length,
      color = String(rail?.[12] ?? like.iron),
      high = Math.max(0.95, Number(rail?.[11] ?? 1)),
      style = rail?.[13] && rail[13] !== "none" ? rail[13] : "plain";
    rods.push([[p[0], p[1] + high, p[2]], [q[0], q[1] + high, q[2]], 0.04, color]);
    parts.push(["rail", 0, 0, at, at + 1, ...p, ...q, high, color, style]);
  };

  // Rows of openings: their middles, width and height above the floor they serve.
  let from = 0;
  for (let i = 0; i < floors; i++) {
    const floor = raised + i * tall;
    const doors = role === "doors" && width >= 1.25 && (i === 0 || balcony >= 0.8);
    const count = doors ? (width >= 2.3 ? 2 : 1) : width >= 1.35 ? 1 : 0;
    if (!count) continue;
    const w = doors ? 0.9 : Math.min(role === "side" ? 0.95 : 2.2, Math.max(0.75, width * 0.58));
    const h = Math.min(doors ? 2.35 : 1.75, tall - 0.6);
    const foot = doors ? floor : floor + Math.min(0.75, tall - h - 0.3);
    const step = Math.min(1.5, width / 2);
    const middles = count === 1 ? [0] : [-step / 2, step / 2];
    wall.push([-half, half, from, foot]);
    let edge = -half;
    for (const u of middles) {
      wall.push([edge, u - w / 2, foot, foot + h]);
      edge = u + w / 2;
      // Above a pair of doors, one leads out and the other is a window.
      if (doors && i > 0 && u > 0) {
        wall.push([u - w / 2, u + w / 2, foot, foot + 0.75]);
        opening("window", u, foot + 0.75, w, h - 0.75, "sash", frame);
      } else if (doors)
        opening("door", u, foot, w, h, ...(door?.slice(11, 14) ?? ["glazed", frame, "#4a3a30"]));
      else
        opening("window", u, foot, w, h, w > 1.75 ? "triple" : w > 1.05 ? "pair" : "sash", frame);
    }
    wall.push([edge, half, foot, foot + h]);
    from = foot + h;
    if (doors && i > 0) {
      const at = boxes.length,
        wide = width - 0.06,
        color = String(deck?.[12] ?? "#8d7a66");
      boxes.push([0, floor - 0.11, balcony / 2, wide, 0.18, balcony, color]);
      parts.push(["deck", at, at + 1, 0, 0, 0, floor - 0.02, 0, wide, 0.18, 0, balcony, color, ...(deck?.slice(13) ?? [])]);
      const [l, r, y, z] = [-wide / 2 + 0.03, wide / 2 - 0.03, floor, balcony - 0.04];
      railing([l, y, 0.02], [l, y, z]);
      railing([l, y, z], [r, y, z]);
      railing([r, y, z], [r, y, 0.02]);
    }
  }
  wall.push([-half, half, from, height]);

  let path: number | undefined;
  if (role === "doors" && width >= 1.25) {
    // A landing at the sill, then steps down to the yard while there is room.
    const wide = Math.min(width - 0.1, width >= 2.3 ? 2.4 : 1.4);
    const risers = Math.round(raised / 0.18),
      landing = room > 1.6 ? 0.9 : 0.3;
    const concrete = 10;
    boxes.push([0, raised / 2 - 0.01, landing / 2, wide, raised - 0.02, landing, "#aba292", 0, 0, concrete]);
    for (let i = 1; i < risers; i++) {
      const y = raised - i * 0.18;
      boxes.push([0, y / 2, landing + 0.28 * (i - 0.5), wide, y, 0.28, "#aba292", 0, 0, concrete]);
    }
    const foot = landing + 0.28 * (risers - 1);
    if (room > foot + 0.3) {
      path = boxes.length;
      boxes.push([0, -0.01, foot + 0.9, Math.min(1.3, wide), 0.03, 1.8, "#b3ac9c"]);
    }
  }
  parts.push(["cap", 0, 0, 0, 0, 0, height + 0.03, 0, width, 0.07, 0, ...(cap?.slice(11) ?? ["#b7b4a7"])]);
  return clearOpenings({
    name,
    roof: like.roof,
    a,
    b,
    height,
    brick: like.brick,
    iron: like.iron,
    surface: like.surface,
    path,
    wall: wall.filter(([l, r, low, high]) => r - l > 0.001 && high - low > 0.001),
    boxes,
    rods,
    flight: [],
    parts,
  });
}
