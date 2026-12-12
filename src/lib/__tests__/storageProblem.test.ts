import {
  NO_STORAGE_MESSAGE,
  OTHER_TAB_MESSAGE,
  selectStorageStatus,
  storageProblemMessage,
} from '../storageProblem';

describe('storage problem messages', () => {
  it('uses the agreed wording for another open tab', () => {
    expect(OTHER_TAB_MESSAGE.message).toBe(
      'Minutelle is open in another tab. Close the other tab, then reload this one.',
    );
  });

  it('selects the status from what the browser offers', () => {
    expect(selectStorageStatus({ hasFileSystem: true, lockHeldElsewhere: false })).toBe('ok');
    expect(selectStorageStatus({ hasFileSystem: true, lockHeldElsewhere: true })).toBe('other-tab');
    expect(selectStorageStatus({ hasFileSystem: false, lockHeldElsewhere: false })).toBe(
      'no-storage',
    );
    expect(selectStorageStatus({ hasFileSystem: false, lockHeldElsewhere: true })).toBe(
      'no-storage',
    );
  });

  it('maps statuses to messages, none when ok', () => {
    expect(storageProblemMessage('ok')).toBeNull();
    expect(storageProblemMessage('other-tab')).toBe(OTHER_TAB_MESSAGE);
    expect(storageProblemMessage('no-storage')).toBe(NO_STORAGE_MESSAGE);
    expect(NO_STORAGE_MESSAGE.message).toMatch(/can't save data here/);
  });
});
