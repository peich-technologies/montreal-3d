import * as T from "three";
import type { Contact } from "../contacts";
import type { Light, Spot, WorkThing } from "../driving/loose";
import type { Wall } from "../driving/obstacles";
import { Pictures } from "../pictures";
import type { Reflections } from "../reflections";
import { sidewalkRise } from "../slabs";
import { weathered } from "../weathered";
import type { Breakables, Breaker } from "../driving/breaking.ts";
import type { Broken } from "../driving/strength.ts";
import { clears, heavy, wallsOf, type Board, type Kind, type Worksite } from "./setup.ts";
import { nearTo, passing } from "./passing.ts";
import * as shapes from "./shapes.ts";

const boards = ["works", "worker", "closed", "detour", "passLeft", "passRight", "walkClosed"] as const satisfies Board[];
const made = {
  cones: shapes.cone,
  drums: shapes.drum,
  barricades: shapes.barricade,
  tracks: shapes.tracks,
  digger: shapes.digger,
  dumper: shapes.dumper,
  sucker: shapes.sucker,
  roller: shapes.roller,
  drill: shapes.drill,
  skip: shapes.skip,
  arrows: shapes.arrows,
  reel: shapes.reel,
  bricks: shapes.bricks,
  tower: shapes.tower,
  pipes: shapes.pipes,
  fence: shapes.fence,
  spoil: shapes.spoil,
  barrows: shapes.barrow,
  manholes: shapes.manhole,
  blocks: shapes.block,
};
type Shown = keyof typeof made | `board ${Board}` | "pits";
type Part = { kind: Shown; at: T.Matrix4; tint?: T.Color; size?: T.Vector3; row?: Spot };

const lightKinds = ["cones", "drums", "barricades", "boards"] as const satisfies readonly (WorkThing & Kind)[];

/** Looks down into a hole in the road through its flat opening. */
function pitMaterial(snow: { value: number }) {
  const material = new T.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  material.onBeforeCompile = (s) => {
    s.uniforms.snow = snow;
    s.vertexShader =
      "attribute vec3 room; varying vec3 pitAt,pitEye,pitRoom;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        pitRoom=room;
        pitAt=vec3(position.x*room.x,0.,position.z*room.z);
        mat4 placed=modelMatrix*instanceMatrix;
        vec3 away=cameraPosition-placed[3].xyz;
        pitEye=vec3(dot(away,normalize(placed[0].xyz)),dot(away,normalize(placed[1].xyz)),dot(away,normalize(placed[2].xyz)));`,
      );
    s.fragmentShader =
      `uniform float snow; varying vec3 pitAt,pitEye,pitRoom;
      float grit(vec2 p){ return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453); }
      float clod(vec2 p){ vec2 f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(grit(p),grit(p+vec2(1,0)),f.x),mix(grit(p+vec2(0,1)),grit(p+vec2(1,1)),f.x),f.y); }
      ` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `vec3 way=normalize(pitAt-pitEye);
        vec3 low=vec3(-pitRoom.x*.5,-pitRoom.y,-pitRoom.z*.5), high=vec3(pitRoom.x*.5,0.,pitRoom.z*.5);
        vec3 t=max((low-pitAt)/way,(high-pitAt)/way);
        if(way.y<0.) t.y=(low.y-pitAt.y)/way.y; else t.y=1e3;
        float far=min(t.x,min(t.y,t.z));
        vec3 hit=pitAt+way*far;
        float deep=-hit.y/pitRoom.y;
        vec2 on=far==t.y?hit.xz:far==t.x?hit.zy:hit.xy;
        float n=clod(on*9.)*.5+clod(on*27.)*.3+clod(on*70.)*.2;
        vec3 earth=mix(vec3(.23,.17,.115),vec3(.15,.115,.085),deep)*(.65+.7*n);
        if(far!=t.y){
          // The road in layers: asphalt, crushed stone, then earth.
          earth=mix(vec3(.05)*(.8+.5*n),earth,smoothstep(.13,.15,-hit.y));
          earth=mix(earth,vec3(.32,.3,.27)*(.55+.8*n),smoothstep(.14,.16,-hit.y)*(1.-smoothstep(.34,.4,-hit.y+.06*n)));
        }
        // A pipe along the middle of the bottom.
        vec2 q=vec2(pitEye.y+pitRoom.y-.24,pitEye.z), d=way.yz;
        float a=dot(d,d), b=dot(q,d), c=dot(q,q)-.05, root=b*b-a*c;
        if(root>0.){
          float s=(-b-sqrt(root))/a-length(pitAt-pitEye);
          if(s>0.&&s<far){
            hit=pitAt+way*s;
            vec2 up=(hit.yz-vec2(-pitRoom.y+.24,0.))/.224;
            float joint=step(.94,fract(hit.x*.45));
            earth=vec3(.31,.34,.33)*(.45+.55*max(0.,up.x))*(1.-.35*joint);
            deep=-hit.y/pitRoom.y;
          }
        }
        float rim=min(min(hit.x-low.x,high.x-hit.x),min(hit.z-low.z,high.z-hit.z));
        earth*=mix(1.,.34,deep)*(.7+.3*smoothstep(0.,.35,rim+.35*(1.-deep)));
        earth=mix(earth,vec3(.6,.64,.7)*(1.-.5*deep),snow*.5*step(far,t.y+1e-4)*step(t.y,far+1e-4)*smoothstep(.45,.7,n));
        diffuseColor.rgb=earth;`,
      );
  };
  return material;
}

/** The street works that are there now, drawn around the viewer. */
export async function worksites(
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Pick<Reflections, "use">,
  phone: boolean,
) {
  const group = new T.Group();
  const map = await new Pictures().loadAsync("/works/signs.webp");
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = phone ? 2 : 8;
  const material = weathered(mirror.use(new T.MeshStandardMaterial({ vertexColors: true, map })), snow);
  const hollow = pitMaterial(snow);
  const far = phone ? 190 : 300;
  const reach = (kind: Shown) => (kind === "cones" || kind.startsWith("board") || kind === "bricks" ? far * 0.72 : far);
  const white = new T.Color("#fff");
  const meshes = new Map<Shown, T.InstancedMesh>();
  let parts: Part[] = [],
    here: Worksite[] = [],
    closed: number[] = [];
  const felled = new Set<Spot>();
  let knocks: Breaker | undefined;
  /** Where each fence of the works stands, which a car knocks over. */
  const fences = new Map<object, Spot>();
  const eye = new T.Vector3(Infinity, 0, 0);

  const shapeOf = (kind: Shown) => {
    if (kind === "pits") return new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    return kind.startsWith("board ") ? shapes.standing(kind.slice(6) as Board) : made[kind as keyof typeof made]();
  };
  function meshFor(kind: Shown, count: number) {
    const old = meshes.get(kind);
    if (old && old.instanceMatrix.count >= count) return old;
    const geometry = old?.geometry ?? shapeOf(kind);
    if (old) {
      group.remove(old);
      old.dispose();
    }
    const mesh = new T.InstancedMesh(geometry, kind === "pits" ? hollow : material, count);
    if (kind === "pits") geometry.setAttribute("room", new T.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    else for (let i = 0; i < count; i++) mesh.setColorAt(i, white);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = kind !== "pits";
    mesh.receiveShadow = true;
    mesh.name = `works ${kind}`;
    group.add(mesh);
    meshes.set(kind, mesh);
    return mesh;
  }

  const turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    from = new T.Vector3(),
    to = new T.Vector3();
  /** Stands upright, or lies along the slope of the road. */
  function matrix(x: number, z: number, heading: number, raised: boolean, long = 0, scale = new T.Vector3(1, 1, 1), lift = 0) {
    const rise = raised ? sidewalkRise : 0;
    const c = Math.cos(heading),
      s = -Math.sin(heading);
    turn.setFromAxisAngle(up, heading);
    let y = ground(x, z);
    if (long) {
      const a = ground(x + c * long, z + s * long),
        b = ground(x - c * long, z - s * long);
      y = (a + b) / 2;
      turn.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.atan2(a - b, 2 * long)));
    }
    return new T.Matrix4().compose(new T.Vector3(x, y + rise + lift, z), turn, scale);
  }
  function* partsOf({ things }: Worksite, rows: Map<object, Spot>): Generator<Part> {
    for (const t of things) {
      const { kind, x, z, heading, raised, size, board, slew } = t;
      const block = (u: number, v: number, l: number, h: number, w: number, tint: string, lift = 0): Part => {
        const c = Math.cos(heading),
          s = Math.sin(heading);
        return {
          kind: "blocks",
          at: matrix(x + u * c + v * s, z - u * s + v * c, heading, raised, l > 1 ? l / 2 : 0, new T.Vector3(l, h, w), lift),
          tint: new T.Color(tint),
        };
      };
      if (kind === "pits") {
        const [l, w, h] = size!;
        yield { kind, at: matrix(x, z, heading, raised, l / 2, new T.Vector3(l, 1, w), 0.03), size: new T.Vector3(l, h, w) };
        // Steel sheets keep the earth back, and stand out a little.
        for (const v of [-1, 1]) yield block(0, (v * (w + 0.06)) / 2, l + 0.12, 0.3, 0.06, "#6a4a36");
        for (const u of [-1, 1]) yield block((u * (l + 0.06)) / 2, 0, 0.06, 0.3, w, "#5e4433");
      } else if (kind === "asphalt" || kind === "concrete") {
        // In pieces, which follow the ground both ways.
        const [l, w] = size!;
        const [rows, lines] = [Math.ceil(l / 2.2), Math.ceil(w / 1.3)];
        for (let i = 0; i < rows; i++)
          for (let k = 0; k < lines; k++)
            yield block(((i + 0.5) / rows - 0.5) * l, ((k + 0.5) / lines - 0.5) * w, l / rows + 0.01, 0.035, w / lines + 0.01, kind === "asphalt" ? "#232325" : "#aeaca4", 0.006);
        if (kind === "asphalt") continue;
        for (const v of [-1, 1]) for (let i = 0; i < rows; i++) yield block(((i + 0.5) / rows - 0.5) * l, (v * w) / 2, l / rows, 0.09, 0.04, "#b08a57");
        for (let i = 1; i < size![0] / 1.5; i++) yield block(-size![0] / 2 + i * 1.5, 0, 0.02, 0.043, size![1], "#7e7c75");
      } else if (kind === "plates") {
        for (const u of [-1.05, 1.05]) yield block(u, 0, 2, 0.03, 1.5, "#4d443d");
      } else if (kind === "boards") yield { kind: `board ${board!}`, at: matrix(x, z, heading, raised), row: rows.get(t) };
      else if (kind === "digger") {
        yield { kind: "tracks", at: matrix(x, z, heading, raised, 0.9) };
        yield { kind, at: matrix(x, z, heading + (slew ?? 0), raised) };
      } else {
        const scale = kind === "spoil" ? new T.Vector3(size![0], size![2], size![1]) : undefined;
        const long = kind in heavy ? heavy[kind as keyof typeof heavy][0] * 0.8 : 0;
        yield { kind, at: matrix(x, z, heading, raised, long > 1.2 ? long : 0, scale), row: rows.get(t) };
      }
    }
  }

  function sort() {
    for (const m of meshes.values()) m.count = 0;
    for (const { kind, at, tint, size, row } of parts) {
      if (row && felled.has(row)) continue;
      const e = at.elements;
      if (Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z) > reach(kind)) continue;
      const mesh = meshes.get(kind)!;
      mesh.setMatrixAt(mesh.count, at);
      if (tint) mesh.setColorAt(mesh.count, tint);
      if (size) (mesh.geometry.attributes.room as T.InstancedBufferAttribute).setXYZ(mesh.count, size.x, size.y, size.z);
      mesh.count++;
    }
    for (const m of meshes.values()) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (m.geometry.attributes.room) m.geometry.attributes.room.needsUpdate = true;
    }
  }
  // One of each, so that every program can be made ready before anything is shown.
  for (const kind of [...Object.keys(made), ...boards.map((b) => `board ${b}`), "pits"] as Shown[]) meshFor(kind, 1);

  /** Knocks a fence of the works over. */
  function fell(row: Spot, one: Broken) {
    const at = parts.find((p) => p.row === row)?.at;
    if (!at) return;
    knocks?.fell(
      {
        key: row,
        heading: row[2],
        parts: () => [{ material, shape: meshes.get("fence")!.geometry.clone().applyMatrix4(at) }],
        show(on) {
          if (on) felled.delete(row);
          else felled.add(row);
          sort();
        },
      },
      one,
    );
  }
  let light: Partial<Record<WorkThing, Spot[]>> = {};
  return Object.assign(group, {
    /** Sets up these works in place of those that were there, and closes streets that works on another map take. */
    show(sites: Worksite[], elsewhere: number[] = []) {
      here = sites;
      closed = elsewhere;
      felled.clear();
      fences.clear();
      light = {};
      const rows = new Map<object, Spot>();
      for (const { things } of sites)
        for (const t of things) {
          const kind = lightKinds.find((k) => k === t.kind);
          if (t.kind === "fence") {
            const row = [t.x, t.z, t.heading, 0];
            rows.set(t, row);
            fences.set(t, row);
          }
          if (!kind) continue;
          const row = [t.x, t.z, t.heading, t.board ? boards.indexOf(t.board as (typeof boards)[number]) : 0];
          rows.set(t, row);
          (light[kind] ??= []).push(row);
        }
      parts = sites.flatMap((s) => [...partsOf(s, rows)]);
      const counts = new Map<Shown, number>();
      for (const { kind } of parts) counts.set(kind, (counts.get(kind) ?? 0) + 1);
      for (const [kind, n] of counts) meshFor(kind, n);
      sort();
    },
    /** Draws what is near a viewer who moved on. */
    follow(at: T.Vector3) {
      if (eye.distanceTo(at) < 5) return;
      eye.copy(at);
      sort();
    },
    sites: () => here,
    /** What a car sends flying. */
    light: () => light,
    /** What stops a car, for as long as these works are there. */
    *walls(): Generator<Wall> {
      const mine = here;
      for (const w of mine) for (const [a, b, c, d, thing] of wallsOf(w)) {
        const row = fences.get(thing);
        yield [a, b, c, d, row && { stuff: "barrier", tall: 1.9, whole: true, fell: (one) => fell(row, one) }, false, () => here === mine];
      }
    },
    /** The fences, of which a car sends each flying by itself. */
    breakables(breaker: Breaker): Breakables {
      knocks = breaker;
      return { samples: [{ material, shape: meshes.get("fence")!.geometry }] };
    },
    /** What the works do to those who pass, for as long as they are there. */
    passing: () => passing(here, closed),
    /** Whether a car that is parked there has to make way. */
    clears: (x: number, z: number) => nearTo(here, x, z, 6).some((w) => clears(w.site, x, z)),
    /** Takes a light thing out of its place, to be sent flying. */
    loosen(kind: WorkThing, row: Spot) {
      felled.add(row);
      sort();
      const shown: Shown = kind === "boards" ? `board ${boards[row[3]]}` : kind;
      const geometry = meshes.get(shown)!.geometry.clone().rotateY(row[2]);
      const mesh = new T.InstancedMesh(geometry, material, 1);
      mesh.setMatrixAt(0, new T.Matrix4());
      mesh.setColorAt(0, white);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    },
    holds: (kind: Light): kind is WorkThing => (lightKinds as readonly Light[]).includes(kind),
    /** Where the works meet the ground. */
    contacts(): Contact[] {
      const feet = here.flatMap(({ crew }) =>
        crew.map(({ x, z, heading, raised }) => [x, ground(x, z) + (raised ? sidewalkRise : 0), z, heading, 0.2, 0.14, 0, 0, 0.55, 0.2]),
      );
      const stands = here.flatMap(({ things }) =>
        things.flatMap(({ kind, x, z, heading, raised }) => {
          const half = kind === "cones" ? [0.2, 0.2] : kind === "drums" ? [0.33, 0.33] : (heavy as Record<string, readonly number[]>)[kind];
          if (!half || kind === "fence" || kind === "tower") return [];
          return [[x, ground(x, z) + (raised ? sidewalkRise : 0), z, heading, half[0] - 0.05, half[1] - 0.05, 0, 0, 0.7, 0.25]];
        }),
      );
      return [...stands, ...feet];
    },
    /** The works around a place, nearest first. */
    around: (x: number, z: number, reach: number) =>
      here
        .map((w) => ({ w, away: Math.hypot(w.x - x, w.z - z) - w.reach * 0.6 }))
        .filter(({ away }) => away < reach)
        .sort((a, b) => a.away - b.away)
        .map(({ w }) => w),
    /** The works that a look meets before anything else does. */
    pick(ray: T.Ray, limit: number): Worksite | undefined {
      let best: Worksite | undefined,
        least = Math.min(limit + 1.5, 170);
      for (const w of here) {
        if (Math.hypot(w.x - ray.origin.x, w.z - ray.origin.z) > 200) continue;
        for (const t of w.things) {
          const half = (heavy as Record<string, readonly number[]>)[t.kind]?.[0] ?? (t.size ? Math.max(t.size[0], t.size[1]) / 2 : 0.6);
          from.set(t.x, ground(t.x, t.z) + 0.6, t.z);
          const along = to.subVectors(from, ray.origin).dot(ray.direction);
          if (along < 0 || along - half > least) continue;
          if (ray.distanceToPoint(from) > Math.min(1.5, half + 0.35)) continue;
          least = along;
          best = w;
        }
      }
      return best;
    },
    dispose() {
      for (const m of meshes.values()) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
      hollow.dispose();
      map.dispose();
    },
  });
}
export type Worksites = Awaited<ReturnType<typeof worksites>>;
