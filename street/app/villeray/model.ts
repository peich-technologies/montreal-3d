import type { Season } from "./seasons";
import { atOnce, type Chore } from "./chores";
import type { Drawings } from "./facades";
import { furnish } from "./elevation";
import { type Elevation, type Elevations } from "./observations";
import { type Approach, pavementHeight, sidewalkRise } from "./slabs";
import { laidTerrain } from "./terrain";
import { frontKey } from "./shops";
import * as T from "three";
import {
  parkOffset,
  atStreet,
  facades,
  height,
  roofY,
  type District,
  type Face,
  type Point,
  type Roof,
  along,
  around,
  shellHoles,
  frontHeight,
  distance,
} from "./geo";
function seed(s: string) {
  let n = 1;
  for (const c of s) n = (n * 31 + c.charCodeAt(0)) % 104729;
  return n;
}
class Batch {
  vertices: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  vertex([x, z]: Point, y: number, c: T.Color, u = 0, v = 0) {
    this.vertices.push(x, y, z);
    this.colors.push(c.r, c.g, c.b);
    this.uv.push(u, v);
  }
  wall(
    a: Point,
    b: Point,
    y0: number,
    y1: number,
    y2: number,
    c: T.Color,
    u = 0,
    v = 0,
  ) {
    this.vertex(a, y0, c);
    this.vertex(a, y1, c, 0, v);
    this.vertex(b, y2, c, u, v);
    this.vertex(a, y0, c);
    this.vertex(b, y2, c, u, v);
    this.vertex(b, y0, c, u, 0);
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    for (const [key, array, n] of [
      ["position", this.vertices, 3],
      ["color", this.colors, 3],
      ["uv", this.uv, 2],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(array, n));
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    return mesh;
  }
}
export function* terrain(data: District, texture: T.Texture): Chore<{ group: T.Group; material: T.MeshLambertMaterial }> {
  const material = new T.MeshLambertMaterial({ map: texture });
  const group = new T.Group();
  for (const tile of yield* laidTerrain(data.heights))
    group.add(new T.Mesh(tile, material));
  return { group, material };
}
function masonry() {
  const c = document.createElement("canvas");
  c.width = c.height = 768;
  const ctx = c.getContext("2d")!;
  // One running-bond tile spans about five metres in each direction.
  let state = 73;
  const noise = () => (state = (state * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = "#f8f6ee";
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 24; x++) {
      const top = y * 12,
        left = x * 32 + (y % 2) * 16;
      const tone = Math.round(218 + noise() * 23);
      for (const u of left > 736 ? [left, left - 768] : [left]) {
        ctx.fillStyle = "rgb(" + tone + "," + tone + "," + tone + ")";
        ctx.fillRect(u, top, 30.6, 10.7);
        ctx.fillStyle = "rgba(0,0,0,.1)";
        ctx.fillRect(u, top + 9.7, 30.6, 1);
        for (let i = 0; i < 5; i++)
          ctx.fillRect(u + noise() * 27, top + noise() * 8.6, 3, 1);
      }
    }
  }
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshLambertMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
  });
}

function glazing() {
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    // Interpolate the horizon in world space as the viewer passes each pane.
    shader.vertexShader =
      "varying vec2 pane;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\npane=uv;",
      );
    shader.fragmentShader =
      "varying vec2 pane;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
       vec3 eye=normalize(vViewPosition);
       vec3 reflection=transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
       float horizon=.22+.045*sin(reflection.x*21.+reflection.z*18.);
       float sky=smoothstep(horizon-.07,horizon+.08,reflection.y);
       vec3 street=mix(vec3(.032,.045,.04),vec3(.084,.10,.127),pane.y);
       vec3 outside=mix(street,vec3(.48,.66,.76),sky);
       float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),5.);
       float edge = min(pane.x,1.-pane.x);
       float shade=smoothstep(0.,.05,min(edge,1.-pane.y));
       float roll = smoothstep(.71,.74,pane.y);
       float slat = .95+.05*sin(pane.y*138.);
       vec3 inside=mix(outgoingLight*.61,outgoingLight*1.5*slat,roll*.54);
       outgoingLight=mix(inside,outside,.27+.54*fresnel)*(.52+.48*shade);
       #include <opaque_fragment>
    `,
      );
  };
  return material;
}

const sheets = () => ({
  brick: new Batch(),
  windows: new Batch(),
  doors: new Batch(),
});
/** A front with the openings a photograph showed. */
function fitElevation(
  alt: ReturnType<typeof sheets>,
  a: Point,
  d: Point,
  out: Point,
  owner: number,
  elevation: Elevation,
  h: number,
  y: number,
) {
  const width = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const tint = new T.Color(elevation.color ?? "#7d5547");
  alt.brick.wall(a, d, y - 0.16, y + h, y + h, tint.multiplyScalar(1.34), width / 5.04, (h + 0.16) / 4.8);
  const dx = (d[0] - a[0]) / width,
    dz = (d[1] - a[1]) / width;
  const at = (u: number): Point => [
    (a[0] + d[0]) / 2 + dx * u + out[0] * 0.063,
    (a[1] + d[1]) / 2 + dz * u + out[1] * 0.063,
  ];
  for (const p of elevation.openings) {
    if (p.kind === "balcony") continue;
    const door = p.kind === "door",
      high = y + p.y + p.h / 2;
    const fill = door
      ? (elevation.doorColor ?? ["#594235", "#36413c", "#6d352d", "#3d474b"][owner % 4])
      : ["#67838d", "#4f6b72", "#a4acaa", "#45616e"][(owner + Math.round((p.u + width) * 10)) % 4];
    (door ? alt.doors : alt.windows).wall(
      at(p.u - p.w / 2), at(p.u + p.w / 2), y + p.y - p.h / 2, high, high, new T.Color(fill), 1, 1,
    );
  }
}

/** Fronts with the openings read on their photographs, when a study brings its own. */
export function observedFronts(data: District, elevations: Elevations) {
  const group = new T.Group();
  if (!elevations.size) return group;
  const row = sheets();
  data.buildings.forEach((b, owner) => {
    const y = height(data.heights, ...b.center);
    for (const f of facades(b)) {
      const elevation = elevations.get(f);
      if (!elevation) continue;
      const mid = atStreet(f.a, f.b, 0),
        before = atStreet(f.a, f.b, 1);
      const out: Point = [before[0] - mid[0], before[1] - mid[1]];
      const shift = (p: Point): Point => [p[0] + out[0] * 0.07, p[1] + out[1] * 0.07];
      fitElevation(row, shift(f.a), shift(f.b), out, owner, elevation, frontHeight(b, f), y);
    }
  });
  const leaves = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  for (const [batch, material] of [
    [row.brick, masonry()],
    [row.windows, glazing()],
    [row.doors, leaves],
  ] as const)
    if (batch.vertices.length) group.add(batch.mesh(material));
  return group;
}
export class Instances {
  matrix: T.Matrix4[] = [];
  colors: T.Color[] = [];
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    angle = 0,
    slope = 0,
  ) {
    const mat = new T.Matrix4().makeRotationY(angle);
    if (slope) mat.multiply(new T.Matrix4().makeRotationX(slope));
    mat.scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
    this.matrix.push(mat);
    this.colors.push(new T.Color(color));
  }
  render(
    g: T.BufferGeometry,
    material: T.Material = new T.MeshLambertMaterial(),
  ) {
    const m = new T.InstancedMesh(g, material, this.matrix.length);
    this.matrix.forEach((v, i) => {
      m.setMatrixAt(i, v);
      m.setColorAt(i, this.colors[i]);
    });
    return m;
  }
}
/** What has to be made up for the fronts around a place, a little at a time. */
export function* detailing(
  data: District,
  x: number,
  z: number,
  occupied: Set<string>,
  elevations?: Elevations,
  drawings?: Drawings,
  // Walls with a drawing borrowed from a similar home.
  borrowed?: ReadonlySet<Face>,
  material?: T.Material,
): Chore<ReturnType<Instances["render"]> & { approaches: Approach[] }> {
  const pieces = new Instances();
  const approaches: Approach[] = [];
  for (const b of data.buildings) {
    if (Math.hypot(x - b.center[0], z - b.center[1]) > 320) continue;
    yield;
    const base = height(data.heights, ...b.center);
    for (const f of facades(b)) {
      const [cx, cz] = atStreet(f.a, f.b, 0);
      const drawing = drawings?.get(f);
      if (drawing) {
        for (const [u, width] of drawing.drive ? [] : (drawing.paving ?? []))
          approaches.push({ x: cx, z: cz, u, width, start: 0 });
        continue;
      }
      if (borrowed?.has(f) || Math.hypot(x - cx, z - cz) > 100) continue;
      const dx = f.b[0] - f.a[0],
        dz = f.b[1] - f.a[1],
        w = Math.hypot(dx, dz);
      if (w < 2.1) continue;
      const angle = -Math.atan2(dz, dx),
        k = seed(f.address || String(b.id));
      const box = (
        u: number,
        y: number,
        v: number,
        width: number,
        h: number,
        d: number,
        c: string,
        slope = 0,
      ) => {
        pieces.add(
          cx + (u * dx + v * dz) / w,
          base + y,
          cz + (u * dz - v * dx) / w,
          width,
          h,
          d,
          c,
          angle,
          slope,
        );
      };
      const h = frontHeight(b, f);
      const shop = occupied.has(frontKey(f.a, f.b)) || f.use === "commercial";
      const access = (u: number, width: number, start: number) =>
        approaches.push({ x: cx, z: cz, u, width, start });
      const ground = (u: number, v: number) =>
        sidewalkRise +
        pavementHeight(
          data.heights,
          cx + (u * dx + v * dz) / w,
          cz + (u * dz - v * dx) / w,
        ) -
        base;
      const elevation = elevations?.get(f);
      if (elevation?.openings.some((p) => p.kind !== "balcony"))
        furnish(
          box,
          elevation.openings,
          w,
          h,
          f.setback,
          k,
          ground,
          elevation.trimColor,
          elevation.ironColor,
          shop ? Math.min(4.05, Math.max(2.74, h / b.stories)) : 0,
          access,
        );
    }
  }
  yield;
  return Object.assign(pieces.render(new T.BoxGeometry(), material), { approaches });
}
export const details = (...asked: Parameters<typeof detailing>) => atOnce(detailing(...asked));
