import * as T from "three";
import { fieldSize, headHeight, wide } from "./lampField.ts";

/** One pixel that says no light falls anywhere, until the lamps are known. */
function unlit() {
  const map = new T.DataTexture(new Uint8Array(4), 1, 1);
  map.needsUpdate = true;
  return map;
}
/** three.js copies the textures of a material's uniforms. These are one and the same for all. */
export function sharedByAll<M extends T.Texture>(map: M) {
  map.clone = () => map;
  return map;
}

/**
 * What the hour does to every surface, in arrays that all materials read from. No material has to be
 * told, and none needs another program after dark.
 */
export const cityLights = {
  /** Lamps on (0 to 1), darkness that makes people light their homes, the hour, and seconds. */
  nightNow: { value: new Float32Array([0, 0, 15, 0]) },
  /** The daylight that glass mirrors, 1 when a visit opens. The fourth is how high the lamps' light reaches. */
  dayNow: { value: new Float32Array([1, 1, 1, headHeight]) },
  /** Where the light of the street lamps falls, close by and in the whole district. */
  lampMap: { value: sharedByAll(unlit()) as T.Texture },
  /** Around where the near one is good, and how far. */
  lampAt: { value: new Float32Array([0, 0, 1, 0]) },
  /** The middle of the wide one, and how far apart its points are. */
  lampWide: { value: new Float32Array([0, 0, ...wide.steps]) },
  /** Between the headlights of the car that someone drives, and how bright they are. */
  beamFrom: { value: new Float32Array(4) },
  /** Which way they shine, and half the distance between them. */
  beamAim: { value: new Float32Array([1, 0, 0, 0.6]) },
};
/** Gives the map of the lamps its points. Materials hold on to it, so it is filled, never replaced. */
export function fillLampMap(data: Uint16Array<ArrayBuffer>) {
  const map = cityLights.lampMap.value;
  map.dispose();
  map.source = new T.Source({ data, width: fieldSize, height: 2 * fieldSize });
  map.type = T.HalfFloatType;
  map.magFilter = map.minFilter = T.LinearFilter;
  // It goes with the viewer like a carpet that is rolled out ahead and taken up behind.
  map.wrapS = T.RepeatWrapping;
  // Named row by row, or three.js would send only the tiles that are added before the first frame.
  for (let row = 0; row < 2 * fieldSize; row++) map.addUpdateRange(row * fieldSize * 4, fieldSize * 4);
  map.needsUpdate = true;
  return map;
}

/** Reads those from any shader. Places are in the world. */
export const cityLight = /* glsl */ `
#ifndef CITY_LIGHT
#define CITY_LIGHT
uniform vec4 nightNow, dayNow, lampAt, lampWide, beamFrom, beamAim;
uniform sampler2D lampMap;
const vec3 lampColour = vec3( 1., .77, .52 );
// The flow of light where no lamp was counted. A surface of the plain city works it out from its own streets.
vec3 streetLight = vec3( 0. );
// How much of the light at a place comes from the near map, where every lamp stands that is drawn.
float lampsNear( vec3 p ) {
  return 1. - smoothstep( lampAt.z * .82, lampAt.z, max( abs( p.x - lampAt.x ), abs( p.z - lampAt.y ) ) );
}
// The flow of the lamps' light at a place, as strong as what falls on a sheet that faces it.
vec3 lampFlow( vec3 p ) {
  float near = lampsNear( p );
  vec4 found = vec4( 0. );
  // Both halves of the map keep half a point away from each other.
  if ( near > 0. ) {
    vec2 at = p.xz / ${fieldSize}.;
    found = texture2D( lampMap, vec2( at.x, clamp( fract( at.y ), .5 / ${fieldSize}., 1. - .5 / ${fieldSize}. ) * .5 ) );
  }
  if ( near < 1. ) {
    vec2 at = ( p.xz - lampWide.xy ) / ( ${fieldSize}. * lampWide.zw ) + .5;
    vec4 far = max( abs( at.x - .5 ), abs( at.y - .5 ) ) < .499 ? texture2D( lampMap, vec2( at.x, .5 + at.y * .5 ) ) : vec4( 0. );
    found = mix( far, found, near );
  }
  // Nothing goes up past the lamps, which shine down only.
  float high = p.y - found.w;
  return found.xyz * ( 1. - smoothstep( dayNow.w - 1.4, dayNow.w + .9, high ) );
}
// The headlights: two bright spots far ahead under a sharp edge that rises to the right, and a wide pool before the car.
float beamOn( vec3 p, out vec3 way ) {
  vec3 to = p - beamFrom.xyz;
  float ahead = dot( to, beamAim.xyz );
  way = -normalize( to );
  vec2 right = normalize( vec2( -beamAim.z, beamAim.x ) );
  float side = dot( to.xz, right );
  // Behind the lamps, far aside and far away nothing of it is left to see.
  if ( ahead < .05 || ahead > 160. || abs( side ) > 2. + 1.8 * ahead ) return 0.;
  float up = ( to.y - beamAim.y * ahead ) / ahead;
  float turn = ( abs( side ) - beamAim.w ) / ahead;
  float edge = up - clamp( side / ahead * .27, 0., .045 );
  float under = 1. - smoothstep( -.016, .012, edge );
  float hot = exp( -turn * turn * 30. ) * exp( -( edge + .028 ) * ( edge + .028 ) * 420. );
  float wide = exp( -turn * turn * 2.4 ) * exp( -( edge + .09 ) * ( edge + .09 ) * 34. );
  // A little light strays above the edge, or signs overhead would stay black.
  float stray = .012 * exp( -turn * turn * 3. ) * exp( -max( up, 0. ) * 5. );
  float away2 = dot( to, to );
  return beamFrom.w * ( ( hot * 2600. + wide * 420. ) * under + stray * 700. ) / ( away2 + 9. );
}
float cityDice( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 45758.5453 ); }
// The light behind a window: each home gets up and goes to bed at its own hour, and is not in every
// room. Its fourth number is the flicker of a television.
vec4 homeLight( vec2 home, float room ) {
  if ( nightNow.y <= 0. ) return vec4( 0. );
  float a = cityDice( home ), b = cityDice( home + 7.3 ), c = cityDice( home + 19.1 ), d = cityDice( vec2( room, a * 9. ) );
  float hour = nightNow.z, late = hour < 12. ? hour + 24. : hour;
  float abed = 21.3 + 3.9 * a * a + 1.2 * b, risen = 5.4 + 2.8 * c;
  float up = step( late, abed ) * step( 15., late );
  if ( hour < 12. ) up = max( up, step( risen, hour ) );
  // Shift workers, and lamps that stay on in a hall.
  float awake = max( up * step( b, .84 ), step( .965, c ) );
  // People move from room to room.
  float now = floor( hour * .7 + d * 3. );
  float in_ = step( cityDice( vec2( room * 3. + now, b ) ), up > .5 ? .56 : .24 );
  float on = awake * in_ * step( .06 + .8 * d, nightNow.y );
  float tv = awake * step( .86, fract( d * 17. + b ) ) * step( 18.5, late );
  float t = nightNow.w * 1.7 + a * 40.;
  float flicker = tv * ( .45 + .3 * sin( t ) * sin( t * 2.7 + 1. ) + .25 * step( .5, fract( sin( floor( t * 2.1 ) * 12.9 ) * 437.5 ) ) );
  vec3 bulb = mix( vec3( 1., .6, .28 ), vec3( 1., .82, .6 ), step( .74, c ) * .9 + .1 * a );
  return vec4( bulb * on * ( .55 + .75 * fract( d * 7. ) ), on > .5 ? 0. : flicker );
}
const vec3 screenBlue = vec3( .34, .58, 1. );
// The light of the home to which a window belongs, from the middle of the window and the way it faces.
vec4 windowLight( vec3 middle, vec3 facing ) {
  if ( nightNow.y <= 0. ) return vec4( 0. );
  float along = dot( middle.xz, vec2( facing.z, -facing.x ) ), row = floor( dot( middle.xz, facing.xz ) / 11. );
  return homeLight( vec2( floor( along / 7.4 ) + row * 31., floor( middle.y / 3.2 ) ), floor( along / 2.4 ) );
}
// Whether a shop is open, each with its own hours.
float shopOpen( float own ) {
  float closes = 18.2 + 4.8 * own * own, opens = 7. + 2.5 * fract( own * 7. );
  return step( opens, nightNow.z ) * step( nightNow.z, closes );
}
// Signs and plates send light back to where it came from, which is close by the eye.
vec3 thrownBack( vec3 colour, vec3 view ) {
  if ( beamFrom.w <= 0. ) return vec3( 0. );
  vec3 way;
  float beam = beamOn( cameraPosition + ( vec4( view, 0. ) * viewMatrix ).xyz, way );
  return colour * 1.1 * ( 1. - exp( -beam * 22. ) );
}
#endif
`;

// All that is lit by the sun is lit by the lamps and the beams, in the same program by day and night.
T.ShaderChunk.lights_pars_begin += cityLight;
// What polished things mirror was painted by day.
T.ShaderChunk.envmap_physical_pars_fragment =
  cityLight +
  T.ShaderChunk.envmap_physical_pars_fragment.replaceAll(
    "* envMapIntensity",
    "* envMapIntensity * ( dayNow.rgb + nightNow.x * vec3( .02, .014, .009 ) )",
  );
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace(
  "#if defined( RE_IndirectDiffuse )",
  /* glsl */ `
#if defined( RE_Direct )
#ifdef STANDARD
  // On rough things the gloss of a lamp cannot be told from the rest, and costs more than all else here.
  #define CITY_DIRECT if ( material.roughness > .7 ) reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseContribution ); else RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#else
  #define CITY_DIRECT RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
vec3 lampBounce = vec3( 0. );
if ( nightNow.x + beamFrom.w > 0. ) {
  vec3 cityPlace = cameraPosition + ( vec4( geometryPosition, 0. ) * viewMatrix ).xyz;
  if ( nightNow.x > 0. ) {
    vec3 flow = lampFlow( cityPlace );
    // A street at the edge that both know is not lit twice.
    if ( dot( streetLight, streetLight ) > dot( flow, flow ) ) flow = streetLight;
    float strong = length( flow );
    if ( strong > .0005 ) {
      directLight.direction = ( viewMatrix * vec4( flow / strong, 0. ) ).xyz;
      directLight.color = lampColour * ( strong * nightNow.x * LAMP_POWER );
      CITY_DIRECT
      // The road and the fronts give some of it back, and lamps on all sides shade less than one.
      lampBounce = lampColour * ( strong * nightNow.x * LAMP_POWER * .2 );
    }
  }
  if ( beamFrom.w > 0. ) {
    vec3 way;
    float beam = beamOn( cityPlace, way );
    if ( beam > .0005 ) {
      // Rough asphalt sends back more of a beam that skims it than a flat plane would.
      directLight.direction = normalize( ( viewMatrix * vec4( way + vec3( 0., .1, 0. ), 0. ) ).xyz );
      directLight.color = vec3( 1., .93, .82 ) * beam;
      CITY_DIRECT
    }
  }
}
#endif
#if defined( RE_IndirectDiffuse )`,
).replace(
  "vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );",
  `vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
  #if defined( RE_Direct )
    irradiance += lampBounce;
  #endif`,
).replaceAll("LAMP_POWER", "3.4");
for (const kind of ["lambert", "phong", "standard", "physical", "shadow"] as const)
  Object.assign(T.ShaderLib[kind].uniforms, cityLights);
