import { countPendingMigrations, safeMigrate, type SafeMigrateDeps } from '../safeMigrate';

const journal = {
  entries: [
    { when: 100, tag: 'a' },
    { when: 200, tag: 'b' },
  ],
};

function setup(opts: {
  exists: boolean;
  applied: number | null;
  migrate?: () => Promise<void>;
  backupFails?: boolean;
  backupExists?: boolean;
}) {
  const calls: string[] = [];
  const deps: SafeMigrateDeps = {
    dbFileExists: () => opts.exists,
    readLastAppliedMillis: () => opts.applied,
    backupExists: () => opts.backupExists ?? false,
    checkpoint: () => void calls.push('checkpoint'),
    backup: () => {
      calls.push('backup');
      if (opts.backupFails) throw new Error('disk full');
    },
    closeDb: () => void calls.push('close'),
    restore: () => void calls.push('restore'),
    reopenDb: () => void calls.push('reopen'),
    discardBackup: () => void calls.push('discard'),
    migrate: async () => {
      calls.push('migrate');
      await opts.migrate?.();
    },
  };
  return { deps, calls };
}

describe('countPendingMigrations', () => {
  it('is 0 on a fresh install, counts newer entries otherwise', () => {
    expect(countPendingMigrations(journal, null)).toBe(0);
    expect(countPendingMigrations(journal, 100)).toBe(1);
    expect(countPendingMigrations(journal, 200)).toBe(0);
    expect(countPendingMigrations(journal, 50)).toBe(2);
  });
});

describe('safeMigrate', () => {
  it('skips the copy on a fresh install (no file)', async () => {
    const { deps, calls } = setup({ exists: false, applied: null });
    await safeMigrate(journal, deps);
    expect(calls).toEqual(['migrate']);
  });

  it('skips the copy when the file has no applied migrations', async () => {
    const { deps, calls } = setup({ exists: true, applied: null });
    await safeMigrate(journal, deps);
    expect(calls).not.toContain('backup');
    expect(calls).toContain('migrate');
  });

  it('makes no copy when nothing is pending, and clears a stale copy', async () => {
    const { deps, calls } = setup({ exists: true, applied: 200 });
    await safeMigrate(journal, deps);
    expect(calls).toEqual(['discard', 'migrate']);
  });

  it('copies (after a WAL checkpoint) before migrating, then deletes the copy on success', async () => {
    const { deps, calls } = setup({ exists: true, applied: 100 });
    await safeMigrate(journal, deps);
    expect(calls).toEqual(['checkpoint', 'backup', 'migrate', 'discard']);
  });

  it('restores the copy and reopens the DB when migration fails, keeping the copy', async () => {
    const { deps, calls } = setup({
      exists: true,
      applied: 100,
      migrate: () => Promise.reject(new Error('boom')),
    });
    await expect(safeMigrate(journal, deps)).rejects.toThrow('boom');
    expect(calls).toEqual(['checkpoint', 'backup', 'migrate', 'close', 'restore', 'reopen']);
  });

  it('reopens the DB even if restore fails, and still surfaces the migration error', async () => {
    const { deps, calls } = setup({
      exists: true,
      applied: 100,
      migrate: () => Promise.reject(new Error('boom')),
    });
    deps.restore = () => {
      throw new Error('restore failed');
    };
    await expect(safeMigrate(journal, deps)).rejects.toThrow('restore failed');
    expect(calls).toContain('reopen');
  });

  it('does not migrate if the safety copy cannot be made', async () => {
    const { deps, calls } = setup({ exists: true, applied: 100, backupFails: true });
    await expect(safeMigrate(journal, deps)).rejects.toThrow('disk full');
    expect(calls).not.toContain('migrate');
    expect(calls).toContain('discard');
  });

  it('finishes an interrupted restore instead of treating an empty DB as a fresh install', async () => {
    const { deps, calls } = setup({ exists: true, applied: null, backupExists: true });
    let restored = false;
    deps.restore = () => {
      calls.push('restore');
      restored = true;
    };
    deps.readLastAppliedMillis = () => (restored ? 200 : null);
    await safeMigrate(journal, deps);
    expect(calls).toEqual(['close', 'restore', 'reopen', 'discard', 'migrate']);
  });

  it('restores the copy when the DB cannot be read and a copy exists', async () => {
    const { deps, calls } = setup({ exists: true, applied: null, backupExists: true });
    let restored = false;
    deps.restore = () => {
      calls.push('restore');
      restored = true;
    };
    deps.readLastAppliedMillis = () => {
      if (!restored) throw new Error('file is not a database');
      return 100;
    };
    await safeMigrate(journal, deps);
    expect(calls).toEqual([
      'close',
      'restore',
      'reopen',
      'checkpoint',
      'backup',
      'migrate',
      'discard',
    ]);
  });

  it('never discards the copy or migrates when the DB cannot be read and no copy exists', async () => {
    const { deps, calls } = setup({ exists: true, applied: null });
    deps.readLastAppliedMillis = () => {
      throw new Error('file is not a database');
    };
    await expect(safeMigrate(journal, deps)).rejects.toThrow('not a database');
    expect(calls).toEqual([]);
  });
});
