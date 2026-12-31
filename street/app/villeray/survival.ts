type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const inView = "villeray-in-view",
  frail = "villeray-frail";

/**
 * Remembers whether this tab died in full view before, as happens on a phone short of
 * memory. A frail page has to ask for less, for as long as the tab lives.
 */
export function watchOver(
  shelf: Shelf,
  document: EventTarget & { visibilityState: string },
  window: EventTarget,
  signal: AbortSignal,
) {
  if (shelf.getItem(inView)) shelf.setItem(frail, "1");
  const mark = () =>
    document.visibilityState === "visible"
      ? shelf.setItem(inView, "1")
      : shelf.removeItem(inView);
  mark();
  document.addEventListener("visibilitychange", mark, { signal });
  window.addEventListener("pageshow", mark, { signal });
  window.addEventListener("pagehide", () => shelf.removeItem(inView), {
    signal,
  });
  signal.addEventListener("abort", () => shelf.removeItem(inView), { once: true });
  return {
    frail: Boolean(shelf.getItem(frail)),
    /** The graphics chip gave up on the page while it was in view. */
    falter() {
      if (document.visibilityState === "visible") shelf.setItem(frail, "1");
    },
  };
}
