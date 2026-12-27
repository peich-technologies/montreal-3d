import * as T from "three";
import { needled, onWood, type Leaf, type Plant } from "./growth";
import { boughSheet, leafMaterial, leafSheet, woodMaterial } from "./leafage";
import { shownOnce } from "./pictures.ts";
import { portraits, type Portraits } from "./portraits";

type Level = "near" | "middle";
/** The share of the leaves of a plant that its bare twigs take the place of. Most sprays of a larch sit on its boughs. */
export const twigShare = (leaf: Leaf) => (leaf === "larch" ? 0.6 : onWood);

/**
 * What the plants of every area are drawn with: sheets of leaves, wood, and pictures of each model
 * for those further off. All of it takes long to draw, and is the same everywhere.
 */
export function foliage(bark: T.Texture | null, phone: boolean) {
  const painted = typeof document !== "undefined" && Boolean(bark);
  const sheets = new Map<Leaf | "twigs", T.CanvasTexture>();
  // Trees further off wear whole boughs on each card, and bare twigs keep their sheet.
  const boughs = new Map<Leaf | "twigs", T.CanvasTexture>();
  function draw(leaf: Leaf | "twigs") {
    if (sheets.has(leaf)) return;
    const sprays = leafSheet(leaf, phone ? 768 : 1024);
    sheets.set(leaf, sprays);
    boughs.set(
      leaf,
      leaf === "twigs" ? sprays : shownOnce(boughSheet(sprays, 512)),
    );
    shownOnce(sprays);
  }
  const from = (all: typeof sheets) => (leaf: Leaf | "twigs") => {
    if (!painted) return null;
    draw(leaf);
    return all.get(leaf)!;
  };
  const sheet = from(sheets);
  const cards = { near: sheet, middle: from(boughs) };
  const timber = { near: woodMaterial(bark, "near"), middle: woodMaterial(bark, "middle") };
  const worn = new Map<string, T.MeshLambertMaterial>();
  function wear(leaf: Leaf | "twigs", level: Level, kind: "leaves" | "needles" | "twigs") {
    const key = leaf + level;
    if (!worn.has(key)) worn.set(key, leafMaterial(cards[level](leaf), level, kind));
    return worn.get(key)!;
  }
  let album: Portraits | undefined,
    ready: Promise<Portraits> | undefined,
    pictured: boolean | undefined;
  const materials = () => [...Object.values(timber), ...worn.values(), ...(album ? [album.material, album.bare, album.shade] : [])];
  return {
    sheet,
    /** Whether the leaves of a kind are drawn already. */
    drawn: (leaf: Leaf) => sheets.has(leaf),
    timber,
    leaves: (leaf: Leaf, level: Level) => wear(leaf, level, needled(leaf) ? "needles" : "leaves"),
    bare: (level: Level) => wear("twigs", level, "twigs"),
    /** The pictures, once their programs are ready. */
    portraits: (render: T.WebGLRenderer) =>
      (ready ??= (async () => {
        const pages = portraits(render, phone);
        await pages.prepare();
        return (album = pages);
      })()),
    /** Takes the pictures of every model as it stands in a season. */
    shoot(models: Plant[], winter: boolean) {
      if (!album || pictured === winter) return;
      pictured = winter;
      album.shoot(models, (p) => {
        const naked = winter && !["spruce", "pine"].includes(p.form);
        return {
          map: sheet(naked ? "twigs" : p.leaf)!,
          share: naked ? twigShare(p.leaf) : 1,
          naked,
        };
      });
    },
    /** All that stays when an area goes. */
    kept: (): (T.Material | T.Texture)[] => [...materials(), ...sheets.values(), ...boughs.values()],
    dispose() {
      album?.dispose();
      for (const one of [...materials(), ...sheets.values(), ...boughs.values()]) one.dispose();
    },
  };
}
export type Foliage = ReturnType<typeof foliage>;
