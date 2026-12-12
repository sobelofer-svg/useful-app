/** @jest-environment node */
import { createStagingQueue } from '../stagingQueue';

const bytes = (...n: number[]) => new Uint8Array(n);

describe('staging queue', () => {
  it('saves each closed file once, in order, with all its chunks', async () => {
    const saved: [string, number[]][] = [];
    const q = createStagingQueue({
      save: async (p, parts) => void saved.push([p, parts.flatMap((x) => [...x])]),
      remove: async () => {},
    });
    const a = q.area.open('attachments/a.jpg');
    a.write(bytes(1, 2));
    a.write(bytes(3));
    a.close();
    a.close();
    const b = q.area.open('attachments/b.jpg');
    b.write(bytes(9));
    b.close();
    await q.settled();
    expect(saved).toEqual([
      ['attachments/a.jpg', [1, 2, 3]],
      ['attachments/b.jpg', [9]],
    ]);
  });

  it('runs removals after earlier saves and rethrows the first failure', async () => {
    const log: string[] = [];
    const q = createStagingQueue({
      save: async (p) => {
        log.push(`save ${p}`);
        if (p === 'attachments/bad.jpg') throw new Error('disk full');
      },
      remove: async (p) => void log.push(`remove ${p}`),
    });
    q.area.open('attachments/a.jpg').close();
    q.area.remove('attachments/a.jpg');
    q.area.open('attachments/bad.jpg').close();
    q.area.open('attachments/c.jpg').close();
    await expect(q.settled()).rejects.toThrow('disk full');
    expect(log).toEqual([
      'save attachments/a.jpg',
      'remove attachments/a.jpg',
      'save attachments/bad.jpg',
    ]);
  });
});
