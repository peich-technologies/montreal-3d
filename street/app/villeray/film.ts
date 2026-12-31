import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { countsDown, lensDepths } from "./depths.ts";

const vertexShader = `
varying vec2 at, here;
void main() {
  at = here = uv;
  gl_Position = vec4( position.xy, 0., 1. );
}`;
// Opens up in the shade and closes in the sun, as a camera pointed there would.
const meteredVertexShader = `
uniform sampler2D brightness;
uniform float adapt, coarse;
varying vec2 at;
varying float metered;
void main() {
  at = uv;
  float sum = 0.;
  for ( int i = 0; i < 9; i ++ ) {
    vec2 spot = vec2( .22 + .28 * float( i % 3 ), .2 + .22 * float( i / 3 ) );
    sum += log2( textureLod( brightness, spot, coarse ).r + .001 );
  }
  metered = clamp( pow( .4 / exp2( sum / 9. ), adapt ), .8, 1.9 );
  gl_Position = vec4( position.xy, 0., 1. );
}`;
const depthTools = `
uniform sampler2D depth;
// The lens: how far a point of the picture lies from the axis a metre away, and its depth.
uniform vec4 lens;
uniform vec2 lensDepth;
// The depth where nothing was drawn.
uniform float none;
// The share of the sheet that the picture fills, and where the last pixel of it lies.
uniform vec2 part, rim;
vec2 inPart( vec2 uv ) { return min( uv, rim ) * part; }
float away( vec2 uv ) {
  return 1. / ( textureLod( depth, inPart( uv ), 0. ).r * lensDepth.x + lensDepth.y );
}
vec3 viewPoint( vec2 uv ) {
  return vec3( ( uv * 2. - 1. ) * lens.xy + lens.zw, -1. ) * away( uv );
}`;

// Less than a shade of noise keeps smooth skies from showing steps.
const grain =
  "( ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) / 255. )";

// Frames averaged into a still picture.
const still = 28;

/** The colour, depth and history buffers hold the full canvas even on a less detailed frame. */
export function pixelRatio(width: number, height: number, density: number, phone: boolean) {
  const budget = phone ? 900_000 : 2_400_000;
  return Math.min(density, phone ? 1.65 : 2, Math.sqrt(budget / (width * height)));
}

/** The viewport limits drawing. The scissor also limits the clear and the copy of the four samples. */
export function frameArea(sheet: T.WebGLRenderTarget, width: number, height: number) {
  sheet.viewport.set(0, 0, width, height);
  sheet.scissor.copy(sheet.viewport);
  sheet.scissorTest = width < sheet.width || height < sheet.height;
}

// Shares of the full resolution for a moving camera, from fast machines to slow ones. The steps
// are too small to see one happen.
export const sharpness = [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.65, 0.6, 0.55];

/** Width below which a line is too fine to draw, in pixels of the full canvas. */
export function detailAt(step: number, moving: boolean, street: boolean) {
  if (!moving) return 0.2;
  if (!street) return 0.5;
  // At the wheel and on foot a smaller frame can spare up to four fifths of a pixel.
  const scale = sharpness[step];
  return Math.min(0.8, 1.5 - scale) / scale;
}

/** Last step with at least one sample per point of the screen. */
export const fullCoverage = (density: number) => Math.max(0, sharpness.findLastIndex((share) => share * density >= 1));

/**
 * How far a moving picture gives up resolution to stay smooth: a step from 0 to `steps` - 1.
 * A frame is meant to last `span` milliseconds. When one step less does not help, two follow.
 * It tries for a sharper one after a second of mostly even frames, and waits twice as long each
 * time that proves too much. Frames that are late because the page itself was `busy` for so many
 * milliseconds cost no resolution, as fewer pixels would not bring them sooner.
 */
export function pacing(steps: number) {
  let step = 0,
    last = 0,
    slow = 0,
    even = 0,
    patience = 60,
    tried = 0,
    // Frames since the last step down.
    calm = 99;
  return (now: number, travelling: boolean, busy = 0, span = 1000 / 60, limit = steps - 1) => {
    const spent = now - last;
    const measured = travelling && last > 0 && spent < 400;
    last = travelling ? now : 0;
    if (!measured) return step;
    calm++;
    // A fast screen is no reason to ask for more than sixty a second.
    const late = spent > Math.max(span, 1000 / 60) * 1.44;
    // On a phone, a steady thirty is enough to keep, or recover, one sample per screen point.
    const holdsThirty = spent <= 36;
    if (late && busy < spent * 0.6 && (step < limit || !holdsThirty)) slow++;
    else slow = Math.max(0, slow - 0.25);
    if (!late || (step > limit && holdsThirty)) even++;
    else even = Math.max(0, even - 2);
    if (slow > 4) {
      if (step < steps - 1) {
        // The step just tried was one too many.
        if (step < tried) patience = Math.min(960, patience * 2);
        step = Math.min(step < limit ? limit : steps - 1, step + (calm < 12 ? 2 : 1));
        calm = 0;
      }
      slow = 0;
    } else if (even >= patience) {
      even = 0;
      // The step last tried has held.
      if (step < tried) patience = Math.max(60, patience / 2);
      tried = step;
      if (step) step--;
    }
    return step;
  };
}

/**
 * Develops each frame like a photograph: corners darken, distance takes the
 * colour of the air, and highlights roll off. While the camera rests, frames
 * with slightly different samples average into a clean picture.
 */
export function film(render: T.WebGLRenderer, phone: boolean) {
  const size = new T.Vector2(),
    down = countsDown(render);
  const plain = { type: T.HalfFloatType, depthBuffer: false } as const;
  // Half the memory of half floats, where the chip can draw into it.
  const compact = render.extensions.has("EXT_color_buffer_float")
    ? ({ format: T.RGBFormat, type: T.UnsignedInt101111Type } as const)
    : ({ type: T.HalfFloatType } as const);
  const picture = new T.WebGLRenderTarget(1, 1, {
    ...compact,
    samples: 4,
  });
  picture.depthTexture = new T.DepthTexture(1, 1, down ? T.FloatType : T.UnsignedIntType);
  // How open each corner is, and how far away it lies.
  const corners = new T.WebGLRenderTarget(1, 1, {
    ...plain,
    format: T.RGFormat,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  // How bright the picture is in square patches, from which the coarser levels are averaged.
  const brightness = new T.WebGLRenderTarget(1, 1, {
    ...plain,
    format: T.RedFormat,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  // The picture as it will be shown. Ten bits of each colour are enough for the few frames a phone averages.
  // three.js knows no name for them, and passes on the chip's own.
  const finished = phone
    ? { ...plain, internalFormat: "RGB10_A2" as const, type: "UNSIGNED_INT_2_10_10_10_REV" as unknown as T.TextureDataType }
    : plain;
  let past = new T.WebGLRenderTarget(1, 1, finished),
    next = new T.WebGLRenderTarget(1, 1, finished);
  const shared = {
    depth: { value: picture.depthTexture },
    part: { value: new T.Vector2(1, 1) },
    rim: { value: new T.Vector2(1, 1) },
    lens: { value: new T.Vector4() },
    lensDepth: { value: new T.Vector2() },
    none: { value: down ? 0 : 1 },
  };
  const pass = (
    uniforms: Record<string, T.IUniform>,
    fragmentShader: string,
    vertex = vertexShader,
  ) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  const metering = pass(
    { picture: { value: picture.texture }, part: shared.part, rim: shared.rim, size: { value: new T.Vector2() } },
    `
    uniform sampler2D picture;
    uniform vec2 part, rim, size;
    void main() {
      vec3 sum = vec3( 0. );
      const int many = 16;
      for ( int i = 0; i < many; i ++ ) for ( int j = 0; j < many; j ++ ) {
        vec2 uv = ( gl_FragCoord.xy - .5 + ( vec2( i, j ) + .5 ) / float( many ) ) / size;
        // The sun flashing off a dented door for one frame must not dim the whole picture.
        sum += clamp( textureLod( picture, min( uv, rim ) * part, 0. ).rgb, 0., 12. );
      }
      float mean = dot( sum, vec3( .2126, .7152, .0722 ) ) / float( many * many );
      // A point that is no number must not decide over the whole picture.
      gl_FragColor = vec4( mean >= 0. && mean < 60000. ? mean : .1 );
    }`,
  );
  const occlusion = pass(
    {
      ...shared,
      reach: { value: 1.5 },
      span: { value: 1 },
      turn: { value: 0 },
      texel: { value: new T.Vector2() },
    },
    `
    uniform float reach, span, turn;
    uniform vec2 texel;
    varying vec2 here;
    ${depthTools}
    vec2 centre( vec2 uv ) { return ( floor( uv / texel ) + .5 ) * texel; }
    void main() {
      vec2 at = centre( here );
      if ( textureLod( depth, inPart( at ), 0. ).r == none ) { gl_FragColor = vec4( 1., -60000., 0., 1. ); return; }
      vec3 p = viewPoint( at );
      float z = p.z;
      vec3 r = viewPoint( at + vec2( texel.x, 0. ) ) - p, l = p - viewPoint( at - vec2( texel.x, 0. ) );
      vec3 u = viewPoint( at + vec2( 0., texel.y ) ) - p, d = p - viewPoint( at - vec2( 0., texel.y ) );
      vec3 n = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
      p += n * .002 * -p.z;
      float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn );
      float radius = min( .12, reach * span / -p.z );
      float hidden = 0., tight = 0.;
      const int count = 16;
      for ( int i = 0; i < count; i ++ ) {
        float f = ( float( i ) + noise ) / float( count );
        float a = 6.2831853 * ( noise + float( i ) * .381966 );
        // Every other look goes no further than a hand or two, where things touch.
        bool nearby = i % 2 == 1;
        float within = nearby ? reach * .2 : reach;
        vec2 uv = at + vec2( cos( a ), sin( a ) * texel.y / texel.x ) * max( radius * f * within / reach, nearby ? texel.x * 1.5 : 0. );
        vec3 v = viewPoint( centre( uv ) ) - p;
        float far = length( v );
        float shut = max( 0., dot( n, v ) / ( far + .0001 ) - .06 ) * smoothstep( within * 1.6, within * .5, far );
        if ( nearby ) tight += shut; else hidden += shut;
      }
      float open = clamp( 1. - 3.5 * hidden / float( count ), 0., 1. ) * clamp( 1. - 2.2 * tight / float( count ), 0., 1. );
      gl_FragColor = vec4( open, z, 0., 1. );
    }`,
  );
  const develop = pass(
    {
      ...shared,
      picture: { value: picture.texture },
      brightness: { value: brightness.texture },
      coarse: { value: 0 },
      corners: { value: corners.texture },
      cornerPart: { value: new T.Vector2(1, 1) },
      before: { value: past.texture },
      weight: { value: 1 },
      grain: { value: 0 },
      half_: { value: new T.Vector2() },
      toWorld: { value: new T.Matrix3() },
      sunWay: { value: new T.Vector3() },
      air: { value: new T.Color() },
      glow: { value: new T.Color() },
      hazeNear: { value: 100 },
      hazeFar: { value: 1000 },
      thick: { value: 1 },
      exposure: { value: 1 },
      adapt: { value: 0 },
      white: { value: new T.Vector3(1, 1, 1) },
      vivid: { value: 1.45 },
      // How far the camera went since the last frame, and the car that goes along with it.
      went: { value: new T.Vector3() },
      along: { value: new T.Vector3() },
      rush: { value: 0 },
      // A pixel of the picture, and whether the edges in it still need smoothing.
      dot_: { value: new T.Vector2() },
      stepped: { value: false },
    },
    `
    uniform sampler2D picture, corners, before;
    uniform vec2 dot_;
    uniform bool stepped;
    uniform float weight, grain, hazeNear, hazeFar, thick, exposure, vivid;
    uniform vec3 white;
    uniform vec2 half_, cornerPart;
    uniform mat3 toWorld;
    uniform vec3 went, along;
    uniform float rush;
    uniform vec3 sunWay, air, glow;
    varying vec2 at;
    varying float metered;
    ${depthTools}
    float cornerShade( float z ) {
      float sum = 0., total = 0.;
      for ( int i = -1; i <= 2; i ++ ) for ( int j = -1; j <= 2; j ++ ) {
        vec2 uv = clamp( at + ( vec2( i, j ) - .5 ) * half_, half_ * .5, 1. - half_ * .5 );
        vec2 corner = textureLod( corners, uv * cornerPart, 0. ).rg;
        float w = 1. / ( .02 * -z + abs( corner.g - z ) );
        sum += w * corner.r;
        total += w;
      }
      return sum / total;
    }
    // AgX, after Troy Sobotka and Filament, with a little more contrast and colour.
    vec3 agx( vec3 c ) {
      const mat3 into = mat3( .856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859 );
      const mat3 back = mat3( 1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405 );
      c = clamp( ( log2( max( into * c, 1e-10 ) ) + 12.47393 ) / ( 4.026069 + 12.47393 ), 0., 1. );
      vec3 x2 = c * c, x4 = x2 * x2;
      c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
      c = pow( max( c, 0. ), vec3( 1.46 ) ) * 1.06;
      c = max( mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, vivid ), 0. );
      return clamp( back * c, 0., 1. );
    }
    // The car itself is as sharp as when it stands.
    bool ownCar( vec3 p ) { return dot( p - along, p - along ) < 7.8; }
    // What goes by quickly smears along its way, as it does while a shutter is open. Turning the
    // camera leaves the picture sharp, which is easier on the stomach.
    vec3 smeared( vec3 c ) {
      vec3 p = viewPoint( at );
      if ( ownCar( p ) ) return c;
      vec3 old = p + went;
      vec2 way = ( ( old.xy / -old.z - lens.zw ) / lens.xy * .5 + .5 - at ) * rush;
      float far = length( way );
      if ( old.z > -.1 || far < .0016 ) return c;
      way *= min( 1., .022 / far );
      float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), sum = 1.;
      for ( int i = 0; i < 5; i ++ ) {
        vec2 uv = clamp( at + way * ( ( float( i ) + noise ) / 5. - .5 ), 0., 1. );
        if ( ownCar( viewPoint( uv ) ) ) continue;
        c += textureLod( picture, inPart( uv ), 0. ).rgb;
        sum ++;
      }
      return c / sum;
    }
    // A pixel that is half leaf and half sky is nearly as bright as the sky, so the four samples of a
    // pixel hardly soften an edge against it. Weighed as the eye sees them, its neighbours do.
    vec3 weighed( vec2 uv ) {
      vec3 c = textureLod( picture, inPart( clamp( uv, 0., 1. ) ), 0. ).rgb;
      return c / ( .18 + dot( c, vec3( .2126, .7152, .0722 ) ) );
    }
    float light( vec3 c ) { return dot( c, vec3( .2126, .7152, .0722 ) ); }
    // After FXAA by Timothy Lottes: finds which way an edge runs, and averages along it.
    vec3 smoothed( vec3 plain ) {
      float middle = light( weighed( at ) );
      vec3 a = weighed( at + vec2( -1., 1. ) * dot_ ), b = weighed( at + dot_ );
      vec3 d = weighed( at - dot_ ), e = weighed( at + vec2( 1., -1. ) * dot_ );
      float nw = light( a ), ne = light( b ), sw = light( d ), se = light( e );
      float low = min( middle, min( min( nw, ne ), min( sw, se ) ) ), high = max( middle, max( max( nw, ne ), max( sw, se ) ) );
      if ( high - low < max( .03, high * .1 ) ) return plain;
      vec2 way = vec2( sw + se - nw - ne, nw + sw - ne - se );
      way *= 1. / ( min( abs( way.x ), abs( way.y ) ) + max( ( nw + ne + sw + se ) * .03, .008 ) );
      way = clamp( way, -6., 6. ) * dot_;
      vec3 close = .5 * ( weighed( at - way / 6. ) + weighed( at + way / 6. ) );
      vec3 wide = .5 * close + .25 * ( weighed( at - way * .5 ) + weighed( at + way * .5 ) );
      float l = light( wide );
      vec3 c = l < low || l > high ? close : wide;
      // A single point of sky between leaves has no edge to follow, and takes after what surrounds it.
      // Close by, a point that small belongs to a licence plate or a face.
      if ( away( at ) < 9. ) return c * .18 / max( .02, 1. - light( c ) );
      vec3 around = .25 * ( a + b + d + e );
      float lone = smoothstep( 0., 1., abs( light( around ) - middle ) / ( high - low ) );
      c = mix( c, around, .75 * lone * lone );
      return c * .18 / max( .02, 1. - light( c ) );
    }
    void main() {
      vec3 c = textureLod( picture, inPart( at ), 0. ).rgb;
      if ( rush > 0. ) c = smeared( c );
      if ( stepped ) c = smoothed( c );
      if ( textureLod( depth, inPart( at ), 0. ).r != none ) {
        vec3 p = viewPoint( at );
        float open = cornerShade( p.z );
        // Light bounced between coloured surfaces keeps corners from going black.
        vec3 tint = clamp( c, 0., 1. );
        c *= mix( vec3( open ), vec3( 1. ), .35 * tint * ( 1. - open ) + .08 );
        float far = length( p );
        vec3 way = toWorld * ( p / far );
        float towards = max( 0., dot( way, sunWay ) );
        vec3 haze = mix( air, glow, .55 * pow( towards, 5. ) );
        float veil = 1. - exp( -pow( max( 0., far - hazeNear ) / hazeFar, 1.25 ) * 1.9 );
        c = mix( c, haze, veil * thick );
      }
      c = agx( c * white * exposure * metered );
      vec2 off = at - .5;
      c *= 1. - .22 * dot( off, off );
      if ( weight < 1. ) c = mix( textureLod( before, at, 0. ).rgb, c, weight );
      if ( grain > 0. ) c += ${grain} * grain;
      gl_FragColor = vec4( c, 1. );
    }`,
    meteredVertexShader,
  );
  const show = pass(
    { result: { value: null } },
    `
    uniform sampler2D result;
    varying vec2 at;
    void main() {
      vec3 c = textureLod( result, at, 0. ).rgb;
      gl_FragColor = vec4( c + ${grain}, 1. );
    }`,
  );
  const quad = new FullScreenQuad();
  const on = (material: T.Material, target: T.WebGLRenderTarget | null) => {
    quad.material = material;
    render.setRenderTarget(target);
    quad.render(render);
  };
  let taken = 0;
  // The middle of the car that the camera follows, and how the camera stood a frame ago.
  let followed: T.Vector3 | undefined;
  const stood = new T.Vector3(),
    here = new T.Vector3();
  const pace = pacing(sharpness.length);
  let step = 0;
  let limit = sharpness.length - 1;
  const u = develop.uniforms;
  const warmed = new WeakSet<T.WebGLProgram>();
  function singlePass(m: T.Material) {
    if (m.transparent && m.side === T.DoubleSide && !m.userData.hollow) m.forceSinglePass = true;
  }
  return {
    look: {
      air: u.air.value as T.Color,
      glow: u.glow.value as T.Color,
      sunWay: u.sunWay.value as T.Vector3,
      set exposure(v: number) {
        u.exposure.value = v;
      },
      /** How far the exposure follows what the camera sees: not at all (0) or fully (1). */
      set adapt(v: number) {
        u.adapt.value = v;
      },
      white: u.white.value as T.Vector3,
      set thickness(v: number) {
        u.thick.value = v;
      },
      haze(near: number, far: number) {
        u.hazeNear.value = near;
        u.hazeFar.value = far;
      },
      /** What goes by smears while the camera follows a car, whose middle is here. */
      follow(car: T.Vector3 | undefined) {
        followed = car;
      },
      set corners(v: number) {
        occlusion.uniforms.reach.value = v;
      },
    },
    /** Readies what turns a drawn scene into the picture. */
    async develop(camera: T.Camera) {
      const sheet = new T.PlaneGeometry();
      const made = ([[metering, brightness], [occlusion, corners], [develop, next], [develop, null], [show, null]] as const).map(
        ([material, target]) => {
          render.setRenderTarget(target);
          return render.compileAsync(new T.Mesh(sheet, material), camera);
        },
      );
      render.setRenderTarget(null);
      await Promise.all(made);
      sheet.dispose();
    },
    /**
     * Readies everything that draws a scene, or a part of it that is still to come, while the page
     * goes on with other work.
     */
    async prepare(part: T.Object3D, camera: T.Camera, world?: T.Scene) {
      // Markings, cables and far crowns are single sheets. Drawn back then front, each would have
      // its material readied twice in every frame. Glass around something `hollow` shows its far side through its near.
      part.traverse((o) => {
        const material = (o as T.Mesh).material;
        if (Array.isArray(material)) material.forEach(singlePass);
        else if (material) singlePass(material);
      });
      render.setRenderTarget(picture);
      const ready = render.compileAsync(part, camera, world);
      render.setRenderTarget(null);
      await ready;
      // Asking a program what it takes is slow too, so a few answer at a time.
      let since = performance.now();
      for (const program of render.info.programs ?? []) {
        if (warmed.has(program)) continue;
        // One that was asked for since is not ready, and asking it anything would wait for it.
        if (!(program as T.WebGLProgram & { isReady(): boolean }).isReady()) continue;
        program.getUniforms();
        warmed.add(program);
        if (performance.now() - since < 5) continue;
        await new Promise((next) => setTimeout(next));
        since = performance.now();
      }
    },
    /** Forget the average: something moved. */
    reset() {
      taken = 0;
    },
    get resolution() {
      return sharpness[step];
    },
    detail(moving: boolean, street: boolean) {
      return detailAt(step, moving, street);
    },
    get taken() {
      return taken;
    },
    /** Whether a moving picture should slow its beat before it gives up more detail. */
    get softest() {
      return step >= limit;
    },
    /** Draws one frame. Says whether another would still improve the picture. */
    take(
      world: T.Scene,
      camera: T.PerspectiveCamera,
      frame: (n: number) => void,
      moving = false,
      travelling = false,
      busy = 0,
      span?: number,
    ) {
      if (phone) limit = fullCoverage(render.getPixelRatio());
      step = pace(performance.now(), travelling, busy, span, limit);
      render.getDrawingBufferSize(size);
      const { x: wide, y: high } = size;
      if (picture.width !== wide || picture.height !== high) {
        for (const t of [picture, past, next]) t.setSize(wide, high);
        // The level at which a pixel is about a sixth of the picture wide, and a sheet some levels below.
        const level = Math.log2(wide) - 2.6,
          patch = 2 ** (Math.floor(level) - 1);
        brightness.setSize(Math.floor(wide / patch), Math.floor(high / patch));
        metering.uniforms.size.value.set(wide / patch, high / patch);
        u.coarse.value = level - Math.log2(patch);
        corners.setSize(Math.ceil(wide / 2), Math.ceil(high / 2));
        taken = 0;
      }
      // A less sharp picture fills a part of the same sheets, so that setting off or
      // changing pace never waits for memory.
      if (travelling && step) size.multiplyScalar(sharpness[step]).floor();
      const { x: w, y: h } = size;
      const [cw, ch] = [Math.ceil(w / 2), Math.ceil(h / 2)];
      frameArea(picture, w, h);
      corners.viewport.set(0, 0, cw, ch);
      shared.part.value.set(w / wide, h / high);
      shared.rim.value.set(1 - 0.5 / w, 1 - 0.5 / h);
      u.cornerPart.value.set(cw / corners.width, ch / corners.height);
      // Nothing carries over from one place to the next.
      if (travelling) taken = 0;
      occlusion.uniforms.texel.value.set(1 / w, 1 / h);
      u.half_.value.set(1 / cw, 1 / ch);
      u.dot_.value.set(1 / w, 1 / h);
      // A still picture gets smooth from its many frames.
      u.stepped.value = phone && travelling;
      const n = taken;
      // A low-discrepancy shift of less than a pixel.
      const halton = (i: number, base: number) => {
        let f = 1,
          r = 0;
        for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base);
        return r;
      };
      frame(n % still);
      if (n)
        camera.setViewOffset(
          w,
          h,
          halton((n % still) + 1, 2) - 0.5,
          halton((n % still) + 1, 3) - 0.5,
          w,
          h,
        );
      render.setRenderTarget(picture);
      render.render(world, camera);
      const back = camera.projectionMatrixInverse.elements;
      shared.lens.value.set(back[0], back[5], back[12], back[13]);
      const deep = lensDepths(camera, down);
      shared.lensDepth.value.set(deep.x, deep.y);
      occlusion.uniforms.span.value = camera.projectionMatrix.elements[5] * 0.5;
      occlusion.uniforms.turn.value = (n * 0.618034) % 1;
      u.toWorld.value.setFromMatrix4(camera.matrixWorld);
      on(metering, brightness);
      u.rush.value = followed && travelling && !phone ? 0.36 : 0;
      if (u.rush.value) {
        u.went.value
          .copy(here.setFromMatrixPosition(camera.matrixWorld))
          .sub(stood)
          .applyMatrix3(new T.Matrix3().setFromMatrix4(camera.matrixWorldInverse));
        u.along.value.copy(followed!).applyMatrix4(camera.matrixWorldInverse);
      }
      stood.setFromMatrixPosition(camera.matrixWorld);
      on(occlusion, corners);
      u.before.value = past.texture;
      u.weight.value = n ? Math.max(moving ? 0.12 : 0, 1 / (n + 1)) : 1;
      u.grain.value = Number(travelling);
      if (travelling) on(develop, null);
      else {
        on(develop, next);
        show.uniforms.result.value = next.texture;
        on(show, null);
        [past, next] = [next, past];
      }
      if (n) camera.clearViewOffset();
      taken = travelling ? 0 : n + 1;
      return moving || taken < (phone ? 16 : still);
    },
    dispose() {
      for (const t of [picture, brightness, corners, past, next]) t.dispose();
      for (const m of [metering, occlusion, develop, show]) m.dispose();
      quad.dispose();
    },
  };
}
