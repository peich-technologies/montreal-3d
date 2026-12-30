import * as T from "three";
import type { Chores } from "./chores";
import { inside, parkOffset, type Point } from "./geo";
import { Instances } from "./model";
import { pavementHeight } from "./slabs";
import { around, fittings } from "./fittings";
import type { Barrier, Breakables, Breaker } from "./driving/breaking";
import { merged } from "./driving/merged";
import { blank, rewrite } from "./driving/patch";
import { bayOf, parkSolids, type Drawn, type FenceKind, type Recorded, type Run, type Shelter } from "./driving/parkSolids";
import type { Part } from "./driving/rubble";
import type { Wall } from "./driving/obstacles";
import { baysIn, type Frail } from "./driving/strength";
import { landGlsl, type Land } from "./land";
import { pavingScans, surfaceShader } from "../paving";

type Site = [number, number, number];
export type Park = {
  surfaces: Record<string, number[]>;
  outlines: Record<string, Point[][][]>;
  // Width, points and which of the three paints.
  lines: [number, number[], number][];
  fences: [
    "mesh" | "backstop" | "picket" | "board" | "wall" | "timber" | "kerb",
    number,
    number[],
  ][];
  items: Record<string, number[][]>;
  shelters: [number, number, string, Point[]][];
  // Rinks that the city floods on a field every winter: x, z, angle, length and width.
  winter: number[][];
  shore: { level: number; levels?: number[]; reeds: Point[][]; stones: Point[][] };
  replaced: number[];
};

const grounds = [
  "asphalt",
  "concrete",
  "gravel",
  "clay",
  "sand",
  "chips",
  "turf",
  "cricket mat",
  "green court",
  "blue court",
  "red court",
  "slate court",
  "rink",
  "rubber",
  "splash",
];
const paints = ["#d8d8d2", "#c99a16", "#2a62a8"];
const steel = "#8f979a",
  aluminium = "#b9c0c2",
  enamel = "#24282a",
  murals = ["#5e8f9c", "#c9c5bb", "#8d77ad", "#6fa3a0", "#cbb88b", "#b9bdba"];

// Loose ground, painted courts and water, each with its own grain.
const groundLook = `
  float fine=textureTone(aggregate,groundPoint*.61,.51);
  float broad=textureTone(aggregate,groundPoint*.052,.51);
  float stone=textureTone(castStone,groundPoint*.19,.49);
  int kind=int(groundKind+.5);
  // Grass creeps over the edge of paths and of loose ground.
  if(kind<6){
    float sharpness=max(fwidth(groundPoint.x),fwidth(groundPoint.y));
    float creep=(mottle(groundPoint*4.3)-.5)*.16+(mottle(groundPoint*13.)-.5)*.09;
    if(coverAt(groundPoint).r+creep*(1.-smoothstep(.05,.4,sharpness))>.1) discard;
  }
  vec3 tone=vec3(.3);
  if(kind==0){
    float px=fwidth(groundPoint.x)+fwidth(groundPoint.y);
    tone=mix(asphaltColor(groundPoint,relief)*1.55,vec3(.098,.1,.102)*(1.+broad*1.6+stone*.6),smoothstep(.02,.16,px));
    // Wide paving was laid in strips, then patched, driven over and stained.
    float wide=smoothstep(-1.6,-2.7,coverAt(groundPoint).r);
    vec2 laid=mat2(.968,-.25,.25,.968)*groundPoint;
    float strip=laid.y/4.4,seam=abs(fract(strip)-.5)*4.4;
    float across=abs(fract(laid.x/19.+hash21(vec2(floor(strip),3.)))-.5)*19.;
    float line=max(smoothstep(.05+px*.7,.01,2.2-seam),smoothstep(.05+px*.7,.01,9.5-across));
    tone*=1.-wide*line*.24*smoothstep(.3,.6,mottle(groundPoint*.7))*(1.-smoothstep(.3,1.4,px));
    tone*=1.+wide*(hash21(floor(vec2(laid.x/19.+hash21(vec2(floor(strip),3.)),strip)))-.5)*.16;
    vec2 plot=laid/vec2(17.,13.),spot=(fract(plot)-.5)*vec2(17.,13.);
    float lot=hash21(floor(plot)+41.);
    vec2 size=vec2(1.2+lot*3.,.8+fract(lot*7.)*1.6);
    vec2 inner=size-abs(spot-vec2(lot-.5,fract(lot*3.)-.5)*5.);
    float patched=smoothstep(-.03-px*.5,.03+px*.5,min(inner.x,inner.y))*step(.52,lot);
    tone*=1.-wide*patched*.2;
    float worn=mottles(groundPoint*.075+20.);
    tone=mix(tone,vec3(.17,.165,.152)*(1.+fine+broad),wide*smoothstep(.5,.68,worn)*.55);
    // Earth from the verge is walked onto the edge of the asphalt.
    float strewn=smoothstep(-1.5,-.3,coverAt(groundPoint).r+(mottles(groundPoint*2.1)-.5)*1.3);
    tone=mix(tone,soilColor(groundPoint,1.-smoothstep(.1,.9,px))*vec3(.8,.85,.93),strewn*.45);
    float stain=smoothstep(.66,.74,mottles(groundPoint*.62+7.))*.2+smoothstep(.7,.8,mottle(groundPoint*2.1))*.12;
    tone*=1.-wide*stain;
  }
  else if(kind==1){ 
    vec2 slab=abs(fract(groundPoint/1.8)-.5)*1.8;
    float sharp=fwidth(groundPoint.x)+fwidth(groundPoint.y);
    float joint=smoothstep(.02+sharp*.6,0.,.9-max(slab.x,slab.y))*(1.-smoothstep(.04,.3,sharp));
    tone=vec3(.37,.365,.345)*clamp(1.+fine*1.3+broad*1.1+stone*.7,.6,1.4)*(1.-joint*.45); relief=fine*.005-joint*.01;
  }
  else if(kind==2){ 
    // Two turned copies of the grain, so that its repeats do not line up as tiles.
    float turned=textureTone(aggregate,mat2(.77,-.64,.64,.77)*groundPoint*.47,.51);
    tone=vec3(.29,.272,.24)*clamp(1.+(fine+turned)*1.5*(1.-smoothstep(.04,.2,fwidth(groundPoint.x)))+broad*1.3,.35,1.9); relief=fine*.012;
   }
  else if(kind==3){
    float raked=sin(dot(groundPoint,vec2(.8,.6))*22.+broad*9.)*.04*(1.-smoothstep(.02,.2,fwidth(groundPoint.x)));
    tone=vec3(.262,.098,.064)*clamp(1.+fine*2.2+broad*1.9+stone*.9+raked,.45,1.8); relief=fine*.011;
  }
  else if(kind==4){ tone=vec3(.52,.43,.3)*clamp(1.+fine*1.5+broad*1.1+stone*.7,.55,1.5); relief=fine*.009; }
  else if(kind==5){ tone=vec3(.25,.152,.09)*clamp(1.+(fine+textureTone(aggregate,mat2(.77,-.64,.64,.77)*groundPoint*.83,.51))*2.6*(1.-smoothstep(.02,.12,fwidth(groundPoint.x)))+broad*1.2+stone*.8,.25,2.1); relief=fine*.02; }
  else if(kind==6){
    float blades=textureTone(aggregate,groundPoint*vec2(1.9,1.3),.51);
    tone=vec3(.042,.086,.05)*clamp(1.+blades*2.+broad*.8+stone*.5,.5,1.7); relief=blades*.006;
  }
  else if(kind==7){ tone=vec3(.055,.2,.1)*(1.+fine*.9+broad*.6); }
  else {
    if(kind==8)tone=vec3(.068,.17,.112);
    else if(kind==9)tone=vec3(.035,.083,.235);
    else if(kind==10)tone=vec3(.235,.071,.055);
    else if(kind==11)tone=vec3(.093,.118,.15);
    else if(kind==12)tone=vec3(.115,.31,.56);
    else if(kind==13){
      // Poured rubber: large soft shapes of two colours, flecked with black crumbs.
      float swirl=smoothstep(-.02,.02,mottles(groundPoint*.16+9.)-.52);
      tone=mix(vec3(.05,.17,.27),vec3(.33,.2,.075),swirl)*(1.+fine*1.6);
    }
    else {
      float wave=length(groundPoint-floor(groundPoint/9.+.5)*9.);
      tone=mix(vec3(.12,.33,.43),vec3(.34,.44,.45),smoothstep(-.04,.04,sin(wave*2.1)));
    }
    tone*=clamp(1.+fine*.65+broad*.75+stone*.55,.65,1.45);
    relief=fine*.002;
  }
  if(snow>0.){
    vec3 powder=vec3(.73,.8,.87)*(1.+stone*.3);
    // The rink is flooded instead of ploughed.
    vec3 ice=vec3(.6,.74,.84)*(1.+broad*.5+stone*.25);
    float cover=kind==0 ? clamp(.45+broad*2.+stone,.15,.9) : .96;
    tone=mix(tone,kind==12 ? ice : powder,snow*cover);
  }
  diffuseColor.rgb=tone;
`;

function meshTexture(draw: (c: CanvasRenderingContext2D, n: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  draw(c, 128);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Upright sheets of wire, netting or pickets, measured in metres along and up.
class Sheets {
  position: number[] = [];
  uv: number[] = [];
  add(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    const w = a.distanceTo(b),
      h = a.distanceTo(d);
    for (const [p, u, v] of [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [d, 0, h],
    ] as const) {
      this.position.push(p.x, p.y, p.z);
      this.uv.push(u, v);
    }
  }
  geometry(metres: number) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        this.uv.map((v) => v / metres),
        2,
      ),
    );
    g.computeVertexNormals();
    return g;
  }
}
const sheetMaterial = (map: T.Texture) =>
  new T.MeshLambertMaterial({ map, transparent: true, side: T.DoubleSide, depthWrite: false });
const sheetKinds = ["wire", "pickets", "netting"] as const;
type SheetKind = (typeof sheetKinds)[number];
/** Metres after which the picture of each sheet repeats. */
const weave = { wire: 0.16, pickets: 0.5, netting: 0.13 };

/** The pieces that equipment is made of. */
const collection = () => ({
  boxes: new Instances(),
  poles: new Instances(),
  drums: new Instances(),
  wire: new Sheets(),
  pickets: new Sheets(),
  netting: new Sheets(),
});
type Collection = ReturnType<typeof collection>;
const counts = (c: Collection) => [
  ...[c.boxes, c.poles, c.drums].map((all) => all.matrix.length),
  ...sheetKinds.map((kind) => c[kind].position.length / 3),
];

/** Repeated shapes as one that can fly. */
const joined = (all: [T.BufferGeometry, Instances][]) =>
  merged(all.map(([shape, { matrix, colors }]) => [shape, matrix.map((m, i) => [m, colors[i]] as const)] as const));

function groundMesh(
  park: Park,
  y: (x: number, z: number) => number,
  land: Land,
  scans: ReturnType<typeof pavingScans>,
) {
  // Pools have water of their own.
  const paved = Object.entries(park.surfaces).filter(([k]) => k !== "pool");
  const total = paved.reduce((n, [, a]) => n + a.length, 0);
  const position = new Float32Array((total / 2) * 3),
    kinds = new Float32Array(total / 2);
  let i = 0;
  for (const [name, points] of paved) {
    const kind = Math.max(0, grounds.indexOf(name));
    for (let k = 0; k < points.length; k += 6)
      // Reversed, so that the triangles face the sky.
      for (const j of [k, k + 4, k + 2]) {
        const x = points[j] / 100,
          z = points[j + 1] / 100;
        position.set([x, y(x, z) + 0.03, z], i * 3);
        kinds[i++] = kind;
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("groundKind0", new T.BufferAttribute(kinds, 1));
  g.setAttribute("uv", new T.BufferAttribute(new Float32Array(total), 2));
  g.computeVertexNormals();
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, land);
    shader.vertexShader =
      "attribute float groundKind0;varying float groundKind;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ngroundKind=groundKind0;",
      );
    shader.fragmentShader =
      "uniform float snow;varying float groundKind;\n" +
      landGlsl +
      shader.fragmentShader;
    surfaceShader(shader, scans, groundLook);
  };
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

function paintMesh(park: Park, y: (x: number, z: number) => number) {
  const position: number[] = [],
    side: number[] = [],
    tint: number[] = [];
  const colors = paints.map((p) => new T.Color(p));
  for (const [width, line, paint] of park.lines)
    for (let i = 2; i < line.length; i += 2) {
      const a: Point = [line[i - 2], line[i - 1]],
        b: Point = [line[i], line[i + 1]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.01) continue;
      const nx = (-(b[1] - a[1]) / length) * (width / 2),
        nz = ((b[0] - a[0]) / length) * (width / 2);
      const n = Math.ceil(length / 3);
      for (let k = 0; k < n; k++) {
        const at = (t: number): Point => [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
        ];
        const p = at(k / n),
          q = at((k + 1) / n);
        for (const [[x, z], s] of [
          [p, -1],
          [p, 1],
          [q, 1],
          [p, -1],
          [q, 1],
          [q, -1],
        ] as const) {
          position.push(x, y(x, z) + 0.045, z);
          side.push(nx * s, nz * s);
          colors[paint ?? 0].toArray(tint, tint.length);
        }
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("side", new T.Float32BufferAttribute(side, 2));
  g.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      position.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  // From above, a line stays about a pixel wide, until it is too fine to see.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute vec2 side;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float reach=length((modelViewMatrix*vec4(position,1.)).xyz);
        transformed.xz+=side*clamp(reach*.00042/max(length(side),.001),1.,3.5);`,
      );
  };
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

function equipment(park: Park, y: (x: number, z: number) => number) {
  const group = new T.Group();
  const all = collection();
  // Where the pieces go that are being drawn.
  let into = all;
  /** What some drawing makes, by itself. */
  function apart(draw: () => void) {
    const before = into;
    into = collection();
    draw();
    const made = into;
    into = before;
    return made;
  }
  const solid: number[] = [],
    solidTint: number[] = [];
  const point = (x: number, h: number, z: number) => new T.Vector3(x, h, z);
  // Tools for one piece of equipment, measured from its own place and direction.
  function bench(site: number[]) {
    const place = [site[0], site[1], site[2] ?? 0] as Site,
      ground = y(place[0], place[1]);
    const spot = (u: number, h: number, v: number) => {
      const [x, z] = parkOffset(place, u, v);
      return point(x, ground + h, z);
    };
    return {
      spot,
      box(
        u: number,
        h: number,
        v: number,
        w: number,
        t: number,
        d: number,
        color: string,
        turn = 0,
        slope = 0,
      ) {
        const p = spot(u, h, v);
        into.boxes.add(p.x, p.y, p.z, w, t, d, color, place[2] + turn, slope);
      },
      pole(
        u: number,
        v: number,
        height: number,
        r: number,
        color: string,
        from = 0,
      ) {
        const p = spot(u, from + height / 2, v);
        (r > 0.12 ? into.drums : into.poles).add(
          p.x,
          p.y,
          p.z,
          r * 2,
          height,
          r * 2,
          color,
        );
      },
      sheet(
        sheets: SheetKind,
        a: [number, number, number],
        b: [number, number, number],
        c: [number, number, number],
        d: [number, number, number],
      ) {
        into[sheets].add(spot(...a), spot(...b), spot(...c), spot(...d));
      },
    };
  }
  const draw: Record<string, (item: number[]) => void> = {
    // Goals open along +u, toward the middle of the field.
    goal([x, z, angle, w, h]) {
      const { box, pole, sheet } = bench([x, z, angle]),
        deep = w > 6 ? 2 : 1.1,
        r = w > 6 ? 0.06 : 0.035,
        color = w < 2 ? "#b53a2f" : "#f0f1ee",
        k = w / 2;
      for (const v of [-k, k]) {
        pole(0, v, h, r, color);
        box(-deep / 2, 0.05, v, deep, 0.07, 0.07, color);
        sheet(
          "netting",
          [0, 0, v],
          [-deep, 0, v],
          [-deep * 0.45, h, v],
          [0, h, v],
        );
      }
      box(0, h, 0, r * 2, r * 2, w + r * 2, color);
      box(-deep, 0.05, 0, 0.07, 0.07, w, color);
      sheet(
        "netting",
        [-deep, 0, -k],
        [-deep, 0, k],
        [-deep * 0.45, h, k],
        [-deep * 0.45, h, -k],
      );
      sheet(
        "netting",
        [0, h, -k],
        [0, h, k],
        [-deep * 0.45, h, k],
        [-deep * 0.45, h, -k],
      );
    },
    net([x, z, angle, w, h]) {
      const { box, pole, sheet } = bench([x, z, angle]),
        k = w / 2,
        low = h > 2 ? h - 1 : 0.05;
      for (const v of [-k, k]) pole(0, v, h + 0.05, 0.045, enamel);
      sheet("netting", [0, low, -k], [0, low, k], [0, h, k], [0, h, -k]);
      box(0, h, 0, 0.05, 0.07, w, "#f2f2ee");
    },
    hoop(site) {
      const { box, pole } = bench(site);
      pole(-1.3, 0, 3.2, 0.09, enamel);
      box(-0.75, 3.1, 0, 1.2, 0.09, 0.09, enamel);
      box(-0.12, 3.35, 0, 0.05, 1.07, 1.8, "#e9ebea");
      box(-0.09, 3.2, 0, 0.02, 0.45, 0.59, "#c34a34");
      for (let i = 0; i < 8; i++) {
        const t = (i * Math.PI) / 4;
        box(
          0.16 + 0.23 * Math.cos(t),
          3.05,
          0.23 * Math.sin(t),
          0.03,
          0.03,
          0.19,
          "#d2542c",
          -t,
        );
      }
    },
    mast([x, z, angle, h]) {
      const { box, pole } = bench([x, z, angle]);
      pole(0, 0, h, 0.13, steel);
      box(0, h, 0, 2.6, 0.12, 0.12, steel);
      for (const u of [-1.1, -0.37, 0.37, 1.1])
        box(u, h + 0.28, 0.12, 0.55, 0.42, 0.32, "#d5d9d8", 0, 0.5);
    },
    // Rows climb away from the field, which lies along +v.
    stand([x, z, angle, w, d]) {
      const { box, pole } = bench([x, z, angle]),
        rows = Math.max(3, Math.min(8, Math.round(d / 0.72))),
        deep = d / rows;
      for (let i = 0; i < rows; i++) {
        const v = d / 2 - (i + 0.5) * deep,
          h = 0.42 + i * 0.24;
        box(0, h, v - deep * 0.12, w, 0.05, 0.27, aluminium);
        box(0, h - 0.3, v + deep * 0.22, w, 0.04, 0.3, "#a3aaac");
      }
      const top = 0.42 + (rows - 1) * 0.24;
      const bays = Math.max(1, Math.round(w / 2.4));
      for (let i = 0; i <= bays; i++) {
        const u = -w / 2 + (i * w) / bays;
        pole(u, -d / 2, top + 1, 0.03, steel);
        pole(u, 0, top / 2, 0.03, steel);
        box(
          u,
          top / 2,
          0,
          0.05,
          0.05,
          Math.hypot(d, top),
          steel,
          0,
          Math.atan2(top, d),
        );
      }
      for (const h of [top + 0.55, top + 1])
        box(0, h, -d / 2, w, 0.045, 0.045, steel);
    },
    bench([x, z, angle, w]) {
      const { box } = bench([x, z, angle]);
      box(0, 0.45, 0, w, 0.05, 0.28, enamel);
      for (const u of [-w / 3, w / 3]) box(u, 0.21, 0, 0.09, 0.44, 0.09, steel);
    },
    pole(site) {
      bench(site).pole(0, 0, 4.6, 0.05, "#e0b52e");
    },
    wicket(site) {
      for (const v of [-0.11, 0, 0.11])
        bench(site).pole(0, v, 0.71, 0.019, "#d8b27c");
    },
    cage([x, z, angle, l, w]) {
      bench([x, z, angle]).sheet(
        "netting",
        [-l / 2, 3.6, -w / 2],
        [l / 2, 3.6, -w / 2],
        [l / 2, 3.6, w / 2],
        [-l / 2, 3.6, w / 2],
      );
    },
    disk([x, z, r, h]) {
      bench([x, z, 0]).pole(0, 0, h, r, "#aab7b9");
      bench([x, z, 0]).pole(0, 0, h * 0.35, r * 1.35, "#7fa9b2");
    },
    // The curve faces +v, with its deck and railing behind.
    quarter([x, z, angle, w, d, h]) {
      const { box, pole } = bench([x, z, angle]),
        steps = 7,
        run = d * 0.68;
      for (let i = 0; i < steps; i++) {
        const curve = (t: number) => h * (1 - Math.sqrt(1 - t * t));
        const a = i / steps,
          b = Math.min(0.995, (i + 1) / steps);
        const rise = curve(b) - curve(a),
          along = (b - a) * run,
          v = d / 2 - ((a + b) / 2) * run;
        box(
          0,
          (curve(a) + curve(b)) / 2,
          v,
          w,
          0.05,
          Math.hypot(rise, along) + 0.03,
          i > 1 && i < 5
            ? murals[(i + Math.abs(Math.round(x))) % murals.length]
            : "#a9aeae",
          0,
          Math.atan2(rise, along),
        );
      }
      const deck = d - run;
      box(0, h, -d / 2 + deck / 2, w, 0.07, deck, "#9da3a4");
      for (const u of [-w / 2, 0, w / 2]) {
        pole(u, -d / 2, h + 1, 0.03, steel);
        pole(u, -d / 2 + deck, h, 0.04, steel);
      }
      for (const v of [h + 0.5, h + 1]) box(0, v, -d / 2, w, 0.04, 0.04, steel);
      for (const u of [-w / 2, w / 2])
        box(u, h + 1, -d / 2 + deck / 2, 0.04, 0.04, deck, steel);
    },
    pyramid([x, z, angle, w, d, h]) {
      const { box } = bench([x, z, angle]);
      box(0, h / 2, 0, w * 0.4, h, d * 0.3, "#b4b4ae");
      for (const s of [-1, 1])
        box(
          0,
          h / 2,
          s * d * 0.32,
          w * 0.4,
          0.06,
          Math.hypot(d * 0.35, h),
          murals[s + 1],
          0,
          s * Math.atan2(h, d * 0.35),
        );
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++)
          box(
            s * w * (0.2 + 0.06 * (i + 0.5)),
            (h * (4.5 - i)) / 10,
            0,
            w * 0.06,
            (h * (4.5 - i)) / 5,
            d * 0.3,
            "#a8a9a4",
          );
    },
    box([x, z, angle, w, d, h]) {
      const { box } = bench([x, z, angle]);
      box(0, h / 2, 0, w, h, d, "#aeb0ab");
      box(0, h, d / 2, w, 0.05, 0.05, steel);
    },
  };
  function cone(ring: T.Vector3[], peak: T.Vector3, color: string) {
    const c = new T.Color(color);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      for (const p of [a, b, peak]) {
        solid.push(p.x, p.y, p.z);
        solidTint.push(c.r, c.g, c.b);
      }
    });
  }
  const spots: Drawn[] = [];
  /** Draws something and remembers which pieces are its own. */
  function record(draw: () => void) {
    const from = counts(all);
    draw();
    return { draw, from, to: counts(all) };
  }
  for (const [kind, sites] of Object.entries(park.items))
    for (const site of sites) if (draw[kind]) spots.push({ kind, site, ...record(() => draw[kind](site)) });

  const shelters: Shelter[] = [];
  let roofs: T.Mesh | undefined;
  /** Posts and the beams on them, from corner to corner. */
  function carry(ring: Point[], x: number, z: number, ground: number, eave: number) {
    ring.forEach(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      into.poles.add(x + (a - x) * 0.94, ground + eave / 2, z + (b - z) * 0.94, 0.2, eave, 0.2, "#dcdcd4");
      into.boxes.add((a + c) / 2, ground + eave, (b + d) / 2, Math.hypot(d - b, c - a), 0.22, 0.12, "#dcdcd4", Math.atan2(-(d - b), c - a));
    });
  }
  for (const [, h, color, ring] of park.shelters) {
    const x = ring.reduce((n, p) => n + p[0], 0) / ring.length,
      z = ring.reduce((n, p) => n + p[1], 0) / ring.length,
      ground = y(x, z),
      peak = Math.max(3.6, Math.min(6.5, h)),
      eave = peak * 0.62;
    const rim = ring.map(([a, b]) =>
      point(x + (a - x) * 1.12, ground + eave, z + (b - z) * 1.12),
    );
    const first = solid.length / 3;
    cone(rim, point(x, ground + peak, z), color);
    const [from, to] = [first * 3, solid.length];
    const points = () => roofs!.geometry.attributes.position as T.BufferAttribute;
    shelters.push({
      ring,
      ...record(() => carry(ring, x, z, ground, eave)),
      roof() {
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(solid.slice(from, to), 3));
        g.setAttribute("color", new T.Float32BufferAttribute(solidTint.slice(from, to), 3));
        g.computeVertexNormals();
        return [{ material: roofs!.material as T.Material, shape: g }];
      },
      showRoof(on) {
        if (on) rewrite(points(), first, solid.slice(from, to));
        else blank(points(), first, (to - from) / 3);
      },
    });
  }

  /** One straight stretch of a fence, between two points with its posts evenly along it. */
  function stretch(kind: FenceKind, h: number, a: Point, b: Point, tint: number, last: boolean, [cx, cz]: Point) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const bays = baysIn(length, bayOf(kind));
    for (let k = 0; k < bays; k++) {
      const p = [
          a[0] + ((b[0] - a[0]) * k) / bays,
          a[1] + ((b[1] - a[1]) * k) / bays,
        ],
        q = [
          a[0] + ((b[0] - a[0]) * (k + 1)) / bays,
          a[1] + ((b[1] - a[1]) * (k + 1)) / bays,
        ];
      const low = y(p[0], p[1]),
        high = y(q[0], q[1]),
        run = length / bays,
        mx = (p[0] + q[0]) / 2,
        mz = (p[1] + q[1]) / 2,
        my = (low + high) / 2;
      if (kind === "board") {
        into.boxes.add(mx, my + h / 2, mz, run + 0.05, h, 0.08, "#e8eae9", angle);
        into.boxes.add(mx, my + 0.12, mz, run + 0.06, 0.2, 0.1, "#d9b93b", angle);
        into.boxes.add(mx, my + h, mz, run + 0.05, 0.06, 0.14, "#2b5f9e", angle);
        continue;
      }
      if (kind === "wall") {
        const color = murals[(tint + k) % murals.length];
        into.boxes.add(
          mx,
          my + h / 2 - 0.05,
          mz,
          run + 0.06,
          h + 0.1,
          0.42,
          color,
          angle,
        );
        into.boxes.add(mx, my + h, mz, run + 0.08, 0.09, 0.55, "#c4c5bf", angle);
        continue;
      }
      if (kind === "kerb") {
        into.boxes.add(
          mx,
          my + h / 2 - 0.1,
          mz,
          run + 0.02,
          h + 0.2,
          0.16,
          "#b3b1a9",
          angle,
        );
        continue;
      }
      if (kind === "timber") {
        into.boxes.add(mx, my + h / 2, mz, run + 0.08, h, 0.13, "#8a6f52", angle);
        continue;
      }
      const sheets = kind === "picket" ? into.pickets : into.wire,
        color = kind === "picket" ? "#1f7f80" : steel,
        thick = kind === "backstop" ? 0.13 : 0.06;
      sheets.add(
        point(p[0], low, p[1]),
        point(q[0], high, q[1]),
        point(q[0], high + h, q[1]),
        point(p[0], low + h, p[1]),
      );
      into.poles.add(p[0], low + h / 2, p[1], thick, h, thick, color);
      if (last && k === bays - 1)
        into.poles.add(q[0], high + h / 2, q[1], thick, h, thick, color);
      for (const rail of kind === "backstop" ? [0.1, h / 2, h] : [h])
        into.boxes.add(mx, my + rail, mz, run, 0.05, 0.05, color, angle);
      if (kind === "backstop") {
        // The hood leans over home plate and catches pop flies.
        const lean = ([u, v]: number[]) => {
          const d = Math.hypot(cx - u, cz - v) || 1;
          return point(
            u + ((cx - u) / d) * 2.4,
            my + h + 0.5,
            v + ((cz - v) / d) * 2.4,
          );
        };
        into.wire.add(
          point(p[0], low + h, p[1]),
          point(q[0], high + h, q[1]),
          lean(q),
          lean(p),
        );
      }
    }
  }
  const runs: Run[] = [];
  for (const [kind, h, line] of park.fences) {
    const points: Point[] = [];
    for (let i = 0; i < line.length; i += 2)
      points.push([line[i], line[i + 1]]);
    const middle: Point = [0, 1].map((k) => points.reduce((n, p) => n + p[k], 0) / points.length) as Point;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.02) continue;
      const part = (p: Point, q: Point, last: boolean) => stretch(kind, h, p, q, i * 3, last, middle);
      runs.push({ kind, h, a, b, part, ...record(() => part(a, b, i === points.length - 1)) });
    }
  }

  const lattice = meshTexture((c, n) => {
    c.strokeStyle = "#b8bfc0";
    c.lineWidth = 3.4;
    for (let i = -n; i <= n * 2; i += n / 2) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + n, n);
      c.moveTo(i, 0);
      c.lineTo(i - n, n);
      c.stroke();
    }
  });
  const bars = meshTexture((c, n) => {
    c.fillStyle = "#1f7f80";
    for (let i = 0; i < 4; i++) c.fillRect((i * n) / 4 + 11, 0, 8, n);
  });
  const cords = meshTexture((c, n) => {
    c.strokeStyle = "#e9ebe8";
    c.lineWidth = 5;
    c.strokeRect(0, 0, n, n);
  });
  const sheets = new T.Group();
  const woven = {} as Record<SheetKind, T.Mesh<T.BufferGeometry, T.Material>>;
  for (const [kind, map] of [["wire", lattice], ["pickets", bars], ["netting", cords]] as const) {
    woven[kind] = new T.Mesh(all[kind].geometry(weave[kind]), sheetMaterial(map));
    if (all[kind].position.length) sheets.add(woven[kind]);
  }
  group.add(sheets);
  // Six sides and a top are enough for a post; its foot is in the ground.
  const post = new T.CylinderGeometry(0.5, 0.5, 1, 6);
  post.setDrawRange(0, 54);
  const parts = [
    { all: all.boxes, hidden: new Set<number>(), mesh: all.boxes.render(new T.BoxGeometry()) },
    { all: all.poles, hidden: new Set<number>(), mesh: all.poles.render(post) },
    { all: all.drums, hidden: new Set<number>(), mesh: all.drums.render(new T.CylinderGeometry(0.5, 0.5, 1, 14)) },
  ];
  for (const { mesh } of parts) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  /** Leaves out thin things far from the target; what is tall or wide always stays. */
  let last: [x: number, z: number, reach: number] = [0, 0, Infinity];
  function gather(x: number, z: number, reach: number) {
    last = [x, z, reach];
    for (const { all, hidden, mesh } of parts) {
      mesh.count = 0;
      all.matrix.forEach((matrix, i) => {
        if (hidden.has(i)) return;
        const e = matrix.elements;
        const large =
          Math.hypot(e[4], e[5], e[6]) > 5 || Math.hypot(e[0], e[2]) > 5;
        if (!large && Math.hypot(e[12] - x, e[14] - z) > reach) return;
        mesh.setMatrixAt(mesh.count, matrix);
        mesh.setColorAt(mesh.count++, all.colors[i]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  if (solid.length) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(solid, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(solidTint, 3));
    g.computeVertexNormals();
    roofs = new T.Mesh(
      g,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    );
    roofs.castShadow = true;
    group.add(roofs);
  }
  // What breaks shows its own colours, without a texture.
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  /** The pieces of some drawing as shapes that can fly. */
  function shapes(made: Collection): Part[] {
    const found: Part[] = [];
    const stiff = joined(parts.map(({ mesh }, i) => [mesh.geometry, [made.boxes, made.poles, made.drums][i]]));
    if (stiff) found.push({ material: paint, shape: stiff });
    for (const kind of sheetKinds)
      if (made[kind].position.length)
        found.push({ material: woven[kind].material, shape: made[kind].geometry(weave[kind]) });
    return found;
  }
  /** Takes the pieces of a drawing out of the picture or brings them back. */
  function show({ from, to, draw }: Recorded, on: boolean) {
    parts.forEach(({ hidden }, i) => {
      for (let k = from[i]; k < to[i]; k++) if (on) hidden.delete(k);
      else hidden.add(k);
    });
    const made = on ? apart(draw) : undefined;
    sheetKinds.forEach((kind, i) => {
      const [first, many] = [from[3 + i], to[3 + i] - from[3 + i]];
      if (!many) return;
      const points = woven[kind].geometry.attributes.position as T.BufferAttribute;
      if (made) rewrite(points, first, made[kind].position);
      else blank(points, first, many);
    });
    gather(...last);
  }
  return {
    group,
    sheets,
    gather,
    /** Fences, goals, benches, hoops, masts, stands and shelters, which give way. */
    breakables: (breaker: Breaker): Breakables => ({
      ...parkSolids({ runs, spots, shelters }, breaker, {
        level: y,
        parts: (draw) => shapes(apart(draw)),
        show,
      }),
      samples: [
        ...shapes(apart(() => into.boxes.add(0, 0, 0, 1, 1, 1, steel))),
        ...(shelters[0]?.roof() ?? []),
        ...sheetKinds.map((kind) => {
          const one = new Sheets();
          one.add(point(0, 0, 0), point(1, 0, 0), point(1, 1, 0), point(0, 1, 0));
          return { material: woven[kind].material, shape: one.geometry(1) };
        }),
      ],
    }),
  };
}

/** A straight or bent piece of the boards around a rink, whose ice lies at a level. */
type Side = { a: Point; b: Point; level: number };
/** Draws the boards between two points: white, with a kick plate below and a rail on top. */
function side(boards: Instances, [p, q]: Point, [s, t]: Point, level: number) {
  const length = Math.hypot(s - p, t - q),
    turn = Math.atan2(-(t - q), s - p);
  const at = (h: number, tall: number, thick: number, color: string) =>
    boards.add((p + s) / 2, level + h, (q + t) / 2, length + 0.05, tall, thick, color, turn);
  at(0.45, 1.4, 0.07, "#e4e6e4");
  at(0.02, 0.2, 0.09, "#d3b338");
  at(1.17, 0.07, 0.12, "#2b5f9e");
}

/** Boards around a sheet of ice, on fields that become rinks. */
function winterRinks(park: Park, y: (x: number, z: number) => number) {
  const boards = new Instances(),
    ice: number[] = [],
    sides: Side[] = [];
  for (const [x, z, angle, length, width] of park.winter ?? []) {
    const site: Site = [x, z, angle],
      a = length / 2,
      b = width / 2,
      r = 6;
    const ring: Point[] = [];
    for (const [i, [u, v]] of [
      [a - r, b - r],
      [r - a, b - r],
      [r - a, r - b],
      [a - r, r - b],
    ].entries())
      for (let k = 0; k <= 6; k++) {
        const t = ((i + k / 6) * Math.PI) / 2;
        ring.push(parkOffset(site, u + Math.cos(t) * r, v + Math.sin(t) * r));
      }
    // Water finds its level, so the sheet lies flat at the highest ground under it.
    const level = Math.max(...ring.map(([p, q]) => y(p, q)), y(x, z)) + 0.06;
    ring.forEach(([p, q], i) => {
      const [s, t] = ring[(i + 1) % ring.length];
      sides.push({ a: [p, q], b: [s, t], level });
      ice.push(x, level, z, s, level, t, p, level, q);
      side(boards, [p, q], [s, t], level);
    });
  }
  const fence = boards.render(new T.BoxGeometry());
  const group = Object.assign(new T.Group(), {
    /** The boards give way too, while there is ice. */
    breakables(breaker: Breaker, paint: T.Material): Wall[] {
      const nowhere = new T.Matrix4().makeScale(0, 0, 0);
      return sides.map(({ a, b, level }, i): Wall => {
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]),
          at = (u: number): Point => [a[0] + ((b[0] - a[0]) * u) / long, a[1] + ((b[1] - a[1]) * u) / long];
        const barrier: Barrier = {
          a,
          b,
          stuff: "boards",
          bay: 2.4,
          parts(u, v) {
            const piece = new Instances();
            side(piece, at(u), at(v), level);
            return [{ material: paint, shape: joined([[fence.geometry, piece]])! }];
          },
          show(on) {
            for (let k = 3 * i; k < 3 * i + 3; k++) fence.setMatrixAt(k, on ? boards.matrix[k] : nowhere);
            fence.instanceMatrix.needsUpdate = true;
          },
        };
        const frail: Frail = {
          stuff: "boards",
          tall: 1.2,
          bay: barrier.bay,
          standing: () => group.visible,
          fell: (one) => void breaker.tear(barrier, one),
        };
        return [...a, ...b, frail];
      });
    },
  });
  if (!ice.length) return group;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(ice, 3));
  g.computeVertexNormals();
  const sheet = new T.Mesh(
    g,
    new T.MeshLambertMaterial({ color: "#c3d3da", side: T.DoubleSide }),
  );
  fence.castShadow = true;
  sheet.receiveShadow = fence.receiveShadow = true;
  group.add(sheet, fence);
  return group;
}

export function parkScene(
  park: Park,
  heights: number[],
  land: Land,
  mapped: Record<string, number[][]>,
  phone: boolean,
  scans: ReturnType<typeof pavingScans>,
  work: Pick<Chores, "give">,
) {
  const y = (x: number, z: number) => pavementHeight(heights, x, z);
  const { group, sheets, gather, breakables } = equipment(park, y);
  const paint = paintMesh(park, y),
    rinks = winterRinks(park, y);
  const items = { ...park.items };
  for (const [kind, sites] of Object.entries(mapped))
    items[kind] = [...(items[kind] ?? []), ...sites];
  const placed = fittings(items, y, land.snow, phone, work);
  rinks.visible = false;
  group.add(groundMesh(park, y, land, scans), paint, rinks, placed);
  const pools = park.outlines.pool ?? [];
  return Object.assign(group, {
    setWinter(on: boolean) {
      paint.visible = !on;
      rinks.visible = on;
    },
    setRange(range: number, x: number, z: number) {
      sheets.visible = range < 1000;
      const moved = placed.setRange(range, x, z);
      if (moved) gather(x, z, around(range));
      return moved;
    },
    /** What gives way in the parks and around the schools. */
    breakables(breaker: Breaker): Breakables {
      const [fixed, small] = [breakables(breaker), placed.breakables(breaker)];
      return {
        walls: [...fixed.walls!, ...small.walls!, ...rinks.breakables(breaker, fixed.samples[0].material)],
        posts: [...fixed.posts!, ...small.posts!],
        samples: [...fixed.samples, ...small.samples],
      };
    },
    structures: placed.structures,
    // Where a walker cannot stand: in the water.
    solid(x: number, z: number) {
      return pools.some((rings) => inside([x, z], rings));
    },
  });
}
