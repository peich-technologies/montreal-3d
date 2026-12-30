import type { Point } from "./geo";
import type { Season } from "./seasons";

/** Where the camera stands: over a spot, or at eye level looking along an angle. */
export type Stance =
  | { eye: number[]; target: number[] }
  | { eye: number[]; yaw: number; pitch: number };
/** The last view at rest and a picture of it, kept for as long as the tab lives. */
export type Keepsake = {
  address: string;
  season: Season;
  /** On the clock of the streets. */
  hour?: number;
  stance: Stance;
  /** Where someone was driving or walking, in the metres of the page. */
  seat?: Point;
  picture?: string;
};
/** What a view goes on with that was left before. */
export type Resumed = Pick<Keepsake, "season" | "hour" | "seat"> & { stance?: Stance };
type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const shelfName = "villeray-keepsake",
  alive = "villeray-alive";
export const addressOf = (l: Pick<Location, "pathname" | "search" | "hash">) =>
  l.pathname + l.search + l.hash;

/**
 * Runs in the page's head, before anything is drawn, so it stands on its own. A tab that was
 * reloaded, or closed by a phone short of memory, opens on its last view. Other links than the
 * front door have no picture of their own yet.
 */
export function chooseOpening(shelfName: string, alive: string) {
  const root = document.documentElement;
  let opening = location.search || location.hash ? "linked" : "front";
  try {
    const [visit] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    const again = visit?.type === "reload" || sessionStorage.getItem(alive);
    const kept = JSON.parse(sessionStorage.getItem(shelfName) || "null");
    if (
      again &&
      kept?.address === location.pathname + location.search + location.hash
    ) {
      opening = "kept";
      if (kept.picture) root.style.setProperty("--kept", `url(${kept.picture})`);
    }
  } catch {}
  root.dataset.opening = opening;
}
export const openingScript = `(${chooseOpening})(${JSON.stringify(shelfName)},${JSON.stringify(alive)})`;

export function recall(shelf: Shelf): Keepsake | undefined {
  try {
    return JSON.parse(shelf.getItem(shelfName) ?? "null") ?? undefined;
  } catch {
    return;
  }
}
/** Drops the last view, once someone has driven away from it. */
export const forget = (shelf: Shelf) => shelf.removeItem(shelfName);
/** Where a drive or a walk was cut short. It is only told once, since the page may not survive that place. */
export function takeSeat(shelf: Shelf) {
  const seat = recall(shelf)?.seat;
  if (seat) forget(shelf);
  return seat;
}
/** Marks the tab as alive until it is left in the usual way. */
export function live(shelf: Shelf, window: EventTarget, signal: AbortSignal) {
  const mark = () => shelf.setItem(alive, "1");
  mark();
  window.addEventListener("pageshow", mark, { signal });
  window.addEventListener("pagehide", () => shelf.removeItem(alive), { signal });
}
/** The camera can survive an interrupted takeoff before a frame settles enough to photograph. */
export function remember(shelf: Shelf, view: Keepsake) {
  try {
    shelf.setItem(shelfName, JSON.stringify(view));
  } catch {
    // A full or disabled session store must not stop the camera.
  }
}

/** Copies the picture while it is still on the canvas, then keeps it with its view. */
export function keep(
  shelf: Shelf,
  canvas: HTMLCanvasElement,
  view: Omit<Keepsake, "picture">,
) {
  const share = Math.min(1, 1100 / Math.max(canvas.width, canvas.height));
  const copy = document.createElement("canvas");
  copy.width = Math.round(canvas.width * share);
  copy.height = Math.round(canvas.height * share);
  copy.getContext("2d")!.drawImage(canvas, 0, 0, copy.width, copy.height);
  copy.toBlob(
    (blob) => {
      if (!blob) return;
      const reader = new FileReader();
      reader.onload = () => {
        const picture = String(reader.result);
        document.documentElement.style.setProperty("--kept", `url(${picture})`);
        remember(shelf, { ...view, picture });
      };
      reader.readAsDataURL(blob);
    },
    "image/jpeg",
    0.72,
  );
}
