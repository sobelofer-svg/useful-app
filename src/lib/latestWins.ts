/**
 * Runs an async job for the most recent value only. Values pushed while a job runs are not
 * dropped: when the job ends, the newest one runs next, and older ones in between are skipped.
 * A push can be debounced (default) or run at once with `{ immediate: true }`.
 * `onSettled` fires only for a result that is still the newest, so a stale failure never
 * overwrites what the user selected last.
 */
export type LatestWins<T> = {
  push(value: T, options?: { immediate?: boolean }): void;
  /** Runs any waiting value now. Resolves when everything pushed so far has settled. */
  flush(): Promise<void>;
  /**
   * Drops the waiting value (debounced or queued behind a running job) without running it. A job
   * already running finishes, but its result is no longer reported to `onSettled`.
   */
  cancel(): void;
};

export function createLatestWins<T, R>(opts: {
  run: (value: T) => Promise<R>;
  onSettled: (value: T, result: R) => void;
  delayMs?: number;
}): LatestWins<T> {
  const delay = opts.delayMs ?? 500;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latest: { value: T } | null = null; // newest value not yet started
  let loop: Promise<void> | null = null;
  let generation = 0; // bumped by cancel(); results from an older generation are not reported

  const drain = async () => {
    while (latest) {
      const { value } = latest;
      latest = null;
      const gen = generation;
      let result: R;
      try {
        result = await opts.run(value);
      } catch (e) {
        result = e as R; // `run` should resolve with a result; this keeps the loop alive.
      }
      if (!latest && gen === generation) opts.onSettled(value, result);
    }
  };

  const start = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!loop) {
      loop = drain().finally(() => {
        loop = null;
        if (latest) start(); // a push landed as the loop ended
      });
    }
  };

  return {
    push(value, options) {
      latest = { value };
      if (timer) clearTimeout(timer);
      timer = null;
      if (options?.immediate) start();
      else timer = setTimeout(start, delay);
    },
    async flush() {
      if (latest) start();
      while (loop) await loop;
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      latest = null;
      generation += 1;
    },
  };
}
