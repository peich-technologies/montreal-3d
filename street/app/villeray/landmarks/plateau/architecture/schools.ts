import type { Site } from "../../index.ts";
import { rect, type Frame, type Kit } from "../../kit.ts";
import { box, cross, plot, type Light } from "../../parts.ts";
import { buff, centres, entry, gravel, grey, iron, lights, sashes, stone, trim, wing, zinc } from "./elevations.ts";

function diamond(kit: Kit, wall: Frame, x: number, y: number, r: number) {
  kit.panel(wall, [[x - r, y], [x, y - r], [x + r, y], [x, y + r]], buff, 0.07);
}

export const palestre: Site = {
  name: "Palestre nationale, pavillon de Danse de l’UQAM",
  origin: [694.74, 1114.55], degrees: 123.6, roofs: [395], radius: 26,
  build(kit) {
    const bays = centres(7, 4.4);
    wing(kit, plot(-16.47, -16.9, 16.47, 17.2), 23.3, ["brick", "#914c3b"], (wall, w, face) => {
      const outer = face ? bays : bays.filter(x => x !== 0);
      const low = lights(outer, [2.38], 1.95, 3.7, { head: "round", rows: 3, leaves: 2 });
      if (!face) {
        const door = entry(kit, wall, 0, 2.08, 4.3, 1.75, 4.1, "round");
        low.push(door);
        for (const sign of [-1, 1]) {
          kit.block(wall, sign * 2.1, 0.55, -1, 2.2, 0, 2.95, grey);
          kit.block(wall, sign * 2.1, 0.73, 2.2, 2.37, 0, 3, stone);
        }
        kit.block(wall, 0, 4.25, 4.3, 4.58, -0.1, 1.7, stone);
      }
      const plinth = lights(outer, [0.36], 1.75, 1, { leaves: 2 });
      for (const x of outer) {
        const a = x === bays[0] ? -w / 2 : x - 2.2;
        const b = x === bays[6] ? w / 2 : x + 2.2;
        kit.panel(wall, rect(a, -4, b, 1.85), grey, 0.019, [rect(x - 0.88, 0.36, x + 0.88, 1.36)]);
        kit.block(wall, (a + b) / 2, b - a, 1.85, 2.1, 0, 0.18, stone, 0);
      }
      const attic = lights(bays, [18.86], 1.54, 2.2, { rows: 2 });
      for (const y of [7.5, 18.1, 21.83, 22.78]) kit.block(wall, 0, w + 0.18, y, y + 0.25, 0, y === 7.5 || y > 22 ? 0.55 : 0.18, stone);
      trim(kit, wall, low, 0.34);
      trim(kit, wall, attic, 0.3);
      if (!kit.far) {
        for (const x of centres(8, 4.4)) {
          diamond(kit, wall, x, 20, 0.38);
          for (const sign of [-1, 1]) for (const y of [19.3, 20.7]) diamond(kit, wall, x + sign * 0.62, y, 0.14);
        }
        for (const x of bays) {
          kit.block(wall, x, 2.45, 21.35, 21.57, 0, 0.22, stone);
          if (kit.fine) for (const y of [2.35, 7.98, 12.88]) {
            if (!face && !x && y === 2.35) continue;
            kit.block(wall, x, 2.08, y + 0.78, y + 0.84, 0.23, 0.31, iron);
            for (const a of centres(12, 0.18, x)) kit.block(wall, a, 0.044, y, y + 0.79, 0.23, 0.28, iron, 0);
          }
        }
      }
      return [...plinth, ...low, ...lights(bays, [8, 12.9], 1.68, 3.5, { transom: 0.6, rows: 2 }), ...attic];
    });
    box(kit, [3.6, 22.9, 0.9], [5.9, 3.45, 5.7], zinc);
    box(kit, [-4.4, 22.9, -4.1], [2.7, 2.9, 12], zinc);
    box(kit, [-12, 22.9, -1.2], [2.8, 2.7, 6.5], zinc);
  },
};

export const bruchesi: Site = {
  name: "École Paul-Bruchési",
  origin: [-414.55, -210.79], degrees: 123.7, roofs: [503], radius: 26,
  build(kit) {
    const brick = ["brick", "#966041"] as const;
    wing(kit, [
      [-19.55, 14.35], [-11.5, 14.35], [-11.5, 13.3], [11.5, 13.3], [11.5, 14.35],
      [19.55, 14.35], [19.55, -8.25], [9.6, -8.25], [9.6, -6.7], [7.5, -6.7],
      [7.5, -5.3], [-7.8, -5.3], [-7.8, -6.7], [-9.7, -6.7], [-9.7, -8.25], [-19.55, -8.25],
    ], 13.92, brick, (wall, width, i) => {
      const panes: Light[] = [];
      const group = (x: number, n: number, ys: number[]) => {
        panes.push(...lights(centres(n, 1.42, x), ys, 1.15, 2.57, { rows: 3 }));
        if (!kit.far) for (const y of ys)
          kit.band(wall, rect(x - n * 0.71, y, x + n * 0.71, y + 2.57), 0, 0.24, 0, 0.15, buff, { closed: true });
      };
      if (width < 4) return [];
      kit.block(wall, 0, width, 12.46, 12.73, 0, 0.16, buff);
      if (i === 0 || i === 4) {
        group(0, 2, [1.08]);
        if (!kit.far) {
          cross(kit, wall.move(0, 9.1, 0.11), 1.85, buff);
          for (const x of centres(6, 1.28)) for (const y of [5.22, 11.63]) diamond(kit, wall, x, y, 0.14);
          for (const x of [-3.5, -2.4, 2.4, 3.5]) kit.block(wall, x, 0.21, 4.8, 12.46, 0, 0.12, brick);
        }
      } else if (i === 2 || i === 5 || i === 15) {
        for (const sign of [-1, 1]) {
          if (i === 2) for (const x of [4.68, 8.72]) group(x * sign, 2, [1.08, 5.27, 9.47]);
          else group(5.55 * sign, 4, sign > 0 && i === 5 ? [9.47] : [1.08, 5.27, 9.47]);
        }
        if (i === 2) group(0, 4, [5.27, 9.47]);
        else {
          group(0, 3, [3.58]);
          panes.push(...lights([-1.42, 0, 1.42], [7.1], 1.14, 5.04, { rows: 4 }));
          trim(kit, wall, panes.slice(-3), 0.14, buff);
        }
        const door = entry(kit, wall, 0, 2.02, i === 2 ? 3.72 : 2.71, 0.34, 3.7, i === 2 ? "pointed" : "flat");
        panes.push(door);
        trim(kit, wall, [door], i === 2 ? 0.78 : 0.36, buff);
        if (!kit.far) for (const x of [-2.03, 2.03]) kit.block(wall, x, 0.42, -2, i === 2 ? 4.53 : 3.42, 0, 0.31, buff);
      } else group(0, 4, [1.08, 5.27, 9.47]);
      return panes;
    }, { dress: { ...sashes, frame: buff }, coping: zinc });
    wing(kit, plot(11.1, -14.3, 19.52, -8.26), 7.75, brick, (_, w, i) =>
      i ? lights(centres(w > 8 ? 3 : 2, 2.24), [1, 4.53], 1.06, 2.06, { head: "segment", rows: 2 }) : []);
    box(kit, [-6.5, 13.56, -3.86], [1.5, 1.41, 1.7], brick, { top: gravel });
  },
};
