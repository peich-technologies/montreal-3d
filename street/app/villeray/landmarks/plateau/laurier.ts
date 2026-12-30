import type { Site } from "../index.ts";
import { between, facing, reach, rect, type Finish, type Kit, type P2, type P3 } from "../kit.ts";
import { floor, lobby, swingDoors } from "../metro.ts";
import { box, plot } from "../parts.ts";

const steel: Finish = ["metal", "#b5b3ab"];
const plinth: Finish = ["tile", "#373332"];
const concrete: Finish = ["limestone", "#aaa69e"];
const fascia: Finish = ["metal", "#44444a"];
const roof: Finish = ["gravel", "#deded9"];
const glass = ["#354850", "#34444a", "#46535a", "#404f51"];

// Local u runs towards the avenue. The long glass wall faces Berri.
const outline: P2[] = [
  [-17.45, 3.43], [2.06, 3.43], [2.06, 5.67], [12.07, 5.67],
  [12.07, -3.95], [-1.98, -3.95], [-1.98, -1.92], [-17.45, -1.92],
];

function windows(kit: Kit, a: P2, b: P2, count: number, door?: number) {
  const wall = between(a, b), length = reach(a, b);
  const high = door !== undefined;
  const top = high ? 3.49 : 3.82;
  const divisions = kit.far ? 1 : count;
  for (let i = 0; i < divisions; i++) {
    const left = length * i / divisions, right = length * (i + 1) / divisions;
    const pane = rect(left, 0.45, right, top);
    if (kit.fine) kit.pane(pane.map(([x, y]) => wall.at(x, y)), "#9db4b8");
    else kit.panel(wall, pane, lobby(i, glass));
    if (!kit.far && high) {
      const panels = ["#a5b2b3", "#616c73", "#b2ada3", "#66818c", "#c7cbc6"];
      kit.panel(wall, rect(left, 2.48, right, 3.48), ["paint", panels[i % 5]], 0.016);
      if (i % 3 === 1) kit.panel(wall, rect(left, 2.51, right, 2.65), ["paint", "#922d32"], 0.022);
    }
  }
  kit.panel(wall, rect(0, top, length, high ? 4.46 : 4.19), fascia);
  kit.panel(wall, rect(0, -0.85, length, 0.45), plinth);
  if (!kit.far) {
    for (let i = 0; i <= count; i++)
      kit.block(wall, i * length / count, 0.058, 0.42, top, -0.09, 0.055, steel, 0);
    for (const y of [0.46, 2.46, top])
      kit.block(wall, length / 2, length, y - 0.035, y + 0.035, -0.09, 0.058, steel, 0);
  }
  if (door !== undefined) {
    const [u, , v] = wall.at(door, 0);
    swingDoors(kit, wall, door, kit.ground(u, v) + 0.105, 2.08, 2.41, 0.063, "LAURIER");
  }
}

/** The glass above the fare hall has a high spine and two unequal slopes. */
function skylight(kit: Kit) {
  const section: P2[] = [[-1.45, 4.78], [0.05, 6.29], [4.3, 4.78]];
  const ends = [3.6, 8.72];
  for (const u of ends) {
    const s = u === ends[0] ? -1 : 1;
    const wall = facing(u, 0, 90 * s);
    const triangle = section.map(([v, h]): P2 => [-s * v, h]);
    kit.panel(wall, triangle, ["hall", "#50616a"]);
    if (!kit.far) kit.block(wall, -s * 0.05, 0.09, 4.78, 6.29, 0, 0.06, steel);
  }
  for (let i = 1; i <= 2; i++) {
    const [a, b] = section[i - 1], [c, d] = section[i];
    const pane: P3[] = [[3.6, d, c], [8.72, d, c], [8.72, b, a], [3.6, b, a]];
    kit.face(pane, ["glass", "#637783"]);
    if (kit.far) continue;
    for (let j = 0; j <= 5; j++) {
      const u = 3.6 + 5.12 * j / 5;
      kit.tube([[u, b, a], [u, d, c]], 0.074, fascia, 5);
    }
  }
}

function shelter(kit: Kit) {
  box(kit, [5.3, 4.43, 0.23], [16.1, 0.36, 12.48], steel, { top: roof, under: true });
  box(kit, [-9.83, 4.15, 1.4], [15.72, 0.31, 6.8], steel, { top: roof, under: true });
  box(kit, [-2.36, 4.30, 1.4], [0.81, 0.16, 6.8], fascia);
  for (const [x, v] of [[-17.21, 0.74], [-2.23, -1.65], [-2.23, 3.12]])
    box(kit, [x, -0.78, v], [0.54, 5.22, 1.42], concrete);
  if (kit.far) return;
  for (const [x, v] of [[-1.65, -5.35], [3, -5.35], [8, -5.35], [12.31, -5.35], [12.9, -1.75], [12.9, 2.32]]) {
    box(kit, [x, 4.32, v], [0.45, 0.12, 0.45], fascia, { under: true });
    box(kit, [x, 4.30, v], [0.3, 0.03, 0.3], ["hall", "#fff1be"], { under: true });
  }
  kit.tube([[-2.15, -0.5, -5.1], [-2.15, 4.44, -5.1]], 0.095, steel, 10);
}

export const laurier: Site = {
  name: "Métro Laurier (avenue Laurier)",
  origin: [43, -1057],
  degrees: 121.25,
  radius: 23,
  roofs: [909],
  // OpenStreetMap way 354765322 v9, including the narrow gallery.
  surveyBounds: [31.883, -1073.686, 53.692, -1044.646],
  closed: [outline],
  build(kit) {
    const p = outline;
    for (const area of [plot(-19, -4, -4, 4.82), plot(-4, -10, 1.27, 4.82), plot(1.27, -10, 18, 6.7)])
      floor(kit, area, ["tile", "#b7aea6"], { lift: 0.1 });
    shelter(kit);
    skylight(kit);
    windows(kit, p[3], p[4], 10, 6.53);
    windows(kit, p[4], p[5], 14, 6.67);
    windows(kit, p[6], p[7], 12);
    windows(kit, p[7], p[0], 5);
    for (const i of [0, 1, 2, 5]) {
      const a = p[i], b = p[i + 1];
      const panel = rect(0, -0.76, reach(a, b), i === 0 ? 4.17 : 4.45);
      kit.panel(between(a, b), panel, concrete);
      if (kit.fine) kit.panel(between(b, a), panel, ["tile", "#776d63"], 0.09);
    }
    if (!kit.fine) return;
    kit.sheltered(() => {
      for (const u of [2.5, 5.5, 8.5, 11.5])
        box(kit, [u, 4.29, 0.6], [0.16, 0.14, 7.3], ["hall", "#fcefcf"], { under: true });
      box(kit, [1.2, -0.3, 1.85], [2.7, 4.75, 2.8], fascia);
      for (const x of [-15.3, -10.3, -5.3, 4.1, 9.4])
        box(kit, [x, 0, 2.75], [0.36, 4.2, 0.54], concrete);
      for (const v of [-1.42, 1.42]) {
        box(kit, [-9.25, 0.02, v], [10.5, 0.99, 0.22], fascia);
        box(kit, [-9.25, 1.01, v], [10.55, 0.08, 0.25], steel);
      }
      for (const u of [3.8, 5.1, 6.4, 7.7]) {
        box(kit, [u, 0, 1.2], [0.25, 1.15, 1.7], steel);
        box(kit, [u, 1.15, 1.2], [0.27, 0.15, 1.73], fascia);
      }
    });
  },
};
