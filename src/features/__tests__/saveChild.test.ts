import { makeRepos } from '@/test/makeRepos';
import { seed } from '@/test/render';

import { saveChild } from '../childForm';

it('creates the child with a trimmed name', () => {
  const repos = makeRepos();
  const child = saveChild(repos, undefined, {
    name: '  Sam ',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
  });
  expect(child.name).toBe('Sam');
});

it('moves services that start on the IEP start when the IEP start changes', () => {
  const repos = makeRepos();
  const { child, speech } = seed(repos);
  const own = repos.service.create({
    childId: child.id,
    name: 'OT',
    minutesRequired: 20,
    frequency: 'week',
    startDate: '2026-10-01',
  });
  const archived = repos.service.create({
    childId: child.id,
    name: 'PT',
    minutesRequired: 20,
    frequency: 'week',
    startDate: child.iepStartDate,
  });
  repos.service.setArchived(archived.id, true);

  saveChild(repos, child, { name: 'Sam', iepStartDate: '2026-08-15', iepEndDate: '2027-08-14' });

  expect(repos.child.get(child.id)?.iepStartDate).toBe('2026-08-15');
  expect(repos.service.get(speech.id)?.startDate).toBe('2026-08-15');
  expect(repos.service.get(archived.id)?.startDate).toBe('2026-08-15');
  expect(repos.service.get(own.id)?.startDate).toBe('2026-10-01');
});

it('leaves services alone when only the name or end date changes', () => {
  const repos = makeRepos();
  const { child, speech } = seed(repos);
  saveChild(repos, child, { name: 'Sammy', iepStartDate: '2026-09-01', iepEndDate: '2027-06-30' });
  expect(repos.service.get(speech.id)?.startDate).toBe('2026-09-01');
  expect(repos.child.get(child.id)).toMatchObject({ name: 'Sammy', iepEndDate: '2027-06-30' });
});

it('commits child and service updates together, and rolls back on failure', () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  expect(() =>
    repos.transaction((tx) => {
      tx.child.update(child.id, { name: 'Changed' });
      throw new Error('boom');
    }),
  ).toThrow('boom');
  expect(repos.child.get(child.id)?.name).toBe('Sam');

  repos.transaction((tx) => tx.child.update(child.id, { name: 'Kept' }));
  expect(repos.child.get(child.id)?.name).toBe('Kept');
});
