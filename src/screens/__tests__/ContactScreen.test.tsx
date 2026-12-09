import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

import { todayYmd } from '@/lib/dates';
import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

import { ContactScreen } from '../ContactScreen';

jest.mock('@/lib/useDiscardGuard', () => ({ useDiscardGuard: () => jest.fn() }));

const mockPick = jest.fn();
const mockSave = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/lib/attachments', () => {
  const actual = jest.requireActual('@/lib/attachments');
  return {
    ...actual,
    pickImage: (...a: unknown[]) => mockPick(...a),
    commitAttachment: (s: { path: string | null; pendingUri: string | null }) =>
      s.pendingUri ? mockSave(s.pendingUri) : s.path,
    finalizeAttachment: (prev: string | null, next: string | null) => {
      if (prev && prev !== next) mockDelete(prev);
    },
    deleteAttachment: (...a: unknown[]) => mockDelete(...a),
    resolveAttachmentUri: (p: string | null) => (p ? `file:///docs/${p}` : null),
  };
});

beforeEach(() => jest.clearAllMocks());

it('requires a note and creates a contact', async () => {
  const repos = makeRepos();
  seed(repos);
  const onClose = jest.fn();
  await renderWithRepos(<ContactScreen onClose={onClose} />, repos);

  await fireEvent.press(screen.getByTestId('save'));
  expect(screen.getByText(/Add a short note/)).toBeTruthy();
  expect(repos.contact.listByChild(1)).toHaveLength(0);

  await fireEvent.press(screen.getByRole('radio', { name: 'Meeting' }));
  await fireEvent.changeText(screen.getByTestId('person'), 'Principal');
  await fireEvent.changeText(screen.getByTestId('note'), ' Met about services ');
  await fireEvent.press(screen.getByTestId('save'));

  expect(repos.contact.listByChild(1)[0]).toMatchObject({
    type: 'meeting',
    person: 'Principal',
    note: 'Met about services',
    date: todayYmd(),
    attachmentPath: null,
  });
  expect(onClose).toHaveBeenCalled();
});

it('copies a picked photo on save', async () => {
  const repos = makeRepos();
  seed(repos);
  mockPick.mockResolvedValue({ status: 'picked', uri: 'file:///cache/p.jpg' });
  mockSave.mockReturnValue('attachments/new.jpg');
  await renderWithRepos(<ContactScreen onClose={jest.fn()} />, repos);

  await fireEvent.press(screen.getByTestId('attachment-library'));
  await waitFor(() => expect(screen.getByTestId('attachment-thumb')).toBeTruthy());
  await fireEvent.changeText(screen.getByTestId('note'), 'Email with screenshot');
  await fireEvent.press(screen.getByTestId('save'));

  expect(mockSave).toHaveBeenCalledWith('file:///cache/p.jpg');
  expect(repos.contact.listByChild(1)[0].attachmentPath).toBe('attachments/new.jpg');
});

it('removes the stored file when the attachment is removed and when the contact is deleted', async () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  const c = repos.contact.create({
    childId: child.id,
    date: '2026-12-01',
    type: 'email',
    note: 'n',
    attachmentPath: 'attachments/old.jpg',
  });
  const onClose = jest.fn();
  await renderWithRepos(<ContactScreen contactId={c.id} onClose={onClose} />, repos);

  await fireEvent.press(screen.getByTestId('attachment-remove'));
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.contact.get(c.id)?.attachmentPath).toBeNull();
  expect(mockDelete).toHaveBeenCalledWith('attachments/old.jpg');
});

it('shows an error and keeps the file when delete fails', async () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  const c = repos.contact.create({
    childId: child.id,
    date: '2026-12-01',
    type: 'call',
    note: 'n',
    attachmentPath: 'attachments/old.jpg',
  });
  jest.spyOn(repos.contact, 'delete').mockImplementation(() => {
    throw new Error('db');
  });
  const onClose = jest.fn();
  await renderWithRepos(<ContactScreen contactId={c.id} onClose={onClose} />, repos);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.text === 'Delete')?.onPress?.();
  });
  await fireEvent.press(screen.getByTestId('delete'));
  alert.mockRestore();
  expect(screen.getByText(/Could not delete this contact/)).toBeTruthy();
  expect(mockDelete).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('creates one contact on a double tap of Save', async () => {
  const repos = makeRepos();
  seed(repos);
  await renderWithRepos(<ContactScreen onClose={jest.fn()} />, repos);
  await fireEvent.changeText(screen.getByTestId('note'), 'Once');
  await fireEvent.press(screen.getByTestId('save'));
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.contact.listByChild(1)).toHaveLength(1);
});

it('offers Open Settings when photo access is denied', async () => {
  const repos = makeRepos();
  seed(repos);
  mockPick.mockResolvedValue({ status: 'denied' });
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await renderWithRepos(<ContactScreen onClose={jest.fn()} />, repos);
  await fireEvent.press(screen.getByTestId('attachment-camera'));
  await fireEvent.press(await screen.findByTestId('attachment-settings'));
  expect(open).toHaveBeenCalled();
});

it('shows Edit contact in the title when the id is not found', async () => {
  const repos = makeRepos();
  seed(repos);
  await renderWithRepos(<ContactScreen contactId={999} onClose={jest.fn()} />, repos);
  expect(screen.getByText('Edit contact')).toBeTruthy();
});

it('deletes the record and its file', async () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  const c = repos.contact.create({
    childId: child.id,
    date: '2026-12-01',
    type: 'call',
    note: 'n',
    attachmentPath: 'attachments/old.jpg',
  });
  await renderWithRepos(<ContactScreen contactId={c.id} onClose={jest.fn()} />, repos);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.text === 'Delete')?.onPress?.();
  });
  await fireEvent.press(screen.getByTestId('delete'));
  alert.mockRestore();
  expect(repos.contact.get(c.id)).toBeUndefined();
  expect(mockDelete).toHaveBeenCalledWith('attachments/old.jpg');
});

it('shows a not-found state for an unknown contact', async () => {
  const repos = makeRepos();
  seed(repos);
  await renderWithRepos(<ContactScreen contactId={999} onClose={jest.fn()} />, repos);
  expect(screen.getByText(/could not be found/)).toBeTruthy();
  expect(screen.queryByTestId('save')).toBeNull();
});

it('shows not-found (not "add your child") for a malformed contact id', async () => {
  const repos = makeRepos();
  seed(repos);
  await renderWithRepos(<ContactScreen contactId={Number('abc')} onClose={jest.fn()} />, repos);
  expect(screen.getByText(/could not be found/)).toBeTruthy();
  expect(screen.queryByText(/Add your child first/)).toBeNull();
});
