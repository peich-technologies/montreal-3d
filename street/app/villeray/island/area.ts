/** Outlines that can be asked what lies inside and how far off their edge is. Metres. */
export class Area {
  /** Ends of each edge. Those along the side of the tile are cuts and no edges. */
  readonly edges: [number, number, number, number, boolean][] = [];
  private readonly rows: number[][] = [];
  private readonly squares = new Map<number, number[]>();

  constructor(
    rings: Uint16Array,
    x: Int16Array,
    z: Int16Array,
    unit: number,
    size: number,
  ) {
    const cut = (a: number, b: number) =>
      Math.abs(a - b) < 0.15 && (a < 0.15 || a > size - 0.15);
    let at = 0;
    for (const many of rings) {
      for (let i = 0; i < many; i++) {
        const [c, d] = [at + i, at + ((i + 1) % many)];
        const [ax, az, bx, bz] = [
          x[c] * unit,
          z[c] * unit,
          x[d] * unit,
          z[d] * unit,
        ];
        const k =
          this.edges.push([ax, az, bx, bz, cut(ax, bx) || cut(az, bz)]) - 1;
        for (
          let r = Math.floor(Math.min(az, bz) / 8);
          r <= Math.floor(Math.max(az, bz) / 8);
          r++
        )
          (this.rows[r] ??= []).push(k);
        const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 2) + 1;
        let last = -1;
        for (let s = 0; s <= steps; s++) {
          const key =
            Math.floor((ax + ((bx - ax) * s) / steps) / 8) * 1000 +
            Math.floor((az + ((bz - az) * s) / steps) / 8);
          if (key === last) continue;
          last = key;
          const list = this.squares.get(key);
          if (list) list.push(k);
          else this.squares.set(key, [k]);
        }
      }
      at += many;
    }
  }

  holds(x: number, z: number) {
    let inside = false;
    for (const k of this.rows[Math.floor(z / 8)] ?? []) {
      const [ax, az, bx, bz] = this.edges[k];
      if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax))
        inside = !inside;
    }
    return inside;
  }

  /** Metres from a place to the edge in one direction, or Infinity beyond `most`. */
  reach(x: number, z: number, ux: number, uz: number, most: number) {
    let near = Infinity;
    const [i0, i1] = [x, x + ux * most]
        .map((v) => Math.floor(v / 8))
        .sort((a, b) => a - b),
      [j0, j1] = [z, z + uz * most]
        .map((v) => Math.floor(v / 8))
        .sort((a, b) => a - b);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (const k of this.squares.get(i * 1000 + j) ?? []) {
          const [ax, az, bx, bz, cut] = this.edges[k];
          if (cut) continue;
          const ex = bx - ax,
            ez = bz - az,
            cross = ux * ez - uz * ex;
          if (Math.abs(cross) < 1e-9) continue;
          const t = ((ax - x) * ez - (az - z) * ex) / cross,
            v = ((ax - x) * uz - (az - z) * ux) / cross;
          if (t > 0 && v >= 0 && v <= 1 && t < near) near = t;
        }
    return near <= most ? near : Infinity;
  }
}
