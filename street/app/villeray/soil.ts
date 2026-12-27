import * as T from "three";
import { pavingScans } from "../paving";
import type { Chore } from "./chores";
import { bikeColors, type Streets } from "./curb";
import { ringBounds, type Point } from "./geo";
import { mottling } from "./mottling.ts";
import { easel, Pictures } from "./pictures.ts";
import type { Approach, Yard } from "./slabs";
import { markLawns } from "./yardLawns.ts";

// Marks ground that has a drawing of its own, for the blades of grass alone. The marker
// is faint, and the ground takes no colour from anything that is no stronger.
const noGrass = "rgb(0 0 0 / 0.4)";
/** Outlines ready to be filled, with how far they reach. */
export const inked = (rows: Point[][][]) =>
  rows.map((rings) => {
    const path = new Path2D();
    const [x0, z0, x1, z1] = ringBounds(rings);
    for (const ring of rings) {
      path.moveTo(...ring[0]);
      for (const [x, z] of ring) path.lineTo(x, z);
      path.closePath();
    }
    return { path, x0, z0, x1, z1 };
  });
/** What one part of the city adds to the picture of the ground close by. */
export type Sheet = {
  roads: ReturnType<typeof inked>;
  walks: ReturnType<typeof inked>;
  /** Courts and pitches, which carry their own surface. */
  bare: ReturnType<typeof inked>;
  yards: Yard[];
  /** Where walks cross the yards around the last place. */
  crossing(): Approach[];
  routes: Streets["routes"];
};

/**
 * What the ground is made of in all parts of the city, and the picture of the streets around the
 * viewer, which shows those of every part at once.
 */
export function soil(refresh: () => void) {
  const texture = new T.CanvasTexture(document.createElement("canvas"));
  const paint = easel(texture);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const center = new T.Vector2(10000, 10000);
  const lawn = new Pictures().load("/greenery/lawn.webp", refresh);
  lawn.wrapS = lawn.wrapT = T.RepeatWrapping;
  lawn.anisotropy = 8;
  const scans = pavingScans(refresh),
    patchy = { value: mottling() };
  const sheets = new Set<Sheet>();
  return {
    scans,
    lawn,
    patchy,
    snow: { value: 0 },
    grassTint: { value: new T.Color() },
    texture,
    /** The middle of the picture, which covers 160 metres each way. */
    center,
    bikes: false,
    /** Another part of the city is in the picture from its next painting on. Gives a way to take it out. */
    join(sheet: Sheet) {
      sheets.add(sheet);
      return () => void sheets.delete(sheet);
    },
    /** Paints the ground around a place, and shows it once all of it is there. */
    *painting(x: number, z: number): Chore {
      const ctx = paint.begin(2048, 2048).getContext("2d")!;
      const near = ({ x0, z0, x1, z1 }: Sheet["roads"][number]) => x0 < x + 81 && x1 > x - 81 && z0 < z + 81 && z1 > z - 81;
      const all = [...sheets];
      ctx.setTransform(12.8, 0, 0, 12.8, 1024 - x * 12.8, 1024 - z * 12.8);
      ctx.save();
      ctx.lineJoin = "round";
      ctx.fillStyle = noGrass;
      for (const { bare } of all) for (const row of bare) if (near(row)) ctx.fill(row.path, "evenodd");
      yield;
      for (const { yards, crossing } of all) yield* markLawns(ctx, yards, crossing(), x, z, 95);
      ctx.restore();
      yield;
      for (const curb of [false, true]) {
        ctx.fillStyle = curb ? "#cfcbc0" : "#696a6c";
        ctx.lineJoin = "round";
        for (const sheet of all)
          for (const row of curb ? sheet.walks : sheet.roads) {
            if (!near(row)) continue;
            const { path } = row;
            if (curb) {
              ctx.globalCompositeOperation = "source-atop";
              for (const [size, shade] of [
                [1.7, "#666768"],
                [0.92, "#626264"],
                [0.43, "#555659"],
                [0.18, "#3b3a39"],
              ] as const) {
                ctx.lineWidth = size;
                ctx.strokeStyle = shade;
                ctx.stroke(path);
              }
              // Asphalt runs on under the kerb, which hides where the two meet.
              ctx.globalCompositeOperation = "destination-over";
            } else {
              ctx.lineWidth = 0.4;
              ctx.strokeStyle = ctx.fillStyle;
              ctx.stroke(path);
            }
            ctx.fill(path, "evenodd");
            ctx.globalCompositeOperation = "source-over";
            yield;
          }
      }
      ctx.save();
      if (this.bikes) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (const r of all.flatMap(({ routes }) => routes)) {
          const points = r.displayPoints ?? r.points;
          ctx.beginPath();
          ctx.moveTo(...points[0]);
          for (const point of points.slice(1)) ctx.lineTo(...point);
          ctx.strokeStyle = bikeColors[r.kind];
          ctx.lineWidth = 1.08;
          ctx.globalAlpha = 0.72;
          ctx.setLineDash(
            r.kind === "shared" || r.kind === "velorue" ? [2, 2] : [],
          );
          ctx.stroke();
        }
      }
      ctx.restore();
      yield;
      center.set(x, z);
      paint.hang();
    },
    dispose() {
      texture.dispose();
      lawn.dispose();
      patchy.value.dispose();
      for (const scan of Object.values(scans)) scan.value.dispose();
    },
  };
}
export type Soil = ReturnType<typeof soil>;
