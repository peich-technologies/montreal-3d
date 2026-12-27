/** Materials of the light layer. One for all buildings and decks, one for the ground of each tile, one for its trees. */
import * as T from "three";
import "../cityLights.ts";
import type { Shape } from "./shapes.ts";
import type { Tile } from "./tiles.ts";
import type { Plan } from "./shapes.ts";

/** Brick, stone, siding and glass, as light itself: `buildings.py` stores the number. */
const walls = [
  "#6d4439", "#7b5a49", "#624a41", "#978469", "#4b3c37", "#87847c", "#a19a8d", "#978369", "#aba087", "#b2afa5",
  "#4a4a4c", "#908d86", "#aaa79e", "#52636e", "#343b41", "#586b67", "#959a9c", "#846760", "#8c614a",
]; // prettier-ignore
const roofs = ["#7d7a73", "#4b4a49", "#c3c1ba", "#6a6865", "#66564a", "#3d3c3d", "#5f8a78", "#8b9092", "#55585c", "#9a958a"];
const list = (colours: string[]) =>
  colours.map((c) => new T.Color(c)).map(({ r, g, b }) => `vec3(${[r, g, b].map((v) => v.toFixed(4))})`).join();

const noise = /* glsl */ `
float dot2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float patchy( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3. - 2. * f );
  return mix( mix( dot2( i ), dot2( i + vec2( 1., 0. ) ), f.x ), mix( dot2( i + vec2( 0., 1. ) ), dot2( i + 1. ), f.x ), f.y );
}
`;

/**
 * Fronts drawn by the shader alone: windows, doors, shop windows, balconies and cornices, by the kind
 * of building, its storeys and the length of the wall.
 */
export function buildingLook(snow: { value: number }) {
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      `attribute vec4 look, run;
varying vec3 wallTone, roofTone;
varying vec4 cut, frame, own;
varying vec2 at_, flatAt;
const vec3 walls[ ${walls.length} ] = vec3[]( ${list(walls)} );
const vec3 roofs[ ${roofs.length} ] = vec3[]( ${list(roofs)} );
const vec3 decks[ 4 ] = vec3[]( vec3( .075 ), vec3( .08 ), vec3( .13, .115, .1 ), vec3( .3, .29, .27 ) );
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        float kind = mod( look.x, 16. ), faces = floor( look.x / 16. );
        float seed = fract( normal.w_ * .618034 );
        float wide = run.y * .1, tall = run.w * .1, up = run.z * .1 - 10.;
        at_ = vec2( run.x * .1, up );
        flatAt = ( modelMatrix * vec4( position, 1. ) ).xz;
        wallTone = walls[ int( look.y ) ] * ( .9 + .2 * fract( seed * 7.3 ) );
        roofTone = roofs[ int( look.z ) ] * ( .88 + .24 * fract( seed * 3.7 ) );
        // How wide a bay is, how high a storey, and half the size of a window in it.
        float street = step( 1.5, faces );
        vec4 plan = vec4( 2.5 + 1.1 * seed, 0., .5, .78 );
        if ( kind == 1. ) plan = vec4( 3.1 + .9 * seed, 0., .78, .62 );
        else if ( kind == 2. ) plan = vec4( 3.2 + .8 * seed, 0., .82, .68 );
        else if ( kind == 3. ) plan = vec4( 3.6 + .8 * seed, 0., 1.25, .82 );
        else if ( kind == 4. ) plan = vec4( 1.6 + 1.6 * step( .5, seed ), 0., .72 + .78 * step( .5, seed ), 1.15 - .35 * step( .5, seed ) );
        else if ( kind == 5. ) plan = vec4( 4.2, 0., .7, .6 );
        else if ( kind == 6. ) plan = vec4( 5.6, 0., 1.5, .55 );
        else if ( kind == 7. ) plan = vec4( 2.7, 0., .95, .98 );
        else if ( kind == 8. ) plan = vec4( 4.4, 0., .62, 2.1 );
        else if ( kind == 9. ) plan = vec4( 3.4, 0., .4, .4 );
        else if ( kind == 10. ) plan = vec4( 2.3 + .4 * seed, 0., .52, .92 );
        else if ( kind == 11. ) plan = vec4( 3.4, 0., .9, .7 );
        float floors = max( 1., look.w );
        // What is left for windows. The narrowest walls keep a little, as all light behind glass is divided by it.
        float room = max( .1, tall - .7 ), along = max( .1, wide - .7 );
        plan.y = room / floors;
        plan.w = min( plan.w, plan.y * .36 );
        float bays = max( 1., floor( along / plan.x ) );
        // A side wall has fewer windows, and one against a neighbour none.
        float open_ = faces < .5 || faces > 2.5 || wide < 1.7 || tall < 2.1 ? 0. : 1.;
        cut = vec4( along / bays, plan.y, bays, floors );
        frame = vec4( min( plan.z, cut.x * .47 ), plan.w, open_, street );
        own = vec4( kind, seed, tall, faces );
        if ( tall < .05 && faces < .5 ) {
          // Not a building but a bridge.
          own.w = 4.;
          wallTone = kind < 4. ? decks[ int( kind ) ] : vec3( .32, .31, .29 );
        }`,
      )
        // The fourth number of the normal is the building's own.
        .replace("normal.w_", "ownSeed");
    shader.vertexShader = shader.vertexShader.replace("attribute vec4 look, run;", "attribute vec4 look, run;\nattribute float ownSeed;");
    shader.fragmentShader =
      /* glsl */ `uniform float snow;
varying vec3 wallTone, roofTone;
varying vec4 cut, frame, own;
varying vec2 at_, flatAt;
vec3 seenIn = vec3( 0. );
vec2 within( vec2 p, vec2 reach, vec2 px ) { return clamp( ( min( p + px * .5, reach ) - max( p - px * .5, -reach ) ) / px, 0., 1. ); }
float box( vec2 p, vec2 reach, vec2 px ) { vec2 w = within( p, reach, px ); return w.x * w.y; }
${noise}` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          /* glsl */ `
        vec2 px = max( fwidth( at_ ), vec2( 1e-4 ) );
        float kind = floor( own.x + .5 ), seed = own.y, tall = own.z;
        if ( own.w > 3.5 ) diffuseColor.rgb = mix( wallTone, vec3( .74, .79, .85 ), snow * .5 * step( kind, 3.5 ) );
        else if ( own.w > 2.5 ) {
          float wide = length( fwidth( flatAt ) ), near = 1. - smoothstep( .15, 1.2, wide );
          vec2 p = flatAt * mat2( .87, .49, -.49, .87 );
          float worn = patchy( p * .13 ) * .6 + patchy( p * .41 ) * .4;
          float seam = smoothstep( .06 + wide, .0, abs( fract( p.x / 2. ) - .5 ) * 2. );
          diffuseColor.rgb = mix( roofTone * ( .78 + .36 * worn ) * ( 1. - .14 * seam * near ), vec3( .74, .79, .85 ), snow * .93 );
        } else {
          vec2 q = vec2( at_.x - .35, at_.y - .1 );
          vec2 cell = floor( q / cut.xy ), p = q - ( cell + .5 ) * cut.xy;
          float inside_ = step( 0., cell.x ) * step( cell.x + .5, cut.z ) * step( 0., cell.y ) * step( cell.y + .5, cut.w ) * frame.z;
          float dice = dot2( cell + seed * 61. ), column = dot2( vec2( cell.x, seed * 91. ) );
          float street = frame.w, ground_ = 1. - step( .5, cell.y );
          vec2 half_ = frame.xy;
          p.y += .04;
          float shown = inside_;
          float shop = 0., door = 0., rail = 0., slab = 0.;
          // Backs and sides have a window here and there.
          if ( street < .5 ) shown *= kind == 3. || kind == 4. || kind == 7. ? 1. : step( column, kind == 6. ? .25 : .62 );
          if ( kind == 6. ) shown *= step( cell.y, .5 ) * step( column, .7 ) + step( .5, cell.y );
          if ( kind == 9. ) shown *= street;
          if ( ground_ > .5 && street > .5 && inside_ > .5 ) {
            float middle = kind == 0. || kind == 1. || kind == 10. ? floor( seed * cut.z ) : floor( cut.z * .5 );
            bool shops = kind == 5. || kind == 10. && seed > .45 || kind == 4. || kind == 2. && seed > .8;
            if ( kind == 9. || kind == 6. && column < .4 || kind == 1. && cut.z > 2.5 && abs( cell.x - ( middle < 1. ? cut.z - 1. : 0. ) ) < .5 && seed > .3 ) {
              // A door for cars or lorries.
              half_ = vec2( min( cut.x * .46, 1.45 ), min( cut.y * .42, kind == 6. ? 1.9 : 1.08 ) );
              p.y += cut.y * .5 - half_.y - .06;
              door = 2.;
            } else if ( abs( cell.x - middle ) < .5 ) {
              half_ = vec2( min( .5 + .4 * step( 2., kind ) * step( .5, abs( kind - 10. ) ), cut.x * .45 ), min( 1.08, cut.y * .44 ) );
              p.y += cut.y * .5 - half_.y - .06;
              door = 1.;
            } else if ( shops ) {
              half_ = vec2( cut.x * .47, min( 1.3, cut.y * .38 ) );
              p.y += cut.y * .5 - half_.y - .5;
              shop = 1.;
            }
            shown = 1.;
          }
          // The glass lies deeper than the wall, so the eye sees one cheek of the opening.
          vec3 view_ = normalize( vViewPosition );
          vec3 n_ = normalize( vNormal );
          vec3 upward = ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz;
          vec3 aside = cross( upward, n_ );
          vec2 deepAt = p - .12 * vec2( dot( view_, aside ), dot( view_, upward ) ) / max( abs( dot( view_, n_ ) ), .12 );
          float open_ = box( p, half_, px ), deep = box( deepAt, half_, px );
          float sash = box( deepAt, half_ - .06, px );
          if ( door < .5 && kind != 4. ) {
            sash *= 1. - within( deepAt - vec2( 0., .05 ), vec2( .028 ), px ).y * step( .5, abs( kind - 3. ) );
            if ( half_.x > .7 ) sash *= 1. - within( deepAt, vec2( .028 ), px ).x;
          }
          float surround = box( p, half_ + .08, px );
          float sill = box( p + vec2( 0., half_.y + .05 ), vec2( half_.x + .12, .05 ), px );
          float lintel = box( p - vec2( 0., half_.y + .1 ), vec2( half_.x + .16, .1 ), px );
          vec3 glass = mix( vec3( .03, .04, .05 ), vec3( .12, .15, .18 ), smoothstep( -1., 1., deepAt.y ) );
          if ( kind == 4. ) glass = mix( glass, wallTone * .5 + vec3( .02, .03, .04 ), .45 );
          else if ( shop < .5 ) glass = mix( glass, vec3( .34, .33, .3 ), step( .62, dice ) * smoothstep( -px.y, px.y, deepAt.y - half_.y * ( 3. - 4. * dice ) ) );
          vec3 leaf = mix( vec3( .16, .09, .05 ), mix( vec3( .05, .09, .07 ), vec3( .3, .29, .27 ), step( .5, fract( seed * 13. ) ) ), step( .4, fract( seed * 5. ) ) );
          if ( door > 1.5 ) glass = mix( vec3( .42, .41, .39 ), vec3( .24, .2, .16 ), step( .5, fract( seed * 9. ) ) ) * ( .86 + .14 * step( .12, fract( deepAt.y * 2. ) ) );
          else if ( door > .5 ) glass = mix( leaf, glass, box( deepAt - vec2( 0., .35 ), vec2( half_.x * .55, .45 ), px ) );
          if ( nightNow.y > 0. && door < 1.5 ) {
            float blur = smoothstep( .5, 1.1, max( px.x / cut.x, px.y / cut.y ) );
            vec3 lit = vec3( 0. );
            if ( shop > .5 ) lit = vec3( 1., .84, .62 ) * ( .25 + .75 * shopOpen( seed ) ) * .8;
            else if ( kind >= 4. && kind <= 8. ) lit = vec3( .95, .9, .75 ) * .55 * step( dot2( cell.yx + seed ), nightNow.z > 7. && nightNow.z < 21. ? .5 : .1 );
            else {
              vec4 home = homeLight( vec2( floor( cell.x * .5 ) + floor( seed * 997. ), cell.y + floor( seed * 131. ) ), cell.x );
              lit = home.rgb * mix( .55, .3, step( .2, glass.r ) ) + home.a * screenBlue * .16;
            }
            seenIn = mix( lit * sash * deep * open_ * shown, vec3( 1., .62, .32 ) * .018 * nightNow.y * inside_, blur );
          }
          float tone = .88 + .24 * patchy( vec2( at_.x * .4 + seed * 50., at_.y * .7 ) );
          float close_ = 1. - smoothstep( .02, .09, px.y );
          vec3 wall = wallTone * tone;
          // Courses of brick, for those who stand before them.
          if ( close_ > 0. && kind != 4. && kind != 6. ) {
            float row = floor( at_.y / .075 );
            vec2 brick = vec2( at_.x / .22 + .5 * mod( row, 2. ), at_.y / .075 );
            vec2 joint = smoothstep( vec2( .0 ), vec2( .05, .14 ), min( fract( brick ), 1. - fract( brick ) ) );
            wall *= mix( 1., ( .9 + .2 * dot2( floor( brick ) ) ) * ( .8 + .2 * joint.x * joint.y ), close_ );
          }
          vec3 stone = mix( vec3( .4, .385, .35 ), wallTone, kind == 0. || kind == 10. ? .25 : .7 );
          vec3 front = mix( wall, stone, .8 * max( max( lintel, sill ), surround ) * step( door, 1.5 ) );
          vec3 cheek = mix( stone * .6, stone * .3, step( half_.y, deepAt.y ) );
          vec3 room_ = mix( cheek, mix( vec3( .42, .42, .4 ), glass, max( sash, step( .5, door ) ) ), deep );
          vec2 share = clamp( half_ * 2. / cut.xy, 0., 1. );
          float far_ = smoothstep( .5, 1.1, max( px.x / cut.x, px.y / cut.y ) );
          vec3 plain = mix( wall, vec3( .12, .13, .14 ), share.x * share.y * ( street > .5 || kind > 2. ? 1. : .6 ) );
          diffuseColor.rgb = mix( wall, mix( mix( front, room_, open_ * shown ), plain, far_ ), max( shown, far_ * inside_ ) );
          if ( street > .5 && frame.z > .5 ) {
            // Balconies: a slab and a rail before every other bay of the upper storeys.
            bool some = kind == 0. && cut.w > 1.5 && cut.w < 4.5 && seed > .25 && column < .6 || kind == 2. && column < .5 || kind == 3. && column < .72;
            if ( some && cell.y > .5 && inside_ > .5 ) {
              float foot = q.y - cell.y * cut.y;
              slab = within( vec2( foot - .06 ), vec2( .09 ), px ).y;
              rail = within( vec2( foot - .62 ), vec2( .48 ), px ).y * ( kind == 0. ? .55 * ( .4 + .6 * step( .72, fract( at_.x / .13 ) ) ) : .8 );
              vec3 iron = kind == 0. ? vec3( .035 ) : mix( vec3( .45, .44, .42 ), vec3( .16, .2, .22 ), step( .5, seed ) );
              diffuseColor.rgb = mix( mix( diffuseColor.rgb, iron, rail * mix( 1., .6, far_ ) ), vec3( .3, .29, .27 ), slab * mix( 1., .4, far_ ) );
            }
            // A cornice along the top of old fronts, and the sign over shop windows.
            if ( kind == 0. || kind == 10. ) {
              float top = within( vec2( tall - .32 - at_.y ), vec2( .24 ), px ).y;
              float under = within( vec2( tall - .66 - at_.y ), vec2( .08 ), px ).y;
              diffuseColor.rgb = mix( diffuseColor.rgb, stone * .9, top * step( .3, fract( seed * 11. ) ) ) * ( 1. - .45 * under );
            }
            if ( kind == 5. ) {
              float sign_ = within( vec2( min( cut.y, 4.2 ) - .45 - at_.y ), vec2( .38 ), px ).y;
              vec3 paint_ = .5 + .5 * cos( 6.28318 * ( floor( at_.x / 9. ) * .37 + seed + vec3( 0., .33, .67 ) ) );
              diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( .3 ), paint_ * .4, .6 ), sign_ );
            }
          }
          if ( kind == 4. ) diffuseColor.rgb = mix( diffuseColor.rgb, wallTone * .9, .3 * within( vec2( q.y - cell.y * cut.y ), vec2( .3 ), px ).y );
          diffuseColor.rgb *= .72 + .28 * smoothstep( -.2, 1.1, at_.y );
        }`,
        )
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += seenIn;");
  };
  return material;
}

/** A shape of `bodies` or `decks` as three.js holds it. The mesh takes `shape.scale`. */
export function geometryOf(shape: Shape) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.InterleavedBufferAttribute(new T.InterleavedBuffer(shape.position, 4), 3, 0));
  const facing = new T.InterleavedBuffer(shape.normal, 4);
  geometry.setAttribute("normal", new T.InterleavedBufferAttribute(facing, 3, 0, true));
  if (shape.look) {
    geometry.setAttribute("ownSeed", new T.InterleavedBufferAttribute(facing, 1, 3));
    geometry.setAttribute("look", new T.BufferAttribute(shape.look, 4));
    geometry.setAttribute("run", new T.BufferAttribute(shape.run!, 4));
  }
  geometry.setIndex(new T.BufferAttribute(shape.index, 1));
  return geometry;
}

/** The colours of the ground, sharpened from the small picture that `paint` makes. */
export function groundLook(cover: T.Texture, { size }: Plan, snow: { value: number }, leaves?: T.Texture) {
  const material = new T.MeshLambertMaterial();
  // three.js tells programs apart by the text of the function below, which is the same with and without leaves.
  material.customProgramCacheKey = () => (leaves ? "ground under leaves" : "ground");
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      cover: { value: cover },
      leaves: { value: leaves ?? null },
      extent: { value: new T.Vector2(...size) },
      snow,
    });
    shader.vertexShader =
      "varying vec2 spot, place;\nuniform vec2 extent;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nspot = ( position * mat3( modelMatrix ) ).xz / extent;\nplace = ( modelMatrix * vec4( position, 1. ) ).xz;",
      );
    shader.fragmentShader =
      /* glsl */ `uniform sampler2D cover, leaves;
uniform float snow;
uniform vec2 extent;
varying vec2 spot, place;
float wet = 0.;
${noise}` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
        vec2 grain = vec2( textureSize( cover, 0 ) );
        float pixel = max( length( fwidth( place ) ), 1e-4 ), texel = extent.x / grain.x;
        vec3 c = texture2D( cover, spot ).rgb;
        // As sharp as the screen where a point of the picture is larger than a pixel.
        float soft = clamp( .7 * pixel / texel, .02, 1. );
        c = clamp( ( c - .5 ) / soft + .5, 0., 1. );
        vec3 o = 1. - c;
        float yard = o.r * o.g * o.b, road = c.r * o.g * o.b, walk = o.r * c.g * o.b, paved = o.r * o.g * c.b;
        float park = o.r * c.g * c.b, bare = c.r * o.g * c.b, path = c.r * c.g * o.b;
        wet = c.r * c.g * c.b;
        float near = 1. - smoothstep( .3, 2.5, pixel );
        // Turned, so that the squares of the noise do not weave a cloth.
        vec2 turned = place * mat2( .8, .6, -.6, .8 );
        float broad = patchy( place * .021 ) * .6 + patchy( place * .09 ) * .4, fine = .3 + .4 * ( patchy( turned * .9 ) * .5 + patchy( place * 3.1 ) * .5 );
        vec3 grass = mix( vec3( .066, .084, .032 ), vec3( .1, .108, .048 ), broad ) * mix( 1., .75 + .5 * fine, near );
        // Between houses lie lawns, drives, sheds and what grows.
        float worn = smoothstep( .35, .8, patchy( turned * .16 + 7. ) * .6 + patchy( place * .047 ) * .4 );
        vec3 garden = mix( grass * .92, vec3( .16, .15, .135 ) * mix( 1., .85 + .3 * fine, near ), .5 * worn );
        vec3 asphalt = vec3( .066, .066, .069 ) * ( .85 + .3 * broad ) * mix( 1., .85 + .3 * fine, near );
        vec3 slab = vec3( .3, .29, .27 ) * ( .88 + .2 * broad ) * mix( 1., .92 + .16 * fine, near );
        vec3 tone = yard * garden + road * asphalt + walk * slab + paved * ( asphalt * 1.35 + .012 ) + park * grass * 1.04 + bare * vec3( .25, .225, .185 ) * ( .8 + .3 * fine ) + path * vec3( .22, .205, .18 );
        ${leaves ? "tone = mix( tone, vec3( .018, .028, .008 ) * ( .7 + .6 * patchy( place * .12 ) ), ( 1. - snow ) * ( 1. - wet ) * .85 * smoothstep( .05, .8, texture2D( leaves, spot ).r ) );" : ""}
        // Ploughs clear the streets and the sidewalks, and leave a little of it.
        float cleared = road * .86 + walk * .6 + paved * .7;
        vec3 white = vec3( .72, .77, .84 ) * ( .93 + .1 * broad );
        tone = mix( tone, mix( white, tone * .9 + .05, cleared ), snow * .95 );
        ${leaves ? "tone = mix( tone, vec3( .2, .18, .165 ), snow * ( 1. - wet ) * .5 * smoothstep( .1, .9, texture2D( leaves, spot ).r ) );" : ""}
        diffuseColor.rgb = mix( tone, mix( vec3( .02, .03, .032 ), vec3( .55, .6, .66 ), snow * .8 ), wet );`,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `vec3 eye_ = normalize( vViewPosition );
          float grazing = pow( 1. - abs( dot( eye_, normalize( ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz ) ) ), 4. );
          float ripple = .92 + .08 * sin( place.x * .021 + 3. * sin( place.y * .013 ) ) * sin( place.y * .027 + 2. * sin( place.x * .017 ) );
          outgoingLight += wet * ( 1. - .75 * snow ) * dayNow.rgb * mix( vec3( .045, .075, .085 ), vec3( .5, .62, .74 ), grazing ) * ripple;
          #include <opaque_fragment>`,
        );
  };
  return material;
}

/** Half the width of a trunk, in widths of its crown. */
const trunk = 0.022;

/** A crown that every tree of a tile shares, and the trunk below it. */
export function crowns(tile: Tile, level: (x: number, z: number) => number, snow: { value: number }, stands: (home: number) => boolean, every = 1) {
  const round = new T.IcosahedronGeometry(0.5, 1);
  const p = round.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    // The same corner always moves the same way, so the crown stays closed.
    const f = 0.86 + 0.28 * Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 23.1));
    p.setXYZ(i, x * f, y * f, z * f);
  }
  // Lit as a ball, so that the few faces do not show.
  const facing: number[] = [];
  for (let i = 0; i < p.count; i++) facing.push(...new T.Vector3().fromBufferAttribute(p, i).normalize().toArray());
  const spots = [...(p.array as Float32Array)];
  // The trunk: three faces, thin enough that the shader knows them by that.
  const corner = (k: number) => [trunk * Math.sin((k * Math.PI * 2) / 3), trunk * Math.cos((k * Math.PI * 2) / 3)];
  for (let k = 0; k < 3; k++) {
    const [[ax, az], [bx, bz]] = [corner(k), corner(k + 1)];
    for (const [x, y, z] of [[ax, -0.95, az], [bx, -0.95, bz], [bx, 0, bz], [ax, -0.95, az], [bx, 0, bz], [ax, 0, az]]) {
      spots.push(x, y, z);
      facing.push((ax + bx) / trunk, 0, (az + bz) / trunk);
    }
  }
  round.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  round.setAttribute("normal", new T.Float32BufferAttribute(facing, 3));
  round.deleteAttribute("uv");
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader = "varying vec3 leaf; varying float over, wood;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        leaf = ( instanceMatrix * vec4( position, 1. ) ).xyz;
        over = normal.y;
        wood = 1. - step( ${(trunk * 1.5).toFixed(3)}, length( position.xz ) );`,
      );
    shader.fragmentShader =
      `uniform float snow; varying vec3 leaf; varying float over, wood;\n${noise}` +
      shader.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>
          float leaves_ = patchy( leaf.xz * 1.1 + leaf.y * .7 ) * .5 + patchy( leaf.xy * 2.9 + leaf.z ) * .5;
          bool trunk = wood > .99;
          // Twigs stand out of the round edge, and the sky shows between them.
          float edge = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
          float close_ = 1. - smoothstep( .1, .5, length( fwidth( leaf ) ) );
          if ( ! trunk && close_ > 0. && patchy( leaf.xy * 5.3 + leaf.zx * 3.1 ) * .7 > edge * 1.6 + 1. - close_ ) discard;
          // Bare branches let two thirds of the light through: twigs close by, a haze from afar.
          float bare = snow * step( diffuseColor.b, .5 );
          if ( ! trunk && bare > .5 ) {
            vec3 thread = vec3( patchy( leaf.xy * 1.1 + leaf.z ), patchy( leaf.zy * 2.3 + leaf.x * .8 ), patchy( leaf.xz * 4.3 + leaf.y * 3. ) );
            // How far off the middle of a twig lies, in metres.
            vec3 off = abs( thread - .5 ) * length( fwidth( leaf ) ) / max( fwidth( thread ), 1e-5 );
            float twig = min( off.x * .5, min( off.y, off.z * 1.6 ) );
            float haze = fract( 52.98 * fract( dot( gl_FragCoord.xy, vec2( .0671, .00584 ) ) ) );
            if ( close_ > .5 ? twig > .035 : haze > .2 + .3 * leaves_ ) discard;
          }
          vec3 green = mix( vec3( .026, .042, .014 ), vec3( .068, .088, .03 ), leaves_ ) * diffuseColor.g;
          if ( diffuseColor.b > .5 ) green = mix( vec3( .02, .04, .022 ), vec3( .05, .075, .045 ), leaves_ );
          diffuseColor.rgb = mix( mix( green, vec3( .16, .14, .125 ), bare ), vec3( .7, .75, .82 ), snow * step( .5, diffuseColor.b ) * .6 * smoothstep( .2, .7, over ) );
          if ( trunk ) diffuseColor.rgb = vec3( .085, .068, .055 );
          else diffuseColor.rgb *= .72 + .28 * smoothstep( -.9, .6, over );`);
  };
  const mesh = new T.InstancedMesh(round, material, Math.ceil(tile.treeX.length / every));
  const m = new T.Matrix4(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    tone = new T.Color();
  let many = 0;
  for (let i = 0; i < tile.treeX.length; i += every) {
    if (!stands(tile.treeHome[i])) continue;
    const x = tile.treeX[i] / 10,
      z = tile.treeZ[i] / 10,
      tall = tile.treeTall[i] / 5,
      conifer = tile.treeKind[i] & 1;
    const wide = conifer ? tall * 0.42 : Math.min(tall * 0.72, 11);
    const high = tall * (conifer ? 0.92 : 0.74);
    turn.setFromAxisAngle(up, (x * 7 + z * 3) % 6.283);
    m.compose(new T.Vector3(x, level(x, z) + tall - high / 2, z), turn, new T.Vector3(wide, high, wide));
    mesh.setMatrixAt(many, m);
    mesh.setColorAt(many++, tone.setRGB(1, 0.8 + 0.4 * Math.abs(Math.sin(x * 1.3 + z)), conifer));
  }
  mesh.count = many;
  mesh.computeBoundingSphere();
  return mesh;
}
