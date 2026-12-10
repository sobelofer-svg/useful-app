import { createLatestWins } from '../latestWins';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

it('debounces: only the final value runs', async () => {
  const run = jest.fn().mockResolvedValue('ok');
  const settled = jest.fn();
  const q = createLatestWins<number, string>({ run, onSettled: settled });
  q.push(1);
  q.push(2);
  q.push(3);
  await jest.advanceTimersByTimeAsync(499);
  expect(run).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith(3);
  expect(settled).toHaveBeenCalledWith(3, 'ok');
});

it('applies the last value pushed while a job is running, skipping those in between', async () => {
  const gate = deferred();
  const run = jest
    .fn()
    .mockImplementationOnce(() => gate.promise)
    .mockResolvedValue('ok');
  const settled = jest.fn();
  const q = createLatestWins<number, string>({ run, onSettled: settled });
  q.push(1, { immediate: true });
  expect(run).toHaveBeenCalledWith(1);
  q.push(2, { immediate: true });
  q.push(3, { immediate: true });
  gate.resolve();
  await q.flush();
  expect(run.mock.calls.map((c) => c[0])).toEqual([1, 3]);
  // The result for 1 is stale and is not reported.
  expect(settled.mock.calls.map((c) => c[0])).toEqual([3]);
});

it('flush runs a waiting debounced value at once', async () => {
  const run = jest.fn().mockResolvedValue('ok');
  const q = createLatestWins<number, string>({ run, onSettled: jest.fn() });
  q.push(7);
  await q.flush();
  expect(run).toHaveBeenCalledWith(7);
});

it('keeps going if run throws', async () => {
  const run = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('ok');
  const settled = jest.fn();
  const q = createLatestWins<number, unknown>({ run, onSettled: settled });
  q.push(1, { immediate: true });
  await q.flush();
  q.push(2, { immediate: true });
  await q.flush();
  expect(settled).toHaveBeenCalledTimes(2);
});

// Used when values saved elsewhere replace what is queued (reminder settings restored from a backup).
it('cancel drops a waiting value, so a later flush does not run it', async () => {
  const run = jest.fn().mockResolvedValue('ok');
  const settled = jest.fn();
  const q = createLatestWins<number, string>({ run, onSettled: settled });
  q.push(1);
  q.cancel();
  await q.flush();
  await jest.advanceTimersByTimeAsync(1000);
  expect(run).not.toHaveBeenCalled();
  expect(settled).not.toHaveBeenCalled();
});

it('cancel drops a value pushed while a job runs and does not report the stale result', async () => {
  const gate = deferred();
  const run = jest
    .fn()
    .mockImplementationOnce(() => gate.promise.then(() => 'ok'))
    .mockResolvedValue('ok');
  const settled = jest.fn();
  const q = createLatestWins<number, string>({ run, onSettled: settled });
  q.push(1, { immediate: true });
  q.push(2, { immediate: true });
  q.cancel();
  gate.resolve();
  await q.flush();
  expect(run).toHaveBeenCalledTimes(1);
  expect(settled).not.toHaveBeenCalled();
});
