import type { Age, Form } from "./growth";
import type { Season } from "./seasons";
import * as T from "three";
import type { District } from "./geo";

export type Forest = {
  species: [string, string][];
  /** Kind, width of the trunk in cm, years surveyed and planted, height and radius in metres, seen by the laser, and 1 where nobody measured the trunk. */
  records: [number, number, number, number, number, number, number, number?][];
  beds: [number, number, number, number][];
  /** Trees that lean away from a wall beside them: the tree, the twentieths of its width that it lost, and its lean in fiftieths. */
  besideWalls?: [number, number, number, number][];
};

export function treeInfo(forest: Forest, index: number) {
  const [species, diameter, year, planted, height, radius, canopy, assumed] =
    forest.records[index];
  const [latin, name] = forest.species[species];
  return {
    latin,
    name,
    diameter: assumed ? undefined : diameter,
    year,
    planted,
    height,
    radius,
    canopy,
    index,
  };
}

type Colours = {
  form: Form;
  bark: string;
  spring: string;
  color: string;
  /** Colours that the leaves turn to, then the chance to be green still and to have lost many leaves. */
  autumn: string[];
  late: number;
  fallen: number;
};
const colours = (
  form: Form,
  bark: string,
  spring: string,
  color: string,
  autumn: string,
  late = 0.35,
  fallen = 0.3,
): Colours => ({
  form,
  bark,
  spring,
  color,
  autumn: autumn.split(" "),
  late,
  fallen,
});
// prettier-ignore
const kinds: [RegExp, Colours][] = [
  // Habit of growth, bark, and the leaves in spring, summer and autumn.
  [/^Acer saccharinum/, colours("silver", "#8d867d", "#8fa257", "#607a3e", "#b9ab52 #c6ad45 #a3a350", 0.4, 0.25)],
  [/^Acer (platanoides|pseudoplatanus|miyabei|campestre)/, colours("norway", "#71695f", "#93a544", "#4c6a2e", "#cda52e #d3b43c #bd8a28", 0.45, 0.15)],
  [/^Acer (x freemanii|rubrum)/, colours("ash", "#8a847b", "#9a9650", "#557338", "#a3301f #b84a22 #8c2822", 0.1, 0.3)],
  [/^Acer saccharum/, colours("norway", "#7b736a", "#93a64c", "#4f6e31", "#c65f22 #cf8430 #b4431f", 0.15, 0.2)],
  [/^Acer (ginnala|tataricum)/, colours("ornamental", "#7d756b", "#93a54b", "#557036", "#9c2c22 #b3482a", 0.1, 0.3)],
  [/^Acer negundo/, colours("silver", "#7f7566", "#9bad58", "#66803d", "#b8aa58 #a5a054", 0.3, 0.4)],
  [/^Gleditsia/, colours("locust", "#6d6055", "#a3b456", "#6b8439", "#d3b63c #dcc04a", 0.15, 0.45)],
  [/^(Gymnocladus|Robinia|Maackia|Phellodendron)/, colours("locust", "#7b6d60", "#9aa65c", "#5d7a37", "#bfae50 #a9a54c", 0.4, 0.4)],
  [/^(Fraxinus|Juglans|Carya|Sorbus)/, colours("ash", "#847a6c", "#97ab53", "#577234", "#b89e40 #86583e #744644", 0.15, 0.55)],
  [/^Tilia/, colours("linden", "#736a5f", "#98ad4c", "#4f6e30", "#b5a344 #a39e4c", 0.45, 0.25)],
  [/^(Ulmus (americana|x hollandica|x 'Morton|x 'Accolade|x New|davidiana|wilsoniana)|Zelkova)/, colours("elm", "#786c5e", "#8ea34a", "#4f6d30", "#b99a3e #a48f42", 0.35, 0.3)],
  [/^(Ulmus|Celtis|Ostrya|Carpinus|Betula|Alnus|Corylus)/, colours("elm", "#7e7467", "#96a94f", "#58753a", "#a9a34a #bba446", 0.6, 0.2)],
  [/^(Quercus|Fagus)/, colours("oak", "#6f665b", "#98a452", "#4a672e", "#8a4c2a #9a652e #7d3c28", 0.35, 0.1)],
  [/^(Catalpa|Magnolia|Aesculus|Platanus)/, colours("linden", "#84796a", "#a0b358", "#64803c", "#a89c48 #97803c", 0.4, 0.4)],
  [/^(Ginkgo|Populus|Liriodendron|Liquidambar)/, colours("ginkgo", "#81776a", "#9fb253", "#668239", "#dab634 #cdb244", 0.2, 0.35)],
  [/^Picea pungens/, colours("spruce", "#8a7a6c", "#667c70", "#526a60", "#526a60")],
  [/^(Pinus)/, colours("pine", "#7b6553", "#4c6644", "#354d38", "#354d38")],
  [/^(Larix|Metasequoia|Taxodium)/, colours("larch", "#75604f", "#94ad57", "#64823f", "#cf9a34")],
  [/^(Picea|Abies|Thuja|Tsuga|Juniperus|Pseudotsuga|Taxus|Chamaecyparis)/, colours("spruce", "#8a796b", "#466241", "#304832", "#304832")],
];
const other = colours("ornamental", "#776c62", "#94a94c", "#55723a", "#b27c3c #9a4c32 #ab8f3e");
const orchard = /^(Malus|Prunus|Pyrus|Amelanchier|Magnolia)/;

export function profile(latin: string) {
  const kind = kinds.find(([name]) => name.test(latin))?.[1] ?? other;
  const evergreen = kind.form === "spruce" || kind.form === "pine";
  const purple =
    /Crimson|Schubert|Royal Red|Thundercloud|Royalty|Royal Raindrops|Purpurea|Bloodgood/.test(
      latin,
    );
  const upright =
    !evergreen &&
    /Columnar|Pyramidalis|Fastigiata|Princeton Sentry|Goldspire|Colonnade|Crimson Spire|Armstrong|Chantecleer|Street Keeper/.test(
      latin,
    );
  const golden = /Sunburst|Aurea|Golden|Frisia/.test(latin);
  return {
    ...kind,
    evergreen,
    upright,
    form: upright ? ("column" as Form) : kind.form,
    bark: latin.startsWith("Betula pap") ? "#d8d0c2" : kind.bark,
    color: purple ? "#4b2a2b" : golden ? "#8c9a42" : kind.color,
    spring: purple ? "#6d3a37" : kind.spring,
    autumn: purple ? ["#7a3428"] : kind.autumn,
    bloom: orchard.test(latin)
      ? /^Malus/.test(latin)
        ? "#d9a5b0"
        : "#e4dcd6"
      : undefined,
  };
}
export type BotanicalProfile = ReturnType<typeof profile>;

const mirrored = new T.Color("#5c7a6c");

/** Two colours that the leaves of one tree mix, and the share of its leaves that it still has. */
export function leafColors(
  tree: BotanicalProfile,
  index: number,
  season: Season,
): [T.Color, T.Color, number] {
  const chance = (k: number) => {
    const v = Math.sin(index * 12.9898 + k * 78.233) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  const turning = season === "autumn" && !tree.evergreen;
  const first = new T.Color(
    turning
      ? tree.autumn[Math.floor((chance(5) * 0.5 + 0.5) * tree.autumn.length)]
      : season === "spring"
        ? tree.spring
        : tree.color,
  ).offsetHSL(
    (turning ? 0.012 : 0.013) * chance(1),
    0.05 * chance(2) - (turning ? 0.06 : 0.07),
    0.028 * chance(3),
  );
  // Leaves in the sun of July mirror some of the blue sky.
  if (season === "summer" && !tree.evergreen) first.lerp(mirrored, 0.36);
  // By late May most leaves have lost their first yellow.
  if (season === "spring" && !tree.evergreen)
    first.lerp(new T.Color(tree.color), 0.45).lerp(mirrored, 0.2);
  // Some trees are still half green in October.
  const late = turning && chance(4) * 0.5 + 0.5 < tree.late;
  if (late) first.lerp(new T.Color(tree.color), 0.55 + 0.4 * Math.abs(chance(6)));
  let full = 1;
  if (turning) {
    const lost = (chance(7) * 0.5 + 0.5) / tree.fallen;
    full = lost < 1 && !late ? (lost < 0.3 ? 0.07 : 0.2 + 0.4 * lost) : 0.78 + 0.22 * Math.abs(chance(8));
  }
  const second = first.clone();
  if (season === "spring" && tree.bloom) return [second, new T.Color(tree.bloom), 1];
  if (turning) second.offsetHSL(-0.012, 0, -0.04).lerp(new T.Color(tree.color), 0.3);
  else second.offsetHSL(-0.01, 0, 0.045);
  return [first, second, full];
}
/** Radius of the trunk in metres, from its measured width 1.4 metres above the ground. */
export const trunkRadius = (diameter: number) =>
  Math.min(0.75, Math.max(0.018, diameter / 200));

/** The model of a plant that suits its size. */
export function ageOf(radius: number, height: number): Age {
  const size = Math.max(radius, height * 0.3);
  return size < 2 ? "young" : size < 5.2 ? "grown" : "great";
}

export function pickTree(
  points: District["trees"],
  forest: Forest,
  ray: T.Ray,
  ground: (x: number, z: number) => number,
  limit: number,
) {
  let best: number | undefined;
  const p = new T.Vector3(),
    top = new T.Vector3(),
    hit = new T.Vector3(),
    sphere = new T.Sphere();
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    if (Math.abs(x - ray.origin.x) > 200 || Math.abs(z - ray.origin.z) > 200)
      continue;
    const [, dbh, , , h, r] = forest.records[i];
    const y = ground(x, z);
    p.set(x, y, z);
    top.set(x, y + h * 0.63, z);
    const trunk =
      ray.distanceSqToSegment(p, top, hit) < (0.09 + dbh * 0.005) ** 2;
    sphere.center.set(x, y + h * 0.69, z);
    sphere.radius = Math.min(0.25 * h, 0.78 * r);
    if (!trunk && !ray.intersectSphere(sphere, hit)) continue;
    const distance = ray.origin.distanceTo(hit);
    if (distance < limit) {
      limit = distance;
      best = i;
    }
  }
  return best;
}

function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
