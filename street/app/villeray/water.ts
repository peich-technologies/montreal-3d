import * as T from "three";
import { mirror } from "./mirror";
import { skyLight, type SkyUniforms } from "./sky";
import { rippleGlsl, rippleTexture } from "./waves";
import { ringBounds, type Point } from "./geo";
import { nearestLevel, type Basin } from "./ponds";
export type { Basin } from "./ponds";
type Shared = Record<string, T.IUniform>;

const cell = 0.75;

/** Metres from the bank over a pond, on a grid the shader reads as a picture. */
export function bankDistances(rings: Point[][], reach = 12) {
  const [left, top, right, bottom] = ringBounds(rings);
  const x0 = left - cell * 2,
    z0 = top - cell * 2;
  const w = Math.ceil((right - x0) / cell) + 2,
    h = Math.ceil((bottom - z0) / cell) + 2;
  const far = new Float32Array(w * h).fill(reach);
  // Each length of bank only reaches the cells around it.
  for (const ring of rings)
    ring.forEach(([ax, az], n) => {
      const [bx, bz] = ring[(n + 1) % ring.length];
      const dx = bx - ax,
        dz = bz - az,
        long = dx * dx + dz * dz || 1;
      const span = (a: number, b: number, from: number, last: number) => [
        Math.max(0, Math.floor((Math.min(a, b) - reach - from) / cell)),
        Math.min(last, Math.ceil((Math.max(a, b) + reach - from) / cell)),
      ];
      const [i0, i1] = span(ax, bx, x0, w - 1),
        [j0, j1] = span(az, bz, z0, h - 1);
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = x0 + (i + 0.5) * cell - ax,
            z = z0 + (j + 0.5) * cell - az;
          const t = Math.max(0, Math.min(1, (x * dx + z * dz) / long));
          const d = Math.hypot(x - t * dx, z - t * dz);
          if (d < far[j * w + i]) far[j * w + i] = d;
        }
    });
  return { x0, z0, w, h, far, reach };
}

const vertexTop = `
attribute vec4 lane;
varying vec4 swim;
varying vec3 spot;
`;
const surface = `
${rippleGlsl}
${skyLight}
uniform sampler2D mirrored, banks;
uniform float snow, near, turn, lively, mirrorLevel;
uniform vec3 sunWay, sunLight;
uniform mat4 mirrorView;
uniform vec4 bankFrame;
varying vec4 swim;
varying vec3 spot;
// Trees stand all around, so a low glance off the water ends in their leaves.
vec3 across( vec3 d ) {
  float a = atan( d.x, d.z );
  float crowns = .13 + .05 * sin( a * 7. ) + .035 * sin( a * 17. + 1. ) + .02 * sin( a * 41. );
  return mix( dayNow.rgb * mix( vec3( .035, .05, .022 ), vec3( .11, .16, .06 ), clamp( d.y / crowns, 0., 1. ) ), skyLight( d ), smoothstep( crowns - .03, crowns + .05, d.y ) );
}
float grain( float n ) { return fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 + n * .37 ); }
`;
const look = (pond: boolean) => `
vec2 at = spot.xz;
float pixel = length( fwidth( at ) );
vec3 glance = normalize( spot - cameraPosition );
float gust = drift( at * .021 + 4. );
float air = ${pond ? ".35 + 1.25 * smoothstep( .28, .72, gust )" : ".9"} * lively;
vec2 slope = 1.15 * slopeAt( at, 3.7, .5, .16 ) + 1.1 * slopeAt( at + 11., 8.3, 1.15, .34 ) + .7 * slopeAt( at - 5., 23.7, .05, .6 );
slope *= ${pond ? ".03" : ".026"} * air;
// Ripples finer than a pixel become a blur, sampled a little differently in every frame.
float lost = ${pond ? ".042" : ".04"} * air * smoothstep( .02, 1.1, pixel );
float wide = sqrt( -2. * log( max( .02, grain( 0. ) ) ) ) * lost, aim = 6.2831853 * grain( 1. );
slope += wide * vec2( cos( aim ), sin( aim ) );
vec3 facing = normalize( vec3( -slope.x, 1., -slope.y ) );
${
  pond
    ? `
float bank = texture2D( banks, ( at - bankFrame.xy ) * bankFrame.zw ).r * 12.;
// Peat-dark water. The bottom only shows within a step of the bank.
float deep = .15 + 1.6 * ( 1. - exp( -bank * .9 ) );
vec3 silt = mix( vec3( .03, .027, .014 ), vec3( .016, .024, .008 ), smoothstep( .35, .65, drift( at * .9 ) ) );
vec3 clear = exp( -deep * vec3( 2.5, 2.1, 3.3 ) );
vec3 body = silt * clear + vec3( .0032, .0058, .0021 ) * ( 1. - clear );
`
    : `
vec2 hold = abs( swim.xy );
vec2 bend = slope * 9.;
vec2 tileAt = swim.xy + bend * .16;
float lines = 0.;
if ( swim.z > 11. ) {
  float row = abs( fract( tileAt.y / 2.5 ) - .5 ) * 2.5;
  float ends = smoothstep( swim.z - 1.9, swim.z - 2., abs( tileAt.x ) );
  float cross = ( 1. - smoothstep( .1, .13, abs( abs( tileAt.x ) - swim.z + 2. ) ) ) * step( row, .5 );
  lines = max( ( 1. - smoothstep( .11, .14 + pixel, row ) ) * ends, cross ) * step( abs( tileAt.y ), swim.w - .7 );
}
vec2 joint = abs( fract( tileAt * 5. ) - .5 );
float grout = smoothstep( .45, .49, max( joint.x, joint.y ) ) * ( 1. - smoothstep( .02, .09, pixel ) );
float caustic = 0.;
if ( pixel < .4 ) {
  vec2 a = slopeAt( at * 1.7, 5.1, .9, .3 ), b = slopeAt( at * 1.7 + 3., 6.3, 2.1, .27 );
  caustic = pow( clamp( 1. - abs( a.x + b.y ) * .42, 0., 1. ), 5. ) * ( 1. - smoothstep( .1, .4, pixel ) );
}
vec3 body = mix( vec3( .19, .56, .68 ), vec3( .07, .37, .55 ), smoothstep( .3, 6., min( swim.z - hold.x, swim.w - hold.y ) ) );
body *= 1. - .1 * grout;
body = mix( body, vec3( .012, .05, .16 ), lines * .85 );
body *= .86 + .5 * caustic;
float bank = 5.;
`
}
// Snow takes the light measured on plain grey.
diffuseColor.rgb = snow > .5 ? vec3( .1 ) : body;
`;
const finish = (pond: boolean) => `
#include <opaque_fragment>
{
  vec3 bounce = reflect( glance, facing );
  bounce.y = abs( bounce.y );
  float facingEye = clamp( dot( -glance, facing ), 0., 1. );
  float shine = ${pond ? ".013 + .987" : ".02 + .98"} * pow( 1. - facingEye, 5. );
  vec3 seen = across( bounce );
  ${
    pond
      ? `
  if ( near > 0. && abs( spot.y - mirrorLevel ) < .01 ) {
    // What stands around is some way off, so the bounce is followed that far before it is looked up.
    vec4 p = mirrorView * vec4( spot + bounce * 42., 1. );
    vec2 uv = p.xy / p.w * .5 + .5;
    vec2 edge = smoothstep( vec2( 0. ), vec2( .03 ), uv ) * smoothstep( vec2( 0. ), vec2( .03 ), 1. - uv );
    if ( p.w > 0. ) seen = mix( seen, texture2D( mirrored, uv ).rgb, near * edge.x * edge.y );
  }`
      : ""
  }
  vec3 wet = mix( outgoingLight, seen, shine );
  float sharp = mix( 900., 90., smoothstep( .02, 1., pixel ) );
  float flash = pow( clamp( dot( bounce, sunWay ), 0., 1. ), sharp ) * ( sharp + 8. ) * .04;
  wet += sunLight * min( flash, 5. ) * shine;
  if ( snow > .5 ) {
    // Grey ice under blown snow, which the wind has cleared away in a few places.
    ${pond ? "" : "float bank = 0.;"}
    float blown = .6 * drift( at * .055 + 2. ) + .4 * drift( at * .19 );
    float cleared = smoothstep( .57, .7, blown ) * smoothstep( 2.5, 6., bank );
    float thin = smoothstep( .4, .62, blown + ( swirl( at * 1.3 ) - .5 ) * .12 ) * smoothstep( .5, 3., bank );
    // Short scratches, each in its own place and direction.
    float cut = 0.;
    for ( int i = 0; i < 3; i ++ ) {
      vec2 p = at * ( .55 + .23 * float( i ) ) + 7.3 * float( i ), cell = floor( p );
      float a = 6.2832 * fract( sin( dot( cell, vec2( 41.3, 289.1 ) ) ) * 43758.5 );
      vec2 q = fract( p ) - .5;
      q = vec2( cos( a ) * q.x + sin( a ) * q.y, cos( a ) * q.y - sin( a ) * q.x );
      q.y += q.x * q.x * sin( a * 7. );
      cut += ( 1. - smoothstep( .004, .012 + pixel, abs( q.y ) ) ) * smoothstep( .42, .2, abs( q.x ) ) * step( .35, fract( a * 3.7 ) );
    }
    cut *= 1. - smoothstep( .02, .12, pixel );
    vec3 sheet = mix( vec3( .2, .225, .235 ), vec3( .36, .385, .395 ), drift( at * .4 ) ) + cut * .07;
    vec3 powder = vec3( .72, .78, .84 ) * ( .92 + .12 * swirl( at * 1.1 ) );
    vec3 lit = outgoingLight / max( diffuseColor.rgb, vec3( .003 ) );
    vec3 slick = mix( lit * sheet, across( reflect( glance, vec3( 0., 1., 0. ) ) ), .03 + .35 * pow( 1. - abs( glance.y ), 5. ) );
    wet = mix( lit * mix( powder, sheet, thin * .3 ), slick, cleared * .85 );
  }
  gl_FragColor.rgb = wet;
}`;

function sheet(basins: Basin[]) {
  const position: number[] = [],
    lane: number[] = [];
  for (const { rings, level } of basins) {
    const flat = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
    const points = rings.flat();
    // The longest wall gives the direction of the swimming lanes.
    let best = 0,
      angle = 0;
    rings[0].forEach((a, i) => {
      const b = rings[0][(i + 1) % rings[0].length];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d > best) {
        best = d;
        angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      }
    });
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const local = points.map(([x, z]) => [c * x + s * z, c * z - s * x]);
    const low = [0, 1].map((k) => Math.min(...local.map((p) => p[k]))),
      high = [0, 1].map((k) => Math.max(...local.map((p) => p[k])));
    for (const face of T.ShapeUtils.triangulateShape(flat[0], flat.slice(1))) {
      const [a, b, d] = face.map((i) => points[i]);
      const up =
        (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0;
      for (const i of up ? face : [face[0], face[2], face[1]]) {
        position.push(points[i][0], level, points[i][1]);
        lane.push(
          local[i][0] - (low[0] + high[0]) / 2,
          local[i][1] - (low[1] + high[1]) / 2,
          (high[0] - low[0]) / 2,
          (high[1] - low[1]) / 2,
        );
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("lane", new T.Float32BufferAttribute(lane, 4));
  g.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      position.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  return g;
}

/** Open water: a murky pond that mirrors its banks, and clear blue pools. There is at least one of them. */
export function waters(
  ponds: Basin[],
  pools: Basin[],
  sky: SkyUniforms,
  sun: { way: T.Vector3; light: T.Color },
  snow: { value: number },
  phone: boolean,
) {
  const glass = mirror(phone);
  const { x0, z0, w, h, far, reach } = ponds.length ? bankDistances(ponds.flatMap((pond) => pond.rings)) : { x0: 0, z0: 0, w: 1, h: 1, far: [0], reach: 1 };
  const banks = new T.DataTexture(
    Uint8Array.from(far, (d) => (d / reach) * 255),
    w,
    h,
    T.RedFormat,
  );
  banks.magFilter = banks.minFilter = T.LinearFilter;
  banks.unpackAlignment = 1;
  banks.needsUpdate = true;
  const ripples = rippleTexture();
  const uniforms: Shared = {
    ...sky,
    sunWay: { value: sun.way },
    sunLight: { value: sun.light },
    snow,
    ripples: { value: ripples },
    waterTime: { value: 0 },
    lively: { value: 1 },
    turn: { value: 0 },
    near: { value: 0 },
    mirrorLevel: { value: 0 },
    mirrored: glass.map,
    mirrorView: glass.view,
    banks: { value: banks },
    bankFrame: { value: new T.Vector4(x0, z0, 1 / (w * cell), 1 / (h * cell)) },
  };
  const group = new T.Group();
  const water = (basins: Basin[], deep: boolean) => {
    const material = new T.MeshLambertMaterial();
    material.customProgramCacheKey = () => (deep ? "pond" : "pool");
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        vertexTop +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nswim=lane;spot=(modelMatrix*vec4(position,1.)).xyz;",
        );
      shader.fragmentShader =
        shader.fragmentShader
          .replace("#include <lights_pars_begin>", "#include <lights_pars_begin>\n" + surface)
          .replace("#include <map_fragment>", look(deep))
          .replace("#include <opaque_fragment>", finish(deep));
    };
    const mesh = new T.Mesh(sheet(basins), material);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const lake = ponds.length ? water(ponds, true) : undefined,
    basins = pools.length ? water(pools, false) : undefined,
    open = lake ?? basins!;
  open.geometry.computeBoundingSphere();
  const ball = open.geometry.boundingSphere!;
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4();
  // Metres from the camera within which the pond mirrors its surroundings.
  const mirrorReach = phone ? 210 : 330;
  const inView = (camera: T.Camera, within: number) =>
    camera.position.distanceTo(ball.center) - ball.radius < within &&
    frustum
      .setFromProjectionMatrix(
        matrix.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      )
      .intersectsSphere(ball);
  // How much of the reflection shows. One that is not complete yet waits, and then comes up softly.
  let strength = 1,
    fresh = true;
  return Object.assign(group, {
    uniforms,
    /** Whether ripples are large enough on screen to be worth moving. */
    ripplesShow: (camera: T.Camera) =>
      !snow.value && inView(camera, phone ? 60 : 110),
    frame(n: number) {
      uniforms.turn.value = n;
    },
    /** Draws what the pond mirrors. Says whether another picture would show more of it. */
    reflect(
      render: T.WebGLRenderer,
      world: T.Scene,
      camera: T.PerspectiveCamera,
      hidden: T.Object3D[],
      /** Whether someone moves through the streets, where no frame may take long. */
      travelling = false,
    ) {
      const away = camera.position.distanceTo(ball.center) - ball.radius;
      uniforms.near.value = 0;
      if (!lake || snow.value || !inView(camera, mirrorReach)) {
        fresh = true;
        return false;
      }
      const level = nearestLevel(ponds, camera.position.x, camera.position.z);
      uniforms.mirrorLevel.value = level;
      const whole = glass.draw(render, world, camera, level, [group, ...hidden], travelling ? 4e5 : undefined);
      if (!travelling || fresh) strength = whole ? 1 : 0;
      else if (whole) strength = Math.min(1, strength + 0.06);
      fresh = false;
      uniforms.near.value =
        strength * (1 - T.MathUtils.smoothstep(away, mirrorReach * 0.7, mirrorReach));
      return strength < 1;
    },
    drain() {
      glass.dispose();
      ripples.dispose();
      banks.dispose();
    },
  });
}
