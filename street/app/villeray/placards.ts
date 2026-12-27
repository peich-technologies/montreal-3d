import * as T from "three";
import { pieceOf } from "./gathered.ts";
import type { Vec } from "./kit";
import { Pictures } from "./pictures.ts";

/** Where a face lies on the sheet, from 0 to 1, and how large it is in metres. */
type Face = {
  area: [x: number, y: number, w: number, h: number];
  size: [w: number, h: number];
  shape?: "part" | "octagon" | "diamond" | "house" | "yield";
};
export type Faces = Record<string, Face>;

const eighth = 0.5 * Math.tan(Math.PI / 8),
  tip = 0.018;
/** Outlines around the middle of a face, from -0.5 to 0.5, against the clock. */
const outlines = {
  part: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]],
  octagon: [
    [eighth, -0.5], [0.5, -eighth], [0.5, eighth], [eighth, 0.5],
    [-eighth, 0.5], [-0.5, eighth], [-0.5, -eighth], [-eighth, -0.5],
  ],
  // The tips of a warning sign are round.
  diamond: [
    [-tip, tip - 0.5], [tip, tip - 0.5], [0.5 - tip, -tip], [0.5 - tip, tip],
    [tip, 0.5 - tip], [-tip, 0.5 - tip], [tip - 0.5, tip], [tip - 0.5, -tip],
  ],
  house: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]],
  yield: [[-0.04, -0.49], [0.04, -0.49], [0.5, 0.42], [0.46, 0.5], [-0.46, 0.5], [-0.5, 0.42]],
};

/** A plate whose corners are cut, as far as they are round. */
function plateOutline([w, h]: [number, number]) {
  const u = 0.5 - 0.022 / w,
    v = 0.5 - 0.022 / h;
  return [[-u, -0.5], [u, -0.5], [0.5, -v], [0.5, v], [u, 0.5], [-u, 0.5], [-0.5, v], [-0.5, -v]];
}

/** Fetches the sheet with the faces of all signs. */
export async function signFaces(base: string, phone: boolean, signal: AbortSignal) {
  const [list, map] = await Promise.all([
    fetch(base + "/signs/faces.json", { signal }).then((file): Faces | Promise<Faces> => (file.ok ? file.json() : {})),
    new Pictures().loadAsync(`${base}/signs/faces${phone ? "-phone" : ""}.webp`).catch(() => new T.Texture()),
  ]);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return { list, map };
}

/** Flat lettered plates, gathered into one geometry. */
export class Placards {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  private faces: Faces;
  constructor(faces: Faces) {
    this.faces = faces;
  }
  // An area may lack the picture of a sign, or have no sheet at all. Nothing hangs in that place.
  sizeOf(name: string): [w: number, h: number] {
    return this.faces[name]?.size ?? [0.3, 0.3];
  }
  /**
   * A plate centred on `c` that faces the heading `turn`, in its own size unless told another.
   * A mirrored one shows its picture the other way round.
   */
  plate([x, y, z]: Vec, turn: number, name: string, { mirrored = false, size }: { mirrored?: boolean; size?: [number, number] } = {}) {
    const face = this.faces[name];
    if (!face) return;
    this.shape([x, y, z], turn, face, face.shape ?? "plate", size ?? face.size, mirrored);
  }
  /** The bare metal behind a plate that only one side can read. */
  back(c: Vec, turn: number, name: string) {
    if (!this.faces[name]) return;
    const { size, shape = "plate" } = this.faces[name];
    this.shape(c, turn, this.faces.back, shape, size, false);
  }
  private shape([x, y, z]: Vec, turn: number, { area }: Face, shape: keyof typeof outlines | "plate", [w, h]: [number, number], mirrored: boolean) {
    const n: Vec = [Math.cos(turn), 0, -Math.sin(turn)],
      right: Vec = [-Math.sin(turn), 0, -Math.cos(turn)];
    const point = ([u, v]: number[]) => {
      this.positions.push(x + right[0] * u * w, y + v * h, z + right[2] * u * w);
      this.normals.push(...n);
      this.uvs.push(area[0] + ((mirrored ? -u : u) + 0.5) * area[2], 1 - (area[1] + (0.5 - v) * area[3]));
    };
    const outline = shape === "plate" ? plateOutline([w, h]) : outlines[shape];
    for (let i = 2; i < outline.length; i++) {
      point(outline[0]);
      point(outline[i - 1]);
      point(outline[i]);
    }
  }
  /** How many numbers of each kind a point has. */
  static readonly kinds = { position: 3, normal: 3, uv: 2 };
  /** What was hung, to be laid beside other pieces. */
  piece() {
    return pieceOf({ position: [this.positions, 3], normal: [this.normals, 3], uv: [this.uvs, 2] });
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uvs, 2));
    return g;
  }
}
