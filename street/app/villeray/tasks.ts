// Work handed to another thread: each task has a name, its arguments and an answer.
type Task = (...args: never[]) => unknown;
export type Tasks = Record<string, Task>;
type Asked = { id: number; name: string; args: unknown[] };
type Answer = { id: number; value?: unknown; error?: string };

/** An answer, and the arrays that move with it instead of being copied. */
type Reply<A> = [value: A, transfer?: ArrayBuffer[]];
type Served<S extends Tasks> = {
  [K in keyof S]: (...args: Parameters<S[K]>) => Promise<Reply<ReturnType<S[K]>>>;
};

/** Answers the tasks a page sends to this worker, one after the other. */
export function serve<S extends Tasks>(tasks: Served<S>) {
  const port = globalThis as unknown as {
    onmessage: (e: MessageEvent<Asked>) => void;
    postMessage: (answer: Answer, transfer?: ArrayBuffer[]) => void;
  };
  port.onmessage = async ({ data: { id, name, args } }) => {
    try {
      const [value, transfer] = await tasks[name](...(args as Parameters<S[string]>));
      port.postMessage({ id, value }, transfer);
    } catch (e) {
      port.postMessage({ id, error: e instanceof Error ? (e.stack ?? e.message) : String(e) });
    }
  };
}

export type Ask<S extends Tasks> = <K extends keyof S & string>(
  name: K,
  ...args: Parameters<S[K]>
) => Promise<ReturnType<S[K]>>;

/** Sends tasks to a worker. */
export function client<S extends Tasks>(worker: Worker, signal: AbortSignal): Ask<S> {
  const waiting = new Map<number, [(v: unknown) => void, (e: Error) => void]>();
  let last = 0;
  worker.onmessage = ({ data: { id, value, error } }: MessageEvent<Answer>) => {
    const [done, fail] = waiting.get(id)!;
    waiting.delete(id);
    if (error) fail(Error(error));
    else done(value);
  };
  worker.onerror = (e) => {
    for (const [, fail] of waiting.values()) fail(Error(e.message || "Worker unavailable"));
    waiting.clear();
  };
  signal.addEventListener("abort", () => worker.terminate(), { once: true });
  return (name, ...args) =>
    new Promise((done, fail) => {
      waiting.set(++last, [done as (v: unknown) => void, fail]);
      worker.postMessage({ id: last, name, args } satisfies Asked);
    });
}

/**
 * Sends tasks to a worker that leaves after `patience` ms without any. The next task calls a new
 * one, which starts with the same `opening` as the first.
 */
export function crew<S extends Tasks, A>(
  hire: () => Worker,
  opening: (ask: Ask<S>) => Promise<A>,
  patience: number,
  signal: AbortSignal,
) {
  let here: { ask: Ask<S>; leave: () => void } | undefined,
    busy = 0,
    rest: ReturnType<typeof setTimeout> | undefined;
  function start() {
    const worker = hire(),
      shift = new AbortController();
    const ask = client<S>(worker, shift.signal);
    here = {
      ask,
      leave() {
        here = undefined;
        shift.abort();
      },
    };
    return follow(opening(ask));
  }
  /** Counts a task until it is done. */
  function follow<A>(task: Promise<A>) {
    busy++;
    clearTimeout(rest);
    const done = () => {
      if (!--busy && !signal.aborted) rest = setTimeout(() => here?.leave(), patience);
    };
    task.then(done, done);
    return task;
  }
  signal.addEventListener("abort", () => {
    clearTimeout(rest);
    here?.leave();
  }, { once: true });
  const first = start();
  const ask: Ask<S> = (name, ...args) => {
    if (!here) start().catch(() => here?.leave());
    return follow(here!.ask(name, ...args));
  };
  return { ask, first };
}
