import * as T from "three";
import { flockPoint, nearbyGrass } from "./ponds";
import { cityLights } from "./cityLights";
import { footprint, inside, ringBounds, type Point } from "./geo";
import { landGlsl, type Land } from "./land";
import { skyward } from "./grass";
import { surfaceShader, type pavingScans } from "../paving";
import type { Basin } from "./water";

type Ground = (x: number, z: number) => number;
type Site = [number, number, number];

function numbers(seed: number) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** Points every `step` metres around a ring, each with the way into the water. */
export function bankPoints(rings: Point[][], step: number) {
  const out: { x: number; z: number; nx: number; nz: number }[][] = [];
  rings.forEach((ring, hole) => {
    let area = 0;
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      area += x * v - u * z;
    });
    const side = area > 0 === (hole === 0) ? 1 : -1;
    const points: Point[] = [];
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / step));
      for (let k = 0; k < n; k++)
        points.push([x + ((u - x) * k) / n, z + ((v - z) * k) / n]);
    });
    out.push(
      points.map(([x, z], i) => {
        const a = points[(i + points.length - 1) % points.length],
          b = points[(i + 1) % points.length];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return {
          x,
          z,
          nx: (-(b[1] - a[1]) / d) * side,
          nz: ((b[0] - a[0]) / d) * side,
        };
      }),
    );
  });
  return out;
}

/** The same points with the corners of the map worn round, but for the built edges. */
export function wornBank(
  rings: Point[][],
  step: number,
  hard: (x: number, z: number) => boolean,
) {
  const reach = Math.round(1.8 / step);
  return bankPoints(rings, step).map((ring) => {
    const n = ring.length,
      at = (i: number) => ring[(i + n) % n];
    const built = ring.map((p) => hard(p.x - p.nx * 1.1, p.z - p.nz * 1.1));
    return ring.map((p, i) => {
      let x = 0,
        z = 0,
        nx = 0,
        nz = 0,
        sum = 0;
      for (let k = -reach; k <= reach; k++) {
        const j = (i + k + n) % n;
        if (built[j]) return { ...p, built: built[i] };
        const w = 1 + Math.cos((Math.PI * k) / (reach + 1)),
          q = at(j);
        x += q.x * w;
        z += q.z * w;
        nx += q.nx * w;
        nz += q.nz * w;
        sum += w;
      }
      const d = Math.hypot(nx, nz) || 1;
      nx /= d;
      nz /= d;
      const out = (swell(p.x * 1.1, p.z * 1.1) - 0.5) * 0.5;
      return {
        x: x / sum + nx * out,
        z: z / sum + nz * out,
        nx,
        nz,
        built: false,
      };
    });
  });
}

/** Places for clumps inside an outline, the same on every visit. */
export function scatter(ring: Point[], spacing: number, seed = 11): Site[] {
  const rand = numbers(seed),
    [x0, z0, x1, z1] = ringBounds([ring]),
    out: Site[] = [];
  for (let x = x0; x < x1; x += spacing)
    for (let z = z0; z < z1; z += spacing) {
      const p: Point = [x + rand() * spacing, z + rand() * spacing],
        turn = rand();
      if (inside(p, [ring])) out.push([...p, turn]);
    }
  return out;
}

function edgeDistance([x, z]: Point, ring: Point[]) {
  let best = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax,
      dz = bz - az;
    const t = T.MathUtils.clamp(
      ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1),
      0,
      1,
    );
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  });
  return best;
}

const bankLook = `
  vec2 plane=groundPoint;
  float px=max(length(dFdx(plane)),length(dFdy(plane)));
  float up=altitude-slab.x;
  vec3 rgb;
  if(slab.y>.5){
    // Cast concrete, stained where the water laps at it.
    rgb=vec3(.31,.3,.275)*clamp(1.+textureTone(castStone,vec2(plane.x+plane.y,altitude*1.7)*.45,.49)*1.5,.6,1.4);
    rgb*=mix(.36,1.,smoothstep(.02,.14,up));
  }else{
    // slab.y counts the metres inland, below zero.
    float rough=mottles(plane*1.7)-.5,fine=mottles(plane*9.)-.5;
    float grit=textureTone(aggregate,plane*.8,.51)*(1.-smoothstep(.02,.2,px));
    float rise=up+rough*.16+fine*.07;
    vec3 wet=vec3(.03,.027,.019)*clamp(1.+grit*2.+fine*.7,.4,1.8);
    vec3 dry=soilColor(plane,1.)*vec3(.6,.64,.68)*clamp(1.+grit*1.6+fine*.8,.4,1.8);
    rgb=mix(wet,dry,smoothstep(.05,.34,rise));
    float inland=-slab.y+rough*1.1+fine*.8;
    float turf=smoothstep(-.12,.3,inland);
    rgb=mix(rgb,lawnColor(plane,.4*(1.-smoothstep(.2,1.1,inland)),px,relief),turf);
    rgb*=mix(.45,1.,smoothstep(-.02,.13,up+fine*.06));
    relief+=(grit*.012+fine*.03)*(1.-turf)*(1.-snow);
  }
  float drift=mottles(plane*.9)-.5,powder=texture2D(lawn,plane*.33).r-.268;
  // Where the bank runs out onto the ice, wind has swept the two into one.
  float swept=slab.y>.5?1.:smoothstep(.0,.3,up+drift*.25);
  relief+=snow*swept*(drift*.05+powder*.012);
  rgb=mix(rgb,vec3(.74,.81,.88)*mix(.86,1.,swept)*(.97+powder*.4*(1.-smoothstep(.1,.5,px))),snow*.96);
  diffuseColor.rgb=rgb;
`;

const always = () => true;

/** The ground between the lawn and the water, with concrete where a paved edge meets it. */
function bankMesh(
  pond: Basin | undefined,
  pools: Basin[],
  paved: (x: number, z: number) => boolean,
  y: Ground,
  land: Land,
  scans: ReturnType<typeof pavingScans>,
) {
  const position: number[] = [],
    uv: number[] = [],
    slopes: ([number, number, number] | undefined)[] = [];
  type Row = [number, number, number];
  const strip = (
    basin: Basin,
    step: number,
    hard: typeof paved,
    section: (x: number, z: number, nx: number, nz: number) => [Row[], boolean],
  ) => {
    for (const ring of wornBank(basin.rings, step, hard))
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const [near, built] = section(p.x, p.z, p.nx, p.nz),
          [next, other] = section(q.x, q.z, q.nx, q.nz);
        // Earth is shaded as one rounded slope, a built edge face by face.
        const vertex = (rows: Row[], k: number, c: typeof p) => {
          const [x, h, z] = rows[k];
          const inland = (c.x - x) * c.nx + (c.z - z) * c.nz;
          position.push(x, h, z);
          uv.push(basin.level, built || other ? 1 : Math.min(0.45, -inland));
          const a = rows[Math.max(0, k - 1)],
            b = rows[Math.min(rows.length - 1, k + 1)];
          const run = (b[0] - a[0]) * c.nx + (b[2] - a[2]) * c.nz;
          const fall = (a[1] - b[1]) / Math.max(run, 0.01),
            d = Math.hypot(fall, 1);
          slopes.push(
            built || other
              ? undefined
              : [(c.nx * fall) / d, 1 / d, (c.nz * fall) / d],
          );
        };
        for (let k = 1; k < near.length; k++) {
          vertex(near, k - 1, p);
          vertex(next, k - 1, q);
          vertex(near, k, p);
          vertex(near, k, p);
          vertex(next, k - 1, q);
          vertex(next, k, q);
        }
      });
  };
  if (pond) strip(pond, 0.4, paved, (x, z, nx, nz) => {
    const hard = paved(x - nx * 1.1, z - nz * 1.1);
    const top = Math.max(y(x, z), pond.level + 0.09);
    const at = (d: number, h: number): Row => [x + nx * d, h, z + nz * d];
    // Lies just under the lawn, and shows where the opening for the water is wider.
    const under = (d: number) => at(d, y(x + nx * d, z + nz * d) - 0.015);
    if (hard) {
      const lip = Math.max(top, pond.level + 0.3) + 0.09;
      return [
        [
          under(-2.4),
          under(-1.2),
          at(-0.62, y(x - nx * 0.62, z - nz * 0.62) - 0.05),
          at(-0.6, lip),
          at(0.02, lip),
          at(0.05, lip - 0.03),
          at(0.06, pond.level - 0.8),
        ],
        true,
      ];
    }
    return [
      [
        under(-2.4),
        under(-1.2),
        at(-0.5, y(x - nx * 0.5, z - nz * 0.5) + 0.012),
        at(-0.05, top + 0.012),
        at(0.28, pond.level + (top - pond.level) * 0.5),
        at(0.7, pond.level - 0.03),
        at(1.5, pond.level - 0.5),
      ],
      false,
    ];
  });
  for (const pool of pools)
    strip(pool, 2, always, (x, z, nx, nz) => {
      const top = Math.max(y(x, z), pool.level) + 0.05;
      const at = (d: number, h: number): Row => [x + nx * d, h, z + nz * d];
      return [
        [
          at(-0.42, y(x - nx * 0.42, z - nz * 0.42) + 0.015),
          at(-0.4, top),
          at(0.03, top),
          at(0.05, top - 0.02),
          at(0.05, pool.level - 1),
        ],
        true,
      ];
    });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const facing = g.attributes.normal;
  slopes.forEach((n, i) => {
    // A triangle wound the other way is lit by its back.
    const side = facing.getY(i) < 0 ? -1 : 1;
    if (n) facing.setXYZ(i, n[0] * side, n[1] * side, n[2] * side);
  });
  // The material's shader function would keep these lists with it.
  position.length = uv.length = slopes.length = 0;
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  material.customProgramCacheKey = () => "bank";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, land);
    shader.fragmentShader =
      "uniform float snow;\n" + landGlsl + shader.fragmentShader;
    surfaceShader(shader, scans, bankLook);
  };
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.name = "bank";
  return mesh;
}

// A card of stems, leaves and plumes. A thin card holds the few that stand apart in the water.
function reedPicture(stems: number, seed: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!,
    rand = numbers(seed);
  c.fillStyle = "#33401f";
  c.globalAlpha = 0.004;
  c.fillRect(0, 0, 512, 512);
  c.globalAlpha = 1;
  const blade = (
    x: number,
    y: number,
    dx: number,
    dy: number,
    w: number,
    color: string,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x + dx * 0.4 - w, y + dy * 0.75, x + dx, y + dy);
    c.quadraticCurveTo(x + dx * 0.4 + w, y + dy * 0.7, x + w, y);
    c.fill();
  };
  for (let i = 0; i < stems; i++) {
    const front = i / stems,
      x = 40 + rand() * 432,
      // Few stems reach the top, so that the outline of a card is ragged.
      tall = 190 + 300 * Math.pow(rand(), 0.8) * (0.72 + 0.28 * front),
      lean = (rand() - 0.5) * 96;
    const light = 23 + front * 15 + rand() * 9,
      hue = 86 + rand() * 26;
    const green = `hsl(${hue},${30 + rand() * 14}%,${light}%)`;
    blade(x, 514, lean, -tall, 2.1, `hsl(${hue - 16},24%,${light * 0.95}%)`);
    for (let k = 0; k < 6; k++) {
      const t = 0.2 + k * 0.125 + rand() * 0.06,
        side = (k + i) % 2 ? 1 : -1;
      const long = 48 + rand() * 62;
      blade(
        x + lean * t * t,
        514 - tall * t,
        side * long * (0.5 + rand() * 0.4),
        -long * (0.8 - rand() * 0.75),
        2.3,
        green,
      );
    }
    if (rand() < 0.5)
      for (let k = 0; k < 14; k++)
        blade(
          x + lean * (1 - 0.008 * k),
          514 - tall + 14 + k * 2.7,
          (rand() - 0.35) * 19,
          -14 - rand() * 13,
          1.6,
          `hsl(${350 + rand() * 26},${17 + rand() * 10}%,${25 + rand() * 15}%)`,
        );
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Slow swells between 0 and 1 that raise some clumps over others. */
const swell = (x: number, z: number) =>
  0.5 +
  0.22 * Math.sin(x * 0.83 + z * 0.31) +
  0.16 * Math.sin(z * 1.27 - x * 0.42 + 2) +
  0.12 * Math.sin(x * 2.1 + z * 1.7);

function reedBeds(
  beds: Point[][],
  { level, rings }: Basin,
  y: Ground,
  time: { value: number },
) {
  const quads = new T.BufferGeometry(),
    at: number[] = [],
    uv: number[] = [],
    normal: number[] = [];
  for (const a of [0.2, 2.3])
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      at.push((u - 0.5) * Math.cos(a), v, (u - 0.5) * Math.sin(a));
      uv.push(u, v);
      // Lit from above, as a whole bed is, instead of card by card.
      normal.push(Math.sin(a) * 0.25, 1, -Math.cos(a) * 0.25);
    }
  quads.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  quads.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  quads.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  const winter = { value: 0 };
  const group = new T.Group();
  function stand(map: T.Texture, sites: number[][]) {
    const material = new T.MeshLambertMaterial({
      map,
      alphaTest: 0.42,
      side: T.DoubleSide,
    });
    material.customProgramCacheKey = () => "reeds";
    material.onBeforeCompile = (shader) => {
      shader.uniforms.waterTime = time;
      shader.uniforms.winter = winter;
      shader.vertexShader =
        "uniform float waterTime,winter;varying float stem;varying float lot;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          stem=position.y;
          vec2 clump=instanceMatrix[3].xz;
          lot=fract(sin(dot(clump,vec2(12.9898,78.233)))*43758.5);
          transformed.x+=position.y*position.y*.07*(sin(clump.x*.5+waterTime*1.3)+.5*sin(clump.y*1.3+waterTime*2.1));
          // Snow and wind have pressed the dry stems over, some much further than others.
          float bent=winter*lot*lot;
          transformed.x+=position.y*bent*.8;
          transformed.y*=1.-winter*.12-bent*.5;`,
        );
      shader.fragmentShader =
        "uniform float winter;varying float stem;varying float lot;\n" +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            float pale=dot(diffuseColor.rgb,vec3(.3,.6,.1));
            vec3 straw=vec3(.5,.4,.255)*clamp(.5+pale*9.,.5,1.5)*(.8+.35*lot);
            straw=mix(straw,vec3(.74,.8,.86),smoothstep(.45,.8,stem+lot*.3-.2)*step(.45,fract(lot*7.+vMapUv.x*3.))*.75);
            diffuseColor.rgb=mix(diffuseColor.rgb,straw,winter);
            // Little light reaches down between the stems.
            diffuseColor.rgb*=.35+.75*smoothstep(0.,.8,stem);`,
          )
          // Both faces of a card take the light that falls on the bed.
          .replace("#include <normal_fragment_begin>", skyward);
    };
    const mesh = new T.InstancedMesh(quads, material, sites.length);
    const m = new T.Matrix4(),
      s = new T.Vector3(),
      tone = new T.Color();
    sites.forEach(([x, z, r, tall, wide], i) => {
      m.makeRotationY(r * 6.28)
        .scale(s.set(wide, tall, wide))
        .setPosition(x, Math.max(level - 0.12, y(x, z) - 0.08), z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(
        i,
        tone.setHSL(
          0.21 + 0.05 * Math.sin(x * 0.17 - z * 0.11),
          0.12,
          0.72 + 0.24 * ((r * 17) % 1),
        ),
      );
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  // Clumps of different heights with gaps between them, lower and thinner toward the edge.
  const thick = numbers(5);
  const dense = beds.flatMap((ring, i) =>
    scatter(ring, 0.58, 31 + i).flatMap(([x, z, r]) => {
      const inner = Math.min(1, edgeDistance([x, z], ring) / 1.9),
        high = swell(x, z);
      if (thick() > 0.3 + 0.75 * inner || high < 0.17) return [];
      const tall = (1.55 + 1.4 * high) * (0.68 + 0.32 * inner);
      return [[x, z, r, tall * (0.88 + 0.24 * thick()), 0.95 + 0.75 * thick()]];
    }),
  );
  // Beyond the bed a few stems stand in the water by themselves.
  const apart = beds.flatMap((ring, i) => {
    const [x0, z0, x1, z1] = ringBounds([ring]);
    const wide: Point[] = [
      [x0 - 3, z0 - 3],
      [x1 + 3, z0 - 3],
      [x1 + 3, z1 + 3],
      [x0 - 3, z1 + 3],
    ];
    return scatter(wide, 0.8, 61 + i).flatMap(([x, z, r]) => {
      const p: Point = [x, z],
        away = edgeDistance(p, ring);
      if (away > 2.8 || thick() < 0.25 + away * 0.26) return [];
      if (beds.some((bed) => inside(p, [bed])) || !inside(p, rings)) return [];
      return [[x, z, r, 0.8 + 1.1 * thick(), 0.8 + 0.5 * thick()]];
    });
  });
  if (dense.length) stand(reedPicture(54, 77), dense);
  if (apart.length) stand(reedPicture(9, 41), apart);
  return Object.assign(group, {
    /** Dry, bent and dusted with snow, the reeds stand through the winter. */
    setWinter(on: boolean) {
      winter.value = on ? 1 : 0;
    },
  });
}

/** Tufts of long grass, left uncut where the lawn gives way to the bank. */
function bankGrass(
  sites: { x: number; z: number; nx: number; nz: number }[],
  level: number,
  y: Ground,
) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [];
  const rand = numbers(19);
  for (let i = 0; i < 26; i++) {
    const way = rand() * 6.283,
      long = 0.1 + 0.3 * rand() ** 1.4,
      // Outer blades arch over, those in the middle stand.
      bend = 0.12 + 0.75 * rand() ** 2,
      from = 0.02 + rand() * 0.09,
      dead = rand() < 0.16,
      c = Math.cos(way),
      s = Math.sin(way);
    const row = (t: number, side: number) => {
      const out = from + long * bend * t * t,
        up = long * t * (1 - 0.32 * bend * t),
        w = 0.0042 * side * (1 - 0.35 * t);
      position.push(c * out - s * w, up - 0.02, s * out + c * w);
      normal.push(c * 0.35, 1, s * 0.35);
      const light = 0.3 + 0.95 * t;
      const [r, g, b] = dead ? [0.17, 0.135, 0.065] : [0.05, 0.098, 0.022];
      color.push(r * light, g * light, b * light);
    };
    for (const [t, side] of [
      [0, -1],
      [0, 1],
      [0.5, -1],
      [0.5, -1],
      [0, 1],
      [0.5, 1],
      [0.5, -1],
      [0.5, 1],
      [1, 0],
    ])
      row(t, side);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  const tufts = sites.flatMap(({ x, z, nx, nz }) => {
    const high = swell(x * 1.7, z * 1.7);
    // Bare gaps and thick clumps follow each other along the bank.
    return Array.from({ length: 4 }, () => {
      const d = 0.2 - 0.95 * rand() ** 1.3;
      return { x: x + nx * d, z: z + nz * d, d, high, luck: rand() };
    }).filter(({ luck }) => luck < 0.1 + high * 1.15);
  });
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.customProgramCacheKey = () => "sedge";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      skyward,
    );
  };
  const mesh = new T.InstancedMesh(g, material, tufts.length);
  const m = new T.Matrix4(),
    size = new T.Vector3(),
    tone = new T.Color();
  tufts.forEach(({ x, z, d, high }, i) => {
    const wide = 0.75 + rand() * 0.6,
      tall = (0.45 + 0.9 * high) * (0.55 + 0.9 * rand());
    m.makeRotationY(rand() * 6.283)
      .scale(size.set(wide, tall, wide))
      .setPosition(
        x,
        Math.max(y(x, z), level + 0.09) - Math.max(0, d) * 0.25,
        z,
      );
    mesh.setMatrixAt(i, m);
    const light = 0.75 + rand() * 0.5;
    mesh.setColorAt(i, tone.setRGB(light * (0.9 + rand() * 0.3), light, light));
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** A weathered block of limestone, about a metre across. */
export function boulder(seed: number, detail = 2) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position,
    rand = numbers(seed);
  const cuts = Array.from({ length: 9 }, () => {
    const n = new T.Vector3(rand() - 0.5, rand() - 0.4, rand() - 0.5);
    return { n: n.normalize(), d: 0.29 + rand() * 0.15 };
  });
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Flat faces, as if split along the bedding of the rock.
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over * 0.92);
    }
    p.setXYZ(i, v.x * 1.25, v.y * 0.85, v.z);
  }
  g.computeVertexNormals();
  return g;
}

type Rock = { x: number; y: number; z: number; r: number; size: number };

function stones(
  all: Rock[],
  level: number,
  snow: { value: number },
  detail = 2,
) {
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.uniforms.waterLevel = { value: level };
    shader.vertexShader =
      "varying vec3 rock;varying vec3 topside;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nrock=(instanceMatrix*vec4(position,1.)).xyz;topside=mat3(instanceMatrix)*normal;",
      );
    shader.fragmentShader =
      "uniform float snow, waterLevel;varying vec3 rock;varying vec3 topside;\nfloat fleck(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float mark=.5*fleck(rock*9.)+.3*fleck(rock*23.)+.2*fleck(rock*61.);
        diffuseColor.rgb*=.74+.5*mark;
        diffuseColor.rgb*=mix(.4,1.,smoothstep(.0,.13,rock.y - waterLevel));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.88),snow*smoothstep(.3,.6,normalize(topside).y));`,
      );
  };
  const group = new T.Group(),
    m = new T.Matrix4(),
    s = new T.Vector3(),
    turn = new T.Euler(),
    q = new T.Quaternion(),
    tone = new T.Color();
  for (let kind = 0; kind < 3; kind++) {
    const some = all.filter((_, i) => i % 3 === kind);
    const mesh = new T.InstancedMesh(
      boulder(17 + kind * 9, detail),
      material,
      some.length,
    );
    some.forEach(({ x, y, z, r, size }, i) => {
      q.setFromEuler(turn.set((r - 0.5) * 0.5, r * 37, 0.15 - r * 0.3));
      m.compose(
        new T.Vector3(x, y + size * 0.06, z),
        q,
        s.set(size * (1 + ((r * 7) % 0.5)), size * 0.8, size),
      );
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tone.setHSL(0.1, 0.05, 0.13 + 0.06 * ((r * 13) % 1)));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Drops thrown up by a ring of jets and a taller one in the middle. */
export function sprayDrops(count: number) {
  const rand = numbers(3),
    out: {
      way: number;
      rise: number;
      out: number;
      phase: number;
      size: number;
    }[] = [];
  for (let i = 0; i < count; i++) {
    const middle = i % 5 < 2;
    out.push({
      way: middle
        ? rand() * 6.283
        : (Math.floor(rand() * 9) / 9) * 6.283 + (rand() - 0.5) * 0.2,
      rise: middle ? 10.2 + rand() * 1.5 : 7.4 + rand() * 1.5,
      out: middle ? rand() * 0.35 : 1.35 + rand() * 0.5,
      phase: rand(),
      size: 0.6 + rand() * 0.8,
    });
  }
  return out;
}

function fountain([x, z]: number[], level: number, time: { value: number }) {
  const drops = sprayDrops(2600);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0],
      3,
    ),
  );
  g.instanceCount = drops.length;
  g.setAttribute(
    "flight",
    new T.InstancedBufferAttribute(
      new Float32Array(drops.flatMap((d) => [d.way, d.rise, d.out, d.phase])),
      4,
    ),
  );
  g.setAttribute(
    "size",
    new T.InstancedBufferAttribute(
      new Float32Array(drops.map((d) => d.size)),
      1,
    ),
  );
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { waterTime: time, dayNow: cityLights.dayNow },
    vertexShader: `
      attribute vec4 flight;
      attribute float size;
      uniform float waterTime;
      varying vec2 at;
      varying float thin;
      vec3 place( float t ) {
        float r = flight.z * t + .05;
        return vec3( cos( flight.x ) * r, .25 + flight.y * t - 4.905 * t * t, sin( flight.x ) * r );
      }
      void main() {
        float whole = flight.y / 4.905;
        float t = fract( flight.w + waterTime / whole ) * whole;
        vec3 a = place( t ), b = place( t + .035 );
        // Drops drift apart and downwind as they lose their speed.
        vec3 loose = vec3( sin( flight.w * 91. ), sin( flight.w * 57. ) * .4, cos( flight.w * 73. ) ) * t * t * .3;
        vec4 p = modelViewMatrix * vec4( mix( a, b, position.y ) + loose, 1. );
        vec4 q = modelViewMatrix * vec4( b + loose, 1. ), o = modelViewMatrix * vec4( a + loose, 1. );
        vec2 along = normalize( q.xy - o.xy + vec2( 1e-4 ) );
        float wide = max( size * ( .012 + .022 * t ), -p.z * .00045 );
        p.xy += vec2( -along.y, along.x ) * position.x * wide;
        p.xy += along * ( position.y - .5 ) * wide * 3.;
        at = vec2( position.x, position.y * 2. - 1. );
        thin = min( 1., size * ( .012 + .022 * t ) / wide ) * mix( .75, .3, t / whole );
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec4 dayNow;
      varying vec2 at;
      varying float thin;
      void main() {
        float body = 1. - smoothstep( .3, 1., length( at ) );
        gl_FragColor = vec4( dayNow.rgb * vec3( 1.55, 1.62, 1.7 ), body * thin );
      }`,
  });
  const spray = new T.Mesh(g, material);
  spray.position.set(x, level, z);
  spray.frustumCulled = false;
  spray.castShadow = false;
  spray.renderOrder = 3;
  // Foam rides outward from where the drops land.
  const foam = new T.Mesh(
    new T.RingGeometry(0.3, 6.5, 72, 8).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { waterTime: time, dayNow: cityLights.dayNow },
      vertexShader:
        "varying vec2 at;void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `
        uniform float waterTime;
        uniform vec4 dayNow;
        varying vec2 at;
        float speck( vec2 p ) { return fract( sin( dot( floor( p ), vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
        void main() {
          float r = length( at ), a = atan( at.y, at.x );
          float falls = exp( -pow( ( r - 2.7 ) / .75, 2. ) ) * ( .6 + .4 * cos( a * 9. ) ) + exp( -r * 1.6 );
          float rings = .5 + .5 * sin( r * 7. - waterTime * 5. + sin( a * 5. ) );
          float dots = .5 * speck( at * 13. + floor( waterTime * 9. ) ) + .5 * speck( at * 29. - floor( waterTime * 9. ) );
          float white = falls * dots * .8 + rings * .13 * smoothstep( 6.5, 2., r );
          gl_FragColor = vec4( dayNow.rgb * vec3( 1.25, 1.32, 1.36 ), clamp( white, 0., .75 ) );
        }`,
    }),
  );
  foam.position.set(x, level + 0.015, z);
  foam.renderOrder = 2;
  foam.castShadow = false;
  const head = new T.Mesh(
    new T.CylinderGeometry(0.55, 0.7, 0.3, 18),
    new T.MeshLambertMaterial({ color: "#23282a" }),
  );
  head.position.set(x, level + 0.06, z);
  const group = new T.Group();
  group.add(foam, head, spray);
  return group;
}

// Rings of an egg-shaped body, a neck and a head, swimming toward +x.
function bird(plumage: {
  body: string;
  breast: string;
  tail: string;
  neck: string;
  head: string;
  beak: string;
  slim: number;
}) {
  const position: number[] = [],
    color: number[] = [];
  const add = (
    g: T.BufferGeometry,
    paint: (x: number, y: number) => string,
  ) => {
    const flat = g.toNonIndexed(),
      p = flat.attributes.position,
      c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      c.set(paint(p.getX(i), p.getY(i)));
      color.push(c.r, c.g, c.b);
    }
  };
  const body = new T.SphereGeometry(1, 12, 8),
    b = body.attributes.position;
  for (let i = 0; i < b.count; i++) {
    const x = b.getX(i);
    const thin = 1 - 0.45 * Math.max(0, -x) ** 2;
    b.setXYZ(
      i,
      x * 0.24,
      0.045 + b.getY(i) * 0.085 * thin + 0.05 * Math.max(0, -x) ** 2,
      b.getZ(i) * 0.095 * thin * plumage.slim,
    );
  }
  add(body, (x) =>
    x > 0.13 ? plumage.breast : x < -0.17 ? plumage.tail : plumage.body,
  );
  add(
    new T.CylinderGeometry(0.03, 0.045, 0.13, 8)
      .rotateZ(-0.22)
      .translate(0.185, 0.15, 0),
    () => plumage.neck,
  );
  add(
    new T.SphereGeometry(0.047, 10, 7)
      .scale(1.2, 1, 0.9)
      .translate(0.208, 0.225, 0),
    () => plumage.head,
  );
  add(
    new T.ConeGeometry(0.017, 0.07, 6)
      .rotateZ(-Math.PI / 2)
      .translate(0.288, 0.216, 0),
    () => plumage.beak,
  );
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

const drake = {
    body: "#8f8a80",
    breast: "#4a2f22",
    tail: "#26241f",
    neck: "#e6e6e0",
    head: "#17432f",
    beak: "#b9a63a",
    slim: 1,
  },
  hen = {
    body: "#6b533a",
    breast: "#7d6447",
    tail: "#9a8a70",
    neck: "#7d674b",
    head: "#6a553d",
    beak: "#a8742f",
    slim: 1,
  },
  gull = {
    body: "#aeb4b8",
    breast: "#ecece8",
    tail: "#24262a",
    neck: "#ecece8",
    head: "#ecece8",
    beak: "#cfae3c",
    slim: 0.82,
  };

function birds(water: (p: Point) => boolean, pond: Basin) {
  const group = new T.Group(),
    rand = numbers(29);
  const box = ringBounds(pond.rings);
  const flocks: [T.BufferGeometry, number, number, number][] = [
    [bird(drake), 9, 0.4, 0.45],
    [bird(hen), 8, 0.42, 0.47],
    [bird(gull), 24, 0.62, 0.5],
  ];
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  for (const [g, count, u, v] of flocks) {
    const mesh = new T.InstancedMesh(g, material, count),
      m = new T.Matrix4();
    mesh.count = 0;
    for (let i = 0; i < count; i++) {
      const p = flockPoint(box, u, v, i % 3 ? 26 : 90, water, rand);
      if (!p) continue;
      m.makeRotationY(1 + (rand() - 0.5) * 3).setPosition(
        p[0],
        pond.level,
        p[1],
      );
      mesh.setMatrixAt(mesh.count++, m);
    }
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Everything that grows, stands or swims along the water. Pools have a rim and nothing else. */
export function shore(
  pond: Basin | undefined,
  pools: Basin[],
  plan: { reeds: Point[][]; stones: Point[][]; fountain: number[][] },
  paved: Point[][][],
  y: Ground,
  land: Land,
  scans: ReturnType<typeof pavingScans>,
  time: { value: number },
  phone: boolean,
) {
  const group = new T.Group();
  const pads = paved.map((rings) => ({ contains: footprint(rings), box: ringBounds(rings) }));
  const hard = (x: number, z: number) =>
    pads.some(
      ({ contains, box: [a, b, c, d] }) =>
        x > a && x < c && z > b && z < d && contains(x, z),
    );
  const bank = bankMesh(pond, pools, hard, y, land, scans);
  if (!pond) return Object.assign(group.add(bank), { setWinter() {}, setRange() {} });
  const beds = reedBeds(plan.reeds, pond, y, time);
  const reedy = (p: Point) => plan.reeds.some((ring) => inside(p, [ring]));
  // Where the lawn itself runs down to the water: grass hangs over, and boulders lie in groups.
  const open = wornBank(pond.rings, 0.3, hard)
    .flat()
    .filter(
      ({ x, z, nx, nz, built }) =>
        !built && !reedy([x + nx * 0.8, z + nz * 0.8]),
    );
  const sedge = bankGrass(open, pond.level, y);
  const follow = nearbyGrass(sedge, phone ? 48 : 76);
  const lots = numbers(83);
  const sunk = open
    .filter(
      ({ x, z }) => Math.sin(x * 0.23) + Math.sin(z * 0.31 + x * 0.07) > 0.7,
    )
    .flatMap(({ x, z, nx, nz }): Rock[] => {
      const d = 0.25 + lots() * 0.7;
      if (lots() > 0.3) return [];
      const r = lots();
      return [
        {
          x: x + nx * d,
          y: pond.level,
          z: z + nz * d,
          r,
          size: 0.5 + 0.95 * r * r,
        },
      ];
    });
  // Pebbles washed out of the bank, in drifts along the waterline.
  const washed = open.flatMap(({ x, z, nx, nz }): Rock[] => {
    if (lots() > swell(z * 0.9, x * 0.9) * 0.9) return [];
    const d = 0.05 + lots() * 0.55,
      r = lots(),
      top = Math.max(y(x, z), pond.level + 0.09);
    return [
      {
        x: x + nx * d,
        // The slope of the bank between its edge and the water.
        y: T.MathUtils.lerp(
          top,
          pond.level - 0.03,
          T.MathUtils.clamp(d / 0.7, 0, 1),
        ),
        z: z + nz * d,
        r,
        size: 0.04 + 0.15 * r ** 3,
      },
    ];
  });
  const rocks = stones(
    [
      ...plan.stones
        .flatMap((ring, i) => scatter(ring, 1.7, 50 + i))
        .map(([x, z, r]) => ({
          x,
          y: Math.max(pond.level - 0.1, y(x, z)),
          z,
          r,
          size: 0.34 + 0.95 * r * r,
        })),
      ...sunk,
    ],
    pond.level,
    land.snow,
  );
  const pebbles = stones(washed, pond.level, land.snow, phone ? 0 : 1);
  const flock = birds((p) => inside(p, pond.rings) && !reedy(p), pond);
  const jets = new T.Group();
  for (const site of plan.fountain) jets.add(fountain(site, pond.level, time));
  group.add(bank, beds, sedge, rocks, pebbles, flock, jets);
  return Object.assign(group, {
    setWinter(on: boolean) {
      flock.visible = jets.visible = !on;
      sedge.visible = pebbles.visible = !on;
      beds.setWinter(on);
    },
    setRange(range: number, x: number, z: number) {
      flock.visible = !land.snow.value && range < 300;
      sedge.visible = !land.snow.value && range < 160;
      if (sedge.visible) follow(x, z);
      pebbles.visible = !land.snow.value && range < 110;
      rocks.visible = range < 900;
    },
  });
}
