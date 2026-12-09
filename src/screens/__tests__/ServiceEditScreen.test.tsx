import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

import { ServiceEditScreen } from '../ServiceEditScreen';

jest.mock('@/components/ui/Screen', () => {
  const { View, ScrollView } = jest.requireActual('react-native');
  return {
    FormScreen: ({ children, footer }: { children: never; footer: never }) => (
      <View>
        <ScrollView>{children}</ScrollView>
        {footer}
      </View>
    ),
  };
});

const setup = async (pro: boolean, serviceId?: number, repos = makeRepos()) => {
  const props = { onClose: jest.fn(), onUpgrade: jest.fn() };
  await renderWithRepos(<ServiceEditScreen serviceId={serviceId} {...props} />, repos, { pro });
  return { repos, ...props };
};

const fill = async () => {
  await fireEvent.changeText(screen.getByTestId('service-name'), 'OT');
  await fireEvent.changeText(screen.getByTestId('service-minutes'), '45');
};

it('lets a free-plan user add their first service', async () => {
  const repos = makeRepos();
  repos.child.create({ name: 'Sam', iepStartDate: '2026-09-01', iepEndDate: '2027-08-31' });
  const { onClose, onUpgrade } = await setup(false, undefined, repos);
  expect(screen.queryByTestId('service-limit')).toBeNull();
  await fill();
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.service.listByChild(1)).toHaveLength(1);
  expect(onClose).toHaveBeenCalled();
  expect(onUpgrade).not.toHaveBeenCalled();
});

it('sends a free-plan user with one active service to the paywall instead of saving a second', async () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  const { onClose, onUpgrade } = await setup(false, undefined, repos);
  expect(screen.getByTestId('service-limit')).toBeTruthy();
  expect(screen.getByText('See paid plan')).toBeTruthy();
  await fill();
  await fireEvent.press(screen.getByTestId('save'));
  expect(onUpgrade).toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(repos.service.listByChild(child.id)).toHaveLength(1);
});

it('does not count archived services against the free limit', async () => {
  const repos = makeRepos();
  const { child, speech } = seed(repos);
  repos.service.setArchived(speech.id, true);
  const { onUpgrade } = await setup(false, undefined, repos);
  await fill();
  await fireEvent.press(screen.getByTestId('save'));
  await waitFor(() => expect(repos.service.listByChild(child.id)).toHaveLength(1));
  expect(onUpgrade).not.toHaveBeenCalled();
});

it('lets a paid user add more services', async () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  const { onUpgrade } = await setup(true, undefined, repos);
  await fill();
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.service.listByChild(child.id)).toHaveLength(2);
  expect(onUpgrade).not.toHaveBeenCalled();
});

it('never blocks editing an existing service on the free plan', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  const { onClose, onUpgrade } = await setup(false, speech.id, repos);
  expect(screen.queryByTestId('service-limit')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('service-minutes'), '40');
  await fireEvent.press(screen.getByTestId('save'));
  expect(repos.service.get(speech.id)?.minutesRequired).toBe(40);
  expect(onClose).toHaveBeenCalled();
  expect(onUpgrade).not.toHaveBeenCalled();
});
