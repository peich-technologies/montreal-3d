import * as T from "three";
import { Pictures } from "./pictures.ts";
import { surfaceShader, type pavingScans } from "../paving";

import library from "./ground-materials.json";

export function yardMaterials(
  scans: ReturnType<typeof pavingScans>,
  lawn: T.Texture,
  cover: T.Texture,
  mapBox: T.IUniform<T.Vector4>,
  snow: T.IUniform<number>,
  grassTint: T.IUniform<T.Color>,
  refresh: () => void,
) {
  const loader = new Pictures();
  const tiles = library.map(({ name }) => {
    const tile = loader.load("/greenery/" + name + ".webp", refresh);
    tile.wrapS = tile.wrapT = T.RepeatWrapping;
    tile.anisotropy = 4;
    return tile;
  });
  function apply(material: T.Material) {
    material.customProgramCacheKey = () => "forecourts";
    material.onBeforeCompile = (shader) => {
      shader.uniforms.snow = snow;
      shader.uniforms.grassTint = grassTint;
      shader.uniforms.lawn = { value: lawn };
      shader.uniforms.cover = { value: cover };
      shader.uniforms.mapBox = mapBox;
      tiles.forEach((value, i) => (shader.uniforms["yard" + i] = { value }));
      shader.vertexShader =
        "attribute float finish;varying float surfaceId;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nsurfaceId=finish;",
        );
      shader.fragmentShader =
        "varying float surfaceId;uniform float snow;uniform vec3 grassTint;uniform sampler2D lawn;uniform sampler2D cover;uniform vec4 mapBox;\n" +
        tiles.map((_, i) => "uniform sampler2D yard" + i + ";").join("") +
        "\n" +
        shader.fragmentShader;
      const choices = library
        .map(
          ({ metres, mean, tint, relief }, i) =>
            `if(surfaceId<${i + 0.5}){
           sampleRGB=texture2D(yard${i},slab/${metres.toFixed(2)}).rgb;
           meanTone=${mean}; tint=vec3(${tint.join(",")}); bump=${relief};
         } else `,
        )
        .join("");
      surfaceShader(
        shader,
        scans,
        `
       vec3 sampleRGB, tint;
       float meanTone,bump;
       ${choices}{sampleRGB=vec3(.5);meanTone=.5;bump=.01;tint=vec3(.29,.27,.18);}
       if(surfaceId>8.5){sampleRGB=texture2D(yard1,slab/1.8).rgb;meanTone=.486;tint=vec3(.398,.367,.325);bump=.006;}
       float grain=textureTone(aggregate,groundPoint*.62,.51);
       float wear=textureTone(castStone,groundPoint*.164,.49);
       float value=dot(sampleRGB,vec3(.25,.6,.15))-meanTone;
       float shade=clamp(1.+value*3.3+wear*.94+grain*1.17,.18,2.3);
       vec3 rgb=tint*shade;
       relief=value*bump+grain*.004;
       if(surfaceId<.5){
         float chip=textureTone(yard2,slab*.67,.635);
         rgb*=clamp(1.+chip*2.2+grain*1.45,.38,1.76);
         relief+=chip*.013;
       }
       float vegetation=texture2D(cover,(groundPoint-mapBox.xy)/vec2(mapBox.z,-mapBox.w)+.5).r;
       float fine=textureTone(lawn,groundPoint*.48,.268);
       float green=surfaceId>8.5?0.:surfaceId>7.5?1.:smoothstep(.44,.56,vegetation+fine*.12);
       // Bark lies in a bed; grass and weeds creep in from its rim.
       float creep=textureTone(aggregate,groundPoint*.09,.51)*1.6+wear*1.2+grain*.6;
       if(surfaceId>4.5&&surfaceId<5.5) green=max(green,smoothstep(-.05,.1,creep));
       vec3 turf=grassTint*mix(vec3(.078,.108,.043),vec3(.054,.086,.031),clamp(vegetation*.8+wear,0.,1.));
       turf*=clamp(1.+fine*2.6+wear*1.3+grain*1.1+creep*.35,.3,1.9);
       // Thin grass, soil and dead leaves along the edges.
       float rim=1.-smoothstep(.05,.55,slab.y+creep*.35);
       vec3 soil=vec3(.085,.066,.045)*clamp(1.+grain*3.,.4,1.8);
       turf=mix(turf,soil,green*clamp(rim*.7+smoothstep(.07,.17,wear-fine*.35+creep*.2)*.6,0.,.8));
       float litter=smoothstep(.1,.15,textureTone(aggregate,groundPoint*1.37,.51)+rim*.06);
       turf=mix(turf,vec3(.17,.115,.05),litter*.45);
       rgb=mix(rgb,turf,green);
       relief+=fine*.012*green;
       float powder=clamp(.41+wear*.86+grain*.63+green*.65,.21,1.);
       rgb=mix(rgb,vec3(.7,.775,.846)*(1.+fine*.48),powder*snow);
       float contact=smoothstep(-.04,.38,slab.y+grain*.075);
       diffuseColor.rgb=rgb*(.66+.34*contact);
      `,
      );
    };
  }
  return {
    apply,
    mulch: tiles[library.findIndex((t) => t.name === "mulch")],
    dispose() {
      for (const tile of tiles) tile.dispose();
    },
  };
}
