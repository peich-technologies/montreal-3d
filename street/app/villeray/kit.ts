import * as T from "three";
import { pieceOf } from "./gathered.ts";

export type Vec = [x: number, y: number, z: number];
/** How a part looks: colour, roughness, metal and its own light. */
export type Stuff = {
  colour: string;
  rough?: number;
  metal?: number;
  glow?: number;
};

const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const tones = new Map<string, [number, number, number]>();
function tone(colour: string) {
  let c = tones.get(colour);
  if (!c) {
    const { r, g, b } = new T.Color(colour);
    tones.set(colour, (c = [r, g, b]));
  }
  return c;
}

/** Collects many small solids into one geometry. Local x points forward, y up, z right. */
export class Kit {
  positions: number[] = [];
  normals: number[] = [];
  colours: number[] = [];
  finish: number[] = [];
  indices: number[] = [];
  private at: Vec = [0, 0, 0];
  private c = 1;
  private s = 0;
  private stuff: Stuff = { colour: "#888" };

  /** Starts a new object at a place, facing a heading. */
  stand(x: number, y: number, z: number, heading = 0) {
    this.at = [x, y, z];
    this.c = Math.cos(heading);
    this.s = Math.sin(heading);
    return this;
  }
  of(stuff: Stuff) {
    this.stuff = stuff;
    return this;
  }
  private turn([x, y, z]: Vec): Vec {
    return [x * this.c + z * this.s, y, z * this.c - x * this.s];
  }
  world(p: Vec): Vec {
    const [x, y, z] = this.turn(p);
    return [x + this.at[0], y + this.at[1], z + this.at[2]];
  }
  protected add(p: Vec, n: Vec) {
    this.positions.push(...this.world(p));
    this.normals.push(...this.turn(n));
    this.colours.push(...tone(this.stuff.colour));
    this.finish.push(
      this.stuff.rough ?? 0.7,
      this.stuff.metal ?? 0,
      this.stuff.glow ?? 0,
    );
    return this.positions.length / 3 - 1;
  }

  /** A bar with a round section that follows points, with a radius at each. */
  tube(path: Vec[], radius: number | number[], sides = 6, closed = true) {
    let before: number[] = [];
    let side: Vec = [0, 0, 1];
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)];
      const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      let u = cross(d, side);
      if (Math.hypot(...u) < 0.2) u = cross(d, [1, 0, 0]);
      u = unit(u);
      side = unit(cross(u, d));
      const r = typeof radius === "number" ? radius : radius[i];
      const ring: number[] = [];
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * Math.PI * 2,
          e = Math.cos(t),
          f = Math.sin(t);
        const n: Vec = [
          u[0] * e + side[0] * f,
          u[1] * e + side[1] * f,
          u[2] * e + side[2] * f,
        ];
        ring.push(
          this.add([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n),
        );
      }
      if (before.length)
        for (let k = 0; k < sides; k++)
          this.indices.push(
            before[k],
            ring[k + 1],
            before[k + 1],
            before[k],
            ring[k],
            ring[k + 1],
          );
      before = ring;
      if (closed && (i === 0 || i === path.length - 1) && r > 0.012) {
        const n: Vec = i ? d : [-d[0], -d[1], -d[2]];
        const hub = this.add(p, n);
        const cap = ring.map((id) => {
          const q = this.positions.slice(id * 3, id * 3 + 3);
          this.positions.push(...q);
          this.normals.push(...this.turn(n));
          this.colours.push(...tone(this.stuff.colour));
          this.finish.push(...this.finish.slice(id * 3, id * 3 + 3));
          return this.positions.length / 3 - 1;
        });
        for (let k = 0; k < sides; k++)
          if (i) this.indices.push(hub, cap[k + 1], cap[k]);
          else this.indices.push(hub, cap[k], cap[k + 1]);
      }
    });
    return this;
  }

  /** An upright solid of revolution, given as radius and height pairs. */
  turned(
    profile: [radius: number, height: number][],
    sides = 10,
    x = 0,
    z = 0,
  ) {
    let before: number[] = [];
    profile.forEach(([r, h], i) => {
      const a = profile[Math.max(0, i - 1)],
        b = profile[Math.min(profile.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nr = (b[1] - a[1]) / l,
        ny = (a[0] - b[0]) / l;
      const ring: number[] = [];
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * Math.PI * 2,
          c = Math.cos(t),
          s = Math.sin(t);
        ring.push(this.add([x + c * r, h, z + s * r], [c * nr, ny, s * nr]));
      }
      if (i)
        for (let k = 0; k < sides; k++)
          this.indices.push(
            before[k],
            ring[k],
            ring[k + 1],
            before[k],
            ring[k + 1],
            before[k + 1],
          );
      before = ring;
    });
    return this;
  }

  /** A box; `foot` narrows its bottom as a share of its top. */
  box([x, y, z]: Vec, [l, h, w]: Vec, foot = 1) {
    const corner = (i: number, j: number, k: number): Vec => {
      const f = j < 0 ? foot : 1;
      return [x + (i * l * f) / 2, y + (j * h) / 2, z + (k * w * f) / 2];
    };
    const faces: [Vec, Vec[]][] = [
      [
        [0, 1, 0],
        [
          [-1, 1, -1],
          [-1, 1, 1],
          [1, 1, 1],
          [1, 1, -1],
        ],
      ],
      [
        [0, -1, 0],
        [
          [-1, -1, -1],
          [1, -1, -1],
          [1, -1, 1],
          [-1, -1, 1],
        ],
      ],
      [
        [1, 0, 0],
        [
          [1, -1, -1],
          [1, 1, -1],
          [1, 1, 1],
          [1, -1, 1],
        ],
      ],
      [
        [-1, 0, 0],
        [
          [-1, -1, 1],
          [-1, 1, 1],
          [-1, 1, -1],
          [-1, -1, -1],
        ],
      ],
      [
        [0, 0, 1],
        [
          [1, -1, 1],
          [1, 1, 1],
          [-1, 1, 1],
          [-1, -1, 1],
        ],
      ],
      [
        [0, 0, -1],
        [
          [-1, -1, -1],
          [-1, 1, -1],
          [1, 1, -1],
          [1, -1, -1],
        ],
      ],
    ];
    for (const [n, q] of faces) {
      const [a, b, c, d] = q.map((e) => this.add(corner(...e), n));
      this.indices.push(a, b, c, a, c, d);
    }
    return this;
  }

  /** A solid with the same outline, given against the clock as x and height, from one z to another. */
  prism(outline: [x: number, height: number][], from: number, to: number) {
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const n = unit([b[1] - a[1], a[0] - b[0], 0]);
      const [p, q, r, s] = [
        this.add([a[0], a[1], to], n),
        this.add([b[0], b[1], to], n),
        this.add([b[0], b[1], from], n),
        this.add([a[0], a[1], from], n),
      ];
      this.indices.push(p, r, q, p, s, r);
    });
    const flat = T.ShapeUtils.triangulateShape(outline.map(([x, y]) => new T.Vector2(x, y)), []);
    for (const [z, way] of [
      [from, -1],
      [to, 1],
    ]) {
      const ids = outline.map(([x, y]) => this.add([x, y, z], [0, 0, way]));
      for (const [a, b, c] of flat) this.indices.push(ids[a], ids[way > 0 ? b : c], ids[way > 0 ? c : b]);
    }
    return this;
  }

  /** A level surface at a height within an outline of x and z, seen from above. */
  lid(outline: readonly (readonly [x: number, z: number])[], y: number) {
    const ids = outline.map(([x, z]) => this.add([x, y, z], [0, 1, 0]));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outline.map(([x, z]) => new T.Vector2(x, z)), []))
      this.indices.push(ids[a], ids[c], ids[b]);
    return this;
  }

  /** A thin bent sheet through rows of points, with a look for each column if given. */
  sheet(rows: Vec[][], columns?: Stuff[]) {
    const less = (a: Vec, b: Vec): Vec => [
      a[0] - b[0],
      a[1] - b[1],
      a[2] - b[2],
    ];
    const ids = rows.map((row, i) =>
      row.map((p, k) => {
        if (columns) this.stuff = columns[k];
        return this.add(
          p,
          unit(
            cross(
              less(row[k + 1] ?? p, row[k - 1] ?? p),
              less((rows[i + 1] ?? rows[i])[k], (rows[i - 1] ?? rows[i])[k]),
            ),
          ),
        );
      }),
    );
    for (let i = 1; i < ids.length; i++)
      for (let k = 1; k < ids[i].length; k++) {
        const a = ids[i - 1][k - 1],
          c = ids[i][k];
        this.indices.push(a, ids[i - 1][k], c, a, c, ids[i][k - 1]);
      }
    return this;
  }

  /** How many numbers of each kind a point has. */
  static readonly kinds = { position: 3, normal: 3, color: 3, finish: 3 };
  /** What was drawn, to be laid beside other pieces. */
  piece() {
    return pieceOf({ position: [this.positions, 3], normal: [this.normals, 3], color: [this.colours, 3], finish: [this.finish, 3] }, this.indices);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colours, 3));
    g.setAttribute("finish", new T.Float32BufferAttribute(this.finish, 3));
    g.setIndex(this.indices);
    return g;
  }
}
