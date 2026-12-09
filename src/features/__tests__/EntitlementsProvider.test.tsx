import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AppState, Text } from 'react-native';

import { RepoProvider } from '@/db/RepoContext';
import { makeRepos } from '@/test/makeRepos';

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
const setupWithRepos = async (client: PurchasesClient, repos = makeRepos()) => {
  await render(
    <RepoProvider repos={repos}>
      <EntitlementsProvider client={client}>
        <Probe />
      </EntitlementsProvider>
    </RepoProvider>,
  );
  return repos;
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

describe('cached paid status', () => {
  it('caches the live answer in settings', async () => {
    const { client } = fakeClient({ getInfo: jest.fn().mockResolvedValue(PRO) });
    const repos = await setupWithRepos(client);
    await act(async () => {});
    expect(repos.setting.get('proStatusCached')).toBe('true');
  });

  it('starts as paid from the cache, and keeps it when the store cannot be reached', async () => {
    const repos = makeRepos();
    repos.setting.set('proStatusCached', 'true');
    const { client } = fakeClient({ getInfo: jest.fn().mockRejectedValue(new Error('offline')) });
    await setupWithRepos(client, repos);
    expect(screen.getByText('pro')).toBeTruthy(); // before the store answers
    await act(async () => {});
    expect(screen.getByText('pro')).toBeTruthy();
    expect(current().loaded).toBe(true);
  });

  it('lets a live free answer replace the cache', async () => {
    const repos = makeRepos();
    repos.setting.set('proStatusCached', 'true');
    const { client } = fakeClient();
    await setupWithRepos(client, repos);
    await act(async () => {});
    expect(screen.getByText('free')).toBeTruthy();
    expect(repos.setting.get('proStatusCached')).toBe('false');
  });

  it('does not use or write the cache in dev mode', async () => {
    const repos = makeRepos();
    repos.setting.set('proStatusCached', 'true');
    const { client } = fakeClient({ mode: 'dev' });
    await setupWithRepos(client, repos);
    await act(async () => {});
    expect(screen.getByText('free')).toBeTruthy();
    expect(repos.setting.get('proStatusCached')).toBe('true');
  });
});

it('is not loaded until the first answer, and retries when the app returns to the foreground', async () => {
  let handler: (s: string) => void = () => {};
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    h: (s: string) => void,
  ) => {
    handler = h;
    return { remove: jest.fn() };
  }) as never);
  const getInfo = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(PRO);
  const { client } = fakeClient({ getInfo });
  await setup(client);
  await act(async () => {});
  expect(screen.getByText('free')).toBeTruthy();
  await act(async () => handler('active'));
  expect(getInfo).toHaveBeenCalledTimes(2);
  expect(screen.getByText('pro')).toBeTruthy();
});
