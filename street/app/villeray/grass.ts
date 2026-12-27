import * as T from "three";
import { cellsOf, type Heights } from "./grid.ts";
import { edgeMetres, type Land } from "./land.ts";
import { lawnSeen } from "./lawnView.ts";
import { lawnMark, lawnTop } from "./yardLawns.ts";

/** Heights of the terrain as a picture, so that the graphics card can stand things on it. */
export function reliefMap(heights: Heights) {
  const [columns, rows] = cellsOf(heights);
  const map = new T.DataTexture(
    Float32Array.from(heights, (h) => h / 100),
    columns + 1,
    rows + 1,
    T.RedFormat,
    T.FloatType,
  );
  map.needsUpdate = true;
  return map;
}

// The same triangles as pavementHeight.
export const reliefGlsl = `
uniform sampler2D relief;
uniform vec4 mapBox;
float level( vec2 p ) {
  vec2 cells = mapBox.zw / 8.;
  vec2 q = clamp( ( p - mapBox.xy ) / 8. + cells * .5, vec2( 0. ), cells - .001 );
  ivec2 i = ivec2( q );
  vec2 f = fract( q );
  float a = texelFetch( relief, i, 0 ).r, b = texelFetch( relief, i + ivec2( 1, 0 ), 0 ).r;
  float c = texelFetch( relief, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( relief, i + ivec2( 1, 1 ), 0 ).r;
  return f.x + f.y <= 1. ? a * ( 1. - f.x - f.y ) + b * f.x + c * f.y : d * ( f.x + f.y - 1. ) + b * ( 1. - f.y ) + c * ( 1. - f.x );
}`;

/** Keeps the normal of thin leaves as drawn, whichever face is seen. */
export const skyward =
  "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;";

/** One tuft: tapering blades around a point, and a clover head that most tufts hide. */
export function tuft(
  blades: number,
  reach: number,
  joints: number,
  flower: boolean,
) {
  const position: number[] = [],
    lean: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996,
      r = reach * Math.sqrt((i + 0.5) / blades);
    const x = r * Math.cos(a),
      z = r * Math.sin(a),
      side = a * 1.7,
      tall = 0.62 + 0.38 * Math.abs(Math.sin(i * 12.9));
    const rows = Array.from({ length: joints + 1 }, (_, k) => k / joints);
    const vertex = (k: number, s: number) => {
      const t = rows[k];
      position.push(x, t * tall, z);
      // Across the blade, and how far this height leans out.
      lean.push(
        Math.cos(side) * s * (1 - t ** 1.6),
        Math.sin(side) * s * (1 - t ** 1.6),
        side + 1.57,
        0,
      );
    };
    for (let k = 0; k < joints; k++) {
      vertex(k, -1);
      vertex(k, 1);
      vertex(k + 1, -1);
      if (k < joints - 1) {
        vertex(k + 1, -1);
        vertex(k, 1);
        vertex(k + 1, 1);
      }
    }
  }
  if (flower)
    for (let i = 0; i < 6; i++)
      for (const [r, a] of [
        [0, 0],
        [1, i],
        [1, i + 1],
      ]) {
        position.push(0, r ? 0.82 : 1, 0);
        lean.push(Math.cos(a * 1.0472) * r, Math.sin(a * 1.0472) * r, 0, 1);
      }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  // Lit from above, as the lawn is.
  const normal = position.map((_, i) => (i % 3 === 1 ? 1 : 0));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("lean", new T.Float32BufferAttribute(lean, 4));
  return g;
}

/**
 * Blades of grass around the walker. The graphics card places every tuft from its own
 * number on a fixed grid, so that the lawn stays put while the grid follows the camera.
 */
export function blades(
  heights: Heights,
  land: Land,
  pavement: T.Texture,
  origin: T.Vector2,
  wild: T.Vector4,
  phone: boolean,
) {
  const group = new T.Group();
  const relief = reliefMap(heights);
  const rings = phone
    ? [
        { spacing: 0.13, near: 0, far: 3.6, g: tuft(6, 0.085, 2, true) },
        { spacing: 0.27, near: 2.6, far: 13, g: tuft(5, 0.17, 1, false) },
      ]
    : [
        { spacing: 0.1, near: 0, far: 5.2, g: tuft(9, 0.075, 2, true) },
        { spacing: 0.2, near: 4, far: 19, g: tuft(6, 0.14, 1, false) },
      ];
  const grown = rings.map(({ spacing, near, far, g }) => {
    // The first of the lots that are in view, and how many lie side by side.
    const lots = new T.Vector3();
    const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
    material.customProgramCacheKey = () => "blades";
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        cover: land.cover,
        turf: land.turf,
        mapBox: land.mapBox,
        grassTint: land.grassTint,
        relief: { value: relief },
        pavement: { value: pavement },
        origin: { value: origin },
        wild: { value: wild },
        grid: { value: new T.Vector3(spacing, near, far) },
        lots: { value: lots },
      });
      shader.vertexShader =
        `attribute vec4 lean;
        uniform sampler2D cover, turf, pavement;
        uniform vec3 grassTint;
        uniform vec2 origin;
        uniform vec3 grid, lots;
        uniform vec4 wild;
        varying vec3 blade;
        ${reliefGlsl}
        vec4 lot( vec2 p ) {
          uvec2 q = uvec2( ivec2( p ) + 65536 );
          uint n = q.x * 1597334677u ^ q.y * 3812015801u;
          uvec4 r = n * uvec4( 1597334677u, 3812015801u, 2798796415u, 1979697957u );
          r ^= r >> 15;
          r *= 2246822519u;
          return vec4( r >> 8 ) / 16777216.;
        }
        ` +
        shader.vertexShader
          .replace(
            "#include <beginnormal_vertex>",
            "vec3 objectNormal=vec3(sin(lean.z)*.3*position.y,1.,cos(lean.z)*.3*position.y);",
          )
          .replace(
            "#include <begin_vertex>",
            `
          float n=float(gl_InstanceID);
          vec2 cell=vec2(mod(n,lots.z),floor(n/lots.z))+lots.xy;
          vec4 dice=lot(cell);
          vec2 p=(cell+dice.xy)*grid.x;
          vec3 transformed=vec3(0.,-100.,0.);
          blade=vec3(0.);
          vec2 spot=(p-mapBox.xy)/vec2(mapBox.z,-mapBox.w)+.5;
          vec3 texel=textureLod(cover,spot,0.).rgb;
          vec2 edge=(${edgeMetres}).rg;
          vec4 paved=textureLod(pavement,(p-origin)/vec2(160.,-160.)+.5,0.);
          float bare=paved.a;
          // A front lawn is marked with its height above the terrain.
          bool yard=abs(bare-${lawnMark})<.05;
          float away=distance(cameraPosition.xz,p);
          float share=smoothstep(grid.y,grid.y*1.3+.01,away+dice.z*.6)*(1.-smoothstep(grid.z*.55,grid.z,away+dice.w*grid.z*.2));
          if((yard || edge.r>.03 && min(edge.r,edge.g)<.6) && bare<.3 && share>0.){
            float turn=dice.z*6.2832,c=cos(turn),s=sin(turn);
            vec3 q=position;
            vec2 rough=vec2(sin(p.x*.9+sin(p.y*.7)*2.),sin(p.y*1.3+p.x*.4));
            float shaggy=step(wild.x,p.x)*step(wild.y,p.y)*step(p.x,wild.z)*step(p.y,wild.w)*smoothstep(-1.7,-.1,edge.g);
            float tall=(.036+.03*dice.w+.012*rough.x*rough.y)*(1.+shaggy*3.2)*share;
            float wide=max(.0021+.0009*dice.x,away*.00042);
            vec2 out_=q.xz;
            float t=q.y;
            if(lean.w>.5){
              float bloom=step(.955-.05*step(.3,rough.x*rough.y),dice.x)*step(0.,rough.y);
              tall=(.05+.035*dice.w)*bloom*share;
              out_=lean.xy*.0085*bloom;
              blade=dice.y>.35 ? vec3(.62,.6,.52) : vec3(.62,.42,.02);
              t=q.y;
            }else{
              out_+=lean.xy*wide+vec2(sin(lean.z),cos(lean.z))*t*t*tall*(.35+.5*dice.y);
              vec3 base=(yard?vec3(.072,.1,.04):texture2D(turf,spot).rgb)*grassTint;
              vec3 hue=mix(vec3(.82,.97,1.),vec3(1.3,1.1,.95),fract(dice.y*7.+position.x*57.));
              blade=base*hue*mix(.42,1.55,t);
            }
            transformed=vec3(p.x+c*out_.x-s*out_.y,level(p)+(yard?paved.r*${lawnTop.toFixed(3)}:0.)+t*tall-.004,p.y+s*out_.x+c*out_.y);
          }
          `,
          );
      shader.fragmentShader =
        "varying vec3 blade;\n" +
        shader.fragmentShader
          .replace("#include <color_fragment>", "diffuseColor.rgb=blade;")
          .replace("#include <normal_fragment_begin>", skyward);
    };
    const mesh = new T.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    group.add(mesh);
    return { spacing, far, g, lots };
  });
  return Object.assign(group, {
    /** Grows the lawn where this camera looks, when it is near enough to the ground. */
    follow(camera: T.Camera, ground: number) {
      group.visible = !land.snow.value && camera.position.y - ground < 9;
      if (!group.visible) return;
      for (const { spacing, far, g, lots } of grown) {
        const [x0, z0, x1, z1] = lawnSeen(camera, far + 2 * spacing).map((at) => Math.floor(at / spacing));
        lots.set(x0, z0, x1 - x0 + 1);
        g.instanceCount = lots.z * (z1 - z0 + 1);
      }
    },
    drain() {
      relief.dispose();
    },
  });
}
