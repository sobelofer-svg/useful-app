/** @jest-environment node */
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import { createRepositories, type Repositories } from '../repositories';
import * as schema from '../schema';
import type { Db } from '../types';

let repos: Repositories;

beforeEach(() => {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  // Runs the same drizzle-kit SQL migrations that ship in the app.
  migrate(db, { migrationsFolder: path.join(__dirname, '../../../drizzle') });
  repos = createRepositories(db as unknown as Db);
});

const makeChild = () =>
  repos.child.create({ name: 'Sam', iepStartDate: '2026-09-01', iepEndDate: '2027-08-31' });
const makeService = (childId: number, extra = {}) =>
  repos.service.create({
    childId,
    name: 'Speech',
    minutesRequired: 30,
    frequency: 'week',
    startDate: '2026-09-01',
    ...extra,
  });

describe('child', () => {
  it('creates, reads, updates, lists, deletes', () => {
    const c = makeChild();
    expect(c.id).toBeGreaterThan(0);
    expect(c.createdAt).toBeTruthy();
    expect(repos.child.get(c.id)?.name).toBe('Sam');
    expect(repos.child.update(c.id, { name: 'Sammy' })?.name).toBe('Sammy');
    expect(repos.child.list()).toHaveLength(1);
    repos.child.delete(c.id);
    expect(repos.child.get(c.id)).toBeUndefined();
  });
});

describe('service', () => {
  it('applies defaults and nullable fields', () => {
    const s = makeService(makeChild().id);
    expect(s.archived).toBe(false);
    expect(s.sortOrder).toBe(0);
    expect(s.provider).toBeNull();
    expect(s.endDate).toBeNull();
  });

  it('lists by child, hides archived unless requested, orders by sortOrder', () => {
    const c = makeChild();
    const b = makeService(c.id, { name: 'B', sortOrder: 2 });
    const a = makeService(c.id, { name: 'A', sortOrder: 1 });
    const old = makeService(c.id, { name: 'Old' });
    repos.service.setArchived(old.id, true);
    expect(repos.service.listByChild(c.id).map((s) => s.id)).toEqual([a.id, b.id]);
    expect(repos.service.listByChild(c.id, { includeArchived: true })).toHaveLength(3);
  });

  it('updates and deletes', () => {
    const s = makeService(makeChild().id);
    expect(repos.service.update(s.id, { minutesRequired: 45 })?.minutesRequired).toBe(45);
    repos.service.delete(s.id);
    expect(repos.service.get(s.id)).toBeUndefined();
  });
});

describe('session', () => {
  it('creates, filters by range (newest first), updates, deletes', () => {
    const s = makeService(makeChild().id);
    const mk = (date: string, status: 'delivered' | 'partial' | 'missed' = 'delivered') =>
      repos.session.create({
        serviceId: s.id,
        date,
        status,
        minutes: status === 'missed' ? 0 : 30,
      });
    mk('2026-09-01');
    const mid = mk('2026-09-15', 'partial');
    mk('2026-10-01');
    expect(repos.session.listByService(s.id).map((x) => x.date)).toEqual([
      '2026-10-01',
      '2026-09-15',
      '2026-09-01',
    ]);
    expect(
      repos.session.listByService(s.id, { from: '2026-09-10', to: '2026-09-30' }),
    ).toHaveLength(1);
    const updated = repos.session.update(mid.id, { note: 'left early', minutes: 15 });
    expect(updated?.note).toBe('left early');
    expect(updated?.minutes).toBe(15);
    repos.session.delete(mid.id);
    expect(repos.session.get(mid.id)).toBeUndefined();
    expect(repos.session.list()).toHaveLength(2);
  });
});

describe('contact', () => {
  it('creates, lists newest first, updates, deletes', () => {
    const c = makeChild();
    repos.contact.create({ childId: c.id, date: '2026-09-02', type: 'email', note: 'first' });
    const second = repos.contact.create({
      childId: c.id,
      date: '2026-09-09',
      type: 'call',
      person: 'Ms. Lee',
      note: 'second',
    });
    expect(repos.contact.listByChild(c.id).map((x) => x.note)).toEqual(['second', 'first']);
    expect(repos.contact.update(second.id, { type: 'meeting' })?.type).toBe('meeting');
    repos.contact.delete(second.id);
    expect(repos.contact.get(second.id)).toBeUndefined();
  });
});

describe('settings', () => {
  it('sets, overwrites, gets, lists, deletes', () => {
    expect(repos.setting.get('reminderEnabled')).toBeUndefined();
    repos.setting.set('reminderEnabled', 'true');
    repos.setting.set('reminderEnabled', 'false');
    repos.setting.set('reminderDay', '5');
    expect(repos.setting.get('reminderEnabled')).toBe('false');
    expect(repos.setting.getAll()).toEqual({ reminderEnabled: 'false', reminderDay: '5' });
    repos.setting.delete('reminderDay');
    expect(repos.setting.get('reminderDay')).toBeUndefined();
  });
});

describe('cascades', () => {
  it('deleting a service removes its sessions; deleting a child removes services and contacts', () => {
    const c = makeChild();
    const s = makeService(c.id);
    repos.session.create({ serviceId: s.id, date: '2026-09-01', status: 'delivered', minutes: 30 });
    repos.contact.create({ childId: c.id, date: '2026-09-01', type: 'other', note: 'n' });
    repos.child.delete(c.id);
    expect(repos.service.get(s.id)).toBeUndefined();
    expect(repos.session.list()).toHaveLength(0);
    expect(repos.contact.listByChild(c.id)).toHaveLength(0);
  });
});
