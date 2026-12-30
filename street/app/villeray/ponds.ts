import type { Point } from "./geo.ts";
import type { Park } from "./park.ts";

export type Basin = { rings: Point[][]; level: number };

export function pondLevels(jarry: Point[][], park?: Pick<Park, "outlines" | "shore">): Basin[] {
  if (!park) return [];
  if (jarry.length) return [{ rings: jarry, level: park.shore.level }];
  return (park.outlines.pond ?? []).map((rings, i) => ({ rings, level: park.shore.levels![i] }));
}

/** The closest basin gets the one mirror. Distant water reflects the sky. */
export function nearestLevel(ponds: Basin[], x: number, z: number) {
  if (ponds.length === 1) return ponds[0].level;
  let distance = Infinity, level = 0;
  for (const pond of ponds)
    for (const [u, v] of pond.rings[0]) {
      const d = (u - x) ** 2 + (v - z) ** 2;
      if (d < distance) {
        distance = d;
        level = pond.level;
      }
    }
  return level;
}

/** A bend or an island can leave the flock's whole neighbourhood on dry land. */
export function flockPoint(
  [x0, z0, x1, z1]: [number, number, number, number],
  u: number,
  v: number,
  near: number,
  wet: (point: Point) => boolean,
  random: () => number,
) {
  for (let i = 0; i < 64; i++) {
    const point: Point = i < 12
      ? [x0 + (x1 - x0) * u + (random() - 0.5) * near, z0 + (z1 - z0) * v + (random() - 0.5) * near * 0.7]
      : [x0 + (x1 - x0) * random(), z0 + (z1 - z0) * random()];
    if (wet(point)) return point;
  }
}

/** Keep one draw per bank. The source matrices stay intact for the return trip. */
export function nearbyGrass(mesh: import("three").InstancedMesh, radius: number) {
  if (!mesh.instanceColor) return () => {};
  const matrices = mesh.instanceMatrix.array.slice(), colours = mesh.instanceColor.array.slice();
  let east = Infinity, south = Infinity;
  return (x: number, z: number) => {
    if (Math.abs(x - east) < 8 && Math.abs(z - south) < 8) return;
    east = x;
    south = z;
    let count = 0;
    for (let i = 0; i < matrices.length; i += 16) {
      const dx = x - matrices[i + 12], dz = z - matrices[i + 14];
      if (dx * dx + dz * dz > radius * radius) continue;
      const colour = i / 16 * 3;
      mesh.instanceMatrix.array.set(matrices.subarray(i, i + 16), count * 16);
      mesh.instanceColor!.array.set(colours.subarray(colour, colour + 3), count * 3);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  };
}
