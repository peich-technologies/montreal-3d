import type { Chore } from "./chores.ts";

/**
 * The part of each frame that long work beside the frames may take, all of it together. At 1, as
 * while a cover hides the picture, it takes all the time there is.
 */
export const spare = { share: 1 };
// Milliseconds that it gets in any frame, and at most.
const least = 5,
  most = 16;

/** Those who wait for a turn, in the order in which they came. */
const waiting: (() => void)[] = [];
let awake = false,
  ends = Infinity,
  shown = 0;
const soon = (then: () => void) => {
  setTimeout(then);
};
/** Waits for the next frame to be drawn. A page that nobody looks at draws none. */
function afterFrame(then: (span: number) => void) {
  let done = false;
  const go = (span: number) => {
    if (done) return;
    done = true;
    clearTimeout(late);
    soon(() => then(span));
  };
  const late = setTimeout(() => go(60), 250);
  requestAnimationFrame((at) => {
    const span = at - shown;
    shown = at;
    go(span);
  });
}
function serve() {
  const next = waiting.shift();
  if (!next) {
    awake = false;
    ends = Infinity;
    return;
  }
  next();
  // It goes on as soon as this ends, and whoever comes after it when it stops.
  soon(() => (performance.now() < ends ? serve() : rest()));
}
function rest() {
  if (spare.share >= 1 || typeof requestAnimationFrame === "undefined") {
    ends = Infinity;
    return soon(serve);
  }
  afterFrame((span) => {
    ends = performance.now() + Math.min(most, Math.max(least, span * spare.share));
    serve();
  });
}
/** Gives the page back until it is one's turn again. */
function turn() {
  return new Promise<void>((next) => {
    waiting.push(next);
    if (awake) return;
    awake = true;
    rest();
  });
}

/**
 * Lets the page draw in the middle of long work: `due` says when the work has held it for longer
 * than a part of a frame, and `take` waits for the next turn.
 */
export function breath(most = 7) {
  let since = performance.now();
  return {
    due: () => performance.now() > Math.min(since + most, ends),
    async take() {
      await turn();
      since = performance.now();
    },
  };
}

/** Does work that can stop, a part of a frame at a time. */
export async function inTurns<R>(work: Chore<R>, signal: AbortSignal, most?: number) {
  const turn = breath(most);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
    if (!turn.due()) continue;
    await turn.take();
    signal.throwIfAborted();
  }
}
