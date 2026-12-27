import * as T from "three";
import type { Point } from "./geo.ts";
import { numbers } from "./roofs.ts";

/** What years of use leave on a back lane: weeds along its edges, patches, cracks and the way of the wheels. */
export function laneWear(ring: Point[], poor: number, leafy: boolean) {
  const random = numbers(Math.round(ring[0][0] * 11 + ring[0][1] * 5));
  type Band = {
    path: Point[];
    width: number | ((t: number) => number);
    kind: "verge" | "tar" | "patch" | "wear";
    seed: number;
  };
  const bands: Band[] = [],
    drains: [x: number, z: number, heading: number][] = [];
  let area = 0,
    round = 0,
    long = 0,
    main: Point = [1, 0];
  const sides = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    area += p[0] * q[1] - q[0] * p[1];
    round += l;
    const d: Point = [(q[0] - p[0]) / (l || 1), (q[1] - p[1]) / (l || 1)];
    if (l > long) [long, main] = [l, d];
    return { p, d, l };
  });
  const turn = Math.sign(area) || 1,
    // Half the width of the lane: the shoelace sum counts its area twice.
    wide = Math.abs(area) / 2 / round;
  for (const { p, d, l } of sides) {
    if (l < 6) continue;
    const n: Point = [-d[1] * turn, d[0] * turn];
    const at = (s: number, v: number): Point => [
      p[0] + d[0] * s + n[0] * v,
      p[1] + d[1] * s + n[1] * v,
    ];
    let s = random() * 3;
    while (s < l - 0.8) {
      const reach = Math.min(l - s, 1.2 + random() * 5.5),
        most = (leafy ? 0.7 : 0.35) + random() * (leafy ? 0.9 : 0.55);
      // The thick side of a band lies against the edge of the lane.
      const n0 = 3,
        path = Array.from({ length: n0 + 1 }, (_, i) =>
          at(s + (reach * i) / n0, most / 2 - 0.08),
        );
      bands.push({
        path: turn > 0 ? path.reverse() : path,
        width: (t) => most * (0.35 + 0.65 * Math.sin(Math.PI * t)),
        kind: "verge",
        seed: 0.35 + random() * 0.65,
      });
      s += reach + random() * random() * (leafy ? 3 : 9);
    }
    // One flank carries what lies along the middle.
    if (l < 9 || d[0] * main[0] + d[1] * main[1] < 0.5) continue;
    bands.push({
      path: [at(0, wide), at(l, wide)],
      width: 1.1,
      kind: "wear",
      seed: 0.5,
    });
    for (let s = 6 + random() * 14; s < l - 4; s += 26 + random() * 16) {
      drains.push([...at(s, wide), Math.atan2(-d[1], d[0])]);
    }
    for (let s = random() * 6; s < l - 4; s += 3 + random() * (17 - poor * 4)) {
      const reach = Math.min(l - s, 1.4 + random() * random() * 11),
        w = 0.7 + random() * 1.5,
        v = w / 2 + 0.2 + random() * Math.max(0, wide * 2 - w - 0.4);
      bands.push({
        path: [at(s, v), at(s + reach, v)],
        width: w,
        kind: "patch",
        seed: random(),
      });
    }
    for (
      let s = random() * 4;
      s < l - 3;
      s += 1.2 + random() * (6.5 - poor * 1.6)
    ) {
      const across = random() < 0.45,
        steps = across ? 9 : 16,
        thin = 0.015 + random() * 0.035;
      let v = across ? 0.1 : wide * (0.4 + random() * 1.2);
      const reach = across ? wide * 2 - 0.2 : Math.min(l - s, 4 + random() * 9);
      const path = Array.from({ length: steps + 1 }, (_, i) => {
        const wander = (random() - 0.5) * (across ? 0.3 : 0.4);
        if (across) return at(s + wander, 0.1 + (reach * i) / steps);
        v = T.MathUtils.clamp(v + wander, 0.2, wide * 2 - 0.2);
        return at(s + (reach * i) / steps, v);
      });
      bands.push({
        path,
        width: (t) =>
          0.022 + thin * (0.35 + 0.65 * Math.sin(17 * t + thin * 90) ** 2),
        kind: "tar",
        seed: random(),
      });
    }
  }
  return { bands, drains };
}
