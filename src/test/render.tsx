import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RepoProvider } from '@/db/RepoContext';
import type { Repositories } from '@/db/repositories';

export const renderWithRepos = (ui: ReactElement, repos: Repositories) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <RepoProvider repos={repos}>{ui}</RepoProvider>
    </SafeAreaProvider>,
  );

export function seed(repos: Repositories) {
  const child = repos.child.create({
    name: 'Sam',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
  });
  const speech = repos.service.create({
    childId: child.id,
    name: 'Speech',
    minutesRequired: 30,
    frequency: 'week',
    startDate: child.iepStartDate,
  });
  return { child, speech };
}
