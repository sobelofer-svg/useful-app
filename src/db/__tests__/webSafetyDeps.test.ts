import { safeMigrate } from '../safeMigrate';
import { webSafetyDeps, type WebSafetyEnv } from '../webSafetyDeps';

const journal = {
  entries: [
    { when: 100, tag: 'a' },
    { when: 200, tag: 'b' },
  ],
};

/** Two in-memory "databases": the live one and the safety copy. null = empty (no tables). */
function setup(opts: {
  main: { applied: number | null; data: string } | null;
  copy?: { applied: number | null; data: string } | null;
  migrate?: (s: ReturnType<typeof setup>['state']) => void;
  unreadable?: boolean;
  backupFails?: boolean;
}) {
  const state = {
    main: opts.main,
    copy: opts.copy ?? null,
    open: true,
    calls: [] as string[],
  };
  const env: WebSafetyEnv = {
    mainHasData: () => state.main !== null,
    readLastAppliedMillis: () => {
      if (opts.unreadable) throw new Error('file is not a database');
      return state.main?.applied ?? null;
    },
    copyHasData: () => state.copy !== null,
    checkpoint: () => void state.calls.push('checkpoint'),
    copyMainToCopy: () => {
      state.calls.push('backup');
      if (opts.backupFails) throw new Error('quota exceeded');
      state.copy = state.main && { ...state.main };
    },
    copyCopyToMain: () => {
      if (state.open) throw new Error('live handle must be closed before restore');
      state.calls.push('restore');
      state.main = state.copy && { ...state.copy };
    },
    deleteCopy: () => {
      state.calls.push('discard');
      state.copy = null;
    },
    closeDb: () => {
      state.calls.push('close');
      state.open = false;
    },
    reopenDb: () => {
      state.calls.push('reopen');
      state.open = true;
    },
    migrate: async () => {
      state.calls.push('migrate');
      opts.migrate?.(state);
    },
  };
  return { deps: webSafetyDeps(env), state };
}

describe('web safety copy', () => {
  it('skips the copy on a fresh install', async () => {
    const { deps, state } = setup({ main: null });
    await safeMigrate(journal, deps);
    expect(state.calls).toEqual(['migrate']);
  });

  it('copies, migrates, then discards the copy when migrations are pending', async () => {
    const { deps, state } = setup({ main: { applied: 100, data: 'v1' } });
    await safeMigrate(journal, deps);
    expect(state.calls).toEqual(['checkpoint', 'backup', 'migrate', 'discard']);
    expect(state.copy).toBeNull();
  });

  it('puts the copy back when the migration fails, and rethrows', async () => {
    const { deps, state } = setup({
      main: { applied: 100, data: 'v1' },
      migrate: (s) => {
        s.main = { applied: 100, data: 'half-migrated' };
        throw new Error('boom');
      },
    });
    await expect(safeMigrate(journal, deps)).rejects.toThrow('boom');
    expect(state.main?.data).toBe('v1');
    expect(state.calls).toEqual(['checkpoint', 'backup', 'migrate', 'close', 'restore', 'reopen']);
    expect(state.open).toBe(true);
  });

  it('never migrates when the copy cannot be made', async () => {
    const { deps, state } = setup({
      main: { applied: 100, data: 'v1' },
      backupFails: true,
    });
    await expect(safeMigrate(journal, deps)).rejects.toThrow('quota exceeded');
    expect(state.calls).not.toContain('migrate');
    expect(state.calls).toContain('discard');
  });

  it('finishes an interrupted restore when a copy sits beside an empty database', async () => {
    const { deps, state } = setup({
      main: { applied: null, data: '' },
      copy: { applied: 100, data: 'v1' },
    });
    await safeMigrate(journal, deps);
    expect(state.calls.slice(0, 3)).toEqual(['close', 'restore', 'reopen']);
    expect(state.main?.data).toBe('v1');
  });

  it('does not treat an unreadable database as a fresh install', async () => {
    const { deps, state } = setup({ main: { applied: 100, data: 'v1' }, unreadable: true });
    await expect(safeMigrate(journal, deps)).rejects.toThrow('not a database');
    expect(state.calls).not.toContain('migrate');
  });
});
