import { sidewalkRise } from "../../../slabs.ts";
import type { Site } from "../../index.ts";
import { circle, facing, rect, type Finish, Frame, type Kit } from "../../kit.ts";
import { letters } from "../../parts.ts";

export const ivory = "#fff1d1",
  coal = "#242329",
  brass = "#ebb453";
const finish = (ink: string | Finish): Finish => (typeof ink === "string" ? ["paint", ink] : ink);

/** A measured stretch of wall. x goes from left to right, y from the local pavement up. */
export class Front {
  kit: Kit;
  frame: Frame;
  constructor(kit: Kit, frame: Frame) {
    this.kit = kit;
    this.frame = frame;
  }
  turn(x: number, depth: number, angle: number) {
    return new Front(this.kit, this.frame.move(x, 0, depth).turn(angle));
  }
  box(l: number, r: number, bottom: number, top: number, color: string | Finish, depth = 0.19, back = 0) {
    this.kit.block(this.frame, (r + l) / 2, r - l, bottom, top, back, depth, finish(color), 0);
  }
  disk(x: number, y: number, radius: number, color: string, depth: number, back = depth - 0.01) {
    this.kit.slab(this.frame, circle(x, y, radius, this.kit.sides(24)), back, depth, finish(color), {
      bevel: 0,
    });
  }
  label(text: string, x: number, y: number, height: number, color: string, depth: number, width = 0.84) {
    if (!this.kit.fine && height < 0.22) return;
    letters(this.kit, this.frame, text, x, y, height, depth, finish(color), { width, spacing: 0.22 });
  }
  pane(l: number, r: number, sill: number, top: number, trim: string, columns = 1, rows = 1, depth = 0.115) {
    this.kit.glazing(this.frame, rect(l, sill, r, top), depth, {
      frame: ["metal", trim],
      columns,
      rows,
      glass: ["glass", "#30434a"],
    });
  }
  door(l: number, r: number, top: number, trim: string, knee = 0.23) {
    const [x, y, z] = this.frame.at((l + r) / 2, 0, 0.21);
    const step = this.kit.ground(x, z) + sidewalkRise - y;
    this.box(l, r, step - 0.17, top, trim, 0.111);
    this.pane(l + 0.035, r - 0.035, knee + step, top - 0.04, trim, 1, 1, 0.122);
    if (this.kit.fine) {
      this.box(l + 0.14, l + 0.17, step + 0.82, step + 1.27, ["metal", "#cbcac0"], 0.206, 0.122);
      this.box(l, r, step - 0.116, step + 0.045, ["metal", "#afa699"], 0.21, 0.12);
    }
  }
  awning(l: number, r: number, hem: number, rise: number, reach: number, color: string) {
    const side = this.frame.move(l, 0, 0).turn(90);
    this.kit.slab(
      side,
      [
        [-0.14, hem + rise],
        [-reach, hem + 0.19],
        [-reach, hem],
        [-reach + 0.05, hem],
        [-reach + 0.05, hem + 0.15],
        [-0.14, hem + rise - 0.05],
      ],
      0,
      r - l,
      finish(color),
      { bevel: 0, back: true },
    );
    const pitch = Math.atan2(reach - 0.14, rise - 0.19);
    const up = this.frame.dir(0, Math.cos(pitch), -Math.sin(pitch));
    const outward = this.frame.dir(0, Math.sin(pitch), Math.cos(pitch));
    const edge = this.frame.at((l + r) / 2, hem + 0.19, reach);
    return new Front(this.kit, new Frame(edge, this.frame.r, outward, up));
  }
  /** Two enamel faces meeting at the centre crease. Each half keeps its measured sloping length. */
  vee(x: number, length: number, angle: number, draw: (f: Front, side: number) => void) {
    const depth = 0.01 + (length / 2) * Math.sin((angle * Math.PI) / 180);
    for (const side of [-1, 1]) draw(this.turn(x, depth, side * angle), side);
  }
  /** A double-sided blade hanging at right angles to the street wall. */
  blade(x: number, distance: number, draw: (f: Front) => void) {
    for (const side of [-1, 1]) draw(this.turn(x, distance, 90 * side));
  }
}

export function storefront(
  name: string,
  [x, z, endX, endZ]: [number, number, number, number],
  shopKeys: string[],
  draw: (f: Front, width: number) => void,
  radius?: number,
): Site {
  const width = Math.hypot(endX - x, endZ - z);
  return {
    name,
    shopKeys,
    roofs: [],
    origin: [(x + endX) / 2, (z + endZ) / 2],
    degrees: (Math.atan2(endZ - z, endX - x) * 180) / Math.PI,
    radius: radius ?? width / 2 + 4,
    build(kit) {
      draw(new Front(kit, facing(-width / 2, 0, 0, kit.ground(0, 0.3))), width);
    },
  };
}
