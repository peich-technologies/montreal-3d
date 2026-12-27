import * as T from "three";
import { squeezer, type Size, type Squeezer } from "./squeeze.ts";

// Smaller pictures gain too little to be worth a turn.
const least = 256 * 256;
let chip: { render: T.WebGLRenderer; press?: Squeezer } | undefined;
const waiting = new Map<T.Texture, Size | undefined>();
let busy = false;

/** Handles one waiting picture at a time, between two frames. */
function next() {
  if (busy || !chip) return;
  busy = true;
  setTimeout(() => {
    busy = false;
    const [first] = waiting;
    if (!first || !chip) return chip?.press?.rest();
    const [texture] = first;
    // Giving it to the chip here notes its size.
    if (!first[1]) chip.render.initTexture(texture);
    const size = waiting.get(texture);
    waiting.delete(texture);
    if (size) chip.press?.replace(texture, size);
    next();
  });
}

/** Pictures go to this renderer from now on, and take a quarter of the room there. */
export function hangPictures(render: T.WebGLRenderer) {
  const own = (chip = { render, press: squeezer(render) });
  next();
  return {
    squeezer: own.press,
    dispose() {
      own.press?.dispose();
      if (chip === own) chip = undefined;
    },
  };
}

/** A smaller copy of a drawing that this renderer made, for the caller to dispose of. */
export function smallCopy(render: T.WebGLRenderer, drawing: T.Texture, width: number, height: number, layers = 0) {
  const made = chip?.render === render && chip.press?.copy(drawing, width, height, layers);
  if (!made) return;
  const small = new T.ExternalTexture(made);
  // three leaves pictures that it did not make itself on the chip.
  small.addEventListener("dispose", () => render.getContext().deleteTexture(made));
  return small;
}

function forget(texture: T.Texture) {
  const picture = texture.source.data as { width: number; height: number; depth?: number } | null;
  if (!picture) return;
  const { width, height, depth = 0 } = picture;
  texture.source.data = null;
  if (typeof HTMLCanvasElement !== "undefined" && picture instanceof HTMLCanvasElement)
    picture.width = picture.height = 0;
  if (typeof ImageBitmap !== "undefined" && picture instanceof ImageBitmap) picture.close();
  if (exact(texture) || width * height < least) waiting.delete(texture);
  else {
    waiting.set(texture, [width, height, depth]);
    next();
  }
}

/** Tables of numbers have to stay as they are. */
const exact = (texture: T.Texture) =>
  Boolean((texture as T.DataTexture).isDataTexture || texture.userData.exact);
const skip = ({ target }: { target: T.Texture }) => void waiting.delete(target);

/**
 * Lets go of a picture that never changes once the graphics chip has its own copy. One marked
 * `exact` in its user data keeps every number as it is.
 */
export function shownOnce<M extends T.Texture>(texture: M) {
  texture.onUpdate = forget as M["onUpdate"];
  texture.addEventListener("dispose", skip);
  if (texture.source.data && !exact(texture)) {
    waiting.set(texture, undefined);
    next();
  }
  return texture;
}

/**
 * Paints a picture again and again. The former one stays in view until the next is done, and the
 * chip takes that into the room of the old, because room it is asked for again and again piles up
 * faster than it is given back. What was painted leaves the page's memory once the chip has it.
 */
export function easel(
  texture: T.CanvasTexture,
  blank: () => HTMLCanvasElement = () => document.createElement("canvas"),
) {
  let next: HTMLCanvasElement | undefined,
    room = "";
  texture.onUpdate = () => {
    const { image } = texture;
    image.width = image.height = 0;
  };
  return {
    /** An empty canvas of this size. */
    begin(wide: number, tall: number) {
      next = blank();
      next.width = wide;
      next.height = tall;
      return next;
    },
    /** Shows what was painted since. */
    hang() {
      if (!next) return;
      const size = next.width + " " + next.height;
      if (size !== room) texture.dispose();
      room = size;
      texture.image = next;
      next = undefined;
      texture.needsUpdate = true;
    },
  };
}
export type Easel = ReturnType<typeof easel>;

/** Loads pictures that are only looked at, never drawn on or read again. */
export class Pictures extends T.Loader<T.Texture> {
  private flipped: boolean;
  /** `flipped` pictures begin with their bottom row, as the chip expects. */
  constructor(flipped = true) {
    super();
    this.flipped = flipped;
  }
  override load(url: string, done?: (texture: T.Texture) => void, _?: unknown, failed?: (error: unknown) => void) {
    const texture = new T.Texture();
    texture.flipY = this.flipped;
    unpackedPicture(url, this.flipped).then((picture) => {
      texture.image = picture;
      texture.needsUpdate = true;
      shownOnce(texture);
      done?.(texture);
    }, failed ?? ((error) => console.error(`Picture unavailable: ${url}`, error)));
    return texture;
  }
}

/** Puts a finer copy of the same picture in the place of one that is already shown. */
export async function sharpen(texture: T.Texture, url: string, signal: AbortSignal) {
  const picture = await unpackedPicture(url, texture.flipY);
  if (signal.aborted) return picture.close();
  texture.dispose();
  texture.image = picture;
  texture.needsUpdate = true;
  shownOnce(texture);
}

/** Reads a picture away from the page's own thread. */
async function unpackedPicture(url: string, flipped: boolean) {
  const file = await fetch(url);
  if (!file.ok) throw new Error(`${url} answered ${file.status}`);
  return createImageBitmap(await file.blob(), {
    imageOrientation: flipped ? "flipY" : "from-image",
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
}
