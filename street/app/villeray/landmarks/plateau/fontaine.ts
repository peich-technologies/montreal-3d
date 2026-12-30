import type { Site } from "../index.ts";
import { facing, rect, type Finish, type Kit } from "../kit.ts";

const iron: Finish = ["metal", "#282e30"];
const stone: Finish = ["limestone", "#b5b3a7"];
const timber: Finish = ["boards", "#a18a71"];
const front = facing(0, 0);

function block(kit: Kit, x: number, width: number, y: number, top: number, z: number, end: number, f: Finish) {
  kit.slab(front, rect(x - width / 2, y, x + width / 2, top), z, end, f, { back: true, bevel: 0 });
}

function lantern(kit: Kit, x: number, y: number, z: number) {
  const sides = kit.sides(12);
  kit.lathe([x, y, z], [[0.15, 0], [0.15, 0.5], [0.07, 0.68], [0.055, 3.55], [0.15, 3.64]], sides, iron);
  kit.lathe([x, y, z], [[0.13, 3.64], [0.19, 3.96], [0.15, 4.1]], sides, ["paint", "#e8ddbd"]);
  kit.lathe([x, y, z], [[0.21, 4.1], [0.1, 4.23], [0.03, 4.32], [0, 4.33]], sides, iron);
}

const rise = 2.34, span = 7.65, landing = 11;

function deckHeight(u: number, v: number, ground: Kit["ground"]) {
  const t = Math.max(0, (Math.abs(v) - span) / (landing - span));
  if (!t) return rise;
  return rise + t * (ground(u, Math.sign(v) * landing) + 0.035 - rise);
}

function approach(kit: Kit, sign: number) {
  const edge = (x: number, z: number): [number, number, number] => [x, deckHeight(x, z, kit.ground), z];
  const start = sign * span, end = sign * landing;
  for (let i = -4; i < 4; i++) {
    const a = sign * i * 0.53, b = sign * (i + 1) * 0.53;
    kit.face([edge(a, start), edge(a, end), edge(b, end), edge(b, start)], stone);
  }
  for (const side of [-1, 1]) {
    const x = side * 2.12;
    const face: [number, number, number][] = [edge(x, start), [x, 0, start], [x, 0, end], edge(x, end)];
    kit.face(side === sign ? face.reverse() : face, stone);
    kit.tube([edge(x, start), edge(x, end)].map(([x, y, z]) => [x, y + 0.09, z]), 0.09, stone);
  }
}

export const cascade: Site = {
  name: "Passerelle de la cascade",
  origin: [498, 511.94],
  degrees: 10.07,
  radius: 12.5,
  deck(u, v, ground) {
    if (Math.abs(v) > landing || Math.abs(u) > 2.35) return;
    if (Math.abs(u) > 1.72) return "rail";
    return deckHeight(u, v, ground);
  },
  roofs: [],
  build(kit) {
    const y = rise;
    block(kit, 0, 4.18, y - 0.55, y - 0.06, -span, span, iron);
    block(kit, 0, 4.28, y - 0.12, y, -span, span, timber);
    if (kit.fine) {
      for (let i = -44; i <= 44; i++)
        block(kit, 0, 4.28, y, y + 0.018, i * 0.17, i * 0.17 + 0.159, timber);
    }
    for (const sign of [-1, 1]) {
      approach(kit, sign);
      const x = 2.04 * sign, z = 7.15 * sign;
      block(kit, 0, 4.6, -1, y - 0.12, z - 0.52, z + 0.52, stone);
      for (const h of [0.12, 1.09])
        block(kit, x, 0.095, y + h, y + h + 0.075, -span, span, iron);
      for (let i = -5; i <= 5; i++)
        block(kit, x, 0.105, y - 0.24, y + 1.17, i * 1.51 - 0.052, i * 1.51 + 0.052, iron);
      if (!kit.far) {
        const spacing = kit.fine ? 0.151 : 0.302;
        for (let i = -7.55; i < 7.55; i += spacing)
          block(kit, x, 0.03, y + 0.17, y + 1.09, i - 0.015, i + 0.015, iron);
      }
      for (const end of [-7.6, 7.6]) lantern(kit, x * 1.18, y - 0.5, end);
    }
    // The sill runs just downstream of the bridge, along the common edge of the two lakes.
    block(kit, 5.2, 3.6, -3, 0.53, -6.5, 6.5, stone);
    for (const z of [-5.1, 5.1]) block(kit, 6.8, 0.76, -3, 0.68, z - 1.4, z + 1.4, stone);
    block(kit, 7.15, 0.4, -2.56, 0.53, -3.65, 3.65, ["paint", "#91a4a6"]);
    if (!kit.far) {
      for (let i = 0; i < 39; i++) {
        const z = -3.56 + i * 0.185;
        const width = 0.04 + 0.045 * Math.sin(i * 13.1);
        block(kit, 7.35, 0.1, -2.48, 0.47 - 0.15 * Math.cos(i * 2.8), z, z + width + 0.015, ["paint", "#d1dedc"]);
      }
    }
  },
};

export const fountain: Site = {
  name: "Fontaine lumineuse",
  roofs: [],
  origin: [371.6, 498.5],
  degrees: 0,
  radius: 5,
  build(kit) {
    const centre: [number, number, number] = [0, -0.46, 0];
    kit.lathe(centre, [[4.03, -0.5], [4.13, 0.21], [3.75, 0.21], [3.68, -0.1]], 8, stone, { flat: true, phase: 12 });
    if (!kit.far) {
      kit.lathe(centre, [[4.1, 0.19], [4.15, 0.24], [4.1, 0.28], [3.7, 0.28], [3.75, 0.2]], 8, stone, { flat: true, phase: 12 });
      if (kit.fine) {
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          kit.lathe([Math.sin(a) * 3, -0.46, Math.cos(a) * 3], [[0.1, -0.06], [0.1, 0.11], [0.05, 0.18], [0.01, 0.18]], 8, iron);
        }
      }
    }
  },
};
