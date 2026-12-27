import * as T from "three";
import type { Drawing } from "./facades";
import type { Face, Point, Roof } from "./geo";
import { frameOf, Panels, surfaceOf, type Opening } from "./panels.ts";
import { numbers, type Thing } from "./roofs.ts";

// What the clay bricks, stones and claddings of the district reflect.
const bricks = [
  "#7d5547",
  "#74493c",
  "#86604e",
  "#6b463b",
  "#8c6a55",
  "#7a5a4d",
  "#6f4a42",
  "#93735c",
  "#80675a",
  "#9a8670",
];
const rearBricks = [
  "#93705c",
  "#8a6857",
  "#9c7f69",
  "#7f6152",
  "#a08a76",
  "#86705f",
  "#8f7a6b",
];
const institutional = ["#8a6a58", "#9b8571", "#7c5548", "#a39682", "#8d7867"];
const claddings = [
  "#b4b2ab",
  "#8e918f",
  "#a59c8b",
  "#c4c0b5",
  "#7a7d7c",
  "#9a8c79",
];

const pick = <V>(list: V[], random: () => number) =>
  list[Math.floor(random() * list.length)];

/** Weathered masonry is never vivid: keeps the hue of a colour and tames the rest. */
export function weathered(color: T.Color | string, most = 0.5) {
  const c = new T.Color(color);
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
  return c.setHSL(
    hsl.h,
    Math.min(hsl.s, most),
    T.MathUtils.clamp(hsl.l, 0.02, 0.62),
  );
}

export type Use = "home" | "shed" | "school" | "works" | "shop" | "tower";
const size = (b: Roof) =>
  Math.abs(
    b.rings[0].reduce((n, [x, z], i, r) => {
      const [u, v] = r[(i + 1) % r.length];
      return n + (x * v - u * z) / 2;
    }, 0),
  );
/** What a building is for, as far as its windows are concerned. */
export function useOf(b: Roof): Use {
  const area = size(b);
  if (b.h < 4.3 && area < 90 && b.use !== "public") return "shed";
  if (b.use === "public") return "school";
  if (b.use === "industrial") return "works";
  if (b.h >= 14 && b.use !== "commercial") return "tower";
  if (b.use === "commercial")
    return b.h < 7.8 && area > 1500 ? "works" : "shop";
  if (b.use === "other" && area > 700)
    return b.h < 8 ? "works" : area > 2500 ? "school" : "tower";
  return "home";
}

export function wallTone(
  b: Roof,
  index: number,
): { color: T.Color; surface: number } {
  const random = numbers(b.id * 3 + index);
  const use = useOf(b);
  if (use === "shed") {
    const roll = random();
    if (roll < 0.26)
      return { color: weathered(pick(rearBricks, random)), surface: 1 };
    // Bare or painted boards, and sheets of metal.
    if (roll < 0.76)
      return {
        color: new T.Color(
          pick(
            ["#7b7063", "#6a6055", "#8a7a66", "#5d3f34", "#4a5a4d", "#6e6a62"],
            random,
          ),
        ),
        surface: surfaceOf("boards"),
      };
    return {
      color: new T.Color(
        pick(["#8e9490", "#7a7d7c", "#8a9698", "#9a8c79", "#6f7f79"], random),
      ),
      surface: surfaceOf(roll < 0.9 ? "panel" : "siding"),
    };
  }
  if (use === "works" && random() < 0.35)
    return {
      color: new T.Color(pick(claddings, random)),
      surface: surfaceOf("panel"),
    };
  const list = use === "home" ? bricks : institutional;
  return {
    color: weathered(pick(list, random)),
    surface: use === "home" ? 1 : 0,
  };
}

/** The back of a home was built of plainer, paler brick than its front. */
export function rearTone(
  front: T.Color,
  seed: number,
): { color: T.Color; surface: number } {
  const random = numbers(seed);
  const roll = random();
  if (roll < 0.1)
    return {
      color: new T.Color(pick(claddings, random)),
      surface: surfaceOf("siding"),
    };
  if (roll < 0.16)
    return {
      color: new T.Color(pick(["#b5ac9b", "#a39a8c", "#c1bbae"], random)),
      surface: surfaceOf("stucco"),
    };
  const color = weathered(front, 0.44)
    .lerp(weathered(pick(rearBricks, random), 0.44), 0.35 + random() * 0.4)
    .multiplyScalar(1 + random() * 0.24);
  return { color, surface: 1 };
}

export type Wall = {
  a: Point;
  b: Point;
  // The way the wall faces.
  out: Point;
  // The ground at its foot and the underside of its coping.
  foot: number;
  top: number;
  // Nothing opens below this level: a lower neighbour covers it.
  clear: number;
  color: T.Color;
  surface: number;
  seed: number;
  // Metres of open ground before it.
  room: number;
  // Metres to the back lane before it, where there is one.
  lane?: number;
};
/** A door in a wall: the middle of its sill, the way it opens and how high that is over the ground at the wall. */
export type Door = { x: number; y: number; z: number; out: Point; rise: number };
const ways: ReadonlySet<Opening> = new Set(["door", "patio", "steel"]);
/** The open ground before the wall of a room on a roof. */
export const onRoof = 3;
const white = ["#d6d5cf", "#cfc7b6"],
  metalFrames = ["#8b8f90", "#33312f", "#a7a294", "#5a4a40"];

/** Metres from the end of a deck to the middle of its post, which stands a little proud of the deck. */
const inset = 0.038;

export class Dresser {
  panels: Panels;
  things: Thing[];
  // Whether what is added belongs to a front that is drawn in full close by.
  borrowed = false;
  /** Every way out through a wall, by its sill. The walls of a room on a roof open on that roof and have none here. */
  doors: Door[];
  constructor(panels: Panels, things: Thing[], doors: Door[] = []) {
    this.panels = panels;
    this.things = things;
    this.doors = doors;
  }
  private open(
    w: Wall,
    u: number,
    y: number,
    wide: number,
    tall: number,
    kind: Opening,
    look: {
      frame?: string;
      leaf?: string;
      style?: number;
      behind?: number;
      surface?: number;
      color?: T.Color;
      lift?: number;
    } = {},
  ) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (
      kind !== "band" &&
      (u - wide / 2 < 0.14 ||
        u + wide / 2 > run - 0.14 ||
        y < w.clear ||
        y + tall > w.top - 0.22)
    )
      return false;
    if (!this.borrowed && w.room !== onRoof && ways.has(kind)) {
      const [x, z] = [0, 1].map((k) => w.a[k] + ((w.b[k] - w.a[k]) * u) / run);
      this.doors.push({ x, y, z, out: w.out, rise: y - w.foot });
    }
    this.panels.add(
      [
        w.a[0] + ((w.b[0] - w.a[0]) * u) / run,
        y,
        w.a[1] + ((w.b[1] - w.a[1]) * u) / run,
      ],
      w.out,
      wide,
      tall,
      kind,
      look.color ?? w.color,
      {
        surface: look.surface ?? w.surface,
        frame: frameOf(look.frame ?? white[0]),
        leaf: look.leaf ? frameOf(look.leaf) : undefined,
        style: look.style ?? 0,
        behind: look.behind ?? 0,
        lift: look.lift,
      },
    );
    return true;
  }
  /** Adds something before the wall: `u` along it, `v` away from it. */
  private stand(
    w: Wall,
    kind: string,
    u: number,
    v: number,
    y: number,
    s: [number, number, number],
    color: string,
    turned = 0,
  ) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const dx = (w.b[0] - w.a[0]) / run,
      dz = (w.b[1] - w.a[1]) / run;
    this.things.push({
      kind,
      x: w.a[0] + dx * u + w.out[0] * v,
      y,
      z: w.a[1] + dz * u + w.out[1] * v,
      // The far side of every shape looks away from the wall.
      turn: Math.atan2(w.out[0], w.out[1]) + turned,
      size: s,
      color,
      ...(this.borrowed && { street: true }),
    });
  }
  private band(
    w: Wall,
    y: number,
    tall: number,
    color: T.Color | string,
    surface: string,
    lift = 0.05,
  ) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (y + tall > w.clear)
      this.open(w, run / 2, y, run, tall, "band", {
        color: new T.Color(color),
        surface: surfaceOf(surface),
        lift,
      });
  }
  private balcony(
    w: Wall,
    u: number,
    y: number,
    wide: number,
    deep: number,
    look: {
      deck: string;
      rail: string;
      posts?: number;
      /** Where the outer rail opens on a stair, along the wall. */
      gaps?: [from: number, to: number][];
    },
  ) {
    this.stand(w, "deck", u, deep / 2, y - 0.16, [wide, 0.16, deep], look.deck);
    let from = u - wide / 2;
    for (const [a, b] of [
      ...(look.gaps ?? []).toSorted((m, n) => m[0] - n[0]),
      [u + wide / 2, Infinity],
    ]) {
      if (a - from > 0.15)
        this.stand(
          w,
          "rail",
          (from + a) / 2,
          deep - 0.04,
          y,
          [a - from, 1, 1],
          look.rail,
        );
      from = Math.max(from, b);
    }
    for (const s of [-1, 1]) {
      this.stand(
        w,
        "rail",
        u + s * (wide / 2 - 0.03),
        deep / 2,
        y,
        [deep, 1, 1],
        look.rail,
        Math.PI / 2,
      );
      if (look.posts)
        this.stand(
          w,
          "post",
          u + s * (wide / 2 - inset),
          deep - 0.06,
          y - look.posts,
          [1, look.posts, 1],
          look.rail,
        );
    }
  }
  /** A small deck outside a gallery, where a stair begins or ends. */
  private landing(
    w: Wall,
    u: number,
    deep: number,
    y: number,
    long: number,
    look: { deck: string; rail: string },
  ) {
    const wide = 0.9;
    this.stand(
      w,
      "deck",
      u,
      deep + wide / 2,
      y - 0.12,
      [long, 0.12, wide],
      look.deck,
    );
    this.stand(w, "rail", u, deep + wide - 0.04, y, [long, 1, 1], look.rail);
    for (const s of [-1, 1])
      this.stand(
        w,
        "post",
        u + s * (long / 2 - inset),
        deep + wide - 0.06,
        w.foot - 0.1,
        [1, y - w.foot + 0.1, 1],
        look.rail,
      );
  }
  /** The back of one home: a kitchen door and gallery on every floor, and windows of every size. */
  rear(w: Wall, galleries: boolean) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    if (run < 1.3 || tall < 2.6) return;
    const random = numbers(w.seed);
    const floors = Math.max(1, Math.round((tall - 0.9) / 3.05));
    const raised = floors > 1 || tall > 4 ? 0.35 + random() * 0.6 : 0.15;
    const floor = (tall - raised - 0.35) / floors;
    const frame =
      random() < 0.72 ? pick(white, random) : pick(metalFrames, random);
    const style = w.surface > 3 ? 3 : random() < 0.75 ? 0 : 1;
    const slots = Math.max(1, Math.round(run / 2.15));
    const step = run / slots;
    const doorAt =
      run > 2.4
        ? Math.floor(random() * slots)
        : slots === 1 && random() < 0.5
          ? 0
          : -1;
    const bath =
      slots > 2
        ? (doorAt + 1 + Math.floor(random() * (slots - 1))) % slots
        : -1;
    const shift = Array.from(
      { length: slots },
      () => (random() - 0.5) * Math.max(0, step - 1.4) * 0.8,
    );
    const wide = Array.from({ length: slots }, () =>
      pick([0.8, 0.9, 1.05, 1.2, 1.5], random),
    );
    const kinds = Array.from({ length: slots }, () =>
      pick<Opening>(["sash", "sash", "slider", "fixed"], random),
    );
    const modern = random() < 0.35;
    this.band(w, w.foot - 0.5, raised + 0.25, "#8c877d", "concrete", 0.03);
    const wood = random() < 0.6;
    const look = {
      deck: wood
        ? pick(["#8d7a63", "#75685a", "#9c8f7d", "#6b4f3d"], random)
        : "#8e908e",
      rail: wood
        ? pick(["#8d7a63", "#d2d0c9", "#7a5c45", "#6b6259"], random)
        : pick(["#2c2e2f", "#c9c8c2", "#4a4d4d"], random),
    };
    const deep = Math.min(w.room - 0.4, 1.5 + random() * 0.9);
    const gallery = galleries && doorAt >= 0 && deep > 1.1 && random() < 0.88;
    // Outer stairs run along the gallery, from a landing at one end to a landing at the other.
    const pace = Math.min(floor * 1.05, Math.max(run - 1.9, 0)),
      landing = 0.85;
    const stairs =
      gallery && floors > 1 && pace > floor * 0.72 && w.room > deep + 1.4;
    const span = Math.min(
      run - 0.2,
      Math.max(stairs ? pace + 1.3 : 2.4, run * (0.45 + random() * 0.5)),
    );
    const half = Math.max(span / 2, stairs ? pace / 2 + landing : 0) + 0.05;
    const heart = T.MathUtils.clamp((doorAt + 0.5) * step, half, run - half);
    // The steps from the lowest floor lead away from the wall, and its gallery leaves them room.
    const steps = raised * 1.4,
      low = Math.min(deep, w.room - steps - 0.05),
      porched = low > 0.7;
    // The way down points along the wall or against it.
    const down = random() < 0.5 ? 1 : -1;
    for (let j = 0; j < floors; j++) {
      const y = w.foot + raised + j * floor;
      for (let i = 0; i < slots; i++) {
        const u = (i + 0.5) * step + shift[i];
        const behind = Math.floor(random() * 6);
        if (i === doorAt) {
          const wide = modern && step > 2.05;
          const look = wide
            ? { frame, behind: random() < 0.5 ? 0 : 3, style }
            : { frame: random() < 0.6 ? frame : "#6f7f79", behind: random() < 0.4 ? 1 : 0, style };
          // Up there it takes a gallery to step out on.
          if (j && !(gallery && Math.abs(u - heart) < span / 2)) this.open(w, u, y + 0.67, Math.min(1.05, step - 0.3), 1.45, "sash", { frame, behind, style });
          else if (wide) this.open(w, u, y, Math.min(1.8, step - 0.3), 2.08, "patio", look);
          else this.open(w, u, y, 0.88, 2.06, "door", look);
        } else if (i === bath) {
          if (random() < 0.92)
            this.open(
              w,
              u,
              y + 1.35,
              0.6,
              random() < 0.5 ? 0.7 : 0.95,
              "fixed",
              { frame, behind: 4, style },
            );
        } else if (random() < 0.93) {
          const h = wide[i] > 1.1 ? 1.15 : 1.45;
          this.open(
            w,
            u,
            y + 2.12 - h,
            Math.min(wide[i], step - 0.3),
            h,
            wide[i] > 1.1 ? "slider" : kinds[i],
            { frame, behind, style },
          );
        }
      }
      if (gallery && (j > 0 || raised > 0.5)) {
        const porch = heart - down * (span / 2 - 0.5);
        // The upper end of the stair that leaves here, and the lower end of the one that arrives.
        const ends = !stairs
          ? []
          : [...(j ? [-down] : []), ...(j && j < floors - 1 ? [down] : [])].map(
              (side) => heart + side * (pace / 2 + landing / 2),
            );
        if (j || porched) this.balcony(w, heart, y - 0.02, span, j ? deep : low, {
          ...look,
          // Where the lowest gallery ends before this one, or there is none, its posts go down to the ground.
          posts: j === 1 && (low < deep || raised <= 0.5) ? floor + raised : j ? floor : raised,
          gaps: j
            ? ends.map((u) => [u - landing / 2, u + landing / 2])
            : [[porch - 0.45, porch + 0.45]],
        });
        for (const u of ends) this.landing(w, u, deep, y - 0.02, landing, look);
        if (!j && w.room > steps + 0.05)
          this.stand(
            w,
            "flight",
            porched ? porch : (doorAt + 0.5) * step + shift[doorAt],
            (porched ? low : 0) + steps / 2,
            w.foot,
            [0.9, raised, steps],
            look.deck,
          );
        if (j && stairs) {
          // The last flight reaches the ground, whatever the height of the lowest floor.
          const foot = j > 1 ? y - floor - 0.02 : w.foot - 0.1;
          const along =
            w.out[1] * (w.b[0] - w.a[0]) - w.out[0] * (w.b[1] - w.a[1]);
          this.stand(
            w,
            "flight",
            heart,
            deep + 0.45,
            foot,
            [0.8, y - 0.02 - foot, pace],
            look.rail,
            (down * Math.sign(along) * Math.PI) / 2,
          );
        }
      }
    }
    if (raised > 0.55)
      for (let i = 0; i < slots; i++)
        if (i !== doorAt && random() < 0.5)
          this.open(w, (i + 0.5) * step, w.foot + 0.12, 0.75, 0.42, "slider", {
            frame,
            style: 3,
          });
    if (galleries && run > 5)
      this.stand(
        w,
        "pipe",
        random() < 0.5 ? 0.16 : run - 0.16,
        0.07,
        w.foot,
        [1, tall - 0.1, 1],
        pick(["#c9c8c1", "#8d8f8d", "#5a4a40"], random),
      );
  }
  /** A side wall: often blind, otherwise a few windows above each other. */
  side(w: Wall) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    if (run < 2.6 || tall < 2.8) return;
    const random = numbers(w.seed);
    const floors = Math.max(1, Math.round((tall - 0.9) / 3.05)),
      floor = (tall - 0.8) / floors;
    if (w.room < 1.3 && random() < 0.6) return;
    const slots = Math.max(1, Math.round(run / 3.6));
    const frame = pick(white, random);
    for (let i = 0; i < slots; i++) {
      if (random() < 0.42) continue;
      const wide = pick([0.6, 0.8, 0.95, 1.1], random),
        h = wide < 0.7 ? 0.8 : 1.4,
        u = ((i + 0.3 + random() * 0.4) * run) / slots;
      for (let j = 0; j < floors; j++)
        if (random() < 0.9)
          this.open(
            w,
            u,
            w.foot + 0.6 + j * floor + 2.1 - h,
            wide,
            h,
            wide < 0.7 ? "fixed" : "sash",
            {
              frame,
              behind: Math.floor(random() * 6),
              style: w.surface > 3 ? 3 : 0,
            },
          );
    }
  }
  /** One wall of a room on a roof: homes open onto a terrace, machines only need a door. */
  rooftop(w: Wall, way: boolean, home: boolean) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const random = numbers(w.seed);
    const frame = pick(metalFrames, random);
    const tall = Math.min(2.05, w.top - w.foot - 0.45);
    if (run < 1.4 || tall < 1.6) return;
    if (!home) {
      if (way)
        this.open(w, run * 0.3, w.foot + 0.04, 0.92, tall, "steel", {
          frame: "#6f7476",
          style: 3,
        });
      else if (run > 3 && random() < 0.6)
        this.open(w, run / 2, w.foot + 0.9, 1.3, 0.8, "louvre", {
          frame: "#6f7476",
          style: 3,
        });
      return;
    }
    if (way) {
      const wide = Math.min(2.4, run - 0.5);
      this.open(w, run / 2, w.foot + 0.04, wide, tall, "patio", {
        frame,
        behind: 3,
        style: 3,
      });
      if (run > wide + 2.6)
        for (const u of [0.9, run - 0.9])
          this.open(w, u, w.foot + 0.85, 0.85, tall - 0.8, "sash", {
            frame,
            style: 3,
          });
    } else if (run > 2.4 && random() < 0.75) {
      const n = Math.max(1, Math.floor(run / 3));
      for (let i = 0; i < n; i++)
        this.open(
          w,
          ((i + 0.5) * run) / n,
          w.foot + 0.85,
          1.1,
          tall - 0.8,
          "slider",
          {
            frame,
            style: 3,
          },
        );
    }
  }
  /** One long side of a garage or shed. */
  shed(w: Wall, gate: boolean) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const random = numbers(w.seed);
    const tall = w.top - w.foot;
    if (tall < 2.2) return;
    if (gate && run > 2.7) {
      const n = run > 6.2 ? 2 : 1;
      for (let i = 0; i < n; i++)
        this.open(
          w,
          ((i + 0.5) * run) / n,
          w.foot + 0.03,
          Math.min(2.6, run / n - 0.5),
          Math.min(2.15, tall - 0.35),
          "garage",
          {
            frame: pick(
              ["#d6d5cf", "#cfc7b6", "#8b8f90", "#5a4a40", "#7c5742"],
              random,
            ),
            style: 3,
          },
        );
    } else if (run > 2 && random() < 0.6)
      this.open(
        w,
        run * (0.3 + random() * 0.4),
        w.foot + 0.05,
        0.85,
        Math.min(2.02, tall - 0.3),
        "steel",
        {
          frame: pick(["#8b8f90", "#d6d5cf", "#5b2a25", "#2f4a45"], random),
          style: 3,
        },
      );
    else if (run > 2.4)
      this.open(w, run / 2, w.foot + 1.2, 0.8, 0.6, "slider", { style: 3 });
  }
  /** Classrooms: wide windows in regular bays between strong floor lines. */
  school(w: Wall, front: boolean) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    const random = numbers(w.seed - (w.seed % 97));
    if (tall < 2.8) return;
    this.band(w, w.foot - 0.6, 1.25, "#9a958a", "concrete");
    this.band(w, w.top - 0.42, 0.4, "#aaa598", "concrete", 0.06);
    const floors = Math.max(1, Math.round((tall - 1) / 3.6)),
      floor = (tall - 1) / floors;
    const bay = 2.9 + random() * 1.3,
      wide = bay * (0.6 + random() * 0.24),
      h = Math.min(floor * 0.62, 2.1);
    const frame = pick(metalFrames, random),
      kind = pick<Opening>(["grid", "pair", "grid", "slider"], random);
    const lines = random() < 0.7;
    const bays = Math.floor((run - 0.5) / bay);
    const entry = front && bays > 2 ? Math.floor(bays / 2) : -1;
    for (let j = 0; j < floors; j++) {
      const y = w.foot + 0.75 + j * floor;
      if (lines && j)
        this.band(w, y - 0.12, 0.24, "#a19b8e", "concrete", 0.035);
      for (let i = 0; i < bays; i++) {
        const u = run / 2 + (i - (bays - 1) / 2) * bay;
        if (i === entry && !j) {
          this.open(
            w,
            u,
            w.foot + 0.12,
            Math.min(2.6, bay * 0.8),
            2.6,
            "shop",
            { frame: "#33312f", style: 1 },
          );
          this.stand(
            w,
            "deck",
            u,
            1,
            w.foot + 2.95,
            [bay * 1.15, 0.22, 2],
            "#8f8f8b",
          );
          this.stand(
            w,
            "deck",
            u,
            0.9,
            w.foot - 0.2,
            [bay, 0.32, 1.8],
            "#a19c92",
          );
        } else
          this.open(w, u, y + 0.75, wide, h, kind, {
            frame,
            behind: Math.floor(numbers(w.seed + i * 7 + j)() * 3),
            style: 1,
          });
      }
    }
  }
  /** Workshops and warehouses: high windows, loading doors and long blank stretches. */
  works(w: Wall, front: boolean) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    const random = numbers(w.seed);
    if (tall < 2.8) return;
    this.band(w, w.foot - 0.6, 1.1, "#8f8b82", "concrete");
    this.band(
      w,
      w.top - 0.32,
      0.3,
      pick(["#6f7271", "#8f9290", "#55585a"], random),
      "panel",
      0.06,
    );
    const bay = 5.2 + random() * 1.6,
      bays = Math.floor((run - 0.6) / bay);
    const frame = pick(metalFrames, random);
    const floors = Math.max(1, Math.round((tall - 0.8) / 4)),
      floor = (tall - 0.6) / floors;
    const docks = !front && random() < 0.5 && w.room > 6;
    for (let j = 0; j < floors; j++)
      for (let i = 0; i < bays; i++) {
        const u = run / 2 + (i - (bays - 1) / 2) * bay,
          y = w.foot + j * floor,
          roll = random();
        if (!j && docks && roll < 0.42) {
          this.open(
            w,
            u,
            w.foot + 0.05,
            3.1,
            Math.min(3.4, floor - 0.6),
            "garage",
            {
              frame: pick(["#8b8f90", "#d6d5cf", "#a7a294"], random),
              style: 3,
            },
          );
          // The roof over a loading door is no use where the lane begins right there.
          if ((w.lane ?? 10) > 1.2) this.stand(
            w,
            "deck",
            u,
            0.6,
            w.foot + Math.min(3.7, floor - 0.2),
            [3.8, 0.12, 1.2],
            "#6d7071",
          );
        } else if (!j && front && i === Math.floor(bays / 2)) {
          this.open(w, u, w.foot + 0.1, 3, Math.min(2.7, floor - 0.6), "shop", {
            frame: "#33312f",
            style: 1,
          });
          this.stand(
            w,
            "deck",
            u,
            0.8,
            w.foot + 3,
            [3.9, 0.25, 1.6],
            "#7b7e7e",
          );
        } else if (!j && roll > 0.93)
          this.open(w, u, w.foot + 0.08, 0.95, 2.1, "steel", {
            frame: "#8b8f90",
            style: 3,
          });
        else if (roll < (front ? 0.95 : 0.6))
          this.open(
            w,
            u,
            y + Math.max(1, floor * 0.36),
            bay * 0.68,
            Math.min(1.7, floor * 0.42),
            "grid",
            { frame, style: 1 },
          );
      }
  }
  /** Shops below, offices or homes above. */
  shop(w: Wall, front: boolean) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    const random = numbers(w.seed);
    if (tall < 2.8) return;
    const ground = Math.min(4, tall - 0.3);
    const floors = Math.max(0, Math.round((tall - ground - 0.3) / 3.3)),
      floor = floors ? (tall - ground - 0.3) / floors : 0;
    this.band(w, w.foot - 0.6, 0.95, "#8f8b82", "concrete", 0.03);
    this.band(w, w.top - 0.34, 0.32, "#8d8b84", "concrete", 0.06);
    const bay = 3.2 + random() * 0.9,
      bays = Math.max(1, Math.floor((run - 0.4) / bay));
    const frame = pick(metalFrames, random);
    if (front)
      this.band(
        w,
        w.foot + ground - 0.75,
        0.6,
        pick(["#3f4c4a", "#6a3a32", "#50545a", "#8d8b84", "#2e3336"], random),
        "panel",
        0.08,
      );
    for (let i = 0; i < bays; i++) {
      const u = run / 2 + (i - (bays - 1) / 2) * bay;
      if (front)
        this.open(
          w,
          u,
          w.foot + 0.08,
          Math.min(bay - 0.4, run - 0.4),
          ground - 1,
          "shop",
          { frame, style: 1 },
        );
      else if (random() < 0.3)
        this.open(w, u, w.foot + 0.1, 0.95, 2.1, "steel", {
          frame: "#8b8f90",
          style: 3,
        });
      if (!front && random() < 0.35) continue;
      for (let j = 0; j < floors; j++)
        this.open(
          w,
          u,
          w.foot + ground + j * floor + 0.85,
          Math.min(bay * 0.62, run - 0.5),
          Math.min(1.6, floor - 1.2),
          "slider",
          { frame, behind: Math.floor(random() * 6), style: 1 },
        );
    }
  }
  /** Apartment blocks: the same floor many times, with stacks of balconies. */
  tower(w: Wall) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    const random = numbers(w.seed - (w.seed % 97));
    if (run < 2 || tall < 3) return;
    const floors = Math.max(1, Math.round((tall - 0.6) / 2.85)),
      floor = (tall - 0.6) / floors;
    const bay = 3 + random() * 0.7,
      bays = Math.max(1, Math.floor((run - 0.5) / bay));
    const every = 3 + Math.floor(random() * 2),
      first = Math.floor(random() * every);
    const frame = pick([...metalFrames, white[0]], random),
      rail = pick(["#c9c8c2", "#3a3d3e", "#8b8f90"], random);
    const slabs = random() < 0.6;
    this.band(w, w.foot - 0.6, 1, "#8f8b82", "concrete");
    this.band(w, w.top - 0.35, 0.33, "#a19c90", "concrete", 0.06);
    for (let j = 0; j < floors; j++) {
      const y = w.foot + 0.45 + j * floor;
      if (slabs && j) this.band(w, y - 0.2, 0.2, "#aaa598", "concrete", 0.035);
      for (let i = 0; i < bays; i++) {
        const u = run / 2 + (i - (bays - 1) / 2) * bay,
          behind = Math.floor(numbers(w.seed + i * 11 + j * 3)() * 6);
        if (run > 7 && i % every === first && w.room > 2.4) {
          this.open(w, u, y, Math.min(2.2, bay - 0.4), 2.1, "patio", {
            frame,
            behind,
            style: 3,
          });
          if (j)
            this.balcony(w, u, y - 0.02, bay - 0.25, 1.45, {
              deck: "#a19c92",
              rail,
            });
        } else
          this.open(w, u, y + 0.8, Math.min(1.7, run - 0.5), 1.3, "slider", {
            frame,
            behind,
            style: 1,
          });
      }
    }
  }
  /** The street side of a home that no photograph shows. */
  street(w: Wall) {
    const run = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const tall = w.top - w.foot;
    const random = numbers(w.seed);
    if (run < 1.2 || tall < 2.6) return;
    const floors = Math.max(1, Math.round((tall - 0.9) / 3.1)),
      floor = (tall - 1.1) / floors;
    const slots = Math.max(1, Math.round(run / 2.3)),
      step = run / slots,
      door = run > 2 ? (random() < 0.5 ? 0 : slots - 1) : -1;
    const frame = pick(white, random);
    this.band(w, w.foot - 0.5, 0.95, "#97928a", "concrete", 0.04);
    this.band(
      w,
      w.top - 0.4,
      0.3,
      pick(["#8d8574", "#5b4c40", "#a39d90", "#4e5a55"], random),
      "concrete",
      0.12,
    );
    for (let j = 0; j < floors; j++) {
      const y = w.foot + 0.5 + j * floor;
      for (let i = 0; i < slots; i++) {
        const u = (i + 0.5) * step;
        if (i === door) {
          const leaf = pick(["#5b2a25", "#2f4a45", "#d6d5cf", "#5a4a40"], random),
            balcony = w.room > 2.2;
          // Without room for a balcony it is a window like the others up there.
          if (j && !balcony) this.open(w, u, y + 0.75, Math.min(1.15, step - 0.35), 1.6, "sash", { frame, behind: 1, style: 1 });
          else this.open(w, u, y, 0.95, 2.15, "door", { frame: leaf, behind: j ? 1 : 0, style: 1 });
          if (j && balcony)
            this.balcony(
              w,
              T.MathUtils.clamp(u, 1.4, Math.max(1.4, run - 1.4)),
              y - 0.02,
              Math.min(run - 0.2, 2.7),
              1.35,
              { deck: "#928c80", rail: frame },
            );
          else if (!j && w.room > 1.6)
            this.stand(w, "flight", u, 0.5, w.foot, [1.4, 0.5, 0.9], "#a19c92");
        } else
          this.open(w, u, y + 0.75, Math.min(1.15, step - 0.35), 1.6, "sash", {
            frame,
            behind: Math.floor(random() * 6),
            style: 1,
          });
      }
    }
  }
  /**
   * What a drawn front shows from far away: its openings and balconies as they were read.
   * A borrowed front stays there up close, between the plain wall and the windows drawn in full.
   */
  drawn(d: Drawing, w: Wall, balconies: boolean) {
    const back = balconies ? 0.04 : 0;
    const run = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
    const wall = { ...w, a: d.a, b: d.b };
    const base = w.foot;
    this.borrowed = balconies;
    const windows = (d.parts ?? []).filter(
      (p) => p[0] === "window" || p[0] === "door",
    );
    const decks = (d.parts ?? []).filter((p) => p[0] === "deck");
    const show = (
      x: number,
      y: number,
      wide: number,
      tall: number,
      door: boolean,
      frame: string,
      n: number,
      leaf?: string,
      long = false,
    ) => {
      // Drawings count from the middle of the front towards its first corner.
      const u = run / 2 - x;
      const kind: Opening = door
        ? wide > 1.5
          ? "patio"
          : "door"
        : wide > 1.25
          ? tall > wide
            ? "pair"
            : "slider"
          : "sash";
      this.open(
        { ...wall, clear: -Infinity, top: Infinity },
        u,
        base + y - tall / 2,
        wide,
        tall,
        kind,
        {
          frame,
          leaf,
          // A pane down to the floor shows as such.
          behind: long ? 1 : (n * 7 + Math.abs(w.seed)) % 6,
          style: 1,
          lift: 0.045 - back,
        },
      );
    };
    if (windows.length)
      windows.forEach((p, n) =>
        show(
          Number(p[5]),
          Number(p[6]),
          Number(p[8]),
          Number(p[9]),
          p[0] === "door",
          String(p[12] ?? white[0]),
          n,
          p[0] === "door" ? String(p[13] ?? p[12] ?? white[0]) : undefined,
          p[0] === "door" && ["long", "full", "grid"].includes(String(p[14])),
        ),
      );
    else
      d.boxes.forEach(([x, y, z, wide, tall, deep], n) => {
        if (
          deep < 0.15 &&
          z < 0.2 &&
          wide > 0.4 &&
          tall > 0.5 &&
          wide * tall < 14
        )
          show(x, y, wide, tall, tall > 1.9 && wide < 1.3, white[0], n);
      });
    for (const [l, r, bottom, top, tint] of d.wall)
      if (tint && tint !== d.brick && (r - l) * (top - bottom) > 1.2)
        this.open(
          { ...wall, clear: -Infinity },
          run / 2 - (l + r) / 2,
          base + bottom,
          r - l,
          top - bottom,
          "band",
          { color: weathered(tint, 0.6), lift: 0.03 - back },
        );
    if (balconies)
      for (const p of decks) {
        const [x, y, , wide] = p.slice(5) as number[];
        const deep = Number(p[11]);
        if (y < 1.6 || !(wide > 0.8) || !(deep > 0.5)) continue;
        this.balcony(wall, run / 2 - x, base + y, wide, Math.min(2, deep), {
          deck: "#8f897e",
          rail: d.iron,
        });
      }
  }
}
export type { Face };
