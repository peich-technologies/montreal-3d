import * as T from "three";
import { lampsOf } from "./carLamps.ts";
import { carLists, crowded, sized } from "./carLists.ts";
import { carModels, company, indoors, isWheel, lateShapes, parts, scale, stride, tones, unit, type CarModel } from "./carModels.ts";
import { companies, liveries, modelOf } from "./carMix.ts";
import { shownOnce } from "./pictures.ts";
import { licencePlates, permits, plateChoice, plateReading } from "./plates.ts";
import type { Reflections } from "./reflections";
import type { Crossing, Crossings } from "./crossings.ts";
import type { Sight } from "./sight.ts";
import { axlesOf } from "./driving/axles.ts";
import { buildOf } from "./driving/builds.ts";
import { abreast, dents, grid, most } from "./driving/dents.ts";
import type { Fleet, Helm } from "./driving/ride.ts";
import type { Cabin, Place } from "./onfoot/seat.ts";

// Half the width of the sharp shadow map in the street, and how far from the viewer a car can be
// that throws a shadow into it: a low sun stretches the map along the ground.
const nearMap = 45,
  besides = 150;
// The most cars that go over to another level of detail at a time.
const together = 16;

/** x, z, heading, model, paint, moving. */
export type Car = [number, number, number, number, number, number];

/** A vehicle of those who work in the streets. */
export type CrewCar = { model: "pickup" | "van"; x: number; z: number; heading: number };
/** How many of them there are at most. */
const crewCars = { pickup: 26, van: 14 };

const paints = [
  "#e4e4e1",
  "#0b0c0e",
  "#2c2f33",
  "#9da1a5",
  "#5b5f63",
  "#173c74",
  "#7d1014",
  "#121f36",
  "#25402f",
  "#94866f",
  "#b04a1b",
];
/** How much each paint glitters, from plain white to silver. */
const flakes = [0.05, 0.1, 0.5, 0.6, 0.55, 0.45, 0.3, 0.4, 0.4, 0.45, 0.35];

/** The colours of the wheels, from bright alloy to black ones. */
const rims = ["#c9cbcd", "#a7a9ab", "#8b8d90", "#55575a", "#1b1c1e"];
/** The model that wears a lamp on its roof when it is a taxi. */
const taxi = "camry";

/** Whether a car of that model is a cab, by the seed behind its paint. The same as in the shader. */
const cabs = 0.12;
export const isCab = (paint: number) => ((paint % 1) * 37) % 1 < cabs;

const storeWidth = 1024;
type Mesh = NonNullable<CarModel["levels"]>[0];
/** A few rows of a picture that go into a larger one. */
type Parcel = { from: () => T.DataTexture; into: T.DataTexture; row: number };

function numbers(data: Int16Array | Uint16Array, wide: 1 | 4) {
  const made = new T.DataTexture(
    data as Int16Array<ArrayBuffer>,
    storeWidth,
    data.length / wide / storeWidth,
    wide > 1 ? T.RGBAIntegerFormat : T.RedIntegerFormat,
    wide > 1 ? T.ShortType : T.UnsignedShortType,
  );
  made.internalFormat = wide > 1 ? "RGBA16I" : "R16UI";
  made.needsUpdate = true;
  return made;
}
const listed = (shape: Mesh, into: Uint16Array, from: number) => {
  into.set(shape.clear, from);
  into.set(shape.rest, from + shape.clear.length);
};
type Laid = { starts: number[]; rows: number };
/** The pictures of a level with the models that are there. Nothing that lives on sees their numbers. */
function filled(shapes: (Mesh | undefined)[], spots: Laid, lists: Laid) {
  const points = new Int16Array(spots.rows * storeWidth * 4),
    corners = new Uint16Array(lists.rows * storeWidth);
  shapes.forEach((shape, m) => {
    if (!shape) return;
    points.set(shape.vertices, spots.starts[m] * 4);
    listed(shape, corners, lists.starts[m]);
  });
  return { points: shownOnce(numbers(points, 4)), corners: shownOnce(numbers(corners, 1)) };
}
/** Every model of a level: its vertices, and which three make each triangle. */
function shapeStore(models: CarModel[], level: number) {
  const rooms = models.map((m) => m.rooms[level]);
  /** As many as the one with the most: what light passes through comes first. */
  const clear = Math.max(...rooms.map((r) => r[1])),
    count = clear + Math.max(...rooms.map((r) => r[2]));
  const rowsFor = (texels: number) => Math.ceil(texels / storeWidth);
  /** Where each model begins. One that comes later has rows of its own. */
  const laid = (size: (room: (typeof rooms)[0]) => number) => {
    let at = 0;
    const starts = models.map(({ levels }, m) => {
      if (!levels) at = rowsFor(at) * storeWidth;
      const start = at;
      at += size(rooms[m]);
      return start;
    });
    return { starts, rows: rowsFor(at) };
  };
  const spots = laid((r) => r[0] * 2),
    lists = laid((r) => r[1] + r[2]);
  const kept = filled(models.map(({ levels }) => levels?.[level]), spots, lists),
    begins = spots.starts.map((start) => start / storeWidth),
    lines = lists.starts.map((start) => start / storeWidth);
  return {
    ...kept,
    clear,
    count,
    first: spots.starts.map((start) => start / 2),
    spans: lists.starts.flatMap((start, m) => [start, rooms[m][1], rooms[m][2]]),
    /** What has to be sent for a model that has come. */
    parcels(m: number, shape: Mesh): Parcel[] {
      // Laid out when their turn comes, so that few numbers wait twice.
      const points = () => {
        const own = new Int16Array(rowsFor(rooms[m][0] * 2) * storeWidth * 4);
        own.set(shape.vertices);
        return numbers(own, 4);
      };
      const corners = () => {
        const own = new Uint16Array(rowsFor(rooms[m][1] + rooms[m][2]) * storeWidth);
        listed(shape, own, 0);
        return numbers(own, 1);
      };
      return [
        { from: points, into: kept.points, row: begins[m] },
        { from: corners, into: kept.corners, row: lines[m] },
      ];
    },
  };
}

const colours = (list: string[], share: (i: number) => number) =>
  list
    .map(
      (p, i) =>
        `if(n==${i})return vec4(${[...new T.Color(p).toArray(), share(i)]
          .map((v) => v.toFixed(4))
          .join()});`,
    )
    .join("\n");


/** Where crashes moved a point of a car, and how worn the paint is there. */
const dented = `
  uniform highp sampler3D dents;
  // Half the length and the width of each model, and its height.
  uniform vec3 room[MODELS];
  vec4 dentAt(vec3 p,int model,int scar){
    vec3 share=clamp(vec3(p.x/room[model].x*.5+.5,p.y/room[model].z,p.z/room[model].y*.5+.5),0.,1.);
    vec3 cell=share*vec3(${grid.long - 1}.,${grid.tall - 1}.,${grid.wide - 1}.)+.5;
    cell+=vec3(float((scar-1)%${abreast})*${grid.long}.,0.,float((scar-1)/${abreast})*${grid.wide}.);
    vec4 found=texture(dents,cell/vec3(textureSize(dents,0)));
    return vec4(found.xyz*${most.toFixed(2)},max(found.w,0.));
  }
`;
/** Folds of bent metal, as a height without a size. The same in the shape and in its shading. */
const creases = `
  float crease(vec3 p){
    // One family of sharp folds that wander, fade out here and there, and a few softer ones across.
    float a=abs(sin(p.x*5.9+p.z*2.1+p.y*2.4+2.1*sin(p.z*2.3+p.y*3.7+.8)+.9*sin(p.x*3.1-p.z*5.3)));
    float b=.5+.5*sin(p.z*6.7-p.x*2.9+p.y*8.3+1.8*sin(p.x*2.7+1.9));
    return a*(.5+.4*b)+.18*b;
  }
`;

const vertexHead = `
  ${dented}${creases}
  uniform highp isampler2D points;
  uniform highp usampler2D corners;
  uniform float winter;
  uniform int glass, firstVertex[MODELS];
  // Where the corners of a model begin, and how many are of glass and how many of the rest.
  uniform ivec3 spans[MODELS];
  uniform float grow[MODELS], tandem[MODELS];
  // The body of a livery, and in the last number whether its lights are red or also blue.
  uniform vec4 liveries[MODELS];
  uniform vec3 coats[MODELS];
  uniform float cladding[MODELS];
  uniform vec2 tints[MODELS];
  uniform vec4 axles[MODELS];
  uniform int driven, taxi;
  // Which share of each model wears a commercial plate, and which a green one.
  uniform vec2 permits[MODELS];
  // A car on its way has a fraction beside its model: how far its wheels have turned.
  uniform vec3 helm;
  // How far the rear wheels of the driven car have rolled, and how far each of its wheels moves up.
  uniform float rearRolled;
  uniform vec4 hop;
  uniform float beat;
  attribute vec4 spot;
  attribute vec4 look;
  varying vec4 paint;
  varying vec4 carPoint;
  varying vec4 marks;
  varying vec3 arm;
  // How worn the paint is, and how far the metal moved.
  varying vec2 harm;
  flat varying vec4 rimPaint;
  flat varying float part, clad, braking, lit, blinking, flash, tone;
  ivec4 stored(int n){ return texelFetch(points,ivec2(n%${storeWidth},n/${storeWidth}),0); }
  vec3 swing(vec3 p){
    p.xy=vec2(p.x-p.y*look.z,p.y+p.x*look.z);
    p.zy=vec2(p.z-p.y*look.w,p.y+p.z*look.w);
    float c=cos(spot.w),s=sin(spot.w);
    return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  }
  vec4 paintOf(int n){
    ${colours(paints, (i) => flakes[i])}
    return vec4(.5);
  }
  vec4 rimOf(int n){
    ${colours(rims, (i) => (i === rims.length - 1 ? 0.15 : 0.9))}
    return vec4(.5);
  }
  // The colour behind a number that a vertex carries.
  vec4 toneOf(int n,float seed){
    if(n==${company.first}||n==${company.second}){
      n=int(fract(seed*41.)*${companies.length}.)*2+n-${company.first};
      ${colours(companies.flat(), () => 0.05)}
    }
    n-=1;
    ${colours([...tones], () => 0.05)}
    return vec4(.5);
  }
  ${plateChoice}
`;
const wheelParts = Object.values(parts).filter(isWheel);
const fetchVertex = `
  // Behind the model comes the number of its record of dents.
  int model=int(look.x)%32, scar=int(look.x)/32, glassy=spans[model].y, solid=gl_VertexID-glass;
  // All corners beyond the last triangle of a model lie in one place.
  bool absent=solid<0?gl_VertexID>=glassy:solid>=spans[model].z;
  int corner=absent?spans[model].x:spans[model].x+(solid<0?gl_VertexID:glassy+solid);
  int slot=(firstVertex[model]+int(texelFetch(corners,ivec2(corner%${storeWidth},corner/${storeWidth}),0).r))*2;
  ivec4 placed=stored(slot),turned=stored(slot+1);
  vec3 own=vec3(placed.xyz)*grow[model]/${scale}.;
  vec2 fold=vec2(turned.xy)/${unit}.;
  vec3 facing=vec3(fold.x,1.-abs(fold.x)-abs(fold.y),fold.y);
  if(facing.y<0.) facing.xz=(1.-abs(facing.zx))*vec2(facing.x<0.?-1.:1.,facing.z<0.?-1.:1.);
  facing=normalize(facing);
  float seed=fract(look.y);
  bool mine=gl_InstanceID==driven;
  float stir=fract(look.x);
  bool going=stir>.005;
  bool wheel=placed.w>=${Math.min(...wheelParts)}&&placed.w<=${Math.max(...wheelParts)};
  vec3 still=own, reach=vec3(0.);
  if(wheel){
    vec4 axle=axles[model];
    vec3 hub=vec3(own.x>0.?axle.x:axle.y,axle.z,sign(own.z)*axle.w);
    if(tandem[model]>0.&&own.x<axle.y-tandem[model]*.5) hub.x-=tandem[model];
    reach=own-hub;
    if(mine||going){
      vec3 turning=reach;
      float rolled=mine?(own.x>0.?helm.y:rearRolled)/axle.z:(stir-.01)/.98*6.2831853, c=cos(rolled), s=sin(rolled);
      turning.xy=vec2(turning.x*c+turning.y*s,turning.y*c-turning.x*s);
      facing.xy=vec2(facing.x*c+facing.y*s,facing.y*c-facing.x*s);
      if(mine&&own.x>0.){
        c=cos(helm.x); s=sin(helm.x);
        turning.xz=vec2(turning.x*c+turning.z*s,turning.z*c-turning.x*s);
        facing.xz=vec2(facing.x*c+facing.z*s,facing.z*c-facing.x*s);
      }
      if(mine) hub.y+=own.x>0.?(own.z>0.?hop.x:hop.y):(own.z>0.?hop.z:hop.w);
      own=hub+turning;
    }
  }
  harm=vec2(0.);
  if(scar>0){
    if(wheel){
      // A bent axle moves the whole wheel, and leans it.
      vec4 bent=dentAt(still-reach,model,scar);
      own.xz+=bent.xz*.45;
      own.z-=sign(still.z)*(own.y-axles[model].z)*min(.35,length(bent.xz)*.8);
      harm.x=dentAt(still,model,scar).w*.6;
    } else {
      vec4 bent=dentAt(still,model,scar);
      const float e=.12;
      mat3 turned=mat3(
        vec3(1.,0.,0.)+(dentAt(still+vec3(e,0.,0.),model,scar).xyz-bent.xyz)/e,
        vec3(0.,1.,0.)+(dentAt(still+vec3(0.,e,0.),model,scar).xyz-bent.xyz)/e,
        vec3(0.,0.,1.)+(dentAt(still+vec3(0.,0.,e),model,scar).xyz-bent.xyz)/e);
      facing=normalize(mat3(cross(turned[1],turned[2]),cross(turned[2],turned[0]),cross(turned[0],turned[1]))*facing);
      harm=vec2(bent.w,length(bent.xyz));
      own+=bent.xyz+vec3(.4,1.,.4)*(crease(still)-.55)*min(.11,harm.y*.42);
      // A mirror breaks off.
      if(abs(still.z)>room[model].y+.012&&still.y>room[model].z*.5&&bent.w>.32) own=vec3(still.x,.6,0.);
    }
  }
  bool cab=model==taxi&&fract(seed*37.)<${cabs};
  if(placed.w==${parts.taxi}&&!cab) own=vec3(0.,.5,0.);
  // Four vehicles of a model may each show something else: another line, another company.
  int worn=placed.w==${parts.plate}?0:turned.w&31, only=placed.w==${parts.plate}?0:turned.w>>5;
  if(only>0&&int(seed*1021.)%4!=only-1) own=vec3(0.,.6,0.);
  float open=placed.w==${parts.inside}||wheel?0.:1.;
  float cover=winter*open*smoothstep(.3,.8,facing.y)*step(.55,own.y)*step(seed*seed,.72);
  // The whole upper body rises with the snow, so no seam opens beside it.
  float depth=winter*open*step(seed*seed,.72)*smoothstep(.72,.98,own.y);
  vec3 body=own+vec3(0.,depth*(.04+.04*seed+.012*sin(own.x*5.+seed*40.)*cos(own.z*4.)),0.);
`;

/** What each part is made of. Sets the colour, how rough it is, and what lies over it. */
const surfaces = `
  int kind=int(part+.5);
  vec2 spotOnPlate=vec2(marks.x,1.-marks.y)*vec2(512.,256.), plateX=dFdx(spotOnPlate), plateY=dFdy(spotOnPlate);
  vec3 body=paint.rgb;
  float metal=0., rough=.7, polish=0., painted=0., held=marks.x;
  float dust=dustNoise(carPoint.xyz);
  bool scarred=harm.x+harm.y>.004;
  // Lamps break where the car is bent.
  float broken=scarred?smoothstep(.3,.42,harm.x+harm.y*.8):0., cracked=0., gone=0.;
  if(kind==${parts.paint}&&carPoint.y>=clad||kind==${parts.coat}){ painted=1.; polish=1.; rough=.42; metal=paint.a; }
  else if(kind==${parts.paint}||kind==${parts.trim}){ body=vec3(.02); }
  else if(kind==${parts.glass}){ body=vec3(.004,.0055,.0055); rough=.04; polish=1.; }
  else if(kind==${parts.lens}){ body=vec3(.02); rough=.05; polish=1.; }
  else if(kind==${parts.red}){ body=vec3(.07,.001,.0015); rough=.08; polish=1.; }
  else if(kind==${parts.tyre}){
    float away=length(arm.xy);
    body=vec3(.0135); rough=.86;
    // Raised rings on the side and grooves around the tread.
    body*=1.+.5*smoothstep(.012,.0,abs(away-.8))+.35*smoothstep(.01,.0,abs(away-.9));
    float groove=smoothstep(.35,.0,abs(fract(arm.z*26.)-.5))*smoothstep(.955,.975,away);
    held*=1.-.75*groove;
  }
  else if(kind==${parts.rim}){ body=rimPaint.rgb*.8; metal=rimPaint.a; rough=.3; polish=.5;
    #ifndef USE_CLEARCOAT
      // From farther away the wheel is a flat disc, with its spokes drawn on.
      float away=length(arm.xy);
      // Those of a truck are plain discs with a deep middle.
      if(tone>.5) body*=mix(.35,1.,smoothstep(.2,.3,away))*mix(.4,1.,smoothstep(.62,.5,away));
      float open=tone>.5?0.:smoothstep(.35,-.1,cos(atan(arm.y,arm.x)*5.))*smoothstep(.16,.2,away)*smoothstep(.62,.57,away);
      body*=1.-.93*open; metal*=1.-open; rough=mix(rough,.9,open); polish*=1.-open;
    #endif
  }
  else if(kind==${parts.disc}){ body=vec3(.3,.29,.28); metal=.85; rough=.42; }
  else if(kind==${parts.plate}){
    int row=int(marks.z+.5);
    body=plateColour(stamped(spotOnPlate,plateX,plateY,row),row); rough=.4; polish=.15; held=1.;
  }
  else if(kind==${parts.inside}&&tone>.5){ body=paint.rgb*.7; rough=.75; }
  else if(kind==${parts.inside}){ body=mix(vec3(.022,.022,.024),vec3(.12,.1,.08),step(.8,fract(carPoint.w*7.))*smoothstep(1.,.8,carPoint.y)); rough=.85; }
  else if(kind==${parts.gloss}){ body=vec3(.007); rough=.12; polish=1.; }
  else if(kind==${parts.chrome}){ body=vec3(.72,.73,.74); metal=1.; rough=.09; }
  else if(kind==${parts.lamp}){ body=vec3(.74,.75,.77); metal=.85; rough=.2; held=max(held,.55); }
  else if(kind==${parts.mirror}){ body=vec3(.75); metal=1.; rough=.03; }
  else if(kind==${parts.glow}){ body=vec3(.75); rough=.25; }
  else if(kind==${parts.amber}){ body=vec3(.55,.16,.012); rough=.2; polish=1.; }
  else if(kind==${parts.bulb}){ body=vec3(.28,.01,.012); rough=.2; polish=.7; }
  else if(kind==${parts.beacon}){ body=paint.rgb*.6; rough=.12; polish=1.; }
  else if(kind==${parts.metal}){ body=paint.rgb*.8; metal=.85; rough=.36+.2*dust; }
  else if(kind==${parts.tape}){ body=paint.rgb*.85; rough=.35; polish=.6; }
  else if(kind==${parts.sign}){ body=paint.rgb*.35; rough=.5; }
  else if(kind==${parts.taxi}){ body=vec3(.85,.84,.78); rough=.35; }
  if(scarred){
    vec2 flatly=vec2(carPoint.x+carPoint.z,carPoint.y-carPoint.x*.35);
    if(kind>=${parts.glass}&&kind<=${parts.red}){
      // A web of cracks, whose pieces fall out where it is worst.
      float worst=harm.x+harm.y*.6;
      vec3 web=shatter(flatly*(kind==${parts.glass}?7.:16.));
      cracked=smoothstep(.2,.32,worst)*(1.-smoothstep(.02,.05+.09*worst+fwidth(flatly.y)*7.,web.x))*(.55+.45*step(web.y,worst*1.6));
      gone=step(web.y,(worst-.5)*1.5);
      body=mix(body,vec3(.78,.83,.83),cracked); rough=mix(rough,.55,cracked);
      if(gone>.5){ body=vec3(.012); polish=0.; rough=.9; cracked=0.; }
    } else if(kind==${parts.lamp}||kind==${parts.glow}||kind==${parts.bulb}||kind==${parts.amber}||kind==${parts.beacon}){
      body*=1.-.8*broken; polish*=1.-broken; rough=mix(rough,.8,broken); metal*=1.-broken;
    } else if(kind!=${parts.inside}&&kind!=${parts.tyre}&&kind!=${parts.plate}){
      // Long scratches the way it slid, and rubber or paint of the other one over them.
      float along=lump(vec2(carPoint.y*85.,(carPoint.x+carPoint.z)*1.7)), wide=lump(vec2(carPoint.y*11.,(carPoint.x-carPoint.z)*2.3));
      float bare=smoothstep(1.04-harm.x*.7,1.14-harm.x*.65,along*.55+wide*.45+harm.y*.35);
      float smear=smoothstep(.95-harm.x*.75,1.15-harm.x*.6,wide*.8+along*.2);
      body=mix(body,vec3(.018),smear*.75);
      body=mix(body,mix(vec3(.13,.125,.12),vec3(.42,.42,.43),along),bare);
      polish*=1.-max(bare,smear*.8); rough=mix(rough,.55,max(bare,smear)); metal=mix(metal,.7,bare);
      painted*=1.-bare;
    }
  }
  // Strong colours are deeper than white and grey ones.
  body*=1.-.45*painted*(max(body.r,max(body.g,body.b))-min(body.r,min(body.g,body.b)))/max(.02,max(body.r,max(body.g,body.b)));
  // The back of a panel is the lining of the roof and the doors.
  if(!gl_FrontFacing&&painted>.5){ body=vec3(.035); painted=0.; polish=0.; metal=0.; rough=.9; }
  bool within=kind==${parts.inside};
  // Dust from the road below, streaks of salt in winter.
  float low=smoothstep(.95,.18,carPoint.y);
  float grime=low*(.03+.5*carPoint.w*carPoint.w*carPoint.w)+.035*carPoint.w;
  float streak=.5+.5*sin(carPoint.x*61.+sin(carPoint.x*23.+carPoint.w*9.)*2.+carPoint.y*3.);
  grime*=.45+.9*dust;
  grime+=winter*low*(.25+.5*fract(carPoint.w*13.))*(.35+.4*dust+.35*streak);
  grime=clamp(grime,0.,.8)*(within?0.:kind==${parts.rim}||kind==${parts.tyre}||kind==${parts.plate}?.5:1.);
  body=mix(body,mix(vec3(.13,.115,.095),vec3(.42,.42,.41),winter),grime*mix(.5,.75,winter));
  float snowed=smoothstep(.25,.75,marks.w*1.25-.3*dustNoise(carPoint.xyz*.7));
  body=mix(body,vec3(.88,.905,.94),snowed);
  diffuseColor.rgb=body;
  polish*=(1.-.75*grime)*(1.-snowed);
  metal*=(1.-snowed)*(1.-grime);
  rough=mix(mix(rough,.8,grime),.9,snowed);
  held=mix(held,1.,snowed*.6);
`;

/** Which part of a car is one of its front doors. */
const doorway = `
  // Where the door ends and is hinged, half the width of the car, and its height.
  uniform vec4 doorSpan;
  // The height of the sill of the window, and how far the pillar before it leans back over each metre.
  uniform vec2 doorSill;
  // 1 for the door itself, and how far it is open.
  uniform float leaf, swung;
  // -1 for the door on the left, 1 for the one on the right.
  uniform float doorSide;
  bool ofDoor(vec3 p){
    float over=max(0.,p.y-doorSill.x);
    return p.x>doorSpan.x&&p.x<doorSpan.y-over*doorSill.y&&p.y>.3&&p.y<doorSpan.w-.09
      &&p.z*doorSide>doorSpan.z-.2-over*.55;
  }
`;
function dress(
  shader: T.WebGLProgramParametersWithUniforms,
  uniforms: Record<string, T.IUniform>,
  models: number,
  fragment?: "body" | "glass",
  /** Draws a single car whose door is open: all but the door, and the door itself. */
  ajar = false,
) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader =
    vertexHead.replaceAll("MODELS", String(models)) +
    shader.vertexShader
      .replace(
        "void main() {",
        `void main() {
          ${fetchVertex}
          part=float(placed.w);
          marks=vec4(vec2(turned.zw)/${unit}.,tints[model].x>still.x?tints[model].y:.36,cover);
          if(placed.w==${parts.plate}) marks.z=float(plateOf(seed,permits[model],cab));
          paint=paintOf(int(look.y)%32);
          if(liveries[model].w>.5) paint=vec4(liveries[model].rgb,.05);
          if(placed.w==${parts.coat}) paint=vec4(coats[model],.05);
          if(worn>0) paint=toneOf(worn,seed);
          tone=float(worn);
          if(placed.w==${parts.beacon}) paint=liveries[model].w>2.5&&still.z>0.?vec4(.01,.05,.6,0.):vec4(.6,.01,.01,0.);
          float taste=fract(seed*23.);
          // Many drive on plain black steel in winter.
          rimPaint=rimOf(winter>.5&&fract(seed*61.)<.4?${rims.length - 1}:int(taste*taste*${rims.length}.));
          if(worn>0&&wheel) rimPaint=vec4(paint.rgb,.5);
          carPoint=vec4(still,seed);
          arm=vec3(reach.xy/axles[model].z,reach.z);
          lit=mine||going?1.:0.;
          float signs=floor(look.y/32.);
          blinking=signs>1.5?step(.5,fract(beat*1.35+seed)):0.;
          braking=still.x<0.?(mine?helm.z:signs>.5&&signs<1.5?1.:0.):0.;
          flash=mine?step(.5,fract(beat*2.3+(still.z>0.?.5:0.))):0.;
          clad=cladding[model];`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal=swing(facing);",
      )
      .replace(
        "#include <begin_vertex>",
        fragment
          ? "vec3 transformed=swing(body)+spot.xyz;"
          : // The shadow of a car on its way goes with it, outside the shadow maps.
            "vec3 transformed=mine||going?vec3(0.,-9999.,0.):swing(body)+spot.xyz;",
      );
  if (!fragment) return;
  const clear = fragment === "glass";
  if (ajar) {
    shader.vertexShader =
      doorway +
      shader.vertexShader.replace(
        "vec3 objectNormal=swing(facing);",
        `if(leaf>.5){
          // The door turns about its hinge.
          float c=cos(swung),s=sin(swung);
          vec3 hung=vec3(doorSpan.y,0.,doorSide*(doorSpan.z-.04));
          body-=hung; body.xz=vec2(body.x*c+body.z*s,body.z*c-body.x*s); body+=hung;
          facing.xz=vec2(facing.x*c+facing.z*s,facing.z*c-facing.x*s);
        }
        vec3 objectNormal=swing(facing);`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      "void main() { if(ofDoor(carPoint.xyz)!=(leaf>.5)) discard;",
    );
  }
  shader.fragmentShader =
    `
    ${ajar ? doorway : ""}
    ${plateReading}
    uniform float winter;
    varying vec4 paint; varying vec4 carPoint; varying vec4 marks; varying vec3 arm; varying vec2 harm;
    flat varying vec4 rimPaint;
    flat varying float part, clad, braking, lit, blinking, flash, tone;
    ${creases}
    float lump(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.55);
      return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
    }
    // How far the edge between two splinters is, and a number of its own for the splinter.
    vec3 shatter(vec2 p){
      vec2 i=floor(p),f=fract(p); float a=9.,b=9.,own=0.;
      for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){
        vec2 g=vec2(x,y), h=fract(sin(vec2(dot(i+g,vec2(127.1,311.7)),dot(i+g,vec2(269.5,183.3))))*43758.55);
        float d=length(g+h-f);
        if(d<a){ b=a; a=d; own=h.x; } else b=min(b,d);
      }
      return vec3(b-a,own,a);
    }
    float dustNoise(vec3 p){
      vec3 q=sin(p*vec3(7.3,9.1,6.7)+carPoint.w*50.)+sin(p.yzx*vec3(17.1,13.3,19.7)+carPoint.w*20.)*.5;
      return .5+q.x*q.y*q.z*.18+q.x*.1;
    }
    vec3 speck(vec3 p){
      p=fract(floor(p)*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33);
      return fract((p.xxy+p.yxx)*p.zyx)-.5;
    }
    ` +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        surfaces +
          (clear
            ? `diffuseColor.a=gone>.5?.0:max(max(snowed,cracked*.8),kind==${parts.lens}?.1:kind==${parts.red}?.72:marks.z);
               diffuseColor.rgb*=diffuseColor.a;`
            : ""),
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        if(harm.y>.004){
          // The folds between the corners of the shape, felt out a dot to the side and a dot up.
          vec3 px=dFdx(carPoint.xyz), py=dFdy(carPoint.xyz), vx=dFdx(-vViewPosition), vy=dFdy(-vViewPosition);
          float deep=min(.09,harm.y*.42)*(1.-smoothstep(.02,.09,length(px)+length(py)));
          float here=crease(carPoint.xyz);
          vec2 slope=vec2(crease(carPoint.xyz+px)-here,crease(carPoint.xyz+py)-here)*deep;
          vec3 r1=cross(vy,normal), r2=cross(normal,vx);
          float size=dot(vx,r1);
          normal=normalize(abs(size)*normal-sign(size)*(slope.x*r1+slope.y*r2));
          nonPerturbedNormal=normal;
        }
        #ifdef USE_CLEARCOAT
          if(kind==${parts.plate}){
            // The frame and the characters are pressed out of the sheet: their edges catch the light.
            int row=int(marks.z+.5);
            const float e=1.6;
            float near=1.-smoothstep(1.5,5.,length(plateX));
            vec2 rise=vec2(stamped(spotOnPlate-vec2(e,0.),plateX,plateY,row)-stamped(spotOnPlate+vec2(e,0.),plateX,plateY,row),
              stamped(spotOnPlate+vec2(0.,e),plateX,plateY,row)-stamped(spotOnPlate-vec2(0.,e),plateX,plateY,row));
            vec3 up=normalize(viewMatrix[1].xyz-normal*dot(viewMatrix[1].xyz,normal));
            normal=normalize(normal+(cross(up,normal)*rise.x+up*rise.y)*1.1*near);
          }
          if(painted>.5){
            // Flakes of metal under the coat, each turned its own way, as long as they are wider than a dot.
            float fine=1.-smoothstep(.25,.9,length(fwidth(carPoint.xyz))*330.);
            if(fine>0.) normal=normalize(normal+speck(carPoint.xyz*330.)*.34*fine*paint.a*(1.-grime));
          }
        #endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `if(kind==${parts.bulb}||kind==${parts.red}) totalEmissiveRadiance+=vec3(1.,.008,.005)*(2.6*max(braking,blinking*step(carPoint.x,0.))+mix(.08,.4,nightNow.x)*lit*step(carPoint.x,0.))*(1.-broken);
         if(kind==${parts.beacon}) totalEmissiveRadiance+=paint.rgb*9.*flash*(1.-broken);
         if(kind==${parts.glow}) totalEmissiveRadiance+=vec3(3.2,3.3,3.5)*lit*(1.-broken);
         if(kind==${parts.lamp}) totalEmissiveRadiance+=vec3(1.,.96,.9)*mix(.3,3.4,nightNow.x)*lit*step(0.,carPoint.x)*(1.-broken);
         if(kind==${parts.plate}) totalEmissiveRadiance+=thrownBack(diffuseColor.rgb,-vViewPosition)+diffuseColor.rgb*.12*nightNow.x*lit*step(carPoint.x,0.);
         if(kind==${parts.sign}) totalEmissiveRadiance+=paint.rgb*mix(2.4,1.5,nightNow.x)*(1.-broken);
         if(kind==${parts.tape}) totalEmissiveRadiance+=thrownBack(diffuseColor.rgb,-vViewPosition);
         // The lamps in the ceiling of a bus, and what they light, as far as it is not drawn.
         if(tone>${indoors - 0.5}&&tone<${company.first - 0.5}) totalEmissiveRadiance+=(kind==${parts.glass}?vec3(.16,.15,.12):diffuseColor.rgb*(tone<${indoors + 0.5}?1.1:.42))*nightNow.x*lit;
         if(kind==${parts.taxi}) totalEmissiveRadiance+=vec3(.9,.78,.5)*nightNow.x*lit;
         // The reflectors of parked cars.
         if(kind==${parts.bulb}||kind==${parts.red}) totalEmissiveRadiance+=thrownBack(vec3(.5,.01,.008),-vViewPosition);
         if(blinking>.5&&(kind==${parts.amber}||kind==${parts.lamp}&&carPoint.x>0.&&abs(carPoint.z)>.55)) totalEmissiveRadiance+=vec3(2.6,.85,.04)*(1.-broken);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor=rough;",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor=metal;",
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat=polish;
          material.clearcoatRoughness=mix(.02,.35,grime);
        #else
          material.roughness=mix(material.roughness,.14,polish*(1.-painted*.6));
        #endif`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        // The sky's soft light already comes from the scene's probe.
        T.ShaderChunk.lights_fragment_maps.replace(
          "iblIrradiance += getIBLIrradiance( geometryNormal );",
          "",
        ) +
          `
          // Under the car, in the arches and in every gap there is little to see or to mirror.
          irradiance*=held;
          float mirrored=smoothstep(.12,.75,held);
          radiance*=mirrored;
          #ifdef USE_CLEARCOAT
            clearcoatRadiance*=mirrored;
          #endif`,
      )
      .replace(
        "#include <opaque_fragment>",
        clear
          ? // Reflections keep their full strength on glass that lets light through.
            "gl_FragColor=vec4(outgoingLight,min(1.,diffuseColor.a));"
          : "#include <opaque_fragment>",
      );
}

async function inflated(address: string, signal: AbortSignal) {
  const file = await fetch(address, { signal });
  if (!file.ok) throw new Error(`${address} answered ${file.status}`);
  return new Response(
    file.body!.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}

/** How many cars there can be at once, on all the maps that are up. */
const capacity = 64000;
/**
 * Every car of the city, each drawn with as much detail as its distance deserves. The first are
 * there from the start, and others come and go with the maps they stand on.
 */
export async function carFleet(
  street: Car[],
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Reflections,
  phone: boolean,
  crossings: Crossings,
  signal: AbortSignal,
) {
  const group = new T.Group();
  const packed = await inflated(`/cars/models${phone ? "-phone" : ""}.bin`, signal);
  signal.throwIfAborted();
  const models = carModels(packed);
  // The crews' white pickups and vans wait beyond the map.
  const nowhere = 1e6,
    cars = [...street];
  const spares = { pickup: [] as number[], van: [] as number[] };
  for (const kind of ["pickup", "van"] as const) {
    const model = models.findIndex(({ name }) => name === kind);
    for (let i = 0; i < crewCars[kind]; i++) {
      spares[kind].push(cars.length);
      cars.push([nowhere, nowhere + i * 7.3, 0, model, 0, 0]);
    }
  }
  const plates = licencePlates();
  const numberOf = new Map(models.map((m, n) => [m.name, n]));
  // Until its shape has come, a car looks like a common one of its kind.
  const drawnAs = models.map((m, n) => (m.levels ? n : numberOf.get(m.instead!)!)),
    lacking = models.some((m) => !m.levels);
  const parcels: (Parcel | (() => void))[] = [];
  /** Sends one more piece to the graphics chip, so that no picture waits for a whole car. */
  function unpack(renderer: T.WebGLRenderer) {
    const next = parcels.shift();
    if (typeof next === "function") return next();
    if (!next) return;
    const picture = next.from();
    renderer.copyTextureToTexture(picture, next.into, null, new T.Vector2(0, next.row));
    picture.dispose();
  }
  const helm = { value: new T.Vector3() },
    rearRolled = { value: 0 },
    hop = { value: new T.Vector4() },
    axles = { value: models.map((m) => new T.Vector4(...axlesOf(m))) },
    beat = { value: 0 };
  // What crashes did, as a small picture that is only sent again after another one.
  const marks = dents(phone ? 32 : 48);
  const scars = new T.Data3DTexture(marks.data as Int8Array<ArrayBuffer>, ...marks.size);
  scars.format = T.RGBAFormat;
  scars.type = T.ByteType;
  scars.internalFormat = "RGBA8_SNORM";
  scars.minFilter = scars.magFilter = T.LinearFilter;
  scars.needsUpdate = true;
  let shown = 0,
    whole = 0;
  /** Brings what is drawn up to date with what crashes did. */
  function show() {
    if (marks.version !== shown) scars.needsUpdate = true;
    shown = marks.version;
    // A record may have gone from a car that rests, which is only written when all are sorted.
    if (marks.mended !== whole) looked = -1;
    whole = marks.mended;
  }
  let sent = -1;
  // Metres in the window of a laptop. In a small window the same car looks smaller.
  const limits = [phone ? 7 : 9, 30, 90, 240, phone ? 1800 : 3400];
  // Other maps may stand a little closer. From afar all of them show.
  const crowds = crowded(cars, limits.map((l, level) => (level < sized ? l * 1.6 : l))).map((many, level) => (level < sized ? Math.ceil(many * 1.5) : capacity));
  const levels = models[0].rooms.map((_, level) => {
    const store = shapeStore(models, level);
    const { points, corners, first, clear: glass, count, spans } = store;
    const uniforms = {
      points: { value: points },
      corners: { value: corners },
      firstVertex: { value: first },
      glass: { value: glass },
      spans: { value: spans },
      grow: { value: models.map((m) => m.grow ?? 1) },
      tandem: { value: models.map((m) => m.tandem ?? 0) },
      liveries: {
        value: models.map(({ name }) => {
          const worn = liveries[name];
          const { r, g, b } = new T.Color(worn?.body);
          return new T.Vector4(r, g, b, worn ? (worn.beacons === "both" ? 3 : 1) : 0);
        }),
      },
      coats: { value: models.map(({ name }) => new T.Color(liveries[name]?.coat)) },
      cladding: { value: models.map((m) => m.cladding ?? 0) },
      // Behind the front doors of the larger ones the windows are darker.
      tints: {
        value: models.map((m) => new T.Vector2(m.tint ? m.tint[0] : -9, m.tint ? m.tint[1] : 0)),
      },
      taxi: { value: models.findIndex((m) => m.name === taxi) },
      axles,
      helm,
      rearRolled,
      hop,
      dents: { value: scars },
      room: { value: models.map((m) => new T.Vector3(m.size[0] / 2, m.shape.wide, m.size[2])) },
      beat,
      // Which of the cars of this level someone drives.
      driven: { value: -1 },
      winter: snow,
      plates: { value: plates.drawn },
      serials: { value: plates.numbers },
      permits: { value: models.map((m) => new T.Vector2(...permits(m.name))) },
    };
    const near = level < 2;
    const spot = new T.InstancedBufferAttribute(
        new Float32Array(crowds[level] * 4),
        4,
      ),
      look = new T.InstancedBufferAttribute(
        new Float32Array(crowds[level] * 4),
        4,
      );
    const counts = { seen: 0, near: 0, all: 0 };
    // Places come from the store; three.js only counts these.
    const blank = new T.BufferAttribute(new Uint8Array(count * 3), 3);
    const depth = new T.MeshDepthMaterial();
    depth.onBeforeCompile = (s) => dress(s, uniforms, models.length);
    depth.customProgramCacheKey = () => "car depth";
    const [leaving, coming] = [0, 1].map(() => ({
      meshes: [] as T.Mesh[],
      ...Object.fromEntries(
        ["spot", "look"].map((name) => [name, new T.InstancedBufferAttribute(new Float32Array(together * 4), 4)]),
      ) as Record<"spot" | "look", T.InstancedBufferAttribute>,
      cars: [] as number[],
    }));
    const sides = [leaving, coming];
    const layer = (from: number, to: number, clear: boolean) => {
      const geometry = new T.InstancedBufferGeometry();
      geometry.setAttribute("position", blank);
      geometry.setAttribute("normal", blank);
      geometry.setAttribute("spot", spot);
      geometry.setAttribute("look", look);
      geometry.setDrawRange(from, to - from);
      geometry.instanceCount = 0;
      const material = mirror.use(
        near
          ? new T.MeshPhysicalMaterial({ clearcoat: 1 })
          : new T.MeshStandardMaterial(),
      );
      if (clear)
        Object.assign(material, {
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          userData: { hollow: true },
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
        });
      // Panels and grilles are thin sheets, seen from both sides through a window or a gap.
      else if (near) material.side = T.DoubleSide;
      // The body is an open shell, so its lit side has to cast the shadow.
      material.shadowSide = T.DoubleSide;
      material.onBeforeCompile = (s) =>
        dress(s, uniforms, models.length, clear ? "glass" : "body");
      material.customProgramCacheKey = () => `car ${near} ${clear}`;
      const mesh = new T.Mesh(geometry, material);
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `cars ${level}${clear ? " glass" : ""}`;
      if (clear) mesh.renderOrder = 5;
      if (level < sized)
        for (const side of sides) {
          // Nobody drives one of these, and no shadow map is drawn with them.
          const twin = mirror.use(material.clone());
          twin.onBeforeCompile = (s) =>
            dress(s, { ...uniforms, driven: { value: -1 } }, models.length, clear ? "glass" : "body");
          twin.customProgramCacheKey = material.customProgramCacheKey;
          const shape = new T.InstancedBufferGeometry();
          for (const name of ["position", "normal"]) shape.setAttribute(name, blank);
          shape.setAttribute("spot", side.spot);
          shape.setAttribute("look", side.look);
          shape.setDrawRange(from, to - from);
          shape.instanceCount = 0;
          // The places on the chip are not kept here, so three.js cannot work this out later.
          shape.boundingSphere = new T.Sphere();
          const part = new T.Mesh(shape, twin);
          part.frustumCulled = part.visible = false;
          part.receiveShadow = true;
          part.renderOrder = mesh.renderOrder;
          part.name = `${mesh.name} crossing`;
          side.meshes.push(part);
          group.add(part);
        }
      // Those in sight come first. The others only cast shadows.
      mesh.onBeforeRender = (renderer) => {
        geometry.instanceCount = counts.seen;
        if (sent === renderer.info.render.frame) return;
        sent = renderer.info.render.frame;
        unpack(renderer);
      };
      // The sharp map only reaches those beside the viewer, which come next.
      mesh.onBeforeShadow = (_render, _object, _camera, light) =>
        void (geometry.instanceCount = light.userData.extent <= nearMap ? counts.near : counts.all);
      group.add(mesh);
      return mesh;
    };
    const meshes = near
      ? [layer(glass, count, false), layer(0, glass, true)]
      : [layer(0, count, false)];
    return {
      meshes,
      uniforms,
      parcels: store.parcels,
      spot,
      look,
      textures: [points, corners],
      depth,
      counts,
      driven: uniforms.driven,
      /** Those that go over to another level, and those that come from one. */
      leaving,
      coming,
      /** How many of those in sight are on their way. */
      stirring: { value: 0 },
    };
  });
  const lamps = models.map((m) => m.levels && lampsOf(m.levels[0], m));
  // The graphics chip has the shapes from here on.
  for (const model of models) model.levels = undefined;
  // The one car whose door stands open is drawn by itself.
  const ajar = {
    car: -1,
    meshes: [] as T.Mesh[],
    at: [0, 1].map(() => new T.InstancedBufferAttribute(new Float32Array(4), 4)),
    swung: { value: 0 },
    span: { value: new T.Vector4() },
    sill: { value: new T.Vector2() },
    side: { value: -1 },
  };
  for (const door of [0, 1])
    for (const mesh of levels[0].meshes) {
      const clear = mesh.renderOrder > 0;
      const geometry = new T.InstancedBufferGeometry();
      for (const name of ["position", "normal"]) geometry.setAttribute(name, mesh.geometry.attributes[name]);
      geometry.setAttribute("spot", ajar.at[0]);
      geometry.setAttribute("look", ajar.at[1]);
      geometry.setDrawRange(mesh.geometry.drawRange.start, mesh.geometry.drawRange.count);
      geometry.instanceCount = 1;
      // Its empty places are gone from memory by the time a door opens, so nothing can be measured then.
      geometry.boundingSphere = new T.Sphere();
      const material = mirror.use((mesh.material as T.MeshPhysicalMaterial).clone());
      const uniforms = {
        ...levels[0].uniforms,
        driven: { value: -1 },
        doorSpan: ajar.span,
        doorSill: ajar.sill,
        leaf: { value: door },
        swung: ajar.swung,
        doorSide: ajar.side,
      };
      material.onBeforeCompile = (s) => dress(s, uniforms, models.length, clear ? "glass" : "body", true);
      material.customProgramCacheKey = () => `car ajar ${clear}`;
      const shown = new T.Mesh(geometry, material);
      shown.frustumCulled = shown.visible = false;
      shown.receiveShadow = true;
      shown.renderOrder = mesh.renderOrder;
      shown.name = `car ajar${clear ? " glass" : ""}`;
      ajar.meshes.push(shown);
      group.add(shown);
    }
  const rows = new Float32Array(capacity * 8).fill(nowhere);
  // How many numbers were ever given out, and those that are free again.
  let given = 0;
  const free: number[] = [];
  /** Gives cars a number each and writes down where they stand. */
  function place(list: Car[]) {
    return list.map(([x, z, heading, model, paint, moving]) => {
      const i = free.pop() ?? given++;
      const c = Math.cos(heading),
        s = -Math.sin(heading);
      const rise = (dx: number, dz: number) =>
        (ground(x + dx, z + dz) - ground(x - dx, z - dz)) / 2;
      const luck =
        Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      // Snow rests on cars with a low seed, never on one that is driven.
      const seed = moving ? 0.87 + luck * 0.12 : luck;
      const shape = numberOf.get(modelOf(models[model].name, Boolean(moving), luck, (name) => numberOf.has(name)))!;
      rows.set(
        [
          x,
          ground(x, z) + 0.004,
          z,
          heading,
          shape,
          // In whole steps, so that the lamps switched on beside it don't change it.
          paint + (Math.floor(Math.min(0.999, seed) * 4096) + 0.5) / 4096,
          rise(c * 1.4, s * 1.4) / 1.4,
          rise(-s * 0.7, c * 0.7) / 0.7,
        ],
        i * 8,
      );
      return i;
    });
  }
  place(cars);
  const lists = carLists(rows, limits, Array(given).keys());
  const eye = new T.Vector3(Infinity, 0, 0);
  // The one that is driven, those that moved, and where each of them is drawn.
  let driven = -1;
  // Those that go from one level to another at the moment.
  const between = new Set<number>();
  let crossing: Crossing | undefined;
  /** Writes the places of the cars between two levels. */
  function writeBetween() {
    for (const { leaving, coming } of levels)
      for (const side of [leaving, coming]) {
        side.cars.forEach((car, n) => write(side, n, car * 8));
        if (side.cars.length) side.spot.needsUpdate = side.look.needsUpdate = true;
      }
  }
  /** Lets the cars that are due take on their next shape, the nearest first. */
  function cross() {
    const away = (car: number) => Math.hypot(rows[car * 8] - eye.x, rows[car * 8 + 2] - eye.z);
    const due = lists.turning.sort((a, b) => away(a) - away(b)).slice(0, together);
    if (!due.length) return false;
    for (const car of due) {
      const [from, to] = lists.cross(car);
      between.add(car);
      levels[from].leaving.cars.push(car);
      levels[to].coming.cars.push(car);
    }
    const taking = (side: "leaving" | "coming") =>
      levels.flatMap((level) => {
        const { cars, meshes } = level[side];
        for (const m of meshes) (m.geometry as T.InstancedBufferGeometry).instanceCount = cars.length;
        return cars.length ? meshes : [];
      });
    crossing = crossings.start(taking("leaving"), taking("coming"), () => void (looked = -1));
    writeBetween();
    return true;
  }
  /** Hands those that have crossed over to the lists of their level. */
  function arrive() {
    if (!crossing?.over) return;
    crossing = undefined;
    between.clear();
    for (const { leaving, coming } of levels)
      for (const side of [leaving, coming]) {
        side.cars.length = 0;
        for (const m of side.meshes) m.visible = false;
      }
  }
  const awake = new Map<number, [level: number, place: number]>();
  const write = ({ spot, look }: Pick<(typeof levels)[0], "spot" | "look">, n: number, i: number) => {
    for (let k = 0; k < 4; k++) {
      spot.array[n * 4 + k] = rows[i + k];
      look.array[n * 4 + k] = rows[i + 4 + k];
    }
    const model = Math.floor(rows[i + 4]);
    look.array[n * 4] += drawnAs[model] - model;
    if (marks.any()) look.array[n * 4] += 32 * marks.row(i / 8);
  };
  function nearby(x: number, z: number, limit: number, found: number[] = []) {
    for (let i = 0; i < given * 8; i += 8)
      if (Math.abs(rows[i] - x) < limit && Math.abs(rows[i + 2] - z) < limit)
        found.push(i / 8);
    return found;
  }
  const halves = models.map(({ size, shape }): [number, number] => [
    size[0] / 2,
    shape.wide,
  ]);
  // Asked for all the time, so each is made once.
  const views: Float32Array[] = [];
  const fleet: Fleet = {
    nearby,
    row: (n) => (views[n] ??= rows.subarray(n * 8, n * 8 + 8)),
    marks,
    spruce(n) {
      const { name, instead } = models[Math.floor(rows[n * 8 + 4])];
      const best = models.findIndex((m) => m.finest && (m.instead ?? m.name) === (instead ?? name));
      if (best >= 0) rows[n * 8 + 4] = best;
    },
    halves,
    heights: models.map(({ size }) => size[2]),
    axles: models.map((m) => axlesOf(m)),
    build(n) {
      const { name } = models[Math.floor(rows[n * 8 + 4])];
      return buildOf(name, name === taxi && isCab(rows[n * 8 + 5]));
    },
  };
  // Cars that make way for the works in the streets, with where they stand otherwise, and the
  // vehicles of the crews, which are nowhere unless there is work.
  type Changed = { taken: Map<number, number[]>; crews: [CrewCar["model"], number][] };
  const moved = new Map<string, Changed>();
  /** Fetches the models that the street can begin without. */
  async function complete() {
    if (!lacking) return;
    const more = await inflated(`/cars/more${phone ? "-phone" : ""}.bin`, signal);
    for (const { name, levels: shapes } of lateShapes(more)) {
      if (signal.aborted) return;
      const m = numberOf.get(name)!;
      lamps[m] = lampsOf(shapes[0], models[m]);
      parcels.push(...levels.flatMap((level, n) => level.parcels(m, shapes[n])), () => {
        drawnAs[m] = m;
        looked = -1;
      });
      // Each is read in a moment of its own.
      await new Promise((done) => setTimeout(done, 60));
    }
  }
  let sorted = 0,
    hiding: ((x: number, z: number, heading: number) => boolean) | undefined,
    looked = -1;
  // How often other cars than before set off or came to rest.
  let stirs = 0;
  return Object.assign(group, {
    stirs: () => stirs,
    /** Cars that come with a map: gives their numbers, in the same order. */
    add(list: Car[]) {
      if (given - free.length + list.length > capacity) throw Error("Too many cars");
      const numbers = place(list);
      lists.park(numbers);
      looked = -1;
      return numbers;
    },
    /** They go with their map. */
    remove(numbers: Iterable<number>) {
      const gone = new Set(numbers);
      for (const n of gone) {
        marks.mend(n);
        rows[n * 8] = rows[n * 8 + 2] = nowhere;
        free.push(n);
      }
      lists.remove(gone);
      looked = -1;
    },
    /** For the works of one map, takes some cars out of the streets and sets up others, until this is asked again. */
    makeWay(where: string, taken: Iterable<number>, crews: Pick<CrewCar, "model" | "x" | "z" | "heading">[]) {
      const before = moved.get(where);
      for (const [n, row] of before?.taken ?? []) fleet.row(n).set(row);
      for (const [model, n] of before?.crews ?? []) {
        rows[n * 8] = rows[n * 8 + 2] = nowhere;
        spares[model].push(n);
      }
      const now: Changed = { taken: new Map(), crews: [] };
      moved.set(where, now);
      for (const n of taken) {
        now.taken.set(n, [...fleet.row(n)]);
        rows[n * 8] = rows[n * 8 + 2] = nowhere;
      }
      for (const { model, x, z, heading } of crews) {
        const n = spares[model].pop();
        if (n === undefined) continue;
        now.crews.push([model, n]);
        lists.stray(n);
        const c = Math.cos(heading) * 1.4,
          s = -Math.sin(heading) * 1.4;
        fleet.row(n).set([x, ground(x, z) + 0.004, z, heading]);
        rows[n * 8 + 6] = (ground(x + c, z + s) - ground(x - c, z - s)) / 2.8;
        rows[n * 8 + 7] = 0;
      }
      stirs++;
      looked = -1;
      eye.x = Infinity;
    },
    /** Half of the length and of the width of each model. */
    halves,
    /** How tall each model stands. */
    heights: models.map(({ size }) => size[2]),
    /** Where the lamps of a model sit in the shape that it is drawn with now. */
    lampsOf: (model: number) => lamps[drawnAs[model]]!,
    fleet,
    /** What the shape of a car says about the place of its driver. */
    cabin(car: number): Cabin {
      const { shape, tint, size, cab } = models[Math.floor(rows[car * 8 + 4])];
      return cab ? { wide: shape.wide, ...cab } : { ...shape, height: size[2], pillar: tint?.[0] };
    },
    /** Opens a front door, from 0 to 1. Only one car has an open door at a time. */
    open(car: number, wide: number, place?: Pick<Place, "hinge" | "edge" | "side">) {
      const now = wide > 0 && place ? car : -1;
      if (now !== ajar.car) looked = -1;
      ajar.car = now;
      for (const m of ajar.meshes) m.visible = now >= 0;
      if (now < 0) return;
      const { roof, cabin, belt, wide: aside, height } = this.cabin(car);
      ajar.span.value.set(place!.edge, place!.hinge, aside, height);
      ajar.sill.value.set(belt, (cabin[1] - roof[1]) / Math.max(0.2, height - belt));
      ajar.side.value = place!.side;
      ajar.swung.value = 1.15 * wide * place!.side;
      const [spot, look] = ajar.at;
      write({ spot, look }, 0, car * 8);
      spot.needsUpdate = look.needsUpdate = true;
    },
    complete,
    /** The resting cars within a distance: x, y, z, heading, model, seed and the slope both ways. */
    around: (x: number, z: number, limit: number) =>
      nearby(x, z, limit)
        .filter((n) => !awake.has(n))
        .map(fleet.row)
        .filter((row) => !hiding?.(row[0], row[2], row[3])),
    /** Draws the cars that move where they are now. Nobody drives without a `car`. */
    steer(car: number, moving: Iterable<number>, at?: Helm) {
      if (at) {
        helm.value.set(at.steer, at.rolled, Number(at.braking));
        rearRolled.value = at.rolledRear;
        hop.value.fromArray(at.hop);
      }
      beat.value = (performance.now() / 1000) % 1000;
      show();
      const stirring = new Set(moving);
      if (car >= 0) stirring.add(car);
      const others =
        car !== driven ||
        stirring.size !== awake.size ||
        [...stirring].some((n) => !awake.has(n));
      driven = car;
      if (others) {
        stirs++;
        awake.clear();
        for (const n of stirring) awake.set(n, [-1, 0]);
        // Sorted anew with the next view.
        looked = -1;
        return;
      }
      for (const [car, [level, n]] of awake)
        if (level >= 0) write(levels[level], n, car * 8);
      if (crossing) writeBetween();
      for (const { spot, look, stirring } of levels) {
        if (!stirring.value) continue;
        for (const a of [spot, look]) {
          // They come first in every list.
          a.addUpdateRange(0, stirring.value * 4);
          a.needsUpdate = true;
        }
      }
    },
    /**
     * Sorts the cars by their distance from the eye. Says whether other ones than before
     * cast a shadow.
     */
    follow(
      sight: Sight,
      at: T.Vector3,
      hidden?: (x: number, z: number, heading: number) => boolean,
      /** How much larger than in a laptop's window everything looks. */
      enlarged = 1,
    ) {
      const moved = eye.distanceTo(at);
      const above = hidden ? 0.4 : Math.max(3, at.y * 0.05);
      const same = moved < above && hidden === hiding;
      // Those on their way come closer and go away by themselves.
      if (awake.size > 1 && performance.now() - sorted > 220) looked = -1;
      if (same && looked === sight.before) return false;
      looked = sight.before;
      sorted = performance.now();
      if (!same) eye.copy(at);
      hiding = hidden;
      for (const n of awake.keys()) {
        awake.set(n, [-1, 0]);
        lists.stray(n);
      }
      const street = sight.skyline.on;
      // In the street nothing further off than the shadow maps reach throws a shadow into view.
      arrive();
      const sort = () =>
        lists.sort(eye, sight, awake, driven, hidden, street ? 700 : Infinity, street ? besides : Infinity, ajar.car, enlarged, between);
      sort();
      if (!crossing && cross()) sort();
      levels.forEach((all, level) => {
        const { meshes, spot, look, counts } = all;
        const { going, seen, beside, rest } = lists.levels[level];
        const upTo = (many: number) => Math.min(many, crowds[level]);
        counts.seen = upTo(going.count + seen.count);
        counts.near = upTo(counts.seen + beside.count);
        counts.all = upTo(counts.near + rest.count);
        all.driven.value = -1;
        all.stirring.value = going.count;
        let n = 0;
        for (const { cars, count } of [going, seen, beside, rest])
          for (let k = 0; k < count && n < crowds[level]; k++, n++) write(all, n, cars[k] * 8);
        for (let k = 0; k < going.count; k++) {
          const car = going.cars[k];
          awake.set(car, [level, k]);
          if (car === driven) all.driven.value = k;
        }
        for (const mesh of meshes) {
          mesh.geometry.instanceCount = counts.all;
          mesh.visible = counts.all > 0;
        }
        for (const a of [spot, look]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, counts.all * 4);
          a.needsUpdate = true;
        }
      });
      return !same;
    },
    dispose() {
      scars.dispose();
      plates.drawn.dispose();
      plates.numbers.dispose();
      for (const l of levels) {
        for (const t of l.textures) t.dispose();
        l.depth.dispose();
      }
    },
  });
}
