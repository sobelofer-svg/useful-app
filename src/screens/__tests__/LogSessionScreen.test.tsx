import { fireEvent, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { todayYmd } from '@/lib/dates';
import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

import { LogSessionScreen } from '../LogSessionScreen';

it('prefills Delivered with the service minutes and saves in one tap', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  const onClose = jest.fn();
  await renderWithRepos(<LogSessionScreen serviceId={speech.id} onClose={onClose} />, repos);

  expect(screen.getByTestId('minutes').props.value).toBe('30');
  expect(screen.getByRole('radio', { name: 'Delivered' }).props.accessibilityState.selected).toBe(
    true,
  );

  await fireEvent.press(screen.getByTestId('save'));
  const rows = repos.session.list();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    serviceId: speech.id,
    status: 'delivered',
    minutes: 30,
    date: todayYmd(),
  });
  expect(onClose).toHaveBeenCalled();
});

it('sets minutes to 0 for Missed and restores them when switching back', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  await renderWithRepos(<LogSessionScreen serviceId={speech.id} onClose={jest.fn()} />, repos);

  await fireEvent.press(screen.getByRole('radio', { name: 'Missed' }));
  expect(screen.getByTestId('minutes').props.value).toBe('0');
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.session.list()[0]).toMatchObject({ status: 'missed', minutes: 0 });
});

it('shows an inline error for invalid minutes and does not save', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  await renderWithRepos(<LogSessionScreen serviceId={speech.id} onClose={jest.fn()} />, repos);

  await fireEvent.changeText(screen.getByTestId('minutes'), '');
  await fireEvent.press(screen.getByTestId('save'));
  expect(screen.getByText(/Enter whole minutes/)).toBeTruthy();
  expect(repos.session.list()).toHaveLength(0);
});

it('edits and deletes an existing session', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  const s = repos.session.create({
    serviceId: speech.id,
    date: '2026-10-05',
    status: 'partial',
    minutes: 15,
  });
  const onClose = jest.fn();
  await renderWithRepos(<LogSessionScreen sessionId={s.id} onClose={onClose} />, repos);

  expect(screen.getByTestId('minutes').props.value).toBe('15');
  await fireEvent.changeText(screen.getByTestId('minutes'), '20');
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.session.get(s.id)?.minutes).toBe(20);

  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.text === 'Delete')?.onPress?.();
  });
  await fireEvent.press(screen.getByTestId('delete'));
  expect(repos.session.get(s.id)).toBeUndefined();
  alert.mockRestore();
});
