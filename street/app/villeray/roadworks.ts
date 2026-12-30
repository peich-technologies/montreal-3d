import * as T from "three";
import { axisPoint, lanesOf, lengthOf, passes } from "./axes";
import type { Point } from "./geo";
import { unpack, type Load } from "./freight.ts";
import type { Heights } from "./grid.ts";
import { pavementHeight } from "./slabs.ts";
import { block, kinds, Marks, random, squareOf, type Kind, type Marked } from "./streetMarks.ts";
import { crew } from "./tasks.ts";
import { pavementSymbols, symbolCells } from "./cycleSigns";
import { addSheen, sheenGlsl, type pavingScans } from "../paving";
import type { Chore, Chores } from "./chores.ts";

/** x and z of both ends, width and paint; a symbol has a place, a heading, a length and a width. */
type Stroke = [number, number, number, number, number, number];
export type Surface = {
  paint: Stroke[];
  drains: [x: number, z: number, heading: number][];
  holes: [x: number, z: number][];
  /** 1 asphalt or 0 concrete, wear from 0 to 3, planted, outline. */
  alleys: [number, number, number, Point[]][];
  /**
   * Axis, width to the right and left kerb, clear part, arterial, direction. Beside cycle
   * lanes also the middles of the traffic lanes, and the width kept clear of snow for
   * bicycles from the right and left kerb.
   */
  axes: [
    Point[],
    number,
    number,
    number | null,
    number | null,
    number,
    number,
    number[]?,
    [number, number]?,
    // Offsets of traffic lanes where a fixed obstruction prevents passage.
    number[]?,
  ][];
  lots: Point[][];
  /** Outlines of kerbed islands with their planted holes, and of false gaps in the road. */
  islands: Point[][][];
  gaps: Point[][][];
  /** Numbers of the sidewalks of the district that nobody walks along: on islands, and mere kerbs. */
  unwalked: number[];
  /** Painted crosswalks from pavement to pavement, with halts on the islands between. */
  crosswalks: Point[][];
};

/** What a painter does outside the page's own thread. */
export type PainterTasks = {
  open(marked: Marked, heights: { numbers: Float32Array } & Pick<Heights, "middle" | "cells">): void;
  paint(squares: string[]): Load;
};

/** What is painted, patched and set into the pavement. */
export function roadworks(
  data: Surface,
  heights: Heights,
  parked: () => Iterable<[x: number, z: number, heading: number]>,
  snow: { value: number },
  scans: ReturnType<typeof pavingScans>,
  phone: boolean,
  work: Chores,
  signal: AbortSignal,
) {
  const ground = (x: number, z: number) => pavementHeight(heights, x, z);
  const { alleys, axes, paint, holes, drains } = data;
  // One who has nothing to paint goes, and gives back what the map takes.
  const painter = crew<PainterTasks, void>(
    () => new Worker(new URL("./painter.worker.ts", import.meta.url), { type: "module" }),
    (ask) => ask("open", { alleys, axes, paint, holes, drains }, { numbers: Float32Array.from(heights), middle: heights.middle, cells: heights.cells }),
    phone ? 4000 : 20000,
    signal,
  );
  painter.first.catch(() => {});
  const group = new T.Group();
  const sign = new T.CanvasTexture(pavementSymbols());
  sign.anisotropy = 8;
  const showPaint = { value: 1 };
  function material() {
    const m = new T.MeshLambertMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, scans, {
        snow,
        sign: { value: sign },
        showPaint,
      });
      shader.vertexShader =
        "attribute vec2 mark; attribute vec4 trait; varying vec4 spot; varying vec2 size; varying vec2 street;\n" +
        shader.vertexShader
          .replace(
            "#include <beginnormal_vertex>",
            "vec3 objectNormal=vec3(0.,1.,0.);",
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nspot=vec4(trait.x,mark.x,trait.yz); size=vec2(mark.y,trait.w); street=position.xz;",
          );
      shader.fragmentShader =
        `
        ${sheenGlsl}
        uniform sampler2D aggregate,fractured,castStone,sign;
        uniform float snow,showPaint;
        varying vec4 spot; varying vec2 size; varying vec2 street;
        float rough(sampler2D scan,vec2 p,float mean){ return textureSize(scan,0).x<2?0.:texture2D(scan,p).r-mean; }
        float blurred(sampler2D scan,vec2 p,float size,float mean){ return textureSize(scan,0).x<2?0.:textureLod(scan,p,size).r-mean; }
        float dice(vec2 p){ return fract(sin(dot(p,vec2(12.99,78.23)))*43758.55); }
        ` +
        shader.fragmentShader
          .replace("#include <opaque_fragment>", addSheen)
          .replace(
          "#include <map_fragment>",
          `
          int kind=int(spot.x+.5);
          vec2 at=spot.yz; float seed=spot.w;
          vec2 turned=mat2(.925,-.38,.38,.925)*street;
          float grain=rough(aggregate,turned*.26,.51),
                fine=rough(aggregate,turned*.9,.51),
                blotch=rough(castStone,street*.081,.49),
                broad=rough(aggregate,street*.031,.51);
          float soft=max(fwidth(street.x),fwidth(street.y));
          // Across the line of sight, a pixel is much narrower than along it.
          vec2 stepX=dFdx(street),stepY=dFdy(street);
          float across=sqrt(max(1e-8,abs(stepX.x*stepY.y-stepX.y*stepY.x)));
          vec3 c=vec3(.1); float a=1.;
          // Distance to the edge of a band, in metres.
          float edge=(1.-abs(at.y))*size.y*.5;
          float rim=smoothstep(0.,.012+soft,edge+grain*.02);
          if(kind<=2||kind>=13&&kind<20){
            c=kind==1?vec3(.56,.36,.055):kind==13?vec3(.055,.24,.4):kind==14?vec3(.06,.27,.12):kind==15?vec3(.15,.3,.085):vec3(.6,.6,.575);
            float fresh=.35+.65*fract(seed*7.7);
            // Paint survives between the stones and goes first where tyres roll.
            float worn=smoothstep(-.17,.1,grain+fine*.9+blotch*1.3+broad*1.1+fresh*.36-.2);
            // Rubber and dust dull it in places.
            c*=1.-.3*smoothstep(-.02,.12,broad*1.6-blotch*.5);
            a=rim*(.55*fresh+.25)*worn;
            float ends=min(at.x,size.x-at.x);
            a*=smoothstep(0.,.02+soft,ends+grain*.03);
            if(kind==13||kind==14) a=max(a,rim*(.45+.4*worn));
            if(kind==15) a=rim*(.3+.45*worn);
            vec2 cell=${Object.entries(symbolCells)
              .map(
                ([name, [x, w]]) =>
                  `kind==${kinds[name as Kind]}?vec2(${x.toFixed(3)},${w.toFixed(3)}):`,
              )
              .join("")}vec2(0.);
            if(cell.y>0.) a=texture2D(sign,vec2(cell.x+(.5+at.y*.5)*cell.y,.5+at.x*.5)).r*(.35+.65*worn)*.85;
            c*=.86+grain*1.1;
            a*=(1.-snow*smoothstep(-.12,.12,blotch+broad*2.)*.85)*showPaint;
          }else if(kind==3){
            float w=.5+.5*rough(castStone,vec2(at.x*.21,seed*9.),.49)*3.;
            a=smoothstep(0.,.35,1.-abs(at.y)-.35+w*.4+grain*.8)*.86;
            c=vec3(.028,.028,.031)*(1.+fine*2.);
            a*=1.-.5*snow; polish=.55*(1.-snow);
          }else if(kind==4){
            float tone=.6+.75*fract(seed*3.31);
            c=vec3(.121,.121,.123)*tone*(1.+grain*2.4+fine*1.5+blotch*.9+broad*1.6);
            c*=1.+max(-.12,rough(fractured,turned.yx*.64,.35))*1.2;
            polish=.3*(1.-snow);
            float along=min(at.x,size.x-at.x);
            float d=min(edge,along)+fine*.05+blotch*.12;
            a=smoothstep(0.,.02+soft,d)*.92;
            // The sealed joint around it.
            c=mix(vec3(.034),c,smoothstep(.03,.055+soft,d+fine*.03));
            a*=1.-.35*snow;
          }else if(kind==5){
            // Tyres smooth the stone in long streaks and leave rubber and oil on it.
            float streaks=rough(castStone,vec2(at.x*.017+seed*3.,at.y*.21+seed*5.),.49)+rough(aggregate,vec2(at.x*.031,at.y*.13+seed*7.),.51);
            a=pow(max(0.,1.-at.y*at.y),2.4)*(.25+.95*seed)*clamp(.9+broad*4.+blotch*1.5+streaks*3.2,.15,1.6);
            a*=smoothstep(0.,7.,min(at.x,size.x-at.x));
            c=vec3(.036,.036,.038)*(1.+grain*2.+fine); a=clamp(a,0.,.75); polish=.45*(1.-snow);
          }else if(kind==6){
            float r=length(at);
            float bump=step(.42,fract(at.x*4.5+.25))*step(.42,fract(at.y*4.5+.25));
            c=vec3(.085,.077,.07)*(1.+grain+.55*bump*(1.-smoothstep(.02,.08,soft))*step(r,.76));
            c=mix(c,vec3(.018),smoothstep(.03,.0,abs(r-.82))*.9);
            c=mix(c,vec3(.14,.137,.133)*(1.+fine),smoothstep(.98,1.,r));
            a=1.-smoothstep(.97,.985+soft,r);
            c=mix(c,vec3(.5,.54,.6),snow*.25);
          }else if(kind==7){
            float slot=step(.5,fract(at.x*3.5))*step(abs(at.y),.78)*step(abs(at.x),.86);
            c=mix(vec3(.105,.095,.085)*(1.+grain),vec3(.006),slot*(1.-smoothstep(.03,.14,soft)*.55));
            float square=max(abs(at.x),abs(at.y));
            a=1.-smoothstep(.985,1.,square);
          }else if(kind==8){
            // Poured slabs with saw cuts, darker and broken where the lane is old.
            float cut=abs(fract(at.x/4.6+.5)-.5)*4.6;
            float slab=dice(vec2(floor(at.x/4.6),seed));
            float joint=1.-smoothstep(.008,.022+soft,cut+fine*.02);
            float crack=smoothstep(.0,.12,rough(fractured,street.yx*vec2(.13,.17),.35))*(.2+seed);
            c=vec3(.395,.372,.335)*(.82+.3*slab)*(1.+rough(castStone,street*.4,.49)*1.1+grain*.7+broad*2.2);
            c*=1.-.62*joint*min(1.,.03/soft)-.55*crack;
          }else if(kind==9){
            float crack=rough(fractured,street.yx*vec2(.19,.23),.35);
            c=vec3(.152,.151,.149)*clamp(1.+grain*2.+blotch*.9+broad*3.+crack*(1.1+seed*2.),.3,1.8);
            c=mix(c,vec3(.061,.061,.061),step(.62,dice(floor(street/vec2(5.3,7.1))))*.35*smoothstep(-.1,.1,broad*3.+.05));
          }else if(kind==10){
            // Weeds and grit creep in from the yards.
            float reach=.5-.5*at.y;
            float weed=rough(aggregate,street*.33,.51)*2.2+rough(castStone,street*.7,.49)*2.+.42+seed*.35;
            a=smoothstep(.0,.25,weed-reach*1.05)*.95;
            float leaf=dice(floor(street*38.));
            c=mix(vec3(.17,.145,.105),mix(vec3(.075,.12,.03),vec3(.16,.2,.055),leaf),smoothstep(.12,.42,weed-reach*.8));
          }else if(kind==20){
            // Young grass over the earth of a planted island.
            float leaf=dice(floor(street*38.));
            c=mix(vec3(.15,.115,.08)*(1.+grain),mix(vec3(.05,.078,.026),vec3(.095,.125,.045),leaf),smoothstep(-.12,.2,blotch+grain*.6+.1));
          }else if(kind==12){
            // An open crack wanders within its band, widens, closes, and frays into crumbled edges.
            float open=.5+blurred(castStone,vec2(at.x*.6,seed*17.),3.,.49)*5.;
            float bend=blurred(castStone,vec2(at.x*.19,seed*31.),5.,.49)*7.+blurred(aggregate,vec2(at.x*.43,seed*13.),4.,.51)*3.;
            float off=abs(at.y-clamp(bend,-.7,.7))*size.y*.5;
            float gap=(.0022+.0062*clamp(open,0.,1.2))*(.7+.6*seed);
            float line=(1.-smoothstep(gap*.5,gap+across,off+fine*.004))*min(1.,gap*2.4/across);
            float crumbs=(1.-smoothstep(gap,gap*3.+.016,off+fine*.018))*.34*(1.-smoothstep(.006,.03,across));
            float shut=smoothstep(.02,.3,open);
            a=max(line*.88,crumbs)*shut*(1.-.8*snow);
            c=mix(vec3(.052,.049,.045),vec3(.013),clamp(line*1.4,0.,1.));
          }else{
            float r=length(at);
            a=smoothstep(1.,.15,r+grain*1.6+blotch*1.4)*.42*seed;
            c=vec3(.03,.029,.028);
          }
          if(kind>=8&&kind<=10||kind==20){
            float lay=clamp(.86+broad*2.+grain*.8-(kind==10?0.:.45*smoothstep(.5,.2,abs(abs(fract(at.y*.25)-.5)*4.-.8))),0.,1.);
            c=mix(c,vec3(.68,.73,.8)*(1.+blotch*.4),snow*lay);
          }
          if(kind==9) polish=.25*(1.-snow);
          diffuseColor=vec4(max(c,0.),a);
          `,
        );
    };
    m.customProgramCacheKey = () => "roadworks";
    return m;
  }
  const flat = material();
  const add = (mesh: T.Mesh, order: number) => {
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };

  // The whole district, in large squares: lanes, wear, patches, paint and covers.
  const places = new Map<string, Point>();
  for (const spot of [
    ...data.alleys.map(([, , , ring]) => ring[0]),
    ...data.axes.map(([points]) => points[0]),
    ...data.paint,
    ...data.holes,
    ...data.drains,
  ])
    places.set(squareOf(spot), [spot[0], spot[1]].map((v) => Math.floor(v / block) + 0.5) as Point);
  // The squares that are painted, or soon will be.
  const laid = new Map<string, T.Mesh[]>();
  /** Paints the squares within `reach` metres of a place, and lets go of those far beyond. */
  async function lay([x, z]: Point, reach: number) {
    // How far a square lies from the place.
    const away = (key: string) =>
      Math.hypot(
        ...[places.get(key)![0] * block - x, places.get(key)![1] * block - z].map((v) =>
          Math.max(0, Math.abs(v) - block / 2),
        ),
      );
    for (const [key, meshes] of laid) {
      if (!meshes.length || away(key) < reach * 1.4 + 200) continue;
      for (const mesh of meshes) mesh.geometry.dispose();
      group.remove(...meshes);
      laid.delete(key);
    }
    const lacking = new Set([...places.keys()].filter((key) => !laid.has(key) && away(key) < reach));
    for (const key of lacking) laid.set(key, []);
    if (lacking.size) await put(lacking);
    return lacking.size > 0;
  }
  async function put(lacking: ReadonlySet<string>) {
    const drawn = unpack(await painter.ask("paint", [...lacking]), { "": flat });
    for (const mesh of [...drawn.children] as T.Mesh[]) laid.get(mesh.name)!.push(add(mesh, 1 + (mesh.userData.note ?? 0) * 2));
  }

  // Cracks, tar and oil only matter near the viewer.
  const reach = phone ? 75 : 115;
  const details = add(new T.Mesh(new Marks(ground, 0.008).geometry(), flat), 2);
  details.frustumCulled = false;
  function* detail(cx: number, cz: number): Chore {
    const marks = new Marks(ground, 0.008);
    for (const [
      i,
      [points, right, left, a, b, main, oneway, middles],
    ] of data.axes.entries()) {
      if (a === null || b === null) continue;
      if (!passes(points, [cx, cz], reach)) continue;
      yield;
      const dice = random(i * 3 + 5);
      const long = lengthOf(points);
      const close = (s: number) => {
        const [x, z] = axisPoint(points, s, 0);
        return Math.hypot(x - cx, z - cz) < reach + 8;
      };
      /** A line that turns at every step, from a place on the road towards an angle. */
      const ragged = (
        s: number,
        off: number,
        angle: number,
        length: number,
        step: number,
        unrest: number,
      ) => {
        const path: Point[] = [];
        let turn = 0;
        for (let l = 0; l <= length; l += step * (0.5 + dice())) {
          if (off > right - 0.05 || off < -left + 0.05 || s < 0.5 || s > long)
            break;
          path.push(axisPoint(points, s, off));
          turn = turn * 0.55 + (dice() - 0.5) * unrest;
          s += Math.cos(angle + turn) * step;
          off += Math.sin(angle + turn) * step;
        }
        return { path, s, off };
      };
      const draw = (path: Point[], wide: number, kind: Kind) => {
        if (path.length < 3) return;
        const p = dice() * 9;
        marks.band(
          path,
          // A crack wanders within a band several times its own width.
          kind === "crack"
            ? wide * 4.5
            : (t: number) => wide * (0.8 + 0.4 * Math.sin(t * 31 + p)),
          kind,
          dice(),
          1,
        );
      };
      // Some streets were paved lately, others are more crack than road.
      const age = dice(),
        sealed = dice() < 0.55 ? 0 : dice();
      const across = right + left;
      const wide = () => 0.02 + dice() * 0.022;
      const count = (each: number) =>
        Math.round((long / each) * (0.15 + age * age * 1.5));
      // Frost opens fine cracks from the gutters inwards.
      for (let k = count(phone ? 5 : 2.6); k > 0; k--) {
        const s = dice() * long,
          side = dice() < 0.5 ? 1 : -1,
          length = 0.8 + dice() ** 2 * across * 1.1,
          tar = dice() < sealed * 0.7,
          angle = -side * (Math.PI / 2) + (dice() - 0.5) * 0.9;
        const start = side > 0 ? right - 0.1 : -left + 0.1;
        const branch = dice();
        if (!close(s)) continue;
        const main = ragged(s, start, angle, length, 0.24, 1.7);
        draw(
          main.path,
          tar ? 0.045 + dice() * 0.03 : wide(),
          tar ? "tar" : "crack",
        );
        if (branch < 0.45)
          draw(
            ragged(main.s, main.off, angle + 0.9, 0.6 + dice() * 1.6, 0.2, 1.9)
              .path,
            wide(),
            "crack",
          );
      }
      // Others follow the wheels, or a seam between two passes of the paver.
      const lanes = lanesOf(right, left, main, oneway, middles);
      const seams = lanes.flatMap((m) => [
        m - 0.95,
        m + 0.9,
        m + 1.75,
      ]);
      for (let k = count(phone ? 9 : 5); k > 0; k--) {
        yield;
        const s = dice() * long,
          off = seams[Math.floor(dice() * seams.length)] + (dice() - 0.5) * 0.7,
          length = 1.5 + dice() ** 2 * 11,
          tar = dice() < sealed * 0.75;
        if (!close(s)) continue;
        draw(
          ragged(s, off, 0, length, tar ? 0.5 : 0.28, tar ? 0.35 : 1.05).path,
          tar ? 0.05 + dice() * 0.035 : wide(),
          tar ? "tar" : "crack",
        );
      }
      // Where a wheel lane gives way it breaks up like dry mud.
      if (age > 0.45 && !phone)
        for (let k = Math.round((long / 45) * age); k > 0; k--) {
          const s = dice() * long,
            off = seams[Math.floor(dice() * seams.length)];
          if (!close(s)) continue;
          for (let n = 0; n < 15; n++)
            draw(
              ragged(
                s + (dice() - 0.5) * 2.6,
                off + (dice() - 0.5) * 0.9,
                dice() * 6.3,
                0.4 + dice() * 0.6,
                0.17,
                1.3,
              ).path,
              0.016,
              "crack",
            );
        }
      // Oil drips in the middle of a lane where cars wait.
      for (const [end, way] of [
        [a, 1],
        [b, -1],
      ])
        for (const lane of lanes)
          for (let n = 0; n < 4; n++) {
            const [x, z] = axisPoint(
              points,
              Math.max(0, Math.min(long, end + way * (1.5 + dice() * 14))),
              lane + (dice() - 0.5) * 0.6,
            );
            const r = 0.25 + dice() * 0.6;
            marks.square(
              x,
              z,
              dice() * 6,
              r * 1.5,
              r,
              "stain",
              0.25 + dice() * 0.5,
            );
          }
    }
    let n = 0;
    for (const [x, z, h] of parked()) {
      if (Math.hypot(x - cx, z - cz) > reach) continue;
      const luck = Math.abs(Math.sin(x * 3.1 + z * 7.7));
      const c = Math.cos(h) * 1.25,
        s = -Math.sin(h) * 1.25;
      if (n++ % 3)
        marks.square(
          x + c,
          z + s,
          luck * 6,
          0.8 + luck * 0.5,
          0.7,
          "stain",
          0.35 + 0.65 * luck,
        );
    }
    yield;
    const shape = marks.geometry();
    yield;
    details.geometry.dispose();
    details.geometry = shape;
  }
  let centre: Point = [Infinity, Infinity],
    laying: Promise<unknown> = Promise.resolve(),
    round = { at: centre, reach: 0 };
  return Object.assign(group, {
    /**
     * Has the marks painted that someone sees who looks at a place from so far, a little at a time.
     * Says once they lie there whether any came.
     */
    follow(at: Point, range: number, reach = 540 + range * 4) {
      if (Math.hypot(at[0] - round.at[0], at[1] - round.at[1]) < 40 && Math.abs(reach - round.reach) < 60) return;
      round = { at, reach };
      const next = laying.then(() => lay(at, reach));
      laying = next.catch(() => {});
      return next;
    },
    details,
    focus(x: number, z: number) {
      if (Math.hypot(x - centre[0], z - centre[1]) < 32) return;
      centre = [x, z];
      work.give("marks", detail(x, z));
    },
    setPaint(on: boolean) {
      showPaint.value = on ? 1 : 0;
    },
    dispose() {
      sign.dispose();
    },
  });
}
