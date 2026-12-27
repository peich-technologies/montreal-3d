import * as T from "three";
import { smallCopy } from "./pictures.ts";
import { lightenShape } from "./uploads.ts";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { needled, type Plant } from "./growth.ts";
import { glsl, plantMaterial, thin } from "./leafage.ts";

// Each plant is photographed from six sides at four heights above the horizon.
const sides = 6,
  tiers = 4,
  lowest = 4,
  rise = 25;
const columns = 7,
  rows = 5;
export const capacity = columns * rows;

// The frame around a plant: half its width and height as seen from `up` (sine and cosine).
const frame = /* glsl */ `
vec2 frameOf( float radius, float height, float s, float c ) {
  return vec2( radius * 1.13, ( height * .5 * abs( c ) + radius * abs( s ) ) * 1.07 );
}`;

/**
 * Pictures of every plant, holding the light that reaches its leaves rather
 * than any finished shading, so a distant tree is lit like the near one.
 */
export function portraits(render: T.WebGLRenderer, phone: boolean) {
  const cell = phone ? 80 : 96,
    fine = 4;
  const [width, height] = [columns * sides * cell, rows * tiers * cell];
  let album: T.WebGLRenderTarget[] = [];
  const views = { slopes: { value: null as T.Texture | null }, tones: { value: null as T.Texture | null } };
  function clearAway() {
    for (const page of album) page.dispose();
    if (views.slopes.value instanceof T.ExternalTexture) views.slopes.value.dispose();
  }
  const place = {
    right: { value: new T.Vector3() },
    up: { value: new T.Vector3() },
    towards: { value: new T.Vector3() },
    size: { value: new T.Vector2() },
    stature: { value: new T.Vector3() },
  };
  const studio = (wood: boolean) =>
    new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      side: T.DoubleSide,
      uniforms: { ...place, map: { value: null }, thin: { value: 0 }, fade: { value: new T.Vector2() } },
      vertexShader: `
        in vec4 reach, light;
        uniform vec3 right, up, towards, stature;
        uniform vec2 size;
        out vec2 at;
        out vec4 lit;
        out vec3 seen;
        ${frame}
        void main() {
          at = uv;
          lit = light;
          vec3 p = position * stature.xyx + reach.xyz * ${wood ? "stature.z" : "1."} - vec3( 0., stature.y * .5, 0. );
          seen = vec3( dot( p, right ), dot( p, up ), dot( p, towards ) );
          float near = dot( p, towards ) / ( stature.x + stature.y );
          #ifdef USE_REVERSED_DEPTH_BUFFER
            near = .5 + .5 * near;
          #else
            near = - near;
          #endif
          gl_Position = vec4( vec2( dot( p, right ), dot( p, up ) ) / size, near, 1. );
        }`,
      fragmentShader: `
        in vec2 at;
        in vec4 lit;
        in vec3 seen;
        uniform sampler2D map;
        uniform float thin;
        uniform vec2 fade;
        layout( location = 0 ) out vec4 slope;
        layout( location = 1 ) out vec4 tone;
        void main() {
          vec4 s = vec4( .45, .5, 1., 1. );
          ${wood ? "" : "s = texture( map, at ); s.rgb /= max( s.a, .02 ); s.a *= smoothstep( fade.x, fade.y, abs( normalize( cross( dFdx( seen ), dFdy( seen ) ) ).z ) ) * max( 1., thin ); if ( s.a < mix( .4, .04 + .7 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), min( 1., thin ) ) ) discard;"}
          slope = vec4( lit.xyz * .4 + .5, 1. );
          tone = vec4( lit.w, s.r, s.b, s.g );
        }`,
    });
  const [foliage, timber] = [studio(false), studio(true)];
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera();
  const leaves = new T.Mesh(new T.BufferGeometry(), foliage),
    wood = new T.Mesh(new T.BufferGeometry(), timber);
  leaves.frustumCulled = wood.frustumCulled = false;
  scene.add(leaves, wood);
  const shrink = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: { large: { value: null }, corner: { value: new T.Vector2() } },
    vertexShader: "void main() { gl_Position = vec4( position.xy, 0., 1. ); }",
    fragmentShader: `
      uniform sampler2D large;
      uniform vec2 corner;
      out vec4 mean;
      void main() {
        ivec2 p = ivec2( gl_FragCoord.xy - corner ) * ${fine};
        mean = vec4( 0. );
        for ( int i = 0; i < ${fine}; i ++ ) for ( int j = 0; j < ${fine}; j ++ ) mean += texelFetch( large, p + ivec2( i, j ), 0 );
        mean /= ${fine * fine}.;
      }`,
  });
  const quad = new FullScreenQuad(shrink);
  /** Lets the chip make the programs by itself, where the first picture would wait for them. */
  async function prepare() {
    const sheet = new T.WebGLRenderTarget(1, 1, { count: 2 }),
      before = render.getRenderTarget();
    const print = new T.Mesh(new T.PlaneGeometry(), shrink);
    render.setRenderTarget(sheet);
    const made = [scene, print].map((o) => render.compileAsync(o, camera));
    render.setRenderTarget(before);
    await Promise.all(made);
    print.geometry.dispose();
    sheet.dispose();
  }

  /** Photographs plants into the album. `dress` gives the leaf sheet of each, or nothing for bare wood. */
  function shoot(list: Plant[], dress: (p: Plant) => { map: T.Texture; share: number; naked: boolean }) {
    clearAway();
    album = [2, 1].map(
      (anisotropy) =>
        new T.WebGLRenderTarget(width, height, {
          depthBuffer: false,
          minFilter: T.LinearMipmapLinearFilter,
          anisotropy,
        }),
    );
    // One height at a time.
    const big = new T.WebGLRenderTarget(sides * cell * fine, cell * fine, {
      count: 2,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    });
    const before = {
      target: render.getRenderTarget(),
      clear: render.autoClear,
      color: render.getClearColor(new T.Color()),
      alpha: render.getClearAlpha(),
    };
    render.autoClear = false;
    render.setClearColor(0, 0);
    list.forEach((plant, n) => {
      const { map, share, naked } = dress(plant);
      // The shoots of a bare larch are all that shows its cone.
      foliage.uniforms.thin.value = !naked ? 0 : plant.leaf === "larch" ? 2.4 : 1;
      if (needled(plant.leaf)) foliage.uniforms.fade.value.set(0.02, 0.14);
      else foliage.uniforms.fade.value.set(0.12, 0.45);
      for (const shape of [plant.near.leaves, plant.near.wood]) lightenShape(shape);
      leaves.geometry = plant.near.leaves;
      wood.geometry = plant.near.wood;
      foliage.uniforms.map.value = map;
      leaves.geometry.setDrawRange(0, Math.floor((leaves.geometry.index!.count * share) / 6) * 6);
      place.stature.value.set(plant.radius, plant.height, plant.trunk);
      for (let j = 0; j < tiers; j++) {
        big.viewport.set(0, 0, big.width, big.height);
        render.setRenderTarget(big);
        render.clear();
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2,
            e = T.MathUtils.degToRad(lowest + j * rise);
          const [s, c] = [Math.sin(e), Math.cos(e)];
          place.towards.value.set(c * Math.cos(a), s, c * Math.sin(a));
          place.right.value.set(Math.sin(a), 0, -Math.cos(a));
          place.up.value.crossVectors(place.towards.value, place.right.value);
          place.size.value.set(plant.radius * 1.13, (plant.height * 0.5 * c + plant.radius * s) * 1.07);
          big.viewport.set(i * cell * fine, 0, cell * fine, cell * fine);
          render.setRenderTarget(big);
          render.render(scene, camera);
        }
        const x = (n % columns) * sides * cell,
          y = (Math.floor(n / columns) * tiers + j) * cell;
        shrink.uniforms.corner.value.set(x, y);
        album.forEach((page, i) => {
          shrink.uniforms.large.value = big.textures[i];
          page.viewport.set(x, y, sides * cell, cell);
          // The smaller sizes are made once, after the last picture.
          page.texture.generateMipmaps = n === list.length - 1 && j === tiers - 1;
          render.setRenderTarget(page);
          quad.render(render);
        });
      }
      leaves.geometry.setDrawRange(0, Infinity);
    });
    big.dispose();
    // The tones are three numbers with no link between them, and a shared line would flatten the leaves.
    // Only the slopes make way for a smaller copy.
    const [slopes, tones] = album.map((page) => page.texture);
    const small = smallCopy(render, slopes, width, height);
    views.slopes.value = small ?? slopes;
    views.tones.value = tones;
    if (small) album.shift()!.dispose();
    render.setRenderTarget(before.target);
    render.autoClear = before.clear;
    render.setClearColor(before.color, before.alpha);
  }

  const looking = /* glsl */ `
  attribute vec3 page; // column and row in the album, and 1 for a plant that has no nearer version
  uniform vec4 sheet; // sides, tiers and the size of one page
  varying vec2 vIn;
  varying vec4 vPages; // the two sides and two tiers around this direction
  varying vec2 vBlend;
  varying vec2 vPage;
  ${frame}
  // Turns the square of the picture to face a direction and picks the nearest photographs.
  vec3 facing( vec3 d ) {
    float c = max( .001, length( d.xz ) );
    vec3 right = vec3( d.z, 0., - d.x ) / c, up = cross( d, right );
    vec2 size = frameOf( build.x, build.y, d.y, c );
    float a = cos( place.w ), b = sin( place.w );
    vec3 own = vec3( a * d.x - b * d.z, d.y, a * d.z + b * d.x );
    float side = fract( atan( own.z, own.x ) / 6.2831853 + 1. ) * ${sides}.;
    float tier = clamp( ( degrees( asin( clamp( d.y, -1., 1. ) ) ) - ${lowest}. ) / ${rise}., 0., ${tiers - 1}. - .001 );
    vPages = vec4( floor( side ), mod( floor( side ) + 1., ${sides}. ), floor( tier ), floor( tier ) + 1. );
    vBlend = vec2( fract( side ), fract( tier ) );
    vIn = position.xy * .5 + .5;
    vPage = page.xy;
    return right * position.x * size.x + up * position.y * size.y;
  }`;
  const reading = /* glsl */ `
  uniform sampler2D slopes, tones;
  varying vec2 vIn;
  varying vec4 vPages;
  varying vec2 vBlend, vPage;
  vec4 page( sampler2D book, vec2 leaf, vec2 dx, vec2 dy ) {
    const vec2 grid = vec2( ${sides}., ${tiers}. ), all = grid * vec2( ${columns}., ${rows}. );
    return textureGrad( book, ( vPage * grid + leaf + clamp( vIn, .012, .988 ) ) / all, dx / all, dy / all );
  }
  vec4 read( sampler2D book ) {
    vec2 dx = dFdx( vIn ), dy = dFdy( vIn );
    vec2 w = smoothstep( .15, .85, vBlend );
    return mix(
      mix( page( book, vPages.xz, dx, dy ), page( book, vPages.yz, dx, dy ), w.x ),
      mix( page( book, vPages.xw, dx, dy ), page( book, vPages.yw, dx, dy ), w.x ), w.y );
  }`;
  const picture = () => plantMaterial("picture", null, (shader) => {
    Object.assign(shader.uniforms, views);
    shader.vertexShader = glsl.swap(shader.vertexShader, {
      shadowmap_pars_vertex:
        "#include <shadowmap_pars_vertex>" + glsl.instance + looking + "\nvarying vec2 vTurn, vShown;",
      beginnormal_vertex: "vec3 objectNormal = vec3( 0., 1., 0. );",
      begin_vertex: `
        vec3 centre = place.xyz + leaned( vec3( 0., build.y * .5, 0. ), lean );
        float off = distance( cameraPosition, centre );
        vec3 flat_ = leaned( facing( leaned( ( cameraPosition - centre ) / off, - lean ) ), lean );
        // In front of whatever stands inside the crown, at the same place on the screen.
        vec3 transformed = mix( centre + flat_, cameraPosition, min( .5, build.x * .45 / off ) );
        vec3 real = centre + flat_;
        vTintA = tintA; vTintB = tintB; vOwn = .5;
        vTurn = vec2( cos( place.w ), sin( place.w ) );
        vLight = vec4( 0. );
        // How far this picture has taken over from the plant itself, and the share of leaves it has.
        vShown = vec2( max( page.z, smoothstep( middle.x, middle.y, farness( cameraPosition ) ) ), bark.w );`,
      project_vertex: `#include <project_vertex>
        #ifdef BARE
        bool other = bark.w > 0.;
        #else
        bool other = bark.w <= 0.;
        #endif
        if ( other || vShown.x <= 0. ) gl_Position = vec4( 2., 2., 2., 1. );`,
      shadowmap_vertex: `
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 s = sunWay();
        worldPosition.xyz = real + s * ( build.x * 1.15 * length( s.xz ) + build.y * .3 );
      #endif
      #include <shadowmap_vertex>`,
    });
    shader.fragmentShader = glsl.swap(shader.fragmentShader, {
      common: "#include <common>" + glsl.common + reading + "\nvarying vec2 vTurn, vShown;",
      lights_lambert_pars_fragment: "#include <lights_lambert_pars_fragment>" + glsl.leafLighting,
      map_fragment:
        /* glsl */ `
        vec4 slope = read( slopes ), tone = read( tones );
        float cover = slope.a;
        if ( cover < .02 ) discard;
        slope.rgb = ( slope.rgb / cover - .5 ) * 2.5;
        tone /= cover;
        vec4 sprayTone = vec4( tone.g, 0., 0., 1. );
        leafOwn = tone.a; leafWood = tone.b;
        #ifndef BARE
        // Leaves come and fall one after the other, by their own number.
        float turn = smoothstep( .28, .72, leafOwn );
        if ( leafWood < .5 ? turn >= min( vShown.x, vShown.y ) + step( 1., min( vShown.x, vShown.y ) ) : vShown.x < .5 ) discard;
        #endif
        slope.xz = vec2( vTurn.x * slope.x + vTurn.y * slope.z, vTurn.x * slope.z - vTurn.y * slope.x );
        leafLight = vec4( mat3( viewMatrix ) * slope.rgb, tone.r );
        #ifdef BARE
        leafWood = 1.;
        leafLight = mix( leafLight, vec4( 0., 0., 0., .85 ), .7 );
        diffuseColor.a = min( 1., 2. * vShown.x ) * min( 1., cover * ( 1.25 + .9 * smoothstep( 60., 300., length( vViewPosition ) ) ) );
        #else
        float soft = max( .1, fwidth( cover ) );
        diffuseColor.a = smoothstep( .38 - soft, .38 + soft, cover );
        #endif`,
      alphatest_fragment: glsl.leafColour + "if ( diffuseColor.a < .02 ) discard;",
      normal_fragment_begin:
        "vec3 normal = normalize( leafLight.xyz + .45 * viewMatrix[ 1 ].xyz ), nonPerturbedNormal = normal;",
    });
  });
  const material = picture(),
    bare = thin(picture());
  bare.defines = { BARE: "" };
  const shade = new T.ShaderMaterial({
    uniforms: views,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 place, build, bark;
      varying float vFull;
      ${glsl.leaning}
      ${looking}
      void main() {
        vFull = bark.w > 0. ? mix( .25, 1.12, bark.w ) : 1.12;
        vec3 d = normalize( vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) );
        vec3 p = place.xyz + leaned( vec3( 0., build.y * .5, 0. ) + facing( leaned( d, - lean ) ), lean );
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. );
      }`,
    fragmentShader: `
      ${reading}
      varying float vFull;
      void main() {
        // Partly covered spots let part of the sun through.
        float dots = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
        if ( read( slopes ).a * vFull < dots + .02 ) discard;
        gl_FragColor = vec4( 1. );
      }`,
  });
  return {
    prepare,
    shoot,
    material,
    bare,
    shade,
    dispose() {
      clearAway();
      for (const m of [foliage, timber, shrink, material, bare, shade]) m.dispose();
      quad.dispose();
    },
  };
}
export type Portraits = ReturnType<typeof portraits>;
/** Column and row of a plant in the album. */
export const pageOf = (n: number): [number, number] => [n % columns, Math.floor(n / columns)];
