import * as T from "three";
import { Pictures } from "./pictures.ts";
import { mottlingGlsl } from "./mottling.ts";

/** The same edge distances as neighbourhood/ground.py, back in metres. */
export const edgeMetres = "(texel-.50196)*6.0236";

/** What the ground is made of, shared by the terrain, the parks and the blades of grass. */
export type Land = {
  // Metres inside a lawn, a street and a roadway. Water is where the first two meet.
  cover: { value: T.Texture };
  /** The middle of the ground that these pictures cover, and its size. */
  mapBox: { value: T.Vector4 };
  // The colour of the lawns alone, eight metres to a pixel.
  turf: { value: T.Texture };
  // The natural colours of all the ground, one metre to a pixel.
  ground: { value: T.Texture };
  lawn: { value: T.Texture };
  // Soft random patches.
  patchy: { value: T.Texture };
  grassTint: { value: T.Color };
  snow: { value: number };
};

export function land(
  /** The folder of the area's files. */
  base: string,
  ground: T.Texture,
  { lawn, patchy, grassTint, snow }: { lawn: T.Texture } & Pick<Land, "patchy" | "grassTint" | "snow">,
  refresh: () => void,
  box: readonly number[],
): Land {
  const loader = new Pictures();
  const picture = (name: string) =>
    loader.load(`${base}/district/${name}.webp`, refresh);
  const cover = picture("cover-first");
  cover.anisotropy = 8;
  // Three distances that have little to do with each other: a shared line would move the edges.
  cover.userData.exact = true;
  const turf = picture("turf");
  turf.colorSpace = T.SRGBColorSpace;
  return {
    cover: { value: cover },
    mapBox: { value: new T.Vector4(...box) },
    turf: { value: turf },
    ground: { value: ground },
    lawn: { value: lawn },
    patchy,
    grassTint,
    snow,
  };
}

// Uses the helpers of surfaceShader, so it goes into the body of one of its materials.
export const landGlsl = `
uniform sampler2D cover, turf, lawn, ground;
uniform vec3 grassTint;
uniform vec4 mapBox;
float hash21( vec2 p ) { p = fract( p * vec2( .1031, .1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }
${mottlingGlsl}
vec2 mapSpot( vec2 p ) { return ( p - mapBox.xy ) / vec2( mapBox.z, -mapBox.w ) + .5; }
vec3 coverAt( vec2 p ) { return ( texture2D( cover, mapSpot( p ) ).rgb - .50196 ) * 6.0236; }

vec3 soilColor( vec2 p, float detail ) {
  return vec3( .155, .118, .08 ) * clamp( 1. + textureTone( aggregate, p * .67, .51 ) * 2.2 * detail + ( mottles( p * .55 ) - .5 ) * .5, .5, 1.6 );
}
// Mown park grass: tufts, clover, dry patches and bare earth where people walk.
// \`wear\` runs from untouched to bare, \`px\` is the size of a pixel on the ground.
vec3 lawnColor( vec2 p, float wear, float px, inout float relief ) {
  // The fine picture brings mown stripes and wear. Near an edge it has paving mixed in.
  vec3 kept = texture2D( ground, mapSpot( p ) ).rgb;
  vec3 base = mix( texture2D( turf, mapSpot( p ) ).rgb, kept, smoothstep( .7, 1.9, coverAt( p ).r ) );
  // From standing height a pixel is much longer than wide, and the grain shows across it.
  float across = sqrt( max( 1e-8, abs( dFdx( p.x ) * dFdy( p.y ) - dFdx( p.y ) * dFdy( p.x ) ) ) );
  float close = 1. - smoothstep( .012, .11, across ), middle = 1. - smoothstep( .1, .9, across );
  float blades = ( texture2D( lawn, p * .71 ).r - .268 ) * close;
  float tufts = texture2D( lawn, mat2( .131, .086, -.086, .131 ) * p ).r - .268;
  float clumps = ( mottles( p * 5.3 + 11. ) - .5 ) * ( 1. - smoothstep( .03, .2, across ) );
  float patches = mottles( p * .55 ) - .5, fields = mottles( p * .043 + 3. ) - .5;
  float dry = smoothstep( .12, .45, fields + patches * .5 );
  vec3 c = base * mix( vec3( 1. ), vec3( 1.42, 1.08, 1.12 ), dry * .8 );
  // Clover grows in rounded, darker and bluer islands, white with flowers in places.
  float islands = mottles( p * .31 + 40. ) - .5 + patches * .3;
  float clover = smoothstep( .1, .16, islands ) * middle;
  c *= mix( vec3( 1. ), vec3( .8, .92, .88 ), clover );
  c *= clamp( 1. + blades * 2.5 + tufts * 1.35 * middle + clumps * .75 + patches * .42 * middle + fields * .28, .3, 2.1 );
  vec2 cell = floor( p * 23. ), inCell = fract( p * 23. ) - .5;
  float bloom = step( .93, hash21( cell ) ) * smoothstep( .26, .16, length( inCell - ( vec2( hash21( cell + 7. ), hash21( cell + 19. ) ) - .5 ) * .5 ) );
  c = mix( c, vec3( .4, .42, .33 ), bloom * smoothstep( .14, .24, islands ) * ( 1. - smoothstep( .01, .05, across ) ) * .8 );
  // The mower goes back and forth in wide, slightly bent bands.
  float mown = sin( dot( p, vec2( .83, .56 ) ) * 1.15 + fields * 26. );
  c *= 1. + .055 * clamp( mown * 2.5, -1., 1. ) * ( 1. - smoothstep( .5, 2.2, across ) );
  c = mix( vec3( dot( c, vec3( .3, .6, .1 ) ) ), c, .84 ) * grassTint;
  float bare = smoothstep( .42, .62, wear + patches * .55 + tufts * .5 );
  vec3 soil = soilColor( p, middle );
  // Where the baked lawn leans to brown, the grass is thin and the earth shows between it.
  float thin = smoothstep( .72, 1.05, base.r / max( base.g, .01 ) );
  // Elsewhere a few small spots are worn through.
  thin = max( thin, smoothstep( .27, .36, mottles( p * .19 + 71. ) - .5 + patches * .35 ) * .8 );
  bare = max( bare, thin * clamp( .36 + clumps * 1.6 + patches * .9 + tufts * 1.8 * middle, 0., .85 ) );
  relief += ( blades * .016 + clumps * .02 ) * ( 1. - bare );
  return mix( c, soil, bare );
}
// Paved or trodden ground: the picture says which it is and tints it, the grain comes from scans.
vec3 hardColor( vec2 p, vec3 tone, float px, inout float relief ) {
  float close = 1. - smoothstep( .03, .22, px );
  float level = dot( tone, vec3( .3, .6, .1 ) );
  float ragged = ( mottles( p * 1.7 + 3. ) - .5 ) * .035 * close;
  float crisp = mix( .035, .006, close );
  float loose = smoothstep( .165 - crisp, .165 + crisp, level + ragged );
  float earthy = smoothstep( .3 - crisp * 4., .3 + crisp * 4., ( tone.r - tone.b ) / max( level, .01 ) + ragged * 3. );
  float grain = textureTone( aggregate, p * .31, .51 ), broad = textureTone( aggregate, p * .047, .51 );
  float turned = textureTone( aggregate, mat2( .77, -.64, .64, .77 ) * p * .53, .51 );
  float stone = textureTone( castStone, p * .113, .49 );
  float cracks = textureTone( fractured, p * .13 + vec2( broad, stone ) * .2, .35 );
  vec3 paved = vec3( .094, .095, .098 ) * ( 1. + .22 * close ) * clamp( level / .1, .78, 1.4 )
    * clamp( 1. + ( grain * 2.2 + min( cracks + .1, 0. ) * .9 ) * close + broad * 1.1 + stone * .8, .45, 1.7 );
  vec3 gravel = vec3( .235, .226, .205 ) * clamp( level / .24, .8, 1.15 )
    * clamp( 1. + ( grain + turned ) * 1.9 * close + broad * 1.3 + stone * .8, .4, 1.8 );
  vec3 earth = vec3( .165, .128, .09 ) * clamp( level / .14, .75, 1.3 )
    * clamp( 1. + textureTone( aggregate, p * .83, .51 ) * 2.8 * close + stone * 1.3 + broad * 1.2, .4, 1.8 );
  relief += mix( grain, grain + turned, loose ) * .008 * close;
  return mix( mix( paved, gravel, loose ), earth, earthy );
}
`;

// The colour of the open ground at \`plane\`. Water lies in the openings it leaves out.
// Where something is drawn over all of it, covered is 1 and nothing is worked out.
export const landBody = `
 vec2 plane=groundPoint;
 float px=max(length(dFdx(plane)),length(dFdy(plane)));
 vec3 region=coverAt(plane);
 // No water lies beside a roadway.
 if(min(region.r,region.g)>.75&&region.b<-2.) discard;
 float ragged=(mottle(plane*3.1)-.5)*.22+(mottle(plane*9.)-.5)*.1;
 // Away from the streets nothing edges a lawn: it thins out into trodden earth.
 float open=1.-smoothstep(-1.3,-.7,region.g);
 float fray=(mottles(plane*2.6+17.)-.5)*.75+(mottles(plane*15.)-.5)*.55;
 float lawnEdge=region.r+.2*open+mix(ragged,fray,open)*(1.-smoothstep(.1,.6,px));
 float soft=max(.035,px*.6);
 float fringe=soft+.09*open;
 float grassy=smoothstep(-fringe,fringe,lawnEdge);
 vec3 rgb=diffuseColor.rgb;
 if(grassy<1.&&covered<1.){
   // Colours near a lawn are read a little away from it, clear of its green.
   vec2 slide=vec2(coverAt(plane+vec2(1.,0.)).r-coverAt(plane-vec2(1.,0.)).r,coverAt(plane+vec2(0.,1.)).r-coverAt(plane-vec2(0.,1.)).r);
   vec2 off=slide/max(length(slide),.2)*clamp(1.7+region.r,0.,1.7);
   vec3 tone=texture2D(map,mapSpot(plane-off)).rgb;
   rgb=hardColor(plane,tone,px,relief);
   float verge=open*smoothstep(-1.1,-.35,lawnEdge);
   rgb=mix(rgb,soilColor(plane,1.-smoothstep(.1,.9,px))*vec3(.74,.8,.88),verge);
 }
 if(grassy>0.&&covered<1.){
   float trodden=(1.-smoothstep(0.,.9,lawnEdge))*.42*max(smoothstep(.45,.75,mottle(plane*.11+7.)),open*.8);
   rgb=mix(rgb,lawnColor(plane,trodden,px,relief),grassy);
 }
 if(region.g>-.4&&covered<1.){
   // Beside water both distances are positive, and the lawn runs on to the bank.
   float blend=smoothstep(-soft,soft,region.g)*(1.-smoothstep(.1,.5,region.r));
   float bare=0.;
   float roadway=smoothstep(-soft,soft,region.b);
   vec3 tone=texture2D(map,mapSpot(plane)).rgb;
   vec3 way=mix(concreteColor(plane,plane.x*.8+plane.y*.6,0.,bare)*.78,asphaltColor(plane,bare)*clamp(dot(tone,vec3(.3,.6,.1))/.09,.75,1.3)*.82,roadway);
   // The curb throws a thin dark line along the gutter.
   way*=1.-.3*(1.-smoothstep(.08,.22+px,abs(region.b)))*step(.6,region.g);
   polish*=blend*roadway;
   rgb=mix(rgb,way,blend);
   relief=mix(relief,bare,blend);
 }
`;
