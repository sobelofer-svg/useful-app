import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { EntitlementsProvider } from '../EntitlementsProvider';
import { useEntitlements } from '../entitlementsContext';
import { FREE_INFO, type ProInfo, type PurchasesClient } from '../entitlements';

const PRO: ProInfo = { ...FREE_INFO, isPro: true };

function fakeClient(overrides: Partial<PurchasesClient> = {}) {
  let listener: (i: ProInfo) => void = () => {};
  const client: PurchasesClient = {
    mode: 'live',
    getInfo: jest.fn().mockResolvedValue(FREE_INFO),
    getPlans: jest.fn().mockResolvedValue([{ id: 'm', kind: 'monthly', priceString: '$1.00' }]),
    purchase: jest.fn().mockResolvedValue({ outcome: 'purchased', info: PRO }),
    restore: jest.fn().mockResolvedValue(PRO),
    onChange: (l) => {
      listener = l;
      return () => {};
    },
    ...overrides,
  };
  return { client, emit: (i: ProInfo) => listener(i) };
}

const holder: { api?: ReturnType<typeof useEntitlements> } = {};
const current = () => holder.api!;
function Probe() {
  const value = useEntitlements();
  useEffect(() => {
    holder.api = value;
  });
  return <Text>{value.isPro ? 'pro' : 'free'}</Text>;
}
const setup = async (client: PurchasesClient) => {
  await render(
    <EntitlementsProvider client={client}>
      <Probe />
    </EntitlementsProvider>,
  );
};

it('starts on the free plan and updates once status loads', async () => {
  const { client } = fakeClient({ getInfo: jest.fn().mockResolvedValue(PRO) });
  await setup(client);
  expect(await screen.findByText('pro')).toBeTruthy();
  expect(current().loaded).toBe(true);
});

it('stays free and does not throw when status cannot be read', async () => {
  const { client } = fakeClient({ getInfo: jest.fn().mockRejectedValue(new Error('offline')) });
  await setup(client);
  await act(async () => {});
  expect(screen.getByText('free')).toBeTruthy();
  expect(current().loaded).toBe(true);
});

it('follows status updates from the store', async () => {
  const { client, emit } = fakeClient();
  await setup(client);
  await act(async () => emit(PRO));
  expect(screen.getByText('pro')).toBeTruthy();
});

it('purchases, restores and loads plans', async () => {
  const { client } = fakeClient({ restore: jest.fn().mockResolvedValue(FREE_INFO) });
  await setup(client);
  await act(async () => {
    await current().loadPlans();
  });
  expect(current().plans).toEqual({
    status: 'ready',
    plans: [{ id: 'm', kind: 'monthly', priceString: '$1.00' }],
  });
  let restored: string | undefined;
  await act(async () => {
    restored = await current().restore();
  });
  expect(restored).toBe('none');
  let outcome: string | undefined;
  await act(async () => {
    outcome = await current().purchase('m');
  });
  expect(outcome).toBe('purchased');
  expect(screen.getByText('pro')).toBeTruthy();
});

it('reports errors as outcomes instead of throwing', async () => {
  const { client } = fakeClient({
    getPlans: jest.fn().mockRejectedValue(new Error('x')),
    purchase: jest.fn().mockRejectedValue(new Error('x')),
    restore: jest.fn().mockRejectedValue(new Error('x')),
  });
  await setup(client);
  await act(async () => {
    await current().loadPlans();
  });
  expect(current().plans.status).toBe('error');
  let r: string | undefined;
  await act(async () => {
    r = await current().purchase('m');
  });
  expect(r).toBe('error');
  await act(async () => {
    r = await current().restore();
  });
  expect(r).toBe('error');
});

it('only honours the dev toggle in dev mode', async () => {
  const setDevPro = jest.fn().mockReturnValue(PRO);
  const { client } = fakeClient({ mode: 'dev', setDevPro });
  await setup(client);
  await act(async () => current().setDevPro(true));
  expect(screen.getByText('pro')).toBeTruthy();

  const live = fakeClient({ setDevPro });
  setDevPro.mockClear();
  await setup(live.client);
  await act(async () => current().setDevPro(true));
  expect(setDevPro).not.toHaveBeenCalled();
});
