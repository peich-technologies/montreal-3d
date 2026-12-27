/** Work that can stop at every `yield` and go on later. */
export type Chore<R = void> = Generator<void, R>;

/** Does some work without stopping. */
export function atOnce<R>(work: Chore<R>) {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/**
 * Long work of the page, done a little in each frame. Work of the same name takes turns: what
 * runs is finished first, then only the latest of what was asked for meanwhile.
 */
export function chores() {
  const owed = new Map<string, { now: Chore; next?: Chore }>();
  return {
    give(name: string, work: Chore) {
      const at = owed.get(name);
      if (at) at.next = work;
      else owed.set(name, { now: work });
    },
    /** Goes on for some milliseconds. Says whether something was finished. */
    advance(most: number) {
      const until = performance.now() + most;
      let finished = false;
      for (const [name, at] of owed) {
        while (!at.now.next().done) if (performance.now() >= until) return finished;
        finished = true;
        if (at.next) owed.set(name, { now: at.next });
        else owed.delete(name);
        if (performance.now() >= until) return finished;
      }
      return finished;
    },
    /** Leaves undone what was asked for a part of the city that goes: all whose name begins with `of`. */
    drop(of: string) {
      for (const name of owed.keys()) if (name.startsWith(of)) owed.delete(name);
    },
    waiting: () => owed.size > 0,
  };
}
export type Chores = ReturnType<typeof chores>;
