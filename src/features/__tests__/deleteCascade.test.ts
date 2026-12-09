/** @jest-environment node */
import { makeRepos } from '@/test/makeRepos';

import { deleteChildWithFiles, deleteServiceWithFiles } from '../deleteCascade';

function setup() {
  const repos = makeRepos();
  const child = repos.child.create({
    name: 'Sam',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
  });
  const mk = (name: string) =>
    repos.service.create({
      childId: child.id,
      name,
      minutesRequired: 30,
      frequency: 'week',
      startDate: '2026-09-01',
    });
  const a = mk('Speech');
  const b = mk('OT');
  const ses = (serviceId: number, photoPath: string | null) =>
    repos.session.create({
      serviceId,
      date: '2026-10-01',
      status: 'delivered',
      minutes: 30,
      photoPath,
    });
  ses(a.id, 'attachments/a1.jpg');
  ses(a.id, null);
  ses(b.id, 'attachments/b1.jpg');
  repos.contact.create({
    childId: child.id,
    date: '2026-10-02',
    type: 'email',
    note: 'n',
    attachmentPath: 'attachments/c1.jpg',
  });
  return { repos, child, a, b };
}

it('deletes only the service sessions files, after the DB delete', () => {
  const { repos, a } = setup();
  const deleted: string[] = [];
  deleteServiceWithFiles(repos, a.id, (p) => {
    expect(repos.service.get(a.id)).toBeUndefined();
    deleted.push(p);
  });
  expect(deleted).toEqual(['attachments/a1.jpg']);
  expect(repos.session.list()).toHaveLength(1);
});

it('deletes all session and contact files for a child', () => {
  const { repos, child } = setup();
  const deleted: string[] = [];
  deleteChildWithFiles(repos, child.id, (p) => deleted.push(p));
  expect(deleted.sort()).toEqual([
    'attachments/a1.jpg',
    'attachments/b1.jpg',
    'attachments/c1.jpg',
  ]);
  expect(repos.child.list()).toHaveLength(0);
});

it('keeps files when the DB delete throws', () => {
  const { repos, a } = setup();
  const failing = {
    ...repos,
    service: {
      ...repos.service,
      delete: () => {
        throw new Error('boom');
      },
    },
  };
  const deleteFile = jest.fn();
  expect(() => deleteServiceWithFiles(failing, a.id, deleteFile)).toThrow('boom');
  expect(deleteFile).not.toHaveBeenCalled();
});
