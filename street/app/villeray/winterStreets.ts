import * as T from "three";
import { standsOut, type Step } from "./folds.ts";
import { emptySurface } from "./empty.ts";
import { axisPoint, lanesOf, lengthOf, passes } from "./axes.ts";
import type { Chore, Chores } from "./chores.ts";
import type { Point } from "./geo";
import type { Surface } from "./roadworks";
import { along } from "./works/places.ts";
import type { pavingScans } from "../paving";

type Ground = (x: number, z: number) => number;
type Parked = (
  x: number,
  z: number,
) => Iterable<
  [x: number, z: number, heading: number, long: number, wide: number]
>;

function lot(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth noise from 0 to 1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const u = ease(x - i),
    v = ease(y - j);
  const low = lot(i, j) + (lot(i + 1, j) - lot(i, j)) * u,
    high = lot(i, j + 1) + (lot(i + 1, j + 1) - lot(i, j + 1)) * u;
  return low + (high - low) * v;
}
const ramp = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Metres across a bank, from the sidewalk to the lane, zero at the kerb. */
export const across = [
  -0.62, -0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.5, 0.7, 0.92, 1.16, 1.42, 1.72,
  2.05, 2.3,
];

/** Frozen blocks the plough threw up: round tops from 0 to 1 on a loose grid. */
function chunks(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let top = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const size = 0.45 + 0.5 * lot(a + 31, b);
      const far =
        Math.hypot(
          x - a - 0.2 - 0.6 * lot(a, b),
          y - b - 0.2 - 0.6 * lot(b, a + 57),
        ) / size;
      if (far < 1) top = Math.max(top, Math.sqrt(1 - far * far) * size);
    }
  return top;
}

/** How much of a bank stands `far` metres from where it stops: a rounded end. */
export function bankEnd(far: number) {
  const t = Math.max(0, Math.min(1, far / 2.4));
  return t * t * (3 - 2 * t);
}

/**
 * How deep the plough left the snow, `s` metres along a kerb and `v` metres
 * from it. `lane` says how close parked cars are: snow stays between them.
 * Towards an end, `full` goes to zero and the bank gets lower and narrower.
 */
export function bankDepth(
  s: number,
  v: number,
  seed: number,
  lane: number,
  full = 1,
) {
  if (full <= 0) return 0;
  const swell = noise(s * 0.16, seed) * 0.75 + noise(s * 0.55, seed + 9) * 0.45;
  const lumps =
    0.42 +
    0.45 * noise(s * 0.8 + seed, v * 1.3) +
    0.95 * chunks(s * 1.25 + seed, v * 1.5 + seed);
  const top = 0.16 + 0.42 * swell;
  const narrow = 0.45 + 0.55 * full;
  const side =
    (v < 0.12 ? (v - 0.12) / 0.74 : (v - 0.12) / (0.62 + 0.45 * swell)) /
    narrow;
  const ridge = top * Math.max(0, 1 - side * side) ** 1.15;
  const end = 1.8 + 0.45 * noise(s * 0.8, seed + 4);
  const left =
    lane *
    (0.2 + 0.2 * noise(s * 0.7, v + seed)) *
    ramp(end + 0.25, end - 0.45, v) *
    ramp(-0.4, 0.1, v);
  return Math.max(ridge, left) * lumps * full;
}

type Axis = Surface["axes"][number];
/**
 * Whether the ground just past a kerb is the roadway of another street, as where two halves of a
 * boulevard run side by side with nothing but paint between them. The widths of streets are
 * measured to their kerbs, so a median of two metres lies clear of both.
 */
const onRoadway = (axes: readonly Axis[], [x, z]: Point) =>
  axes.some(([points, right, left]) => {
    const { s, off } = along(points, [x, z]);
    return off < right - 1.5 && off > 1.5 - left && s > 0.5 && s < lengthOf(points) - 0.5;
  });

/** Ploughed banks along the kerbs, and the slush that tyres leave in the lanes. */
export function winterStreets(
  /** The streets to draw, those of `others` that may run beside them, and what is dug free. */
  data: Pick<Surface, "axes"> & { others?: Surface["axes"]; hydrants: number[][]; buses: number[][] },
  ground: Ground,
  parked: Parked,
  driveway: (x: number, z: number) => boolean,
  snow: { value: number },
  scans: ReturnType<typeof pavingScans>,
  phone: boolean,
  work: Chores,
) {
  // The streets that come near enough to each to take the place of its bank.
  const besides = new Map<Axis, Axis[]>();
  const besideOf = (axis: Axis) => {
    let found = besides.get(axis);
    if (!found) {
      const boxOf = ([points, right, left]: Axis) => {
        const room = Math.max(right, left) + 1.2;
        return [0, 1].flatMap((k) => [Math.min(...points.map((p) => p[k])) - room, Math.max(...points.map((p) => p[k])) + room]);
      };
      const [west, east, north, south] = boxOf(axis);
      found = [...data.axes, ...(data.others ?? [])].filter((other) => {
        if (other === axis) return false;
        const [a, b, c, d] = boxOf(other);
        return a < east && b > west && c < south && d > north;
      });
      besides.set(axis, found);
    }
    return found;
  };
  const group = new T.Group();
  const reach = phone ? 60 : 100,
    pace = phone ? 0.5 : 0.3;
  const heap = new T.MeshLambertMaterial();
  heap.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, scans);
    shader.vertexShader =
      "attribute vec3 bank; varying vec3 lay; varying vec3 spotAt;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlay=bank; spotAt=position;",
      );
    shader.fragmentShader =
      `
      varying vec3 lay; varying vec3 spotAt;
      uniform sampler2D aggregate,fractured,castStone;
      // Blurred, so that the grain of the scans gives way to clods of snow.
      float blur=4.2;
      float read(sampler2D scan,vec2 p,float mean){ return textureSize(scan,0).x<2?0.:texture2D(scan,p,blur).r-mean; }
      // Steep sides are read from the side, so that nothing stretches down them.
      vec3 faces;
      float crust(sampler2D scan,float size,float mean){
        return faces.y*read(scan,mat2(.83,-.56,.56,.83)*spotAt.xz*size,mean)
          +faces.x*read(scan,spotAt.zy*size,mean)+faces.z*read(scan,spotAt.xy*size,mean);
      }
      ` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
          float near_=1.-smoothstep(.01,.08,max(fwidth(spotAt.x),fwidth(spotAt.z)));
          faces=pow(abs(inverseTransformDirection(normalize(vNormal),viewMatrix)),vec3(3.));
          faces/=faces.x+faces.y+faces.z;
          float lumps=crust(castStone,.19,.49), crumbs=crust(aggregate,.13,.51);
          float clods=.5+lumps*2.4+crumbs*1.1;
          blur=1.;
          float grit=crust(aggregate,.8,.51)*near_;
          float broad=.5+read(castStone,spotAt.xz*.13,.49)*3.;
          // The side towards the traffic takes the spray, and the crust turns grey with it.
          float spray=smoothstep(-.3,.75,lay.y+(clods-.5)*.55+(broad-.5)*.5);
          float low=1.-smoothstep(.02,.3,lay.x+(clods-.5)*.14);
          float dirt=clamp(.02+spray*(.6+.45*low)+low*.4+(broad-.5)*.6+(clods-.5)*.4,0.,1.);
          vec3 clean=vec3(.88,.9,.925)*(.92+.14*clods);
          vec3 soiled=mix(vec3(.24,.23,.215),vec3(.52,.51,.49),clamp(clods,0.,1.));
          diffuseColor.rgb=mix(clean,soiled,dirt*.94);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.125,.115),smoothstep(.1,.2,-grit)*dirt*.45);
          `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
          // The height of the crust, turned into a slope across the picture.
          float high=(lumps*.16+crumbs*.05)*(1.-smoothstep(.015,.08,max(fwidth(spotAt.x),fwidth(spotAt.z))));
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 r1=cross(sy,normal), r2=cross(normal,sx);
          float det=dot(sx,r1);
          normal=normalize(abs(det)*normal-sign(det)*(dFdx(high)*r1+dFdy(high)*r2));
          `,
        );
  };
  const slush = new T.MeshLambertMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -10,
  });
  slush.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, scans);
    shader.vertexShader =
      "attribute vec4 trace; attribute vec4 rows; varying vec4 at; flat varying vec4 middles; varying vec2 street;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nat=trace; middles=rows; street=position.xz;",
      );
    shader.fragmentShader =
      "varying vec4 at; flat varying vec4 middles; varying vec2 street;\n" +
      `
      uniform sampler2D aggregate,fractured,castStone;
      float read(sampler2D scan,vec2 p,float mean){ return textureSize(scan,0).x<2?0.:texture2D(scan,p).r-mean; }
      // Stretched along the road, a scan has to lose its fine grain first.
      float blurred(sampler2D scan,vec2 p,float size,float mean){ return textureSize(scan,0).x<2?0.:textureLod(scan,p,size).r-mean; }
      ` +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        // Two tracks for each lane, wandering a little.
        float sway=blurred(aggregate,vec2(at.x*.011,at.z*.37),6.,.51)*8., aside=99.;
        for(int i=0;i<4;i++) if(middles[i]<50.) aside=min(aside,abs(at.y+sway-middles[i]));
        float beside=abs(aside-.76);
        // Turned away from the axes. The scans even out by themselves where a pixel holds several clods.
        vec2 turned=mat2(.8,.6,-.6,.8)*street;
        float grain=read(aggregate,turned*.43,.51)*3.2, crumbs=read(fractured,turned.yx*.71,.35)*2.4;
        float clods=read(castStone,turned*.31,.49)*2.6+grain*.5, broad=read(aggregate,turned.yx*.047,.51)*3.4;
        float streaks=blurred(aggregate,vec2(at.x*.031,at.y*.27),5.,.51)*14., long_=blurred(aggregate,vec2(at.x*.0091,at.y*.17+at.z),6.,.51)*16.;
        // Tyres clear the asphalt down to its wet dark face, and leave crumbs of snow on it.
        float edge_=beside+streaks*.17+long_*.15+clods*.34+crumbs*.1;
        float track=1.-smoothstep(.17,.37,edge_);
        float left=smoothstep(.16,.42,clods+crumbs*.6+broad*.3+long_*.5+streaks*.25+smoothstep(.1,.3,beside)*.2-.05);
        // Slush lies between the tracks and in a rim where they throw it.
        float heaped=1.-smoothstep(1.05,1.7,aside+clods*.3+broad*.4);
        float ridge=smoothstep(.2,.32,edge_)*(1.-smoothstep(.36,.66,edge_));
        vec3 slush_=vec3(.42,.415,.405)*clamp(.86+clods*.62+crumbs*.34+long_*.25+ridge*.32,.3,1.6);
        slush_=mix(slush_,vec3(.19,.182,.17),clamp(broad*.7-clods*.5+.12,0.,.55));
        // Farther out the road has dried, white with salt, and old asphalt shows through it.
        float salt=clamp(.42+broad*.9+streaks*.4+long_*.35+grain*.3,0.,1.);
        vec3 dry=mix(vec3(.2,.2,.198),vec3(.56,.56,.55),salt)*(1.+crumbs*.35+grain*.25);
        vec3 c=mix(dry,slush_,heaped);
        float cover=mix(.42+.45*salt,clamp(.8+clods*.4,.4,.96),heaped);
        // Seen low, the wet tracks shine with the sky.
        float low=pow(1.-clamp(abs(dot(normalize(vViewPosition),normalize(vNormal))),0.,1.),5.);
        vec3 wet=vec3(.058,.06,.064)*(1.+grain*.6+crumbs*.5)+vec3(.24,.265,.3)*low;
        wet=mix(wet,slush_*.8,left*.6);
        c=mix(c,wet,track);
        cover=mix(cover,.93,track);
        float ends=smoothstep(0.,6.,at.w);
        diffuseColor=vec4(c,clamp(cover,0.,.96)*ends);
        `,
      );
  };
  const banks = new T.Mesh(emptySurface(), heap),
    lanes = new T.Mesh(emptySurface(), slush);
  lanes.renderOrder = 4;
  for (const m of [banks, lanes]) {
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
  }

  function* build(cx: number, cz: number): Chore {
    const places: number[] = [],
      lay: number[] = [],
      index: number[] = [];
    const flat: number[] = [],
      trace: number[] = [],
      rows: number[] = [],
      ids: number[] = [];
    const cars = [...parked(cx, cz)];
    const cleared = [
      ...data.hydrants.map(([x, z]) => [x, z, 1.5]),
      ...data.buses.map(([x, z]) => [x, z, 6]),
      // The way into a shelter is dug free too, wherever along the sidewalk it stands.
      ...data.buses.flatMap(([x, z, heading, along]) => (along ? [[x + Math.sin(heading) * along, z + Math.cos(heading) * along, 3.6]] : [])),
    ].filter(([x, z]) => Math.hypot(x - cx, z - cz) < reach + 20);
    for (const [
      n,
      [points, right, left, a, b, main, oneway, known, bikes = [0, 0]],
    ] of data.axes.entries()) {
      if (a === null || b === null || b - a < 6) continue;
      if (!passes(points, [cx, cz], reach)) continue;
      yield;
      const long = lengthOf(points);
      const middles = lanesOf(right, left, main, oneway, known);
      const from = Math.max(0, a - 7),
        to = Math.min(long, b + 7),
        parts = Math.max(1, Math.ceil((to - from) / 3));
      for (let i = 0; i <= parts; i++) {
        const s = from + ((to - from) * i) / parts;
        const at = flat.length / 3;
        // The middle of the road rides on its own row, so the strip follows its crown.
        [-left, 0, right].forEach((off) => {
          const [x, z] = axisPoint(points, s, off);
          flat.push(x, ground(x, z) + 0.013, z);
          trace.push(s, off, n * 3.7, Math.min(s - from, to - s));
          rows.push(...[0, 1, 2, 3].map((k) => middles[k] ?? 99));
        });
        if (i)
          for (const k of [0, 1]) {
            const step = [at - 3 + k, at - 2 + k, at + k, at + 1 + k];
            ids.push(step[0], step[1], step[2], step[2], step[1], step[3]);
            const rise = standsOut(step.map((v) => [flat[3 * v], flat[3 * v + 1] - 0.013, flat[3 * v + 2]]) as Step, ground);
            for (const v of step) flat[3 * v + 1] += rise;
          }
      }
      // The bank stands beyond the path that is ploughed for bicycles along the kerb.
      for (const [side, half, kerb] of [
        [1, right - bikes[0], bikes[0] ? 0 : 0.1],
        [-1, left - bikes[1], bikes[1] ? 0 : 0.1],
      ]) {
        const seed = n * 7.13 + side * 3;
        const near = cars
          .map(([x, z, h, l, w]) => ({
            x,
            z,
            c: Math.cos(h),
            s: -Math.sin(h),
            l,
            w,
          }))
          .filter(({ x, z }) => passes(points, [x, z], half + 2));
        const steps = Math.max(2, Math.round((b - a) / pace));
        // Metres to the nearest place without a bank: an end, a driveway, a way dug to a car.
        const stops = Array.from({ length: steps + 1 }, (_, i) => {
          const s = a + ((b - a) * i) / steps;
          const edge = axisPoint(points, s, side * half);
          const stretch = Math.floor(s / 13);
          const cut = (stretch + 0.2 + 0.6 * lot(stretch, seed)) * 13;
          return i === 0 ||
            i === steps ||
            driveway(...edge) ||
            onRoadway(besideOf(data.axes[n]), axisPoint(points, s, side * (half + 1.2))) ||
            (lot(seed, stretch) < 0.45 && Math.abs(s - cut) < 0.3) ||
            cleared.some(
              ([x, z, r]) => Math.hypot(edge[0] - x, edge[1] - z) < r * 0.75,
            )
            ? 0
            : Infinity;
        });
        const step = (b - a) / steps;
        for (let i = 1; i <= steps; i++)
          stops[i] = Math.min(stops[i], stops[i - 1] + step);
        for (let i = steps - 1; i >= 0; i--)
          stops[i] = Math.min(stops[i], stops[i + 1] + step);
        let last = -1;
        for (let i = 0; i <= steps; i++) {
          const s = a + ((b - a) * i) / steps;
          const edge = axisPoint(points, s, side * half);
          if (Math.hypot(edge[0] - cx, edge[1] - cz) > reach) {
            last = -1;
            continue;
          }
          const beside = near.filter(
            ({ x, z }) => Math.hypot(x - edge[0], z - edge[1]) < 9,
          );
          const lane = beside.reduce(
            (most, { x, z, l }) =>
              Math.max(
                most,
                ramp(l + 6, l + 2, Math.hypot(x - edge[0], z - edge[1])),
              ),
            0,
          );
          const at = places.length / 3;
          across.forEach((v, k) => {
            // Neighbouring rows wander together, so the snow never folds over.
            const wander = (noise(s * 0.7, seed + k * 0.12) - 0.5) * 0.34;
            const [x, z] = axisPoint(points, s, side * (half - v - wander));
            let free = Infinity;
            for (const car of beside) {
              const dx = x - car.x,
                dz = z - car.z;
              const u = Math.abs(dx * car.c + dz * car.s) - car.l,
                w = Math.abs(dz * car.c - dx * car.s) - car.w;
              free = Math.min(
                free,
                Math.hypot(Math.max(u, 0), Math.max(w, 0)) +
                  Math.min(0, Math.max(u, w)),
              );
            }
            const rim = k === 0 || k === across.length - 1;
            const deep = rim
              ? 0
              : bankDepth(
                  s,
                  v,
                  seed,
                  lane,
                  bankEnd(stops[i] - 0.5 * noise(s * 0.9 + 7, v * 1.4 + seed)),
                ) *
                (0.12 + 0.88 * ramp(-0.08, 0.34, free));
            // Snow too thin to matter sinks out of sight.
            const sunk = deep < 0.035 ? 0.09 : 0;
            places.push(
              x,
              ground(x, z) + (v < 0 ? kerb : 0) + deep - 0.012 - sunk,
              z,
            );
            lay.push(deep, v, seed);
          });
          if (last >= 0)
            for (let k = 0; k < across.length - 1; k++)
              index.push(
                last + k,
                last + k + 1,
                at + k,
                at + k,
                last + k + 1,
                at + k + 1,
              );
          last = at;
        }
      }
    }
    const make = (
      mesh: T.Mesh,
      list: number[],
      order: number[],
      extra: [string, number[], number][],
    ) => {
      mesh.geometry.dispose();
      const g = (mesh.geometry = new T.BufferGeometry());
      g.setAttribute("position", new T.Float32BufferAttribute(list, 3));
      for (const [name, values, size] of extra)
        g.setAttribute(name, new T.Float32BufferAttribute(values, size));
      // The two sides of a street mirror each other; every triangle looks up.
      for (let i = 0; i < order.length; i += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => order[i + k] * 3);
        const up =
          (list[q + 2] - list[p + 2]) * (list[r] - list[p]) -
          (list[q] - list[p]) * (list[r + 2] - list[p + 2]);
        if (up < 0) [order[i + 1], order[i + 2]] = [order[i + 2], order[i + 1]];
      }
      g.setIndex(order);
      g.computeVertexNormals();
      mesh.visible = order.length > 0;
    };
    make(banks, places, index, [["bank", lay, 3]]);
    make(lanes, flat, ids, [
      ["trace", trace, 4],
      ["rows", rows, 4],
    ]);
  }
  let centre: [number, number] = [Infinity, Infinity];
  return Object.assign(group, {
    /** Rebuilds around a point while it is winter. */
    focus(x: number, z: number) {
      group.visible = snow.value > 0.5;
      if (!group.visible || Math.hypot(x - centre[0], z - centre[1]) < 28)
        return;
      centre = [x, z];
      work.give("snow", build(x, z));
    },
    /** Forgets what was built, for when cars appear or go. */
    reset() {
      centre = [Infinity, Infinity];
    },
  });
}
