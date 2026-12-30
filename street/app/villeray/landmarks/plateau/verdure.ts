import type { Site } from "../index.ts";
import { between, facing, Frame, rect, type Finish, type Kit, type P2, type P3 } from "../kit.ts";

const silver: Finish = ["metal", "#b3b9bc"];
const zinc: Finish = ["metal", "#818b92"];
const iron: Finish = ["metal", "#3e454d"];
const wings: Finish = ["paint", "#272931"];
const floor: Finish = ["boards", "#393538"];
const shade: Finish = ["dark", "#17191b"];
const concrete: Finish = ["limestone", "#c2beb1"];
const fir: Finish = ["boards", "#ab5f34"];
const front = facing(0, 0);

function box(kit: Kit, x: number, width: number, bottom: number, top: number, rear: number, face: number, finish: Finish) {
  kit.slab(front, rect(x - width / 2, bottom, x + width / 2, top), rear, face, finish, { bevel: 0, back: true });
}

/** The trapezoidal playing space leaves triangular wings behind the screens. */
function stage(kit: Kit) {
  const y = Math.max(0.85, kit.ground(-12, -4), kit.ground(12, -4)) + 0.22;
  const top = y + 8.5;
  box(kit, 0, 26, -2, y - 0.46, -8, 7.85, shade);
  box(kit, 0, 29.2, y - 0.46, y - 0.12, -9.12, 9.12, silver);
  box(kit, 0, 29.2, top, top + 0.34, -9.12, 9.12, silver);
  kit.sheltered(() => {
    box(kit, 0, 28.8, y - 0.12, y, -9, 9.06, floor);
    box(kit, 0, 28.8, top - 0.16, top, -9, 9, shade);
    for (const s of [-1, 1]) {
      box(kit, s * 14.39, 0.42, y - 0.12, top, 8.7, 9.12, silver);
      const a: P2 = [s * 7.7, -4.1], b: P2 = [s * 13.95, 8.7];
      const along = between(a, b);
      // The full-height fins get deeper towards the rear.
      const count = kit.far ? 5 : 9;
      for (let i = 0; i < count; i++) {
        const distance = i * 14.24 / count;
        const span = kit.far ? 2.85 : 1.12 - i * 0.08;
        kit.slab(along, rect(distance, y, distance + span, top), -0.1, 0.1, i % 2 ? wings : iron, { back: true, bevel: 0 });
      }
      box(kit, s * 11.1, 6.8, y, top, -4.15, -3.95, iron);
      box(kit, s * 14.32, 0.25, y, top, -9.12, -3.95, silver);
      if (kit.far) continue;
      const flank = facing(s * 14.28, 0, s * 90);
      box(kit, s * 14.1, 0.24, y + 2.6, top, -4, 5, iron);
      for (let j = 0; j < (kit.fine ? 39 : 16); j++) {
        const v = -9 + j * (kit.fine ? 0.36 : 0.91);
        kit.slab(flank, rect(-s * v - 0.06, y, -s * v + 0.06, top), 0, 0.29, j % 4 ? silver : zinc, { back: true, bevel: 0 });
      }
      for (const v of [-8.9, -4.6, -0.3]) {
        kit.tube([[s * 14.35, y, v], [s * 14.35, top, v + 4.3]], 0.09, zinc, 5);
        kit.tube([[s * 14.35, top, v], [s * 14.35, y, v + 4.3]], 0.09, zinc, 5);
      }
      const rear = facing(s * 11, -4.15, 180);
      kit.block(rear, 0, 1.35, y, y + 2.22, 0, 0.04, shade, 0);
      kit.block(rear, 0, 1.27, y + 0.02, y + 2.18, 0.04, 0.06, zinc, 0);
      const corner: P3 = [s * 7.7, top - 0.16, -4.15];
      const fold: P3 = [s * 14.15, top - 1.4, -4.15];
      const tip: P3 = [s * 14.15, top - 0.16, -9];
      kit.face(s > 0 ? [corner, tip, fold] : [corner, fold, tip], zinc);
      kit.face(s > 0 ? [corner, fold, [fold[0], top - 0.16, -4.15]] : [corner, [fold[0], top - 0.16, -4.15], fold], iron);
      if (kit.fine) {
        for (let j = 0; j < 7; j++)
          box(kit, s * 10.55, 0.54, top - 1.7 + j * 0.2, top - 1.52 + j * 0.2, 7.45, 7.9, shade);
      }
    }
    if (kit.far) return;
    for (let j = -3; j <= 8; j++) {
      box(kit, 0, 27.7, top - 0.31, top - 0.16, j - 0.055, j + 0.055, iron);
      if (kit.fine && j % 3 === 0) for (let i = -3; i <= 3; i++) {
        box(kit, i * 2.4, 0.23, top - 0.54, top - 0.31, j - 0.19, j + 0.18, shade);
        box(kit, i * 2.4, 0.14, top - 0.55, top - 0.42, j + 0.18, j + 0.19, ["paint", "#d6b687"]);
      }
    }
  });
  // Rear loading platform and link to the path on the east shore.
  box(kit, 15.75, 3, -1.5, y - 0.05, -7.8, -3.7, concrete);
  const bridge = between([16.9, -5.8], [23.1, 7.7]);
  kit.slab(bridge, rect(0, y - 0.37, 14.9, y - 0.05), -1.9, 1.9, concrete, { back: true, bevel: 0 });
  // The upper bank is below the dock on the eight-metre ground grid.
  const bottom = kit.ground(24.8, 11.4);
  const steps = Math.max(1, Math.ceil((y - 0.05 - bottom) / 0.17));
  for (let i = 0; i < steps; i++) {
    const tread = bottom + (y - 0.05 - bottom) * (1 - i / steps);
    kit.slab(bridge, rect(14.9 + i * 4 / steps, -2, 14.9 + (i + 1) * 4 / steps, tread), -1.9, 1.9, concrete, { back: true, bevel: 0 });
  }
  if (!kit.far) for (const s of [-1, 1]) {
    kit.slab(bridge, rect(0, y - 0.05, 14.9, y + 0.06), s * 1.88 - 0.05, s * 1.88 + 0.05, zinc, { back: true });
    kit.tube([bridge.at(0, y + 0.94, s * 1.88), bridge.at(14.9, y + 0.94, s * 1.88)], 0.04, iron, 5);
    for (let i = 0; i <= 10; i++)
      kit.tube([bridge.at(1.49 * i, y, s * 1.88), bridge.at(1.49 * i, y + 0.94, s * 1.88)], 0.03, iron, 5);
  }
}

const arc = (r: number, a: number): P2 => [r * Math.sin(a), r * Math.cos(a) - 14];
const up = new Frame([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, -1]);

/** Concrete treads extend under the two stair aisles. The timber stops short of them. */
function seating(kit: Kit) {
  const level = (r: number) => Math.max(...[-0.52, -0.25, 0, 0.25, 0.52].map(a => kit.ground(...arc(r, a))));
  const rows = kit.far ? 5 : 20;
  const pitch = 18.5 / rows;
  const divisions = kit.fine ? 6 : 3;
  const ring = (a: number, b: number, n: number, r: number, width: number, y: number, h: number, finish: Finish) => {
    const edge = (radius: number) => Array.from({ length: n + 1 }, (_, i): P2 => {
      const [x, z] = arc(radius, a + i * (b - a) / n);
      return [x, -z];
    });
    kit.slab(up, [...edge(r), ...edge(r + width).reverse()], y, y + h, finish, { bevel: 0, back: finish === fir && !kit.far });
  };
  for (let i = 0; i < rows; i++) {
    const r = 33 + i * pitch;
    const y = 0.1 + level(r + pitch);
    ring(-0.52, 0.52, divisions * 3, r, pitch, y - 1.6, 1.6, concrete);
    for (const centre of [-0.36, 0, 0.36]) {
      const angle = 0.18 - 0.76 / r;
      const a = Math.max(-0.5, centre - angle), b = Math.min(0.5, centre + angle);
      if (kit.far) {
        ring(a, b, divisions, r + 0.12, pitch - 0.26, y, 0.4, fir);
        continue;
      }
      ring(a, b, divisions, r + 0.28, 0.45, y + 0.35, 0.09, fir);
      ring(a, b, divisions, r + 0.72, 0.08, y + 0.5, 0.31, fir);
      if (!kit.fine) {
        // Two narrow piers read as supports from across the water.
        for (const t of [a + 0.03, b - 0.03]) {
          const [x, z] = arc(r + 0.6, t);
          kit.face([[x - 0.09, y, z], [x + 0.09, y, z], [x + 0.09, y + 0.55, z], [x - 0.09, y + 0.55, z]], concrete);
        }
        continue;
      }
      for (let j = 0; j <= divisions; j++) {
        const t = a + (b - a) * j / divisions;
        const frame = facing(...arc(r + 0.5, t), t * 180 / Math.PI);
        kit.slab(frame, rect(-0.07, y, 0.07, y + 0.37), -0.19, 0.2, concrete, { back: true, bevel: 0 });
        kit.slab(frame, rect(-0.024, y + 0.3, 0.024, y + 0.84), 0.18, 0.31, zinc, { back: true, bevel: 0 });
      }
    }
  }
  // Walking surfaces follow the grade at both ends of the rows.
  for (const [r, width] of [[30.8, 2.2], [51.5, 4]]) {
    const pieces = kit.far ? 1 : 4;
    for (let i = 0; i < pieces; i++) {
      const inner = r + i * width / pieces, depth = width / pieces;
      const y = 0.08 + level(inner + depth);
      ring(-0.52, 0.52, divisions * 3, inner, depth, y - 1.5, 1.5, concrete);
    }
  }
  const deck = kit.ground(0.4, 49.75);
  for (let i = 0; i < 10; i++) {
    const z = 41.5 + 0.58 * i;
    box(kit, 0.4, 4, deck - 2, kit.ground(0.4, z + 0.58) + 0.12, z, z + 0.58, concrete);
  }
  box(kit, 0.4, 6, deck - 1.4, deck + 3.25, 47.3, 52.2, zinc);
  box(kit, 0.4, 5.6, deck + 0.95, deck + 2.85, 47.25, 47.3, ["glass", "#253438"]);
  box(kit, 0.4, 6.14, deck + 3.25, deck + 3.42, 47.05, 52.26, silver);
}

function lights(kit: Kit, s: number) {
  const x = s * 17.4, z = 16.1;
  const y = kit.ground(x, z) + 5.9;
  box(kit, x, 0.4, y - 6.4, y, z - 0.21, z + 0.21, zinc);
  box(kit, x - s * 1.3, 3.25, y, y + 0.28, z - 0.67, z + 0.67, zinc);
  if (kit.far) return;
  for (const d of [-0.62, 0.62]) {
    for (let k = 0; k <= 4; k++) {
      box(kit, x + s * (0.3 - k * 0.8), 0.054, y + 0.28, y + 1.25, z + d - 0.03, z + d + 0.03, silver);
    }
    for (const h of [0.72, 1.25])
      box(kit, x - s * 1.3, 3.26, y + h, y + h + 0.045, z + d - 0.03, z + d + 0.03, silver);
  }
  for (let j = 0; j < 4; j++) {
    const f = facing(x - s * j * 0.8, z, 180 + s * 40, y);
    kit.slab(f, rect(-0.19, 0.82, 0.19, 1.23), -0.2, 0.27, iron, { back: true });
    kit.block(f, 0, 0.31, 0.86, 1.19, 0.27, 0.28, ["paint", "#cecbb4"]);
  }
}

export const verdure: Site = {
  name: "Théâtre de Verdure",
  roofs: [896, 1773, 1774],
  origin: [422.17, 536.27],
  degrees: 24.26,
  radius: 54,
  build(kit) {
    stage(kit);
    seating(kit);
    lights(kit, -1);
    lights(kit, 1);
  },
};
