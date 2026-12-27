import type { Park } from "./park";
import { yardMaterials } from "./forecourts";
import { forecourtGeometry, forecourtsAround, type Approach, type Yard } from "./slabs";
import { blades } from "./grass";
import { land, landBody, landGlsl } from "./land";
import { mottlingGlsl } from "./mottling";
import { surfaceShader } from "../paving";
import type { Chore } from "./chores";
import { pavementHeight, sidewalkGeometry, sidewalksAround } from "./slabs";
import { pitGeometry, pitsAround, treePits } from "./treePits";
import type { Streets } from "./curb";
import { inked, type Sheet, type Soil } from "./soil";
import * as T from "three";
import { boxOf } from "./grid.ts";
import { emptySurface } from "./empty";
import { ringBounds, type District, type Point } from "./geo";

/** The ground of one part of the city, and the sidewalks and forecourts that are built around the viewer. */
export function pavement(
  soil: Soil,
  /** The folder of the area's files. */
  base: string,
  data: District,
  material: T.MeshLambertMaterial,
  streets: Streets,
  yards: Yard[],
  refresh: () => void,
  fields: Pick<Park, "outlines"> | undefined,
  phone: boolean,
  /** Is given the work to do where streets were added to ground that is laid already. */
  relaid: (work: Chore) => void,
) {
  const { texture, center, scans, lawn, snow, grassTint } = soil;
  // Where the sidewalks were last built, which may be before the ground around is painted.
  const laid = new T.Vector2(Infinity, Infinity);
  const walks = [...data.walk];
  let crossing: Approach[] = [];
  const sheet: Sheet = {
    roads: inked([...data.road, ...data.junction]),
    walks: inked(walks),
    // No blade of grass grows on them.
    bare: inked([...Object.values(fields?.outlines ?? {}).flat(), data.jarry.pond]),
    yards,
    crossing: () => crossing,
    routes: streets.routes,
  };
  const leave = soil.join(sheet);
  const concrete = new T.MeshLambertMaterial({ side: T.DoubleSide });
  concrete.shadowSide = T.BackSide;
  const sidewalk = new T.Mesh(emptySurface(), concrete);
  const ground = land(base, material.map!, soil, refresh, boxOf(data.heights));
  const cover = ground.cover.value;
  // Grass grows wild around the pond, if there is one.
  const nowhere = 1e6,
    [px0, pz0, px1, pz1] = data.jarry.pond.length ? ringBounds(data.jarry.pond) : [nowhere, nowhere, nowhere, nowhere];
  const grass = blades(
    data.heights,
    ground,
    texture,
    center,
    new T.Vector4(px0 - 3, pz0 - 3, px1 + 3, pz1 + 3),
    phone,
  );
  const yard = yardMaterials(scans, lawn, cover, ground.mapBox, snow, grassTint, refresh);
  const courts = new T.Mesh(
    emptySurface(),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  );
  yard.apply(courts.material);
  const pits = treePits(yard.mulch, snow);
  sidewalk.add(pits);
  const coverage = `
    vec2 uvLocal=(groundPoint-origin)*vec2(1.,-1.)/160.+.5;
    vec4 path=texture2D(upClose,uvLocal);
    path.a=clamp((path.a-.42)/.58,0.,1.);
    float edge=1.-smoothstep(.35,.485,max(abs(uvLocal.x-.5),abs(uvLocal.y-.5)));
    float chroma=max(max(path.r,path.g),path.b)-min(min(path.r,path.g),path.b);
  `;
  function localLayer(shader: Parameters<T.Material["onBeforeCompile"]>[0]) {
    shader.uniforms.upClose = { value: texture };
    shader.uniforms.snow = snow;
    shader.uniforms.origin = { value: center };
    shader.fragmentShader =
      "uniform float snow;uniform sampler2D upClose;uniform vec2 origin;\n" +
      shader.fragmentShader;
  }
  concrete.onBeforeCompile = (shader) => {
    localLayer(shader);
    shader.uniforms.patchy = ground.patchy;
    shader.fragmentShader =
      mottlingGlsl +
      `
      float dimple(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f);
        vec4 r=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5);
        return mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y); }
      ` + shader.fragmentShader;
    surfaceShader(
      shader,
      scans,
      `
      ${coverage}
      diffuseColor.rgb=concreteColor(groundPoint,slab.x,slab.y,relief);
      if(chroma>.14 || path.r>.85) diffuseColor.rgb=mix(diffuseColor.rgb,path.rgb,path.a*edge);
      // Soil, moss and trodden grass creep over the edge that lies away from the roadway.
      float inland=textureLod(upClose,uvLocal,3.4).a;
      float ragged=mottles(groundPoint*2.3)*.6+mottles(groundPoint*11.)*.4-.5;
      float creep=smoothstep(.86,.6,inland+ragged*.42)*edge;
      if(slab.y<.5||slab.y>1.5){
        vec3 earth=mix(vec3(.13,.108,.077),vec3(.078,.092,.036),smoothstep(.45,.62,mottles(groundPoint*1.1+31.)));
        diffuseColor.rgb=mix(diffuseColor.rgb,earth*(1.+textureTone(aggregate,groundPoint*.8,.51)*4.),creep*.8);
      }
      polish*=1.-snow;
      float dusting=clamp(.17+slab.y*.43+textureTone(aggregate,groundPoint*.6,.5)*.9,.06,.84);
      // Feet pack the snow into a grey crust that breaks open along the way.
      float crust=textureTone(castStone,groundPoint*.17,.49);
      vec2 bent=groundPoint+dimple(groundPoint*1.3)*.4;
      float soles=dimple(bent*vec2(3.4,3.1))*.6+dimple(bent*7.3+9.)*.4-.5, powder=textureTone(aggregate,groundPoint*.43,.51);
      float bared=smoothstep(.13,.3,dimple(groundPoint*.55+3.)*.6+soles*.5+crust*1.6-.3+slab.y*.05);
      float face=step(.5,slab.y)*step(slab.y,1.5);
      // Snow does not hold on the face of a kerb.
      float packed_=mix(.96,.35,bared*.8)*(1.-.75*face);
      vec3 trodden=mix(vec3(.55,.55,.55),vec3(.86,.88,.905),clamp(.66+crust*1.3+soles*.75+powder*.4,0.,1.));
      relief=mix(relief,soles*.03+crust*.02+powder*.003,snow*packed_);
      diffuseColor.rgb=mix(diffuseColor.rgb,trodden,snow*max(dusting*.6*(1.-face),packed_)*(1.-step(.14,chroma)));
    `,
    );
  };
  material.onBeforeCompile = (shader) => {
    localLayer(shader);
    Object.assign(shader.uniforms, ground);
    shader.fragmentShader = landGlsl + shader.fragmentShader;
    surfaceShader(
      shader,
      scans,
      `
 #include <map_fragment>
 ${coverage}
 float covered=path.a*edge>.995?1.:0.;
 ${landBody}
 // Close by, the streets' exact outlines and painted lines replace the coarser picture.
 if(path.a*edge>.01){
   vec3 near=path.rgb;
   if(chroma<.07 && path.r<.44){
     // From 0 on the roadway to .64 against the kerb.
     float gutter=clamp((.142-path.r)*7.,0.,.64);
     float across=pixelAcross(plane), grit=texture2D(lawn,plane*.67).r-.268;
     near=asphaltColor(plane,relief)*.82;
     // Rain and brooms leave sand along the kerb, with leaves and scraps in it.
     float heaps=mottles(plane*.9+5.);
     float sand=smoothstep(.02,.3,gutter+(heaps-.5)*.34+grit*.3-.06)*smoothstep(0.,.03,gutter);
     float sharp=1.-smoothstep(.006,.05,across);
     near=mix(near,vec3(.112,.1,.083)*clamp(1.+grit*2.6*sharp+(heaps-.5)*.9,.4,1.8),sand*.72);
     float scraps=smoothstep(.2,.26,(texture2D(lawn,plane*.29+.4).r-.268)*(1.+sharp)+(heaps-.62)*.5)*sand;
     near=mix(near,vec3(.17,.115,.052)*(.7+heaps*.8),scraps*.8);
     // Damp and shadow in the joint itself.
     near*=1.-.55*smoothstep(.36,.64,gutter);
     polish*=1.-.8*sand;
     near=mix(near,vec3(.53,.57,.64),snow*gutter*clamp(.94+grit*2.4,0.,1.45));
   }
   rgb=mix(rgb,near,edge*path.a);
   if(chroma>=.07||path.r>=.44) polish*=1.-edge*path.a;
 }
 if(snow>0.){
   float street=smoothstep(-.1,.1,region.g)*(1.-smoothstep(.1,.5,region.r));
   float grain=texture2D(lawn,plane*.33).r-.268;
   float trails=mottles(plane*.21)-.5;
   // Salt and ploughs leave a thin crust on the roadway, torn open to the asphalt.
   float torn=textureTone(castStone,plane*.23,.49)*2.4+grain*1.1*(1.-smoothstep(.1,.5,px));
   vec3 powder=vec3(.87,.9,.94)*clamp(.97+grain*.4*(1.-smoothstep(.1,.5,px))+trails*.08,.76,1.05);
   relief=mix(relief,grain*.012+trails*.05,1.-street);
   rgb=mix(rgb,powder,snow*mix(mix(.72+trails*.7,.97,grassy),clamp(.22+trails*.6+torn*.5,.02,.8),street));
 }
 polish*=1.-snow;
 diffuseColor.rgb=rgb;
 `,
    );
  };
  // What is known of each sidewalk and forecourt around the last place.
  const paved: Parameters<typeof sidewalkGeometry>[4] = new Map();
  const yarded: Parameters<typeof forecourtsAround>[6] = new Map();
  const reach = 110;
  return {
    scans,
    sidewalk,
    courts,
    grass,
    snow,
    grassTint,
    ground,
    /** Lays the ground around a place, a little at a time. */
    *move(x: number, z: number, approaches: Approach[]): Chore {
      for (const _ of sidewalksAround(walks, data.heights, x, z, paved)) yield;
      for (const _ of forecourtsAround(yards, data.heights, x, z, reach, approaches, yarded)) yield;
      yield;
      const courtyards = forecourtGeometry(yards, data.heights, x, z, reach, approaches, yarded);
      yield;
      const slabs = sidewalkGeometry(walks, data.heights, x, z, paved);
      yield;
      const cut = yield* pitsAround(data.walk, data.trees, x, z);
      const openings = pitGeometry(cut, data.heights);
      yield;
      crossing = approaches;
      for (const [mesh, shape] of [[courts, courtyards], [sidewalk, slabs], [pits, openings]] as const) {
        mesh.geometry.dispose();
        mesh.geometry = shape;
      }
      laid.set(x, z);
    },
    /** Adds kerbed islands, and closes gaps in the roadway. */
    extend(islands: Point[][][], gaps: Point[][][]) {
      walks.push(...islands);
      const added = [inked(islands), inked(gaps)];
      sheet.walks.push(...added[0]);
      sheet.roads.push(...added[1]);
      // What lies out of sight waits until someone comes near.
      const { x, y } = laid;
      if (!added.flat().some((p) => p.x0 < x + 90 && p.x1 > x - 90 && p.z0 < y + 90 && p.z1 > y - 90)) return;
      relaid(this.move(x, y, crossing));
    },
    dispose() {
      leave();
      yard.dispose();
      cover.dispose();
      grass.drain();
      ground.turf.value.dispose();
    },
  };
}
