import * as T from "three";
import { emptySurface } from "./empty";
import { breath } from "./breath.ts";
import { bicycle } from "./furniture.ts";
import type { Chore, Chores } from "./chores.ts";
import { onForecourt } from "./fuelPlan.ts";
import type { Point } from "./geo.ts";
import { Kit } from "./kit.ts";
import { pieces } from "./pieces.ts";
import { numbers } from "./roofs.ts";
import { cableMaterial, leaning, Strands } from "./streetOutfit.ts";
import { unpacked } from "./unpacked.ts";
import { lineAt, type Barrier, type Breakables, type Breaker, type Holes } from "./driving/breaking.ts";
import type { Post, Wall } from "./driving/obstacles.ts";
import { bySquare } from "./driving/town.ts";
import { blank, rewrite } from "./driving/patch.ts";
import { shards } from "./driving/shards.ts";
import { frailKinds, type Frail, type Stuff } from "./driving/strength.ts";

export const fenceKinds = [
  "boards",
  "mesh",
  "planks",
  "lattice",
  "blocks",
  "hedge",
  "vine",
  "iron",
] as const;
export const yardThings = [
  "chair",
  "bicycle",
  "planter",
  "barbecue",
  "table",
  "timber",
  "tyres",
  "hoop",
  "clothesline",
] as const;
type Fence = [
  ax: number,
  az: number,
  bx: number,
  bz: number,
  kind: number,
  height: number,
  tone: number,
  gate: number,
];
/** The line between a lot and its lane, the way to the lane, and whether a fence stands on it. */
type Edge = [
  ax: number,
  az: number,
  bx: number,
  bz: number,
  nx: number,
  nz: number,
  fenced: number,
];
type Item = [x: number, z: number, heading: number, kind: number, look: number];
/** The foot of a wall behind the houses, the way it faces and its height. */
type Back = [
  ax: number,
  az: number,
  bx: number,
  bz: number,
  nx: number,
  nz: number,
  h: number,
];
export type Lanes = {
  fences: Fence[];
  edges: Edge[];
  things: Item[];
  walls: Back[];
  /** Service wires: a pole and its heading, then where the wire meets a house and how high. */
  drops: [
    x: number,
    z: number,
    heading: number,
    hx: number,
    hz: number,
    high: number,
  ][];
};
type Ground = (x: number, z: number) => number;
/** How far from its middle each yard thing stops a car, what gives way and how tall it is. Low heaps stop nobody. */
const yardStuff: Partial<Record<(typeof yardThings)[number], [radius: number, stuff: Stuff, tall: number]>> = {
  chair: [0.38, "chair", 0.95],
  bicycle: [0.35, "bicycle", 1],
  planter: [0.4, "pots", 0.5],
  barbecue: [0.35, "grill", 1.1],
  table: [0.75, "grill", 0.9],
  tyres: [0.32, "tyres", 0.6],
  hoop: [0.06, "hoop", 3],
  clothesline: [0.08, "lamp", 6.3],
};
/** Things without a front stand as they were left. */
const turned = (kind: number, look: number) =>
  yardThings[kind] === "clothesline" || yardThings[kind] === "hoop" ? 0 : (look - 0.5) * 1.4;
/** Garden furniture that spends the winter indoors. */
const stored = (kind: number, look: number, winter: boolean) =>
  winter && (yardThings[kind] === "chair" || yardThings[kind] === "table") && look < 0.6;

// How thick each kind stands, in metres. Those without depth are seen through.
const depths = [0.04, 0, 0.05, 0.05, 0.2, 0.75, 0, 0];
const airy = (kind: number) => !depths[kind];

/** What gives way when a car runs into each kind. */
const stuffOf: Record<(typeof fenceKinds)[number], Stuff> = {
  boards: "boards",
  mesh: "wire",
  planks: "boards",
  lattice: "boards",
  blocks: "blocks",
  hedge: "hedge",
  vine: "wire",
  iron: "iron",
};
// Metres from post to post.
const bay = 2.4;

/**
 * The upright faces and the top of fences, with a place on each in metres. A `span` leaves only what
 * lies between two distances from the start. `starts` tells where the points of each fence begin.
 */
export function fenceGeometry(fences: Fence[], ground: Ground, span?: [from: number, to: number]) {
  const position: number[] = [],
    normal: number[] = [],
    spot: number[] = [],
    look: number[] = [],
    index: number[] = [],
    widths: number[] = [],
    starts: number[] = [];
  const known = (width: number) => {
    while (widths.length < index.length / 3) widths.push(width);
  };
  for (const [ax, az, bx, bz, kind, tall, tone, gate] of fences) {
    starts.push(position.length / 3);
    const whole = Math.hypot(bx - ax, bz - az),
      before = Math.max(0, span?.[0] ?? 0),
      l = Math.min(whole, span?.[1] ?? whole) - before;
    if (l < 0.05) continue;
    const dx = (bx - ax) / whole,
      dz = (bz - az) / whole,
      half = depths[kind] / 2;
    const [x0, z0] = [ax + dx * before, az + dz * before];
    // Steps of three metres or more, as long as the ground between them runs straight.
    const least = Math.max(1, Math.ceil(l / 3));
    const level = Array.from({ length: least + 1 }, (_, i) =>
      ground(x0 + (dx * l * i) / least, z0 + (dz * l * i) / least),
    );
    const stops = [0];
    for (let i = 1; i < least; i++) {
      const from = stops[stops.length - 1],
        slope = (level[i + 1] - level[from]) / (i + 1 - from);
      const straight = level
        .slice(from, i + 1)
        .every((y, k) => Math.abs(y - level[from] - slope * k) < 0.03);
      if (!straight) stops.push(i);
    }
    stops.push(least);
    const point = (
      u: number,
      v: number,
      out: number,
      face: [number, number, number],
      s: number,
      t: number,
    ) => {
      const x = x0 + dx * u - dz * out,
        z = z0 + dz * u + dx * out;
      position.push(x, ground(x0 + dx * u, z0 + dz * u) + v, z);
      normal.push(...face);
      spot.push(before + s, t, whole, tall);
      look.push(kind, tone, gate, face[1]);
      return position.length / 3 - 1;
    };
    for (let i = 0; i + 1 < stops.length; i++) {
      const u = (l * stops[i]) / least,
        w = (l * stops[i + 1]) / least;
      const quad = (a: number, b: number, c: number, d: number) =>
        index.push(a, b, c, a, c, d);
      for (const s of half ? [1, -1] : [1]) {
        const face: [number, number, number] = [-dz * s, 0, dx * s];
        const corners: [number, number][] = [
          [u, -0.06],
          [w, -0.06],
          [w, tall],
          [u, tall],
        ];
        if (s < 0) corners.reverse();
        const ids = corners.map(([p, v]) => point(p, v, half * s, face, p, v));
        quad(ids[0], ids[1], ids[2], ids[3]);
        // Where the two sides fall into one pixel, one is enough.
        known(s > 0 ? Infinity : depths[kind]);
      }
      if (half)
        quad(
          point(u, tall, half, [0, 1, 0], u, tall),
          point(w, tall, half, [0, 1, 0], w, tall),
          point(w, tall, -half, [0, 1, 0], w, tall),
          point(u, tall, -half, [0, 1, 0], u, tall),
        );
      known(depths[kind]);
    }
    if (half > 0.06)
      for (const [u, s] of [
        [0, -1],
        [l, 1],
      ]) {
        const face: [number, number, number] = [dx * s, 0, dz * s];
        index.push(...[0, 1, 2, 0, 2, 3].map((k) => position.length / 3 + k));
        for (const [o, v] of [
          [half * s, -0.06],
          [-half * s, -0.06],
          [-half * s, tall],
          [half * s, tall],
        ])
          point(u, v, o, face, o + half, v);
        known(depths[kind]);
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("spot", new T.Float32BufferAttribute(spot, 4));
  g.setAttribute("look", new T.Float32BufferAttribute(look, 4));
  g.setIndex(index);
  starts.push(position.length / 3);
  return { shape: g, widths, starts };
}

function fenceMaterial(snow: { value: number }) {
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "attribute vec4 spot,look; varying vec4 spotAt; varying vec3 land; flat varying vec4 kindOf;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nspotAt=spot; kindOf=look; land=position;",
      );
    shader.fragmentShader =
      `uniform float snow; varying vec4 spotAt; varying vec3 land; flat varying vec4 kindOf;
      float dice(vec2 p){ return fract(sin(dot(p,vec2(12.99,78.23)))*43758.55); }
      float cloud(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(dice(i),dice(i+vec2(1.,0.)),f.x),mix(dice(i+vec2(0.,1.)),dice(i+1.),f.x),f.y); }
      // The share of a pixel covered by bars of a width, repeated every step.
      float bars(float x,float every,float wide){ float w=max(fwidth(x),1e-4);
        float d=abs(fract(x/every)-.5)*every;
        return mix(1.-smoothstep(wide*.5-w*.5,wide*.5+w*.5,d),wide/every,smoothstep(.25,.6,w/every)); }
      ` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
        int kind=int(kindOf.x+.5); float tone=kindOf.y; vec2 p=spotAt.xy, s=spotAt.zw;
        float seed=tone*91.7, a=1.; vec3 c;
        float top=step(.5,kindOf.w), away=s.y-p.y, ends=min(p.x,s.x-p.x);
        float wet=cloud(vec2(p.x*.9+seed,p.y*.5)), damp=smoothstep(.45,.0,p.y);
        if (kind==0 || kind==2 || kind==3) {
          float wide=kind==0 ? .145 : .125, k=floor(p.x/wide), own=dice(vec2(k,seed));
          float grain=cloud(vec2(p.x*95.+own*50.,p.y*2.2));
          float bare=kind==0 ? 1. : kind==3 ? .75 : 0.;
          vec3 wood=mix(vec3(.245,.215,.18),vec3(.13,.108,.088),own*.75+.25*wet);
          if (kind==3) wood=mix(vec3(.25,.16,.09),vec3(.17,.12,.08),own);
          vec3 paint=tone<.2 ? vec3(.52,.51,.47) : tone<.42 ? vec3(.125,.075,.048) : tone<.58 ? vec3(.12,.04,.028) : tone<.76 ? vec3(.055,.085,.06) : vec3(.2,.205,.205);
          // Paint peels first near the ground.
          float peeled=smoothstep(.62,.72,cloud(p*vec2(17.,5.)+seed)+damp*.25);
          c=mix(mix(paint*(.88+.24*own),wood,peeled*.7),wood,bare)*(.78+.44*grain);
          float gap=bars(p.x+wide*.5,wide,kind==0 ? .016 : .006);
          if (kind==0) { a=(1.-gap)*step(0.,away-.08*own*own)*step(.012,dice(vec2(k,seed+3.))); }
          else c*=1.-.75*gap;
          // Rails show where the boards are nailed to them.
          c*=1.-.35*bars(p.x+wide*.25,wide*.5,.008)*(1.-smoothstep(.0,.012,abs(abs(p.y-s.y*.5)-s.y*.31)));
          if (kind==3) {
            float up=p.y-s.y*.72;
            if (up>0. && away>.05 && top<.5) {
              a=max(bars(p.x+p.y,.12,.034),bars(p.x-p.y,.12,.034));
              a=max(a,max(bars(p.x,2.1,.09),1.-step(.05,up)));
              c=wood*(.85+.3*grain);
            }
          }
          if (kindOf.z>.5) c*=1.-.45*(1.-smoothstep(.015,.03,abs(p.y-.25-(s.y-.5)*p.x/s.x)));
          c*=1.-.45*damp*wet;
        } else if (kind==1 || kind==6) {
          c=tone<.45 ? vec3(.17,.178,.18) : tone<.8 ? vec3(.022,.05,.036) : vec3(.02);
          float wire=max(bars(p.x+p.y,.07,.0045),bars(p.x-p.y,.07,.0045));
          float frame=max(bars(p.x+1.2,2.4,.055),1.-step(.034,away));
          if (kindOf.z>.5) frame=max(frame,1.-step(.045,min(ends,p.y-.08)));
          a=max(wire,frame);
          c*=mix(1.,.6+.8*fract(p.x/2.4),frame*.3);
          if (kind==6 && snow<.5) {
            float leaves=cloud(p*vec2(5.,6.)+seed)*.6+cloud(p*17.)*.5;
            float grown=smoothstep(.33,.43,leaves-.35*smoothstep(.7,1.,p.y/s.y)*dice(vec2(floor(p.x*2.),seed)));
            vec3 green=mix(vec3(.022,.045,.014),vec3(.075,.125,.035),cloud(p*31.));
            c=mix(c,green,grown); a=max(a,grown);
          }
        } else if (kind==4) {
          vec2 q=vec2(p.x+.2*mod(floor(p.y/.2),2.),p.y);
          float joint=max(bars(q.x,.4,.011),bars(p.y,.2,.011));
          c=vec3(.33,.325,.31)*(.8+.25*dice(vec2(floor(q.x/.4),floor(p.y/.2)+seed))+.2*wet)*(1.-.35*joint);
          c*=1.-.4*damp*wet;
          if (away<.06) c=vec3(.36,.355,.34);
        } else if (kind==5) {
          vec2 q=top>.5 ? land.xz : p;
          float leaves=cloud(q*vec2(23.,17.))*.6+cloud(q*61.)*.4, lump=cloud(q*2.1+seed);
          c=mix(vec3(.018,.034,.014),vec3(.075,.115,.04),leaves*(.55+.6*lump));
          a=top>.5 ? 1. : step(cloud(vec2(p.x*7.,seed))*.14,away+leaves*.05);
        } else {
          c=vec3(.02,.021,.022);
          a=max(bars(p.x,.115,.016),max(1.-step(.03,abs(p.y-s.y+.12)),1.-step(.03,abs(p.y-.16))));
          a=max(a,bars(p.x+1.,2.,.05));
        }
        // Thin things take a share of the pictures taken, so many pictures add up to the right cover.
        if (a<.999 && a<=dice(floor(land.xz*917.)+floor(land.y*733.))) discard;
        c=mix(c,vec3(.74,.79,.86),snow*max(top*.9,.35*smoothstep(.3,.0,p.y-.2*wet)));
        diffuseColor.rgb=c;`,
      );
  };
  return m;
}

/** Four pictures in one: climbing leaves, weeds, tall grass and dry stalks. */
function leafPicture() {
  const size = 256,
    canvas = document.createElement("canvas");
  canvas.width = size * 4;
  canvas.height = size;
  const pen = canvas.getContext("2d")!;
  const random = numbers(41);
  const leaf = (
    x: number,
    y: number,
    r: number,
    turn: number,
    tone: string,
  ) => {
    pen.save();
    pen.translate(x, y);
    pen.rotate(turn);
    pen.fillStyle = tone;
    pen.beginPath();
    pen.moveTo(0, r);
    pen.quadraticCurveTo(r * 0.95, r * 0.25, 0, -r);
    pen.quadraticCurveTo(-r * 0.95, r * 0.25, 0, r);
    pen.fill();
    pen.strokeStyle = "rgba(255,255,230,.18)";
    pen.lineWidth = 1.2;
    pen.beginPath();
    pen.moveTo(0, r);
    pen.lineTo(0, -r);
    pen.stroke();
    pen.restore();
  };
  const green = (h: number, l: number) =>
    `hsl(${h - 6 + random() * 16} ${26 + random() * 16}% ${l + random() * 11}%)`;
  const cell = (i: number, draw: () => void) => {
    pen.save();
    pen.beginPath();
    pen.rect(i * size + 3, 2, size - 6, size - 2);
    pen.clip();
    pen.translate(i * size, 0);
    draw();
    pen.restore();
  };
  cell(0, () => {
    for (let i = 0; i < 190; i++) {
      const t = random() * 6.283,
        d = Math.sqrt(random()) * 98;
      leaf(
        128 + Math.cos(t) * d,
        128 + Math.sin(t) * d,
        9 + random() * 8,
        Math.PI + (random() - 0.5) * 1.8,
        green(86, 17 + (i / 190) * 11),
      );
    }
  });
  const stalks = (
    count: number,
    tall: number,
    each: (x: number, y: number, t: number, turn: number) => void,
    tone: () => string,
    thick: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const x0 = 128 + (random() - 0.5) * 90,
        lean = (x0 - 128) * 0.9 + (random() - 0.5) * 70,
        h = tall * (0.45 + random() * 0.55);
      pen.strokeStyle = tone();
      pen.lineWidth = thick * (0.7 + random() * 0.6);
      pen.beginPath();
      pen.moveTo(x0, size);
      pen.quadraticCurveTo(
        x0 + lean * 0.2,
        size - h * 0.6,
        x0 + lean,
        size - h,
      );
      pen.stroke();
      for (let k = 2; k < 9; k++) {
        const t = k / 9;
        each(
          x0 + lean * (0.4 * t * (1 - t) + t * t),
          size - h * (1.2 * t * (1 - t) + t * t),
          t,
          (k % 2 ? 1 : -1) * (0.9 + random() * 0.5),
        );
      }
    }
  };
  cell(1, () =>
    stalks(
      17,
      205,
      (x, y, t, turn) => leaf(x + turn * 9, y, 13 - t * 6, turn, green(82, 19)),
      () => green(80, 19),
      3,
    ),
  );
  cell(2, () =>
    stalks(
      64,
      235,
      (x, y, t) => t > 0.85 && random() < 0.35 && leaf(x, y, 9, 0, "#a39a5c"),
      () => green(72, 22),
      4,
    ),
  );
  cell(3, () =>
    stalks(
      26,
      200,
      (x, y, t, turn) =>
        t > 0.6 && random() < 0.4 && leaf(x, y, 6, turn, "#6f5c40"),
      () => `hsl(${32 + random() * 10} 26% ${33 + random() * 14}%)`,
      2.6,
    ),
  );
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** One place in every few along an edge, crowded in some stretches and bare in others. */
export function clumps(edge: Edge): [x: number, z: number, size: number][] {
  const [ax, az, bx, bz, nx, nz] = edge;
  const l = Math.hypot(bx - ax, bz - az);
  const random = numbers(Math.round(ax * 13 + az * 7));
  const phase = random() * 6.28,
    found: [number, number, number][] = [];
  for (let s = random() * 0.6; s < l; s += 0.22 + random() * 0.5) {
    const crowd =
      0.5 +
      0.35 * Math.sin(s * 0.9 + phase) +
      0.3 * Math.sin(s * 2.7 + phase * 3);
    if (random() > crowd) continue;
    const out = 0.02 + random() * random() * 0.5;
    found.push([
      ax + ((bx - ax) * s) / l + nx * out,
      az + ((bz - az) * s) / l + nz * out,
      (0.22 + random() * 0.4) * (0.6 + crowd * 0.7),
    ]);
  }
  return found;
}

const palette = {
  chair: ["#8c3a26", "#3f6b78", "#c9c4b4", "#4d6a3c", "#a87a35", "#6b5a48"],
  pot: ["#8a4a33", "#6f8a3a", "#4a4c4e", "#b9b4a6"],
  cloth: ["#c9c8c2", "#3d5878", "#8a3a3a", "#c2b48a", "#5d6b5a", "#2f3338"],
};
const of = (list: string[], t: number) =>
  list[Math.floor(t * 0.999 * list.length)];

export function place(kit: Kit, kind: string, look: number, winter: boolean) {
  const more = (look * 7.31) % 1;
  const wood = { colour: "#75624c" },
    dark = { colour: "#26282a", rough: 0.5 };
  if (kind === "chair") {
    // A low slatted garden chair.
    kit.of({ colour: of(palette.chair, look) });
    for (const z of [-0.24, -0.12, 0, 0.12, 0.24]) {
      kit.tube(
        [
          [-0.18, 0.3, z],
          [-0.46, 0.98 - Math.abs(z) * 0.35, z * 1.15],
        ],
        0.045,
        4,
      );
      kit.box([0.12, 0.34, z], [0.52, 0.025, 0.1]);
    }
    for (const z of [-0.36, 0.36]) {
      kit.box([0.06, 0.58, z], [0.74, 0.03, 0.13]);
      kit.box([0.36, 0.29, z], [0.09, 0.58, 0.035]);
      kit.box([-0.24, 0.28, z], [0.07, 0.56, 0.035]);
    }
  } else if (kind === "bicycle")
    bicycle(
      kit,
      {
        colour: of(
          ["#1b1d1f", "#6d2023", "#2f4f6b", "#b8bab6", "#33513f"],
          look,
        ),
        rough: 0.4,
      },
      more < 0.4,
      0.12,
    );
  else if (kind === "planter") {
    if (look < 0.5) {
      kit.of(wood).box([0, 0.24, 0], [0.45, 0.48, 1.3 + more * 0.6]);
      kit
        .of({ colour: "#2f261e" })
        .box([0, 0.485, 0], [0.38, 0.02, 1.2 + more * 0.6]);
    } else
      for (const z of more < 0.5 ? [0] : [-0.32, 0.3])
        kit.of({ colour: of(palette.pot, more) }).turned(
          [
            [0.15, 0],
            [0.24, 0.42],
            [0.26, 0.44],
            [0.21, 0.42],
            [0, 0.4],
          ],
          10,
          0,
          z,
        );
  } else if (kind === "barbecue") {
    kit.of(dark).box([0, 0.38, 0], [0.42, 0.7, 0.6]);
    kit.box([0, 0.92, 0], [0.5, 0.36, 0.72], 0.8);
    kit.of({ colour: "#6d7072" }).box([0, 0.8, 0.58], [0.42, 0.03, 0.36]);
    kit.box([0.27, 0.95, 0], [0.03, 0.03, 0.5]);
  } else if (kind === "table") {
    kit.of({ colour: more < 0.5 ? "#c4c4be" : "#5d6163" }).turned(
      [
        [0, 0.7],
        [0.45, 0.7],
        [0.46, 0.73],
        [0, 0.735],
      ],
      14,
    );
    kit.tube(
      [
        [0, 0, 0],
        [0, 0.7, 0],
      ],
      0.03,
      6,
    );
    for (const t of [0.4, 2.6]) {
      const x = Math.cos(t) * 0.75,
        z = Math.sin(t) * 0.75;
      kit
        .of({ colour: of(palette.chair, more) })
        .box([x, 0.44, z], [0.42, 0.04, 0.42]);
      kit.box([x * 1.26, 0.7, z * 1.26], [0.06, 0.5, 0.42]);
      for (const [i, k] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        kit.box([x + i * 0.18, 0.22, z + k * 0.18], [0.025, 0.44, 0.025]);
    }
  } else if (kind === "timber")
    for (let i = 0; i < 7; i++)
      kit
        .of({ colour: ["#8a7a66", "#6a5f52", "#9a8b74"][i % 3] })
        .box(
          [
            ((i * 0.37) % 0.3) - 0.15,
            0.04 + 0.05 * Math.floor(i / 2),
            (i % 2) * 0.16,
          ],
          [2 + ((i * 0.61) % 0.8), 0.045, 0.14],
        );
  else if (kind === "tyres")
    for (let i = 0; i < 3; i++)
      kit.of({ colour: "#191a1b" }).turned(
        [
          [0.19, i * 0.2 + 0.03],
          [0.29, i * 0.2],
          [0.32, i * 0.2 + 0.1],
          [0.29, i * 0.2 + 0.2],
          [0.19, i * 0.2 + 0.17],
          [0.19, i * 0.2 + 0.03],
        ],
        14,
      );
  else if (kind === "hoop") {
    kit.of(dark).tube(
      [
        [-0.5, 0, 0],
        [-0.45, 2.6, 0],
        [0, 3.05, 0],
      ],
      0.05,
      8,
    );
    kit.of({ colour: "#c2c5c4" }).box([0.03, 3.3, 0], [0.04, 0.75, 1.1]);
    kit.of({ colour: "#a8431f" }).tube(
      Array.from({ length: 13 }, (_, i) => [
        0.3 + 0.23 * Math.cos((i / 12) * 6.283),
        3.05,
        0.23 * Math.sin((i / 12) * 6.283),
      ]),
      0.012,
      5,
      false,
    );
  } else {
    // A mast by the lane and a line on pulleys towards the house, `look` metres away.
    kit.of({ colour: more < 0.5 ? "#6f6a60" : "#8b8f8f" }).tube(
      [
        [0, 0, 0],
        [0, 6.3, 0],
      ],
      [0.07, 0.05],
      8,
    );
    const high = (t: number) => 5.6 - 0.35 * 4 * t * (1 - t);
    for (const lift of [0, 0.14])
      kit.of({ colour: "#b9b9b4" }).tube(
        Array.from({ length: 9 }, (_, i) => [
          (look * i) / 8,
          high(i / 8) + lift,
          0,
        ]),
        0.007,
        3,
        false,
      );
    if (winter || more > 0.62) return;
    const pieces = 3 + Math.floor(more * 9);
    for (let i = 0; i < pieces; i++) {
      const w = 0.35 + ((i * 0.37 + more) % 0.6),
        x = look * 0.95 - 0.7 - i * 0.92,
        tall = 0.5 + ((i * 0.53 + more) % 0.6);
      if (x < 1) break;
      kit
        .of({ colour: of(palette.cloth, (i * 0.37 + more) % 1) })
        .box([x, high(x / look) - tall / 2, 0.02 * (i % 2)], [w, tall, 0.012]);
    }
  }
}

/** Broken weeds, cracks, patches and drains on the surface of one stretch of lane. */
/**
 * Earth and last year's leaves gathered against the foot of a wall or a fence: a ragged ribbon,
 * dense at the joint and gone at its outer edge.
 */
export function litter(
  lines: Edge[],
  ground: Ground,
  into: { position: number[]; color: number[]; index: number[] },
) {
  const { position, color, index } = into;
  for (const [ax, az, bx, bz, nx, nz] of lines) {
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.4) continue;
    const random = numbers(Math.round(ax * 19 + az * 23 + nx * 5));
    const phase = random() * 6.28,
      steps = Math.max(2, Math.round(l / 0.55));
    const from = position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const s = (l * i) / steps;
      const heap = Math.max(
        0,
        0.5 +
          0.4 * Math.sin(s * 0.8 + phase) +
          0.3 * Math.sin(s * 2.3 + phase * 2) +
          (random() - 0.5) * 0.5,
      );
      const wide = 0.1 + heap * 0.55,
        tone = 0.75 + random() * 0.5;
      for (const [out, alpha] of [
        [-0.05, 0.55 + 0.4 * Math.min(1, heap)],
        [wide * 0.45, 0.25 + 0.4 * Math.min(1, heap)],
        [wide, 0],
      ]) {
        const x = ax + ((bx - ax) * s) / l + nx * out,
          z = az + ((bz - az) * s) / l + nz * out;
        position.push(x, ground(x, z) + 0.018, z);
        color.push(0.075 * tone, 0.06 * tone, 0.04 * tone, alpha);
      }
      if (!i) continue;
      const k = from + i * 3;
      for (const j of [0, 1])
        index.push(
          k + j - 3,
          k + j,
          k + j + 1,
          k + j - 3,
          k + j + 1,
          k + j - 2,
        );
    }
  }
}

/** The fences and yard things as a car meets them. `fence` and `thing` say who takes away what breaks. */
export function laneSolids(
  { fences, things }: Pick<Lanes, "fences" | "things">,
  fence: (stuff: Stuff, tall: number) => Frail,
  thing: (stuff: Stuff, tall: number) => Frail,
  winter: () => boolean,
): { walls: Wall[]; posts: Post[] } {
  return {
    walls: fences.map(([ax, az, bx, bz, kind, tall]): Wall => {
      const stuff = stuffOf[fenceKinds[kind]];
      return [ax, az, bx, bz, fence(stuff, tall)];
    }),
    posts: things.flatMap(([x, z, heading, kind, look]): Post[] => {
      const found = yardStuff[yardThings[kind]];
      if (!found) return [];
      const [radius, stuff, tall] = found;
      // The post of a hoop stands behind its board.
      const back = yardThings[kind] === "hoop" ? 0.48 : 0,
        [px, pz] = [x - Math.cos(heading) * back, z + Math.sin(heading) * back];
      return [[px, pz, radius, undefined, () => !stored(kind, look, winter()), thing(stuff, tall)]];
    }),
  };
}

/** Fences behind every lot along the back lanes, and close by the weeds, vines and yard things. */
export function backLanes(
  /** The folder of the area's files. */
  base: string,
  /** Once what is needed first has been fetched. */
  begin: Promise<unknown>,
  ground: Ground,
  snow: { value: number },
  phone: boolean,
  changed: () => void,
  /** Readies the programs of a part before it is shown. */
  poised: (part: T.Object3D) => Promise<void>,
  work: Chores,
  signal: AbortSignal,
) {
  const group = new T.Group();
  const fence = fenceMaterial(snow),
    wood = new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
  wood.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "varying float up;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nup=normal.y;",
      );
    shader.fragmentShader =
      "uniform float snow; varying float up;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.86),snow*smoothstep(.5,.8,up));",
      );
  };
  const objects = new T.Mesh(emptySurface(), wood);
  objects.castShadow = objects.receiveShadow = true;
  objects.frustumCulled = false;
  const picture = leafPicture();
  const foliage = new T.MeshLambertMaterial({
    map: picture,
    alphaTest: 0.42,
    side: T.DoubleSide,
  });
  foliage.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute float cell;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\nvMapUv.x=(vMapUv.x+cell)*.25;",
      );
    // Leaves let light through, so both sides take the light of the open sky.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal=normalize(vNormal);",
    );
  };
  const most = phone ? 5000 : 14000;
  const card = (turn: number) => {
    const g = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(turn);
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++)
      n.setXYZ(i, n.getX(i) * 0.8, 0.6, n.getZ(i) * 0.8);
    return g;
  };
  const crossed = new T.BufferGeometry();
  {
    const parts = [card(0), card(Math.PI / 2)];
    for (const name of ["position", "normal", "uv"])
      crossed.setAttribute(
        name,
        new T.Float32BufferAttribute(
          parts.flatMap((g) => [...g.attributes[name].array]),
          parts[0].attributes[name].itemSize,
        ),
      );
    crossed.setIndex(
      parts.flatMap((g, i) => [...g.index!.array].map((k) => k + i * 4)),
    );
    for (const g of parts) g.dispose();
  }
  const cells = new T.InstancedBufferAttribute(new Float32Array(most), 1);
  crossed.setAttribute("cell", cells);
  const leaves = new T.InstancedMesh(crossed, foliage, most);
  leaves.setColorAt(0, new T.Color("#ffffff"));
  leaves.count = 0;
  leaves.receiveShadow = true;
  leaves.frustumCulled = false;
  const earth = new T.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const dirt = new T.Mesh(new T.BufferGeometry(), earth);
  dirt.receiveShadow = true;
  dirt.frustumCulled = false;
  const cable = cableMaterial();
  const wires = new T.Mesh(new T.BufferGeometry(), cable);
  wires.renderOrder = 4;
  wires.frustumCulled = false;
  wires.onBeforeRender = (render) => {
    render.getDrawingBufferSize(cable.uniforms.view.value);
  };
  group.add(objects, leaves, dirt, wires);

  let data: Lanes | undefined;
  const fences = new T.Group();
  group.add(fences);
  // Where the points of each fence lie in its shape.
  // What was knocked over, and the holes in fences.
  const taken = new Set<number>(),
    torn = new Map<number, Holes>();
  // The poles whose wires someone else moves, and where the points of each wire start.
  const loosened = new Set<string>();
  let lines: [pole: string, from: number][] = [];
  function unhang(pole: string) {
    const points = wires.geometry.attributes.position as T.BufferAttribute | undefined;
    if (!points) return;
    lines.forEach(([own, from], i) => own === pole && blank(points, from, (lines[i + 1]?.[1] ?? points.count) - from));
  }
  // Which points of the drawing belong to each yard thing.
  let seats: [thing: number, from: number, many: number][] = [];
  const drawnAt: [points: T.BufferAttribute, from: number, many: number][] = [];
  const matrix = new T.Matrix4(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    color = new T.Color();
  function* plant(cx: number, cz: number, reach: number): Chore {
    let n = 0;
    const winter = snow.value > 0.5;
    const put = (
      x: number,
      y: number,
      z: number,
      wide: number,
      tall: number,
      cell: number,
      seed: number,
      spin = seed * 6.28,
    ) => {
      if (n >= most) return;
      leaves.setMatrixAt(
        n,
        matrix.compose(
          new T.Vector3(x, y, z),
          turn.setFromAxisAngle(up, spin),
          new T.Vector3(wide, tall, wide),
        ),
      );
      cells.setX(n, cell);
      leaves.setColorAt(n++, color.setScalar(0.6 + 0.4 * ((seed * 13.7) % 1)));
    };
    const close = (ax: number, az: number, bx: number, bz: number) =>
      Math.hypot((ax + bx) / 2 - cx, (az + bz) / 2 - cz);
    const walls = data!.walls.filter(
      (w) => close(w[0], w[1], w[2], w[3]) < reach,
    );
    const fronts = walls.map((w): Edge => [
      w[0],
      w[1],
      w[2],
      w[3],
      w[4],
      w[5],
      0,
    ]);
    // Both sides of every fence.
    const feet = data!.fences
      .filter((f) => !f[7] && close(f[0], f[1], f[2], f[3]) < reach)
      .flatMap(([ax, az, bx, bz]): Edge[] => {
        const l = Math.hypot(bx - ax, bz - az) || 1,
          nx = -(bz - az) / l,
          nz = (bx - ax) / l;
        return [
          [ax, az, bx, bz, nx, nz, 1],
          [ax, az, bx, bz, -nx, -nz, 1],
        ];
      });
    dirt.geometry.dispose();
    dirt.geometry = new T.BufferGeometry();
    dirt.visible = !winter;
    if (!winter) {
      const into = { position: [], color: [], index: [] };
      litter([...fronts, ...feet], ground, into);
      const up = new Float32Array(into.position.length).map((_, i) =>
        i % 3 === 1 ? 1 : 0,
      );
      dirt.geometry.setAttribute(
        "position",
        new T.Float32BufferAttribute(into.position, 3),
      );
      dirt.geometry.setAttribute("normal", new T.BufferAttribute(up, 3));
      dirt.geometry.setAttribute(
        "color",
        new T.Float32BufferAttribute(into.color, 4),
      );
      dirt.geometry.setIndex(into.index);
    }
    const strands = new Strands(),
      hung: typeof lines = [];
    for (const [px, pz, h, x, z, high] of data!.drops) {
      if (Math.hypot(px - cx, pz - cz) > reach * 1.9 || loosened.has(`${px},${pz}`)) continue;
      hung.push([`${px},${pz}`, strands.many]);
      const out = 0.17 + leaning([px, pz], 8.1);
      strands.hang(
        [px + Math.cos(h) * out, ground(px, pz) + 8.1, pz - Math.sin(h) * out],
        [x, ground(x, z) + high, z],
        0.35,
        0.014,
        8,
      );
    }
    const strung = strands.geometry();
    yield;
    // Yards are less kempt than walls: fewer plants stand along a house.
    const edges = [...data!.edges, ...fronts, ...feet]
      .map((e) => ({ e, away: close(e[0], e[1], e[2], e[3]) }))
      .filter((r) => r.away < reach)
      .sort((a, b) => a.away - b.away);
    for (const { e } of edges) {
      yield;
      for (const [x, z, size] of clumps(e)) {
        // Nobody lets weeds grow on the lot of a fuel station.
        if (onForecourt(x, z)) continue;
        const seed = Math.abs(x * 7.13 + z * 3.77) % 1;
        if (winter && seed > 0.3) continue;
        if (!e[6] && (seed * 7) % 1 > 0.55) continue;
        const kind = winter ? 3 : seed < 0.5 ? 1 : seed < 0.86 ? 2 : 3;
        put(
          x,
          ground(x, z) - 0.03,
          z,
          size * 1.3,
          size * (kind === 2 ? 1.25 : 1),
          kind,
          seed,
        );
      }
    }
    if (!winter)
      for (const [n, [ax, az, bx, bz, kind, tall, tone]] of data!.fences.entries()) {
        const vine = kind === 6,
          hedge = kind === 5;
        if (
          (!vine && !hedge && tone < 0.88) ||
          close(ax, az, bx, bz) > reach * 0.7
        )
          continue;
        yield;
        const l = Math.hypot(bx - ax, bz - az),
          random = numbers(Math.round(ax * 17 + bz * 3)),
          heading = Math.atan2(-(bz - az), bx - ax);
        // Beside a hole the fence leans, so nothing hangs there either.
        const step = bay * 0.9;
        const count = Math.round(l * tall * (vine ? 5 : hedge ? 4.5 : 4));
        for (let i = 0; i < count; i++) {
          const creeper = !hedge && !vine,
            t = creeper ? random() ** 2 * 0.6 : random(),
            size = (0.42 + random() * 0.34) * (creeper ? 0.6 : 1),
            side = (random() < 0.5 ? -1 : 1) * (hedge ? 0.36 : 0.07);
          const x = ax + (bx - ax) * t - ((bz - az) / l) * side,
            z = az + (bz - az) * t + ((bx - ax) / l) * side;
          // Vines spill over the top; on other fences they climb from one end.
          if (torn.get(n)?.some(([p, q]) => t * l > p - step && t * l < q + step)) continue;
          const high = creeper ? random() ** 1.4 * (1 - t * 1.6) : random();
          put(
            x,
            ground(x, z) + high * tall - size * 0.4,
            z,
            size,
            size,
            0,
            random(),
            heading + (random() - 0.5) * 0.9,
          );
        }
      }
    // Here and there a vine has climbed the back of a house.
    if (!winter)
      for (const [ax, az, bx, bz, nx, nz, h] of walls) {
        const l = Math.hypot(bx - ax, bz - az),
          random = numbers(Math.round(ax * 29 + bz * 31));
        if (l < 2 || random() > 0.13 || close(ax, az, bx, bz) > reach * 0.8)
          continue;
        yield;
        const root = random() * l,
          tall = Math.min(h - 0.6, 1.6 + random() * 4.5),
          wide = Math.min(l / 2, 0.9 + random() * 1.6),
          heading = Math.atan2(-(bz - az), bx - ax);
        for (let i = 0; i < tall * wide * 9; i++) {
          const v = random() ** 1.25,
            side = (random() + random() - 1) * wide * (0.5 + v * (1.4 - v));
          const s = root + side,
            size = 0.4 + random() * 0.3;
          if (s < 0.15 || s > l - 0.15) continue;
          const x = ax + ((bx - ax) * s) / l + nx * (0.06 + random() * 0.1),
            z = az + ((bz - az) * s) / l + nz * (0.06 + random() * 0.1);
          put(
            x,
            ground(x, z) + v * tall - size * 0.3,
            z,
            size,
            size,
            0,
            random(),
            heading + (random() - 0.5) * 0.7,
          );
        }
      }
    leaves.count = n;
    leaves.instanceMatrix.needsUpdate = true;
    leaves.instanceColor!.needsUpdate = true;
    cells.needsUpdate = true;
    const kit = new Kit(),
      placed: typeof seats = [];
    for (const [i, [x, z, heading, kind, look]] of data!.things.entries()) {
      if (Math.hypot(x - cx, z - cz) > reach || taken.has(i)) continue;
      yield;
      const name = yardThings[kind];
      if (stored(kind, look, winter)) continue;
      kit.stand(x, ground(x, z), z, heading + turned(kind, look));
      const from = kit.positions.length / 3;
      place(kit, name, look, winter);
      placed.push([i, from, kit.positions.length / 3 - from]);
      if (name === "planter" && !winter)
        for (const k of [-0.4, 0, 0.4]) {
          const [px, , pz] = kit.world([0, 0, k]);
          put(
            px,
            ground(x, z) + 0.4,
            pz,
            0.55,
            0.5 + look * 0.3,
            k ? 1 : 0,
            (look + k + 1) % 1,
          );
        }
    }
    yield;
    const furniture = kit.geometry();
    yield;
    leaves.count = n;
    wires.geometry.dispose();
    wires.geometry = strung;
    lines = hung;
    for (const pole of loosened) unhang(pole);
    objects.geometry.dispose();
    objects.geometry = furniture;
    seats = placed;
    for (const [i, from, many] of placed) if (taken.has(i)) blank(furniture.attributes.position as T.BufferAttribute, from, many);
  }
  let centre: [x: number, z: number, snow: number] = [Infinity, Infinity, 0];
  async function load() {
    await begin;
    const file = await fetch(base + "/district/lanes.bin", { signal });
    if (!file.ok) return;
    const read: Lanes = await unpacked(file);
    signal.throwIfAborted();
    data = read;
    const squares = new Map<string, number[]>();
    for (const [i, f] of read.fences.entries()) {
      const key = [
        Math.floor(f[0] / 700),
        Math.floor(f[1] / 700),
        airy(f[4]) ? "airy" : "solid",
      ].join(" ");
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key)!.push(i);
    }
    const turn = breath(),
      made = new T.Group();
    for (const [key, list] of squares) {
      if (turn.due()) await turn.take();
      signal.throwIfAborted();
      const { shape, widths, starts } = fenceGeometry(list.map((i) => read.fences[i]), ground);
      const points = shape.attributes.position as T.BufferAttribute;
      list.forEach((i, k) => (drawnAt[i] = [points, starts[k], starts[k + 1] - starts[k]]));
      for (const mesh of pieces(shape, fence, {
        cell: 350,
        size: (t) => widths[t],
      })) {
        mesh.castShadow = key.endsWith("solid");
        mesh.receiveShadow = true;
        made.add(mesh);
      }
    }
    await poised(made);
    signal.throwIfAborted();
    fences.add(...made.children);
    changed();
  }
  load().catch((e) => {
    if (!signal.aborted) console.warn("Back lanes unavailable", e);
  });
  signal.addEventListener("abort", () => {
    picture.dispose();
    leaves.dispose();
    dirt.geometry.dispose();
    wires.geometry.dispose();
  });
  const reach = phone ? 70 : 105;
  /** A fence as something that can lose its panels. */
  function barrier(i: number): Barrier {
    const f = data!.fences[i],
      [points, from, many] = drawnAt[i];
    return {
      a: [f[0], f[1]],
      b: [f[2], f[3]],
      stuff: stuffOf[fenceKinds[f[4]]],
      bay,
      parts: (u, v) => [{ material: fence, shape: fenceGeometry([f], ground, [u, v]).shape }],
      show(on) {
        if (!on) return blank(points, from, many);
        rewrite(points, from, fenceGeometry([f], ground).shape.attributes.position.array);
        torn.delete(i);
        centre[0] = Infinity;
      },
    };
  }
  return Object.assign(group, {
    /** Where the wires of a pole meet the houses. */
    dropsAt: (x: number, z: number) =>
      (data?.drops ?? []).filter((d) => d[0] === x && d[1] === z).map(([, , , hx, hz, high]): [number, number, number] => [hx, hz, high]),
    /** Leaves the wires of a pole to whoever moves them, or takes them back. */
    loosen(x: number, z: number, loose: boolean) {
      const pole = `${x},${z}`;
      if (loose) {
        loosened.add(pole);
        unhang(pole);
      } else {
        loosened.delete(pole);
        centre[0] = Infinity;
      }
    },
    /** Fences and yard things that give way, once they are there. */
    breakables(breaker: Breaker): Breakables | undefined {
      if (!drawnAt.length || !fences.children.length) return;
      const { fences: all, things } = data!;
      const met = new Map<number, Barrier>();
      /** Whatever hung on it has to go as well. */
      const again = () => (centre[0] = Infinity);
      const frail = frailKinds((stuff, tall) => ({
        stuff,
        tall,
        bay,
        fell(one) {
          const i = lineAt(all, one.from, one.to);
          if (i < 0) return;
          if (!met.has(i)) met.set(i, barrier(i));
          torn.set(i, breaker.tear(met.get(i)!, one));
          again();
        },
      }));
      const yard = frailKinds((stuff, tall) => ({
        stuff,
        tall,
        fell({ at: [x, z], ...one }) {
          // The post of a hoop stands behind the place of the whole.
          const i = things.findIndex((t) => Math.hypot(t[0] - x, t[1] - z) < 0.5 && yardStuff[yardThings[t[3]]]?.[1] === stuff);
          if (i < 0) return;
          const [, , heading, kind, look] = things[i];
          const kit = new Kit().stand(x, ground(x, z), z, heading + turned(kind, look));
          place(kit, yardThings[kind], look, snow.value > 0.5);
          const show = (on: boolean) => {
            if (on) taken.delete(i);
            else {
              taken.add(i);
              const seat = seats.find(([own]) => own === i),
                points = objects.geometry.attributes.position as T.BufferAttribute | undefined;
              if (seat && points) blank(points, seat[1], seat[2]);
            }
            again();
          };
          const hit = { ...one, at: [x, z] as Point };
          if (tall < 2.5)
            return breaker.fell({ key: things[i], heading, parts: () => [{ material: wood, shape: kit.geometry() }], show }, hit);
          // The mast is the tallest of its parts, and the rest hangs on it.
          const parts = shards(kit.geometry(), 10).map((shape) => {
            shape.computeBoundingBox();
            return { material: wood, shape, high: shape.boundingBox!.max.y - shape.boundingBox!.min.y };
          });
          parts.sort((a, b) => b.high - a.high);
          breaker.uproot(
            { key: things[i], heading, foot: [x, ground(x, z), z], tall, parts: () => parts.slice(0, 1), hung: () => parts.slice(1), show },
            hit,
          );
        },
      }));
      const fencesOf = bySquare(all, ([ax, az, bx, bz]) => [(ax + bx) / 2, (az + bz) / 2]),
        thingsOf = bySquare(things, ([x, z]) => [x, z]);
      return {
        near: async (i, j) =>
          laneSolids(
            { fences: fencesOf(i, j), things: thingsOf(i, j) },
            frail,
            yard,
            () => snow.value > 0.5,
          ),
        samples: [
          { material: fence, shape: fenceGeometry([[0, 0, 1, 0, 0, 1, 0, 0]], () => 0).shape },
          { material: wood, shape: new Kit().box([0, 0, 0], [1, 1, 1]).geometry() },
        ],
      };
    },
    /** Moves weeds, vines and yard things to the viewer. */
    follow(x: number, z: number, range: number) {
      fences.visible = range < 1100;
      const near = range < 165;
      objects.visible = leaves.visible = wires.visible = near;
      dirt.visible = near && snow.value <= 0.5;
      if (!data || !near) return;
      if (
        Math.hypot(x - centre[0], z - centre[1]) < 24 &&
        centre[2] === snow.value
      )
        return;
      centre = [x, z, snow.value];
      work.give("yards", plant(x, z, reach));
    },
  });
}
