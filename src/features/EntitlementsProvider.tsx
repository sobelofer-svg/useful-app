import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import {
  FREE_INFO,
  type ProInfo,
  type PurchaseOutcome,
  type PurchasesClient,
  type RestoreOutcome,
} from './entitlements';
import { createPurchasesClient } from './purchasesClient';

import {
  EntitlementsContext,
  type EntitlementsValue,
  type PlansState,
} from './entitlementsContext';

let defaultClient: PurchasesClient | null = null;
/** One client per app run; RevenueCat must be configured only once. */
const getDefaultClient = () => (defaultClient ??= createPurchasesClient(Platform.OS));

export function EntitlementsProvider({
  client: injected,
  children,
}: {
  client?: PurchasesClient;
  children: ReactNode;
}) {
  const client = useMemo(() => injected ?? getDefaultClient(), [injected]);
  const [info, setInfo] = useState<ProInfo>(FREE_INFO);
  const [loaded, setLoaded] = useState(false);
  const [plans, setPlans] = useState<PlansState>({ status: 'idle' });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const refresh = () =>
      client
        .getInfo()
        .then((next) => alive.current && setInfo(next))
        // Offline or store error: keep what we know. Logging and viewing never depend on this.
        .catch(() => {})
        .finally(() => alive.current && setLoaded(true));
    void refresh();
    const unsubscribe = client.onChange((next) => alive.current && setInfo(next));
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => {
      alive.current = false;
      unsubscribe();
      sub.remove();
    };
  }, [client]);

  const loadPlans = useCallback(async () => {
    setPlans({ status: 'loading' });
    try {
      const list = await client.getPlans();
      if (alive.current) setPlans({ status: 'ready', plans: list });
    } catch {
      if (alive.current) setPlans({ status: 'error' });
    }
  }, [client]);

  const purchase = useCallback(
    async (planId: string): Promise<PurchaseOutcome> => {
      try {
        const result = await client.purchase(planId);
        if (result.info && alive.current) setInfo(result.info);
        return result.outcome;
      } catch {
        return 'error';
      }
    },
    [client],
  );

  const restore = useCallback(async (): Promise<RestoreOutcome> => {
    try {
      const next = await client.restore();
      if (alive.current) setInfo(next);
      return next.isPro ? 'restored' : 'none';
    } catch {
      return 'error';
    }
  }, [client]);

  const setDevPro = useCallback(
    (value: boolean) => {
      if (client.mode === 'dev' && client.setDevPro) setInfo(client.setDevPro(value));
    },
    [client],
  );

  const value = useMemo<EntitlementsValue>(
    () => ({
      mode: client.mode,
      loaded,
      info,
      isPro: info.isPro,
      plans,
      loadPlans,
      purchase,
      restore,
      setDevPro,
    }),
    [client.mode, loaded, info, plans, loadPlans, purchase, restore, setDevPro],
  );

  return <EntitlementsContext.Provider value={value}>{children}</EntitlementsContext.Provider>;
}
