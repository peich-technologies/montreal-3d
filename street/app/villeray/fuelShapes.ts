import * as T from "three";
import type { Chore } from "./chores.ts";
import { Drawn, type Area } from "./drawn.ts";
import {
  before,
  columnsOf,
  doorOf,
  halfAcross,
  halfIsland,
  headingOf,
  middleOf,
  placeAt,
  thingsOf,
  wallOf,
  type FuelStation,
  type FuelThing,
} from "./fuelPlan.ts";
import { inside, type Point } from "./geo.ts";
import type { Stuff, Vec } from "./kit.ts";
import { sidewalkRise } from "./slabs.ts";

// Real sizes in metres. Everything is measured from the middle of its station, on the level ground there.

type Look = { main: string; second: string; letters: string; name: string; slant?: string };
/** The colours of each brand. Names are written in a plain typeface, without anyone's emblem. */
const looks: Record<string, Look> = {
  Esso: { main: "#1450a3", second: "#d8232a", letters: "#ffffff", name: "Esso", slant: "italic" },
  Shell: { main: "#f7c600", second: "#d42a1e", letters: "#c8201a", name: "Shell" },
  "Petro-Canada": { main: "#c8142b", second: "#f3f4f4", letters: "#ffffff", name: "Petro-Canada" },
  Ultramar: { main: "#123f8c", second: "#f6c400", letters: "#ffffff", name: "Ultramar", slant: "italic" },
  "Canadian Tire": { main: "#c9202b", second: "#1f7a3e", letters: "#ffffff", name: "Canadian Tire" },
  "Couche-Tard": { main: "#c4202c", second: "#f39a1c", letters: "#ffffff", name: "Couche-Tard" },
  Crevier: { main: "#1d3f86", second: "#e4332b", letters: "#ffffff", name: "Crevier" },
  Costco: { main: "#f2f2ef", second: "#d9232e", letters: "#c8202c", name: "Costco" },
  Sonic: { main: "#1f5fae", second: "#f0b81c", letters: "#ffffff", name: "Sonic", slant: "italic" },
  Mobil: { main: "#f3f4f5", second: "#d8262e", letters: "#1b3f94", name: "Mobil" },
  Petroplus: { main: "#16713f", second: "#f2c31c", letters: "#ffffff", name: "Petroplus" },
  Harnois: { main: "#b5202b", second: "#eceded", letters: "#ffffff", name: "Harnois" },
  "Super Gaz": { main: "#2a2f36", second: "#e5871c", letters: "#ffffff", name: "Super Gaz" },
};
export const brands = Object.keys(looks);

const sheet = 1024;
const blank: [number, number] = [980, 984];
/** Six names fill the top of the sheet, and the others two rows of smaller ones at its foot. */
export function nameAt(brand: string): Area {
  const k = brands.indexOf(brand),
    n = k - 6;
  return k < 6 ? [(k % 2) * 312, Math.floor(k / 2) * 82, 304, 74] : [(n % 4) * 246, 836 + Math.floor(n / 4) * 62, 238, 58];
}
export function bandAt(brand: string): Area {
  const k = brands.indexOf(brand),
    n = k - 6;
  if (k < 6) return [(k % 3) * 208, 248 + Math.floor(k / 3) * 44, 200, 36];
  return n < 4 ? [n * 208, 960, 200, 36] : [696, 596 + (n - 4) * 39, 200, 36];
}
const cells = "0123456789,-";
const digitAt = (sign: string): Area => [cells.indexOf(sign) * 44, 340, 40, 62];
const interior: Area = [632, 0, 392, 236],
  door: Area = [632, 244, 104, 204],
  shutter: Area = [744, 244, 276, 200],
  face: Area = [0, 456, 160, 256],
  worn: Area = [168, 456, 256, 256],
  stained: Area = [432, 456, 256, 256],
  posters: Area[] = [0, 1, 2].map((i) => [696 + i * 108, 456, 100, 134]),
  grades: Area[] = [0, 1, 2].map((i) => [i * 164, 408, 156, 40]),
  ice: Area = [0, 720, 220, 72],
  propane: Area = [228, 720, 220, 60],
  washing: Area = [456, 720, 260, 60],
  air: Area = [724, 720, 84, 84],
  height: Area = [456, 788, 250, 40],
  off: Area = [816, 720, 84, 84];

const chance = (n: number) => Math.abs(Math.sin(n * 91.7) * 4375.85) % 1;

/** Everything that is written and drawn on a station, all by this project. A phone gets half the size. */
export function fuelSheet(phone: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = phone ? sheet / 2 : sheet;
  const pen = canvas.getContext("2d")!;
  pen.scale(canvas.width / sheet, canvas.width / sheet);
  const fill = (colour: string, [x, y, w, h]: Area) => {
    pen.fillStyle = colour;
    pen.fillRect(x, y, w, h);
  };
  /** Writes in the middle of an area, as large as asked or as fits. */
  const write = (text: string, [x, y, w, h]: Area, colour: string, size = h * 0.72, slant = "") => {
    pen.fillStyle = colour;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `${slant} 800 ${size}px Helvetica, Arial, sans-serif`;
    pen.fillText(text, x + w / 2, y + h / 2 + size * 0.04, w * 0.92);
  };
  fill("#ffffff", [0, 0, sheet, sheet]);
  for (const brand of brands) {
    const { main, letters, name, slant } = looks[brand];
    fill(main, nameAt(brand));
    write(name, nameAt(brand), letters, nameAt(brand)[3] * 0.76, slant);
    fill(main, bandAt(brand));
    write("DÉPANNEUR", bandAt(brand), letters, 25);
  }
  // Shelves under bright tubes, with the fridges along the back.
  fill("#8b8478", interior);
  fill("#d9d5c8", [632, 0, 392, 40]);
  for (let i = 0; i < 5; i++) fill("#ffffff", [650 + i * 78, 10, 52, 9]);
  for (let i = 0; i < 9; i++) {
    fill("#1c2a31", [640 + i * 42, 44, 38, 92]);
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 6; k++) fill(`hsl(${Math.floor(chance(i * 31 + row * 7 + k) * 12) * 30} 34% ${26 + 26 * chance(k + row)}%)`, [643 + i * 42 + k * 5.6, 52 + row * 21, 4.4, 15]);
  }
  for (let i = 0; i < 4; i++) {
    fill("#5e5a52", [636 + i * 98, 130, 88, 92]);
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 11; k++) fill(`hsl(${Math.floor(chance(i * 17 + row * 5 + k * 3) * 14) * 26} 38% ${30 + 30 * chance(k * 5 + i)}%)`, [639 + i * 98 + k * 7.6, 134 + row * 22, 6.4, 13 + 4 * chance(k + i)]);
  }
  fill("#6b655a", [632, 222, 392, 14]);
  // Seen through glass by day, the back of the shop lies in the dark.
  const depth = pen.createLinearGradient(0, 40, 0, 236);
  depth.addColorStop(0, "rgb(18 26 32 / .62)");
  depth.addColorStop(1, "rgb(18 26 32 / .28)");
  pen.fillStyle = depth;
  pen.fillRect(632, 40, 392, 196);
  // A pair of glass doors.
  fill("#2f3a40", door);
  pen.drawImage(canvas, ...([640, 40, 96, 190].map((v) => (v * canvas.width) / sheet) as [number, number, number, number]), 638, 252, 92, 188);
  pen.globalAlpha = 0.45;
  fill("#22303a", door);
  pen.globalAlpha = 1;
  for (const [x, w] of [[632, 6], [680, 8], [730, 6]]) fill("#aeb4b6", [x, 244, w, 204]);
  for (const y of [244, 440]) fill("#aeb4b6", [632, y, 104, 8]);
  for (const x of [674, 688]) fill("#e9ecec", [x, 330, 5, 50]);
  fill("#2f8a4a", [642, 292, 32, 14]);
  write("OUVERT", [642, 292, 32, 14], "#ffffff", 8);
  // A door that rolls up, with a row of panes.
  fill("#c9cdce", shutter);
  for (let i = 1; i < 5; i++) fill("#9ea3a5", [744, 244 + i * 40, 276, 3]);
  for (let i = 0; i < 6; i++) fill("#26323a", [754 + i * 44, 290, 36, 28]);
  // Digits of light.
  for (const sign of cells) {
    fill("#0b0c0d", digitAt(sign));
    write(sign, digitAt(sign), "#ffb21a", 60);
  }
  ["Ordinaire", "Super", "Diesel"].forEach((grade, i) => {
    fill("#0b0c0d", grades[i]);
    write(grade, grades[i], "#f4f4f2", 30);
  });
  // The face of a pump: screens, the card reader, three grades and the small print.
  fill("#e4e6e6", face);
  fill("#17191b", [10, 466, 140, 74]);
  fill("#9fb7a2", [18, 473, 124, 26]);
  write("48,20 $", [18, 473, 124, 26], "#1a2a1e", 20);
  fill("#9fb7a2", [18, 505, 124, 26]);
  write("31,14 L", [18, 505, 124, 26], "#1a2a1e", 20);
  fill("#24282b", [10, 548, 66, 66]);
  fill("#5fa3d6", [16, 554, 54, 28]);
  for (let i = 0; i < 12; i++) fill("#c6cacb", [18 + (i % 4) * 13, 587 + Math.floor(i / 4) * 8, 10, 5.5]);
  fill("#24282b", [84, 548, 66, 66]);
  fill("#0a0b0c", [92, 560, 50, 7]);
  fill("#3aa657", [92, 574, 50, 5]);
  write("CARTE", [86, 584, 62, 24], "#e8eaea", 15);
  (["87", "91", "D"] as const).forEach((grade, i) => {
    const colour = ["#e9e9e4", "#e3b51f", "#2e8b4d"][i];
    fill("#33383b", [10 + i * 48, 622, 44, 44]);
    pen.beginPath();
    pen.arc(32 + i * 48, 644, 17, 0, 7);
    pen.fillStyle = colour;
    pen.fill();
    write(grade, [10 + i * 48, 622, 44, 44], i === 1 ? "#1b1b1b" : i ? "#ffffff" : "#1b1b1b", 19);
  });
  fill("#c8322c", [10, 674, 140, 14]);
  write("DÉFENSE DE FUMER", [10, 674, 140, 14], "#ffffff", 11);
  write("ARRÊTEZ LE MOTEUR", [10, 692, 140, 14], "#3a3d3f", 10);
  // Slabs of concrete with their joints, one of them with the drops of many cars.
  for (const area of [worn, stained]) {
    fill("#a9a69d", area);
    for (let i = 0; i < 900; i++) {
      const tone = 150 + Math.floor(40 * chance(i + area[0]));
      fill(`rgb(${tone} ${tone - 3} ${tone - 12} / .35)`, [area[0] + 252 * chance(i * 3.1), area[1] + 252 * chance(i * 7.7), 2 + 7 * chance(i), 2 + 5 * chance(i * 2)]);
    }
    for (const at of [0, 126, 252]) {
      fill("#6c6a64", [area[0] + at, area[1], 3, 256]);
      fill("#6c6a64", [area[0], area[1] + at, 256, 3]);
    }
    for (let i = 0; i < (area === stained ? 26 : 6); i++) {
      const [x, y, r] = [area[0] + 24 + 208 * chance(i * 5.3), area[1] + 24 + 208 * chance(i * 9.1), 3 + 17 * chance(i * 1.7) ** 2];
      const spot = pen.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, "rgb(28 26 24 / .55)");
      spot.addColorStop(0.6, "rgb(36 33 30 / .3)");
      spot.addColorStop(1, "rgb(40 38 34 / 0)");
      pen.fillStyle = spot;
      pen.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  ([["CAFÉ", "FRAIS", "#5b3420", "#f4e3c2"], ["2 POUR", "5 $", "#d3242b", "#fff2a8"], ["LAIT", "PAIN", "#1d5fa8", "#ffffff"]] as const).forEach(([a, b, back, letters], i) => {
    const [x, y, w, h] = posters[i];
    fill(back, posters[i]);
    write(a, [x, y + 14, w, 46], letters, 30);
    write(b, [x, y + 66, w, 52], letters, 34);
  });
  fill("#e8f1f6", ice);
  write("GLACE", ice, "#1c69ae", 58, "italic");
  fill("#f0f0ec", propane);
  write("PROPANE", propane, "#c4262b", 40);
  fill("#1c69ae", washing);
  write("LAVE-AUTO", washing, "#ffffff", 42, "italic");
  fill("#1c69ae", air);
  write("AIR", air, "#ffffff", 40);
  fill("#f2c219", height);
  write("HAUTEUR LIBRE 4,2 m", height, "#17191b", 21);
  fill("#ffffff", off);
  pen.lineWidth = 8;
  pen.strokeStyle = "#c8262b";
  pen.beginPath();
  pen.arc(858, 762, 34, 0, 7);
  pen.moveTo(834, 738);
  pen.lineTo(882, 786);
  pen.stroke();
  fill("#33383b", [838, 758, 40, 8]);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = phone ? 2 : 8;
  return texture;
}

const steel: Stuff = { colour: "#a9adae", rough: 0.35, metal: 0.7 },
  black: Stuff = { colour: "#1b1d1f", rough: 0.55 },
  rubber: Stuff = { colour: "#151617", rough: 0.8 },
  white: Stuff = { colour: "#eceded", rough: 0.45 },
  concrete: Stuff = { colour: "#a5a29a", rough: 0.9 },
  asphalt: Stuff = { colour: "#4c4c4d", rough: 1 },
  yellow: Stuff = { colour: "#e2b21a", rough: 0.55 },
  paint: Stuff = { colour: "#d9d8d2", rough: 1 },
  stucco: Stuff = { colour: "#d3cdc0", rough: 1 },
  plinth: Stuff = { colour: "#77736c", rough: 0.9 },
  frame: Stuff = { colour: "#4a4f52", rough: 0.4, metal: 0.4 },
  lamp: Stuff = { colour: "#ffffff", rough: 0.4, glow: 0.5 },
  /** What shines through letters and panes: faint by day. */
  lit = (glow: number): Stuff => ({ colour: "#ffffff", rough: 0.4, glow });

type Ground = (x: number, z: number) => number;
/** Which corners of the shape belong to one thing: from which corner on, and how many. */
export type Piece = [from: number, many: number];

class Forecourt extends Drawn {
  /** No snow lies on what stands under a roof. */
  dry = false;
  private readonly site: FuelStation;
  private readonly ground: Ground;
  readonly level: number;
  constructor(s: FuelStation, ground: Ground) {
    super(sheet, blank);
    this.site = s;
    this.ground = ground;
    this.level = ground(s.x, s.z);
  }
  protected add(p: Vec, n: Vec) {
    const corner = super.add(p, n);
    if (this.dry && n[1] > 0.5) this.finish[corner * 3] = 1;
    return corner;
  }
  /** How high the ground is at a place of the map, from the middle of the station. */
  up = ([x, z]: Point) => this.ground(x, z) - this.level;
  /** Starts a new object at a place of the map. */
  place(p: Point, heading = 0, lift = 0) {
    this.stand(p[0] - this.site.x, this.up(p) + lift, p[1] - this.site.z, heading);
    return this;
  }
  /** A flat outline of the map at a height, or as high above the ground as asked, in pieces that follow it. */
  cover(ring: Point[], lift: number, stuff: Stuff, { cell = 0, heading = 0, tile, level }: { cell?: number; heading?: number; tile?: (i: number, k: number) => Area; level?: number } = {}) {
    const [c, s] = [Math.cos(heading), Math.sin(heading)],
      [ox, oz] = middleOf(ring);
    const own = ring.map(([x, z]): Point => [(x - ox) * c - (z - oz) * s, (x - ox) * s + (z - oz) * c]);
    const out = ([u, v]: Point): Point => [ox + u * c + v * s, oz - u * s + v * c];
    const [us, vs] = [0, 1].map((k) => own.map((p) => p[k]));
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const [m, n] = cell ? [Math.ceil((u1 - u0) / cell), Math.ceil((v1 - v0) / cell)] : [1, 1];
    const [du, dv] = [(u1 - u0) / m, (v1 - v0) / n];
    this.stand(0, 0, 0).of(stuff);
    for (let i = 0; i < m; i++)
      for (let k = 0; k < n; k++) {
        const [a, b] = [u0 + i * du, v0 + k * dv];
        let part = own;
        if (cell) for (const far of [(p: Point) => p[0] - a, (p: Point) => a + du - p[0], (p: Point) => p[1] - b, (p: Point) => b + dv - p[1]]) part = kept(part, far);
        if (part.length < 3) continue;
        const area = tile?.(i, k);
        const ids = part.map((p) => {
          const [x, z] = out(p);
          const id = this.add([x - this.site.x, level ?? this.up([x, z]) + lift, z - this.site.z], [0, level === undefined || lift >= 0 ? 1 : -1, 0]);
          if (area) this.show(id, area[0] + 1 + ((p[0] - a) / du) * (area[2] - 2), area[1] + 1 + ((p[1] - b) / dv) * (area[3] - 2));
          return id;
        });
        for (const t of T.ShapeUtils.triangulateShape(part.map(([u, v]) => new T.Vector2(u, v)), [])) this.indices.push(ids[t[0]], ids[t[2]], ids[t[1]]);
      }
    return this;
  }
  /** A picture on a wall, which faces forward. */
  hang([x, y, z]: Vec, wide: number, high: number, area: Area, stuff?: Stuff) {
    return this.picture([x, y, z], [0, 0, -wide], [0, high, 0], area, stuff);
  }
}
/** The part of an outline on one side of a line. */
function kept(ring: Point[], far: (p: Point) => number) {
  const rest: Point[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      [a, b] = [far(p), far(q)];
    if (a >= 0) rest.push(p);
    if (a * b < 0) rest.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
  });
  return rest;
}
/** A band along every edge of an outline: from, to and how thick, standing out by half of that. */
function band(kit: Forecourt, ring: Point[], base: number, from: number, to: number, thick: number, stuff: Stuff, only?: (edge: number) => boolean) {
  ring.forEach((_, i) => {
    if (only && !only(i)) return;
    const wall = wallOf(ring, i);
    if (wall.long < 0.05) return;
    const mid = before(wall, wall.long / 2, 0);
    kit.place(mid, wall.heading, base - kit.up(mid)).of(stuff).box([0, (from + to) / 2, 0], [thick, to - from, wall.long + thick * 0.98]);
  });
}

/** Open pumps have a lamp to each side on a post. */
function lampPosts(kit: Forecourt, s: FuelStation) {
  for (const foot of columnsOf(s)) {
    const tall = s.top - 0.6;
    kit.place(foot, headingOf(s)).of(steel).box([0, tall / 2, 0], [0.13, tall, 0.13]);
    kit.of(steel).box([0, tall - 0.05, 0], [0.08, 0.08, 1.5]);
    for (const side of [1, -1]) {
      kit.of(steel).box([0, tall, side * 0.9], [0.34, 0.1, 0.62]);
      kit.of(lamp).box([0, tall - 0.06, side * 0.9], [0.26, 0.04, 0.5]);
    }
  }
}

const fascia = 0.95;
function canopy(kit: Forecourt, s: FuelStation, look: Look) {
  const base = 0,
    under = s.top - fascia + 0.1;
  band(kit, s.canopy, base, s.top - fascia, s.top, 0.14, { colour: look.main, rough: 1, glow: 0.12 });
  band(kit, s.canopy, base, s.top - fascia + 0.1, s.top - fascia + 0.24, 0.19, { colour: look.second, rough: 0.35, glow: 0.14 });
  s.canopy.forEach((_, i) => {
    const wall = wallOf(s.canopy, i);
    if (wall.long < 6) return;
    const wide = Math.min(3.1, wall.long * 0.4),
      mid = before(wall, wall.long / 2, 0);
    kit.place(mid, wall.heading, base - kit.up(mid)).hang([0.085, s.top - fascia / 2 + 0.12, 0], wide, (wide * 74) / 304, nameAt(s.brand), { colour: "#ffffff", rough: 1, glow: 0.12 });
  });
  kit.cover(s.canopy, 0, { colour: "#8c8d8b", rough: 0.9 }, { level: s.top - 0.16 });
  kit.cover(s.canopy, -1, { colour: "#e9ebea", rough: 1, glow: 0.06 }, { level: under });
  // Lamps set into the ceiling, in rows along the islands.
  const heading = headingOf(s);
  const mid = middleOf(s.canopy);
  for (let u = -4; u <= 4; u++)
    for (let v = -6; v <= 6; v++) {
      const p = placeAt([mid[0], mid[1], heading], (u + 0.5) * 3.1, v * 2.9);
      const corners = [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([a, b]) => placeAt([p[0], p[1], heading], a, b));
      if (!corners.every((q) => inside(q, [s.canopy]))) continue;
      kit.place(p, heading, base - kit.up(p)).of(lamp).box([0, under - 0.02, 0], [0.62, 0.05, 0.62]);
      kit.of(steel).box([0, under - 0.005, 0], [0.74, 0.03, 0.74]);
    }
  for (const foot of columnsOf(s)) {
    const tall = under - kit.up(foot);
    kit.place(foot, heading).of(white).box([0, tall / 2, 0], [0.26, tall + 0.2, 0.26]);
    kit.of({ colour: look.main, rough: 0.45 }).box([0, 1.05, 0], [0.34, 1.6, 0.34]);
    kit.of({ colour: look.second, rough: 0.45 }).box([0, 1.9, 0], [0.35, 0.1, 0.35]);
    kit.picture([0, 2.35, 0.135], [0.25, 0, 0], [0, 0.25, 0], off);
    kit.picture([0, 2.35, -0.135], [-0.25, 0, 0], [0, 0.25, 0], off);
  }
}

function island(kit: Forecourt, [x, z, heading]: readonly [number, number, number]) {
  kit.place([x, z], heading);
  const r = halfAcross;
  const ring = (grow: number): [number, number][] =>
    Array.from({ length: 14 }, (_, i) => {
      const side = i < 7 ? 1 : -1,
        t = ((i % 7) / 6 - 0.5) * Math.PI * side;
      return [side * (halfIsland - r) + Math.cos(t) * (r + grow) * side, Math.sin(t) * (r + grow)];
    });
  // Round ends, a face painted yellow and a top of concrete.
  const outer = ring(0).map(([u, v]): Vec => [u, 0.15, v]);
  const low = ring(0.02).map(([u, v]): Vec => [u, -0.25, v]);
  kit.of(yellow).sheet([[...low, low[0]], [...outer, outer[0]]]);
  const spots = outer.map(([u, , v]) => placeAt([x, z, heading], u, v));
  kit.cover(spots, 0, concrete, { level: kit.up([x, z]) + 0.15 });
}

function nozzle(kit: Forecourt, x: number, side: number, colour: string) {
  const z = side * 0.29;
  // The holster, the handle in the colour of its fuel and the hose, which hangs down and comes back.
  kit.of(black).box([x, 1.12, z], [0.13, 0.34, 0.06]);
  kit.of({ colour, rough: 0.5 }).tube([[x, 1.2, z + side * 0.05], [x, 1.08, z + side * 0.09], [x, 0.96, z + side * 0.07]], [0.026, 0.034, 0.024], 6);
  kit.of(steel).tube([[x, 1.2, z + side * 0.05], [x, 1.28, z + side * 0.03]], 0.014, 5);
  const path = Array.from({ length: 9 }, (_, i): Vec => {
    const t = i / 8;
    return [x + Math.sign(x) * 0.1 * Math.sin(t * Math.PI), 0.96 + (1.72 - 0.96) * t - 0.78 * Math.sin(t * Math.PI) * (1 - t * 0.5), z + side * (0.07 + 0.12 * Math.sin(t * Math.PI))];
  });
  kit.of(rubber).tube(path, 0.015, 5, false);
}
function pump(kit: Forecourt, look: Look, brand: string, diesel: boolean) {
  kit.of(black).box([0, 0.2, 0], [0.98, 0.12, 0.5]);
  kit.of(white).box([0, 1.0, 0], [0.96, 1.5, 0.52]);
  for (const x of [-0.5, 0.5]) kit.of({ colour: look.main, rough: 0.4 }).box([x, 1.02, 0], [0.08, 1.6, 0.58]);
  kit.of({ colour: look.main, rough: 0.4 }).box([0, 1.94, 0], [1.12, 0.3, 0.6]);
  kit.of({ colour: look.second, rough: 0.4, glow: 0.12 }).box([0, 1.76, 0], [1.1, 0.06, 0.62]);
  for (const side of [1, -1]) {
    kit.picture([0, 1.13, side * 0.264], [side * 0.62, 0, 0], [0, 0.99, 0], face, lit(0.1));
    kit.picture([0, 1.94, side * 0.302], [side * 1.0, 0, 0], [0, 0.243, 0], nameAt(brand), lit(0.16));
    kit.of({ colour: "#c9cccc", rough: 0.4, metal: 0.4 }).box([0, 0.47, side * 0.265], [0.8, 0.3, 0.012]);
    nozzle(kit, 0.4 * side, side, "#1d1f21");
    if (diesel) nozzle(kit, -0.4 * side, side, "#2e8b4d");
  }
}
function bin(kit: Forecourt, look: Look) {
  kit.of({ colour: "#3a3f42", rough: 0.6 }).box([0, 0.62, 0], [0.42, 0.94, 0.44], 0.92);
  kit.of({ colour: look.main, rough: 0.5 }).box([0, 1.13, 0], [0.46, 0.12, 0.48]);
  for (const side of [1, -1]) kit.of(black).box([0, 0.96, side * 0.222], [0.3, 0.13, 0.02]);
  // Water and a squeegee for the windshield, and paper to dry it.
  kit.of({ colour: "#1f5fa6", rough: 0.5 }).box([0.31, 0.78, 0], [0.2, 0.26, 0.3], 0.85);
  kit.of(steel).tube([[0.31, 0.75, 0.05], [0.4, 1.32, 0.1]], 0.011, 5);
  kit.of(rubber).box([0.41, 1.34, 0.11], [0.05, 0.05, 0.24]);
  kit.of(white).box([0, 1.3, 0], [0.24, 0.24, 0.26]);
}
function bollard(kit: Forecourt) {
  kit.of(yellow).tube([[0, -0.2, -0.32], [0, 0.78, -0.32], [0, 0.9, -0.25], [0, 0.93, 0], [0, 0.9, 0.25], [0, 0.78, 0.32], [0, -0.2, 0.32]], 0.05, 7);
  for (const z of [-0.32, 0.32]) kit.of(black).tube([[0, 0.44, z], [0, 0.56, z]], 0.052, 7, false);
}
function iceBox(kit: Forecourt) {
  kit.of(white).box([0, 0.98, 0], [0.74, 1.76, 1.66]);
  kit.of(black).box([0, 0.06, 0], [0.7, 0.1, 1.6]);
  for (const z of [-0.41, 0.41]) {
    kit.of({ colour: "#dfe5e8", rough: 0.35 }).box([0.38, 0.86, z], [0.04, 1.36, 0.76]);
    kit.of(steel).box([0.42, 0.95, z * 0.18], [0.03, 0.34, 0.03]);
    kit.hang([0.405, 0.98, z], 0.66, 0.22, ice);
  }
  kit.hang([0.375, 1.72, 0], 0.86, 0.26, ice, lit(0.12));
}
function cage(kit: Forecourt) {
  const [deep, high, wide] = [0.66, 1.62, 1.5];
  for (const x of [-deep / 2, deep / 2]) for (const z of [-wide / 2, 0, wide / 2]) kit.of(steel).box([x, high / 2, z], [0.045, high, 0.045]);
  for (const y of [0.07, 0.82, high]) kit.of({ colour: "#8f9496", rough: 0.6, metal: 0.4 }).box([0, y, 0], [deep, 0.04, wide]);
  for (let i = 1; i < 10; i++) {
    const z = (i / 10 - 0.5) * wide;
    kit.of(steel).box([deep / 2, high / 2, z], [0.012, high, 0.012]);
  }
  for (const y of [0.09, 0.84])
    for (const z of [-0.54, -0.18, 0.18, 0.54])
      kit.of({ colour: "#e6e7e4", rough: 0.4 }).turned([[0.09, y], [0.15, y + 0.06], [0.15, y + 0.38], [0.07, y + 0.46], [0.07, y + 0.55], [0, y + 0.55]], 8, 0.06, z);
  kit.hang([deep / 2 + 0.03, 0.82, 0], 0.9, 0.245, propane);
}
function airPump(kit: Forecourt) {
  kit.of(concrete).box([0, 0.04, 0], [0.7, 0.18, 0.7]);
  kit.of({ colour: "#1c69ae", rough: 0.45 }).box([0, 0.8, 0], [0.36, 1.36, 0.48]);
  kit.of(white).box([0.02, 1.52, 0], [0.4, 0.1, 0.52]);
  kit.hang([0.19, 1.2, 0], 0.36, 0.36, air, lit(0.1));
  kit.of(black).box([0.19, 0.82, 0], [0.02, 0.2, 0.3]);
  const coil = Array.from({ length: 25 }, (_, i): Vec => [0.05 * Math.sin(i * 0.4), 0.72 + 0.17 * Math.cos((i / 8) * Math.PI * 2), 0.27 + i * 0.004 + 0.02 * Math.sin((i / 8) * Math.PI * 2)]);
  kit.of(rubber).tube(coil.map(([, y, z], i): Vec => [0.17 * Math.sin((i / 8) * Math.PI * 2), y, z]), 0.012, 5, false);
}

/** How a price is written on the sign, in cents a litre. */
export const priced = (cents: number) => cents.toFixed(1).replace(".", ",");
function priceSign(kit: Forecourt, s: FuelStation, look: Look) {
  const wide = 2.3,
    rows = s.prices.flatMap((p, i) => (p === null ? [] : [{ p, i }]));
  const low = 1.5,
    row = 0.62,
    head = low + rows.length * row + 0.12,
    tall = head + 0.5 + 1.15;
  for (const z of [-0.95, 0.95]) kit.of({ colour: "#8d9294", rough: 0.4, metal: 0.5 }).box([0, tall / 2 - 0.15, z], [0.16, tall + 0.3, 0.16]);
  kit.of({ colour: "#17191b", rough: 0.5 }).box([0, (low + head) / 2, 0], [0.34, head - low, wide]);
  kit.of({ colour: look.main, rough: 0.4, glow: 0.12 }).box([0, (head + tall) / 2, 0], [0.36, tall - head, wide]);
  kit.of({ colour: look.second, rough: 0.4, glow: 0.14 }).box([0, tall + 0.05, 0], [0.38, 0.1, wide + 0.04]);
  for (const side of [1, -1]) {
    /** A picture on a face of the sign, so far to the right as one reads it. */
    const put = (right: number, y: number, w: number, h: number, area: Area, glow: number, out = 0.186) =>
      kit.picture([side * out, y, -side * right], [0, 0, -side * w], [0, h, 0], area, lit(glow));
    put(0, tall - 0.55, 2.16, (2.16 * 74) / 304, nameAt(s.brand), 0.12);
    put(0, head + 0.27, 2.0, 0.36, bandAt(s.brand), 0.12);
    rows.forEach(({ p, i }, n) => {
      const y = head - 0.06 - (n + 0.5) * row;
      put(-0.66, y, 0.86, 0.22, grades[i], 0.18, 0.176);
      const text = priced(p);
      let x = -0.14;
      for (const sign of text) {
        const w = sign === "," ? 0.16 : 0.27;
        const [ax, ay, aw, ah] = digitAt(sign);
        put(x + w / 2, y, w, 0.5, sign === "," ? [ax + 9, ay, aw - 18, ah] : [ax, ay, aw, ah], 0.42, 0.176);
        x += w + 0.005;
      }
    });
  }
}
/** The bed that a sign stands in, with a kerb around it and a few low shrubs. */
function signBed(kit: Forecourt, s: FuelStation) {
  if (!s.sign) return;
  kit.place([s.sign[0], s.sign[1]], s.sign[2]);
  for (const x of [-0.55, 0.55]) kit.of(concrete).box([x, 0.02, 0], [0.14, 0.32, 3.1]);
  for (const z of [-1.5, 1.5]) kit.of(concrete).box([0, 0.02, z], [1.2, 0.32, 0.14]);
  kit.of({ colour: "#4a3b2c", rough: 0.95 }).box([0, -0.02, 0], [1.05, 0.28, 3]);
  for (let i = 0; i < 6; i++) {
    const r = 0.2 + 0.1 * chance(i + s.x);
    kit.of({ colour: ["#4c6b35", "#5d7a3c", "#3f5b32"][i % 3], rough: 0.95 }).turned([[r * 0.7, 0.1], [r, 0.1 + r * 0.6], [r * 0.75, 0.1 + r * 1.2], [0, 0.1 + r * 1.45]], 7, (i % 2) * 0.3 - 0.15, -1.2 + i * 0.48);
  }
}

/** Walls, roof, windows and signs of a shop. */
function shop(kit: Forecourt, s: FuelStation, look: Look) {
  const front = wallOf(s.shop, s.front),
    base = kit.up(before(front, front.long / 2, 0.3)),
    top = s.booth ? Math.min(s.eaves, s.top - fascia - 0.15) : s.eaves;
  const sill = 0.5,
    sash = Math.min(2.65, top - 0.85);
  s.shop.forEach((_, i) => {
    const wall = wallOf(s.shop, i);
    if (wall.long < 0.05) return;
    const mid = before(wall, wall.long / 2, 0);
    kit.place(mid, wall.heading, base - kit.up(mid));
    const board = (from: number, to: number, stuff: Stuff, out = 0) =>
      kit.of(stuff).sheet([from, to].map((y) => [0.5, -0.5].map((k): Vec => [out, y, k * wall.long])));
    board(-1, sill, plinth);
    board(sill, top, stucco);
    kit.of(plinth).box([0.02, sill, 0], [0.06, 0.06, wall.long]);
  });
  // A band in the colours of the brand around the top, above the walls that people see.
  band(kit, s.shop, base, top - 0.72, top - 0.04, 0.16, { colour: look.main, rough: 1, glow: 0.1 });
  band(kit, s.shop, base, top - 0.8, top - 0.7, 0.2, { colour: look.second, rough: 0.4, glow: 0.1 });
  band(kit, s.shop, base, top - 0.04, top + 0.12, 0.22, { colour: "#b9bbb9", rough: 0.5, metal: 0.3 });
  kit.cover(s.shop, 0, { colour: "#86847e", rough: 0.9 }, { level: base + top - 0.06 });
  const mid = before(front, front.long / 2, 0),
    entry = doorOf(front.long);
  kit.place(mid, front.heading, base - kit.up(mid));
  /** Where something so far along the front is, seen from the kit. */
  const over = (along: number) => front.long / 2 - along;
  const name = Math.min(3, front.long * 0.42);
  kit.hang([0.1, top - 0.38, over(Math.max(entry, name / 2 + 0.2))], name, name * 0.18, bandAt(s.brand), { colour: "#ffffff", rough: 1, glow: 0.1 });
  const wide = 1.5;
  kit.hang([0.03, 1.12, over(entry)], wide, 2.24, door, lit(0.3));
  for (const k of [-1, 1]) kit.of(frame).box([0.04, 1.14, over(entry) + (k * wide) / 2], [0.1, 2.28, 0.07]);
  kit.of(frame).box([0.04, 2.28, over(entry)], [0.1, 0.08, wide + 0.12]);
  kit.of({ colour: "#5b5d5e", rough: 0.9 }).box([0.75, 0.0, over(entry)], [1.4, 0.05, 1.7]);
  // Panes on both sides of the door, as wide as fits.
  for (const [from, to] of [[0.45, entry - wide / 2 - 0.25], [entry + wide / 2 + 0.25, front.long - 0.45]]) {
    const many = Math.floor((to - from) / 1.35);
    if (many < 1) continue;
    const step = (to - from) / many;
    for (let i = 0; i < many; i++) {
      const at = over(from + (i + 0.5) * step),
        x0 = interior[0] + Math.floor(chance(i + s.z) * 3) * 98;
      kit.hang([0.025, (sill + sash) / 2, at], step, sash - sill, [x0, 0, Math.min(196, 1024 - x0), 236], lit(0.36));
      kit.of(frame).box([0.04, (sill + sash) / 2, at - step / 2], [0.09, sash - sill, 0.06]);
      if (i === many - 1) kit.of(frame).box([0.04, (sill + sash) / 2, at + step / 2], [0.09, sash - sill, 0.06]);
      if (chance(i * 3 + s.x) < 0.6) kit.hang([0.035, sill + 0.62, at + 0.12], 0.62, 0.83, posters[Math.floor(chance(i + s.x) * 3)], lit(0.06));
    }
    for (const y of [sill, sash]) kit.of(frame).box([0.04, y, over((from + to) / 2)], [0.1, 0.07, to - from]);
  }
  for (let i = 0; i < 3; i++) kit.of(lamp).box([0.3, top - 0.86, over(front.long * (0.2 + 0.3 * i))], [0.28, 0.04, 0.5]);
  if (s.bay !== null) shutterOn(kit, s.shop, s.bay, base, top);
  if (s.booth) return;
  // What cools the shop and its fridges stands on the roof.
  const centre = middleOf(s.shop);
  if (!inside(centre, [s.shop])) return;
  kit.place(centre, front.heading, base - kit.up(centre) + top);
  kit.of({ colour: "#b7b9b7", rough: 0.6, metal: 0.3 }).box([0, 0.5, 0.2], [1.3, 1, 1.9]);
  kit.of(black).turned([[0.42, 1], [0.42, 1.06], [0, 1.06]], 14, 0, 0.6);
  kit.of({ colour: "#a5a8a7", rough: 0.6, metal: 0.3 }).box([0.3, 0.3, -1.6], [0.8, 0.7, 0.9]);
}
/** The door of a car wash on a wall, and its sign. */
function shutterOn(kit: Forecourt, ring: Point[], edge: number, base: number, top: number) {
  const wall = wallOf(ring, edge),
    mid = before(wall, wall.long / 2, 0);
  const wide = Math.min(3.4, wall.long - 0.6),
    high = Math.min(2.9, top - 0.95);
  kit.place(mid, wall.heading, base - kit.up(mid)).hang([0.04, high / 2, 0], wide, high, shutter);
  for (const k of [-1, 1]) {
    kit.of(frame).box([0.06, high / 2, (k * (wide + 0.12)) / 2], [0.14, high, 0.14]);
    kit.of(yellow).box([0.6, 0.45, (k * (wide + 0.5)) / 2], [0.14, 1.0, 0.14]);
  }
  kit.hang([0.12, top - 0.38, 0], Math.min(2.6, wide), Math.min(2.6, wide) * 0.23, washing, lit(0.2));
}
function wash(kit: Forecourt, s: FuelStation, look: Look) {
  const ring = s.wash;
  if (!ring) return;
  const base = kit.up(middleOf(ring)),
    top = s.eaves;
  band(kit, ring, base, -1, 0.9, 0.06, plinth);
  band(kit, ring, base, 0.9, top, 0.05, stucco);
  band(kit, ring, base, top - 0.62, top, 0.16, { colour: look.main, rough: 1, glow: 0.1 });
  kit.cover(ring, 0, { colour: "#86847e", rough: 0.9 }, { level: base + top - 0.04 });
  // Cars drive in at one end and out at the other, which are its short sides.
  const long = ring.map((_, i) => wallOf(ring, i).long);
  const ends = long.map((v, i) => [v, i]).filter(([v]) => v > 3.2).sort((a, b) => a[0] - b[0]).slice(0, 2);
  for (const [, i] of ends) shutterOn(kit, ring, i, base, top);
}

/** The pad under the pumps, entrances, tank lids and what is painted on the ground. */
function* floor(kit: Forecourt, s: FuelStation, paved: boolean): Chore {
  const heading = headingOf(s);
  // Beyond the detailed map nothing paints the ground, so the lot brings its own asphalt.
  if (!paved) {
    kit.cover(s.ground, 0.07, asphalt, { cell: 5, heading });
    yield;
  }
  kit.cover(s.canopy, paved ? 0.035 : 0.1, { colour: "#ffffff", rough: 1 }, { cell: 4.4, heading, tile: (i, k) => (chance(i * 7 + k * 3 + s.x) < 0.45 ? stained : worn) });
  yield;
  const lift = paved ? 0.045 : 0.11;
  for (const mouth of s.mouths) {
    const [x, z, way, wide, over] = mouth,
      spot = [x, z, way] as const;
    if (over > 0.5) {
      // The kerb is lowered over the whole width of an entrance.
      const rows: [out: number, rise: number][] = [[-0.75, 0.03], [-0.05, sidewalkRise + 0.02], [over, sidewalkRise + 0.02], [over + 0.5, 0.02]];
      kit.stand(0, 0, 0).of(concrete).sheet(
        rows.map(([out, rise]) =>
          [-0.5, -0.17, 0.17, 0.5].map((k): Vec => {
            const p = placeAt(spot, out, -k * wide);
            return [p[0] - s.x, kit.up(p) + rise, p[1] - s.z];
          }),
        ),
      );
    }
    // An arrow in, and one out beside it.
    for (const [v, turn] of [[wide / 4, 1], [-wide / 4, -1]]) {
      const arrow = ([[-0.9, -0.08], [0.2, -0.08], [0.2, -0.3], [0.95, 0], [0.2, 0.3], [0.2, 0.08], [-0.9, 0.08]] as const).map(([u, w]) => placeAt(spot, -2.6 + u * turn, v + w * turn));
      kit.cover(arrow, lift, paint);
    }
  }
  yield;
  // The lids over the tanks lie beside the canopy, away from the shop.
  const [cx, cz] = middleOf(s.canopy),
    [sx, sz] = middleOf(s.shop);
  const away = Math.atan2(cz - sz, sx - cx) + Math.PI;
  const reach = 2.2 + Math.max(...s.canopy.map(([x, z]) => (x - cx) * Math.cos(away) - (z - cz) * Math.sin(away)));
  for (const back of [away, away + Math.PI / 2, away - Math.PI / 2]) {
    const lids = [-2.1, 0, 2.1].map((v) => placeAt([cx, cz, back], reach, v));
    if (!lids.every((p) => inside(p, [s.ground]) && !inside(p, [s.canopy]) && !inside(p, [s.shop]))) continue;
    const pad = [[-1.1, -3.3], [1.1, -3.3], [1.1, 3.3], [-1.1, 3.3]].map(([u, v]) => placeAt([cx, cz, back], reach + u, v));
    if (pad.every((p) => inside(p, [s.ground]))) kit.cover(pad, lift - 0.012, concrete, { cell: 2.2, heading: back });
    lids.forEach((p, i) => {
      kit.place(p, 0, lift).of({ colour: ["#d9dad6", "#c43a32", "#dcb52a"][i], rough: 0.9 }).turned([[0.5, -0.05], [0.5, 0.012], [0.41, 0.012]], 18);
      kit.of({ colour: "#55585a", rough: 0.9, metal: 0.4 }).turned([[0.42, 0.01], [0, 0.014]], 18);
    });
    break;
  }
}

const draws: Record<FuelThing["kind"], (kit: Forecourt, s: FuelStation, look: Look) => void> = {
  pump: (kit, s, look) => pump(kit, look, s.brand, s.prices[2] !== null),
  bin: (kit, _, look) => bin(kit, look),
  bollard: (kit) => bollard(kit),
  ice: (kit) => iceBox(kit),
  cage: (kit) => cage(kit),
  air: (kit) => airPump(kit),
  sign: priceSign,
};
/** How high each thing stands above the ground. */
const raised = { pump: 0.02, bin: 0, bollard: 0 } as Partial<Record<FuelThing["kind"], number>>;
/** How much of its height a kind of thing is above the kerb of its island. */
const onKerb = new Set<FuelThing["kind"]>(["pump", "bin", "bollard"]);

const pack = (from: readonly number[], room: 3 | 4, turn: (v: number) => number, into: Int8Array | Uint8Array) => {
  for (let i = 0, n = from.length / 3; i < n; i++) for (let k = 0; k < 3; k++) into[i * room + k] = turn(from[i * 3 + k]);
  return into;
};
/** The numbers of a kit in as few bytes as they need. */
function packed(kit: Forecourt | Drawn) {
  const g = kit.geometry(),
    n = kit.positions.length / 3;
  const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  g.setAttribute("normal", new T.BufferAttribute(pack(kit.normals, 4, (v) => Math.round(v * 127), new Int8Array(n * 4)), 4, true));
  g.setAttribute("color", new T.BufferAttribute(pack(kit.colours, 4, byte, new Uint8Array(n * 4)), 4, true));
  g.setAttribute("finish", new T.BufferAttribute(pack(kit.finish, 4, byte, new Uint8Array(n * 4)), 4, true));
  const uv = g.attributes.uv.array;
  g.setAttribute("uv", new T.BufferAttribute(Uint16Array.from(uv, (v) => Math.round(v * 65535)), 2, true));
  return g;
}

export type Built = { shape: T.BufferGeometry; level: number; pieces: Map<FuelThing, Piece> };
/** Everything of a station in one shape, and where in it the things are that a car knocks over. */
export function* station(s: FuelStation, ground: Ground, paved: boolean): Chore<Built> {
  const kit = new Forecourt(s, ground),
    look = looks[s.brand] ?? looks.Esso;
  yield* floor(kit, s, paved);
  yield;
  if (s.open) lampPosts(kit, s);
  else canopy(kit, s, look);
  yield;
  shop(kit, s, look);
  wash(kit, s, look);
  signBed(kit, s);
  yield;
  kit.dry = true;
  for (const one of s.islands) island(kit, one);
  const pieces: Built["pieces"] = new Map();
  for (const thing of thingsOf(s)) {
    kit.dry = onKerb.has(thing.kind);
    const from = kit.indices.length;
    kit.place([thing.x, thing.z], thing.heading, raised[thing.kind] ?? 0);
    draws[thing.kind](kit, s, look);
    pieces.set(thing, [from, kit.indices.length - from]);
    yield;
  }
  return { shape: packed(kit), level: kit.level, pieces };
}

/** The canopy, the shop and the sign of every station as seen from afar. They hide inside the detailed ones. */
export function fromAfar(stations: readonly FuelStation[], ground: Ground) {
  const kit = new Drawn(sheet, blank),
    signs = new Map<FuelStation, Piece>();
  const solid = (ring: Point[], low: number, high: number, stuff: Stuff, cap: Stuff) => {
    const mid = middleOf(ring);
    const own = ring.map(([x, z]): Point => {
      const long = Math.hypot(x - mid[0], z - mid[1]) || 1,
        t = Math.max(0, 1 - 0.25 / long);
      return [mid[0] + (x - mid[0]) * t, mid[1] + (z - mid[1]) * t];
    });
    own.forEach((_, i) => {
      const { a, b, long, heading } = wallOf(own, i);
      if (long < 0.05) return;
      kit.stand((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, heading).of(stuff).sheet([low, high].map((y) => [0.5, -0.5].map((k): Vec => [0, y, k * long])));
    });
    kit.stand(0, 0, 0).of(cap).lid(own, high);
  };
  for (const s of stations) {
    const look = looks[s.brand] ?? looks.Esso,
      y = ground(s.x, s.z);
    const paint = { colour: look.main, rough: 0.5 };
    if (!s.open) solid(s.canopy, y + s.top - fascia + 0.14, y + s.top - 0.2, paint, { colour: "#8c8d8b", rough: 0.9 });
    const floor = wallOf(s.shop, s.front),
      low = ground(...before(floor, floor.long / 2, 0.3));
    const top = s.booth ? Math.min(s.eaves, s.top - fascia - 0.15) : s.eaves;
    for (const ring of [s.shop, s.wash]) if (ring) solid(ring, low - 0.5, low + top - 0.12, stucco, { colour: "#86847e", rough: 0.9 });
    for (const foot of columnsOf(s)) kit.stand(foot[0], ground(...foot), foot[1], headingOf(s)).of(white).box([0, (s.top - 0.5) / 2, 0], [0.2, s.top - 0.6, 0.2]);
    if (!s.sign) continue;
    const from = kit.indices.length;
    kit.stand(s.sign[0], ground(s.sign[0], s.sign[1]), s.sign[1], s.sign[2]).of(paint).box([0, 4.4, 0], [0.2, 1.3, 2]);
    kit.of({ colour: "#17191b", rough: 0.5 }).box([0, 2.4, 0], [0.2, 1.4, 2]);
    signs.set(s, [from, kit.indices.length - from]);
  }
  return { shape: packed(kit), signs };
}

/** The corners of a part of a shape, moved to where it stands and as plain numbers. */
export function cutOut(shape: T.BufferGeometry, [from, many]: Piece, order: ArrayLike<number>, at: T.Vector3) {
  const part = new T.BufferGeometry();
  for (const [name, a] of Object.entries(shape.attributes) as [string, T.BufferAttribute][]) {
    const wide = name === "uv" ? 2 : 3;
    const own = new Float32Array(many * wide);
    for (let i = 0; i < many; i++) for (let k = 0; k < wide; k++) own[i * wide + k] = a.getComponent(order[from + i], k);
    part.setAttribute(name, new T.BufferAttribute(own, wide));
  }
  return part.translate(at.x, at.y, at.z);
}
