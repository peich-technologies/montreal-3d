import { facing, rect, type Kit, type Finish, type P3, type Frame } from "../../kit.ts";
import { artwork, bronze, dark, box } from "./materials.ts";
import { oval, ochre } from "./portraits.ts";

const steel: Finish = ["metal", "#9c9d98"];

// The two sets have different ornaments and different settings. The seats
// follow the local grade individually across the square and terrace.
function chair(k: Kit, f: Frame, i: number, metal: Finish) {
  const at = (x: number, h: number, d: number): P3 => f.at(x, h, d);
  for (const s of [-1, 1]) {
    k.slab(f, rect(s * 0.207 - 0.02, -0.08, s * 0.207 + 0.02, 0.945), -0.228, -0.19, metal, { back: true });
    k.slab(f, rect(s * 0.207 - 0.02, -0.08, s * 0.207 + 0.02, 0.446), 0.175, 0.212, metal, { back: true });
    k.tube([at(s * 0.207, 0.23, -0.21), at(s * 0.207, 0.23, 0.194)], 0.01, metal, 4);
  }
  k.slab(f, rect(-0.228, 0.926, 0.228, 0.964), -0.229, -0.189, metal, { back: true });
  k.slab(f, rect(-0.233, 0.425, 0.233, 0.458), -0.24, 0.22, metal, { back: true });
  if (k.far) return;
  const bars = (i % 4) + 1;
  for (let j = 1; j <= bars; j++) {
    const x = (0.414 * j) / (bars + 1) - 0.207;
    k.tube([at(x, 0.449, -0.21), at(x, 0.941, -0.21)], 0.013, metal, 5);
  }
  if (!k.fine) return;
  if (i === 0 || i === 1) {
    const ring = Array.from({ length: 29 }, (_, j): P3 => {
      const t = (j * Math.PI) / (i ? 5 : 14),
        r = i ? j * 0.006 : 0.157;
      return at(r * Math.cos(t), 0.697 + r * Math.sin(t), -0.177);
    });
    k.tube(ring, 0.013, ochre, 5);
    if (!i) for (let j = 0; j < 28; j += 4) k.tube([ring[j], at(0, 0.697, -0.177)], 0.006, ochre, 4);
  } else if (i === 2) {
    k.lathe(
      at(0, 0.458, 0),
      [
        [0.022, 0],
        [0.022, 0.088],
        [0.172, 0.197],
        [0.166, 0.196],
        [0.018, 0.094],
      ],
      18,
      ochre,
    );
  } else if (i === 10) oval(k, at(0, 0.573, 0), 0.117, 0.117, 0.117, bronze);
  else if (i === 9 || i === 11)
    for (const s of [-1, 1]) oval(k, at(s * 0.069, 0.506, 0.016), 0.064, 0.058, i === 9 ? 0.137 : 0.079, bronze);
  else
    k.slab(f, rect(-0.135, 0.458, 0.138, i === 13 ? 0.652 : 0.493), -0.119, 0.136, bronze, { back: true, bevel: 0.009 });
}

function lesson(name: string, location: [number, number], orientation: number, park: boolean, layout: number[][]) {
  return artwork(name, location, orientation, 10.62, (k, y) => {
    layout.forEach(([x, z, angle], i) =>
      chair(k, facing(x, z, angle, k.ground(x, z)), i + (park ? 8 : 0), park ? steel : dark),
    );
    for (const x of [-0.927, 0.927])
      for (const z of [-0.67, 0.67]) {
        box(k, x, 0.281, y - 0.27, y + 0.414, z - 0.123, z + 0.127, steel);
        if (!k.far) box(k, x, 0.426, y + 0.18, y + 0.247, z - 0.21, z + 0.21, steel);
      }
    box(k, 0, 2.28, y + 0.414, y + 0.635, -0.925, 0.925, dark);
    if (!park) box(k, 0, 2.201, y + 0.635, y + 0.641, -0.886, 0.886, ["paint", "#658784"], 0);
    for (const [x, z, w, d] of park
      ? [
          [-0.246, 0.13, 0.468, 0.204],
          [0.058, -0.215, 0.47, 0.133],
        ]
      : [
          [-0.68, -0.31, 0.355, 0.194],
          [-0.487, 0.166, 0.163, 0.305],
          [0.134, 0.067, 0.245, 0.326],
          [0.388, -0.369, 0.591, 0.237],
          [0.806, 0.387, 0.147, 0.095],
        ])
      oval(k, [x, y + 0.631, z], w, 0.055, d, park ? bronze : ochre);
  });
}
export const roy = lesson("Les leçons singulières (place Roy)", [483.5, 972.2], -56, false, [
  [-8.2, -0.2, 123],
  [-5.7, 2.35, 82],
  [-3.35, -2.2, 27],
  [0.34, 3.02, -132],
  [3.13, -2.27, 5],
  [4.83, 2.61, 144],
  [7.57, -1.62, -110],
  [9.47, 1.82, 45],
]);
export const terrace = lesson("Les leçons singulières (belvédère Léo-Ayotte)", [614.88, 782.77], 34, true, [
  [-7.37, -1.45, -11],
  [-4.85, -3.27, 32],
  [-1.65, -4.8, 0],
  [1.83, -4.73, 7],
  [4.75, -3.47, -5],
  [7.22, -1.56, -22],
]);
