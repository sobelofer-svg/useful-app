import {
  FOLDER_A,
  FOLDER_B,
  FOLDER_POINTER_KEY,
  createFolderSwap,
  liveFolder,
  setLiveFolder,
  stagingFolder,
  type PointerStorage,
} from '../attachmentFolder';

const memory = (
  initial: Record<string, string> = {},
): PointerStorage & { data: Record<string, string> } => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => void (data[k] = v),
    removeItem: (k) => void delete data[k],
  };
};

describe('attachment folder pointer', () => {
  it('defaults to the standard folder when nothing, junk or no storage', () => {
    expect(liveFolder(null)).toBe(FOLDER_A);
    expect(liveFolder(memory())).toBe(FOLDER_A);
    expect(liveFolder(memory({ [FOLDER_POINTER_KEY]: '../etc' }))).toBe(FOLDER_A);
  });

  it('stages into the folder that is not live', () => {
    expect(stagingFolder(FOLDER_A)).toBe(FOLDER_B);
    expect(stagingFolder(FOLDER_B)).toBe(FOLDER_A);
  });

  it('setLiveFolder round-trips and clears the key for the default', () => {
    const s = memory();
    setLiveFolder(s, FOLDER_B);
    expect(liveFolder(s)).toBe(FOLDER_B);
    setLiveFolder(s, FOLDER_A);
    expect(s.data).toEqual({});
  });

  it('a swap flips to the staged folder and alternates on each import', () => {
    const s = memory();
    const first = createFolderSwap(s);
    expect([first.previous, first.staged]).toEqual([FOLDER_A, FOLDER_B]);
    first.switchToStaged();
    expect(liveFolder(s)).toBe(FOLDER_B);
    const second = createFolderSwap(s);
    expect([second.previous, second.staged]).toEqual([FOLDER_B, FOLDER_A]);
    second.switchToStaged();
    expect(liveFolder(s)).toBe(FOLDER_A);
  });

  it('rollback puts the previous folder back', () => {
    const s = memory({ [FOLDER_POINTER_KEY]: FOLDER_B });
    const swap = createFolderSwap(s);
    swap.switchToStaged();
    expect(liveFolder(s)).toBe(FOLDER_A);
    swap.rollback();
    expect(liveFolder(s)).toBe(FOLDER_B);
  });

  it('refuses when the pointer cannot be stored, and rollback never throws', () => {
    const broken: PointerStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('quota');
      },
    };
    const swap = createFolderSwap(broken);
    expect(() => swap.switchToStaged()).toThrow();
    expect(() => swap.rollback()).not.toThrow();
  });
});

describe('folderForRows', () => {
  const { folderForRows } = jest.requireActual('../attachmentFolder');
  it('keeps the live folder unless the other one holds more of the referenced files', () => {
    expect(folderForRows(FOLDER_A, 2, 2)).toBe(FOLDER_A);
    expect(folderForRows(FOLDER_A, 0, 0)).toBe(FOLDER_A);
    expect(folderForRows(FOLDER_A, 1, 0)).toBe(FOLDER_A);
    expect(folderForRows(FOLDER_A, 0, 2)).toBe(FOLDER_B);
    expect(folderForRows(FOLDER_B, 1, 2)).toBe(FOLDER_A);
  });
});
