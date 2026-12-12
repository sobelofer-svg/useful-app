/** @jest-environment node */
import { blobByteSource } from '../blobByteSource';

describe('blobByteSource', () => {
  const blob = new Blob([Uint8Array.from([1, 2, 3, 4, 5, 6, 7])]);

  it('hands out the bytes in order, at most max at a time, then an empty array', async () => {
    const src = blobByteSource(blob);
    expect([...(await src.read(3))]).toEqual([1, 2, 3]);
    expect([...(await src.read(3))]).toEqual([4, 5, 6]);
    expect([...(await src.read(3))]).toEqual([7]);
    expect((await src.read(3)).length).toBe(0);
    expect((await src.read(3)).length).toBe(0);
  });

  it('returns an empty array for an empty file or a zero read', async () => {
    expect((await blobByteSource(new Blob([])).read(10)).length).toBe(0);
    expect((await blobByteSource(blob).read(0)).length).toBe(0);
  });

  it('only slices what it needs (never reads the whole blob)', async () => {
    const slices: [number, number][] = [];
    const spy = {
      size: 10,
      slice: (a: number, b: number) => {
        slices.push([a, b]);
        return blob.slice(a, Math.min(b, 7));
      },
    };
    const src = blobByteSource(spy);
    await src.read(4);
    await src.read(4);
    expect(slices).toEqual([
      [0, 4],
      [4, 8],
    ]);
  });
});
