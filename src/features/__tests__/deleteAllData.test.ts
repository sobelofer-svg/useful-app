/** @jest-environment node */
import { makeRepos } from '@/test/makeRepos';

import { deleteAllData } from '../deleteAllData';

jest.mock('expo-notifications', () => ({ cancelAllScheduledNotificationsAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
jest.mock('expo-print', () => ({}));
jest.mock('expo-sharing', () => ({}));

function seedAll() {
  const repos = makeRepos();
  const child = repos.child.create({
    name: 'Sam',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
  });
  const svc = repos.service.create({
    childId: child.id,
    name: 'Speech',
    minutesRequired: 30,
    frequency: 'week',
    startDate: '2026-09-01',
  });
  repos.session.create({
    serviceId: svc.id,
    date: '2026-09-02',
    minutes: 30,
    status: 'delivered',
    photoPath: 'attachments/a.jpg',
  });
  repos.contact.create({
    childId: child.id,
    date: '2026-09-03',
    type: 'email',
    note: 'x',
    attachmentPath: 'attachments/b.jpg',
  });
  repos.setting.set('consentAcceptedAt', 'now');
  repos.setting.set('reminderEnabled', 'true');
  repos.setting.set('appLockEnabled', 'true');
  return repos;
}

it('erases rows, settings, files, reports and notifications', async () => {
  const repos = seedAll();
  const deps = {
    cancelNotifications: jest.fn().mockResolvedValue(undefined),
    deleteAttachments: jest.fn(),
    clearReports: jest.fn(),
  };
  await deleteAllData(repos, deps);
  expect(repos.child.list()).toEqual([]);
  expect(repos.session.list()).toEqual([]);
  expect(repos.service.listByChild(1, { includeArchived: true })).toEqual([]);
  expect(repos.setting.getAll()).toEqual({});
  expect(deps.cancelNotifications).toHaveBeenCalled();
  expect(deps.deleteAttachments).toHaveBeenCalled();
  expect(deps.clearReports).toHaveBeenCalled();
});

it('still wipes when cancelling notifications fails', async () => {
  const repos = seedAll();
  await deleteAllData(repos, {
    cancelNotifications: jest.fn().mockRejectedValue(new Error('x')),
    deleteAttachments: jest.fn(),
    clearReports: jest.fn(),
  });
  expect(repos.child.list()).toEqual([]);
});

it('compacts the database after the wipe so deleted rows do not linger in free pages', async () => {
  const repos = seedAll();
  const compact = jest.spyOn(repos.maintenance, 'compact');
  await deleteAllData(repos, {
    cancelNotifications: jest.fn().mockResolvedValue(undefined),
    deleteAttachments: jest.fn(),
    clearReports: jest.fn(),
  });
  expect(compact).toHaveBeenCalledTimes(1);
  // The real VACUUM runs against SQLite without error and outside the transaction.
  expect(() => repos.maintenance.compact()).not.toThrow();
});
