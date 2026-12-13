import type { StagingArea } from './backup';

/** Where finished attachment files go. Asynchronous (browser storage cannot be written synchronously). */
export type StagingSink = {
  save(path: string, parts: Uint8Array[]): Promise<void>;
  remove(path: string): Promise<void>;
};

/**
 * Adapts an asynchronous sink to the reader's synchronous `StagingArea`. One attachment's chunks
 * are held in memory until its entry ends, then saved in order behind earlier saves. `settled()`
 * waits for all of them and rethrows the first failure; the reader's source should await it
 * between reads so pending files cannot pile up.
 */
export function createStagingQueue(sink: StagingSink) {
  let chain: Promise<void> = Promise.resolve();
  let failure: unknown = null;
  const enqueue = (job: () => Promise<void>) => {
    chain = chain.then(async () => {
      if (failure) return;
      try {
        await job();
      } catch (e) {
        failure = e;
      }
    });
  };
  const area: StagingArea = {
    open(path) {
      const parts: Uint8Array[] = [];
      let closed = false;
      return {
        write: (chunk) => parts.push(chunk.slice()),
        close: () => {
          if (closed) return;
          closed = true;
          const done = parts.splice(0);
          enqueue(() => sink.save(path, done));
        },
      };
    },
    remove: (path) => enqueue(() => sink.remove(path)),
  };
  return {
    area,
    async settled(): Promise<void> {
      await chain;
      if (failure) throw failure;
    },
  };
}
