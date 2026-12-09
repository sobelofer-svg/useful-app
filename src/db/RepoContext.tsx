import { createContext, useContext, type ReactNode } from 'react';

import type { Repositories } from './repositories';

const RepoContext = createContext<Repositories | null>(null);

export function RepoProvider({ repos, children }: { repos: Repositories; children: ReactNode }) {
  return <RepoContext.Provider value={repos}>{children}</RepoContext.Provider>;
}

export function useRepos(): Repositories {
  const repos = useContext(RepoContext);
  if (!repos) throw new Error('useRepos must be used inside <RepoProvider>');
  return repos;
}

/** Like `useRepos`, but null outside a provider (for components that can work without storage). */
export function useOptionalRepos(): Repositories | null {
  return useContext(RepoContext);
}
