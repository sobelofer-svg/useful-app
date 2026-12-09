import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RepoProvider } from '@/db/RepoContext';
import type { Repositories } from '@/db/repositories';
import { EntitlementsContext, type EntitlementsValue } from '@/features/entitlementsContext';
import { FREE_INFO } from '@/features/entitlements';

/** Entitlements for tests: paid plan by default so existing flows are not gated. */
export const makeEntitlements = (
  overrides: Partial<EntitlementsValue> = {},
): EntitlementsValue => ({
  mode: 'live',
  loaded: true,
  info: { ...FREE_INFO, isPro: true },
  isPro: true,
  plans: { status: 'idle' },
  loadPlans: jest.fn().mockResolvedValue(undefined),
  purchase: jest.fn().mockResolvedValue('purchased'),
  restore: jest.fn().mockResolvedValue('restored'),
  setDevPro: jest.fn(),
  ...overrides,
});

/** `pro: false` renders as the free plan; pass `entitlements` for finer control. */
export const renderWithRepos = (
  ui: ReactElement,
  repos: Repositories,
  options: { pro?: boolean; entitlements?: EntitlementsValue } = {},
) => {
  const pro = options.pro ?? true;
  const value =
    options.entitlements ??
    makeEntitlements(pro ? {} : { isPro: false, info: { ...FREE_INFO, isPro: false } });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <RepoProvider repos={repos}>
        <EntitlementsContext.Provider value={value}>{ui}</EntitlementsContext.Provider>
      </RepoProvider>
    </SafeAreaProvider>,
  );
};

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
