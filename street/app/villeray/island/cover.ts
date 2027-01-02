/** Paints the ground of a tile into one small picture. Each kind of ground is a corner of the cube of
 * red, green and blue, so that where two of them meet every channel that differs crosses the middle at
 * the same place: the shader finds a sharp edge between two points of the picture. */
import type { MountainPark } from "./mountainPark.ts";
import type { Point } from "../geo.ts";
import type { Plan } from "./shapes.ts";
import { grounds, type Ground } from "./tiles.ts";
import type { Served } from "./fuelTile.ts";

export const corners: Record<Ground | "yard", string> = {
  yard: "#000",
  road: "#f00",
  walk: "#0f0",
  paved: "#00f",
  park: "#0ff",
  bare: "#f0f",
  path: "#ff0",
  water: "#fff",
};
/** What painting takes of a canvas, on the page or in a worker. */
export type Brush = Pick<
  CanvasRenderingContext2D,
  "fillStyle" | "strokeStyle" | "lineWidth" | "lineCap" | "lineJoin" | "fillRect" | "beginPath" | "moveTo" | "lineTo" | "closePath" | "stroke"
> & { fill(rule: "evenodd"): void };

/** Metres from kerb to kerb where nobody mapped the roadway, by the class of the street. */
const usual = [9, 9, 9, 9, 9, 11, 12, 13, 15, 15];

type Trails = Pick<MountainPark, "paths"> & { i: number; j: number };
export function trailStrokes(paths: Trails["paths"], i: number, j: number, wide: number) {
  const scale = wide / 512;
  return paths.map(([kind, width, line]): [string, number, Point[]] => [
    corners[kind], width * scale, line.map(([x, z]) => [(x - i * 512) * scale, (z - j * 512) * scale]),
  ]);
}

export function paint(brush: Brush, tile: Served, { size, unit }: Plan, wide: number, high: number, trails?: Trails) {
  const scale = (wide / size[0]) * unit;
  brush.fillStyle = corners.yard;
  brush.fillRect(0, 0, wide, high);
  brush.lineCap = brush.lineJoin = "round";
  const streets = () => {
    if (tile.roadRings.length) return;
    // Seen from afar a street is its middle line, never thinner than what the picture can hold.
    let at = 0;
    brush.strokeStyle = corners.road;
    for (let k = 0; k < tile.axisPoints.length; k++) {
      const width = tile.axisWidth[k] / 5 || usual[tile.axisClass[k]] || 9;
      brush.lineWidth = Math.max(1, (width / unit) * scale);
      brush.beginPath();
      for (let i = 0; i < tile.axisPoints[k]; i++, at++)
        brush[i ? "lineTo" : "moveTo"](tile.axisX[at] * scale, tile.axisZ[at] * scale);
      brush.stroke();
    }
  };
  for (const kind of grounds) {
    if (kind === "water" && trails) {
      const strokes = trailStrokes(trails.paths, trails.i, trails.j, wide);
      for (const erase of [true, false])
        for (const [colour, width, line] of strokes) {
          // The island paints an unmeasured trail 2.4 m wide. Clear its margins under narrower tracks.
          if (erase && width >= 2.4 * wide / 512) continue;
          brush.strokeStyle = erase ? corners.park : colour;
          brush.lineWidth = erase ? 2.6 * wide / 512 : width;
          brush.beginPath();
          line.forEach(([x, z], k) => brush[k ? "lineTo" : "moveTo"](x, z));
          brush.stroke();
        }
    }
    if (kind === "road") streets();
    // The lot of a fuel station is asphalt up to the sidewalk.
    if (kind === "water")
      for (const ring of tile.lots?.rings ?? []) {
        brush.fillStyle = corners.road;
        brush.beginPath();
        ring.forEach(([x, z], k) => brush[k ? "lineTo" : "moveTo"]((x / unit) * scale, (z / unit) * scale));
        brush.closePath();
        brush.fill("evenodd");
      }
    const rings = tile[`${kind}Rings`],
      x = tile[`${kind}X`],
      z = tile[`${kind}Z`];
    if (!rings.length) continue;
    brush.fillStyle = corners[kind];
    brush.beginPath();
    let at = 0;
    for (const many of rings) {
      for (let i = 0; i < many; i++, at++) brush[i ? "lineTo" : "moveTo"](x[at] * scale, z[at] * scale);
      brush.closePath();
    }
    brush.fill("evenodd");
    if (kind === "walk") {
      // The street is painted over the sidewalk's edge. If both ended there, ground would show between them.
      brush.strokeStyle = corners.walk;
      brush.lineWidth = 1.4;
      brush.stroke();
    }
  }
}
