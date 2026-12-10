import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';

import type { Db } from './types';
import {
  children,
  contacts,
  services,
  sessions,
  settings,
  type Child,
  type Contact,
  type NewChild,
  type NewContact,
  type NewService,
  type NewSession,
  type Service,
  type Session,
} from './schema';

import {
  validateChildDates,
  validateContactFields,
  validateServiceDates,
  validateServiceFields,
  validateSessionFields,
} from './validate';

export { ValidationError } from './validate';

const nowIso = () => new Date().toISOString();

export const SETTING_KEYS = [
  'consentAcceptedAt',
  'reminderEnabled',
  'reminderDay',
  'reminderTime',
  /** 'true' once the parent closed the Home card that suggests the weekly reminder. */
  'reminderNudgeDismissed',
  'appLockEnabled',
  'schemaVersion',
  /** Last known paid-plan status ('true'/'false'), used until the store answers. */
  'proStatusCached',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

function buildRepositories(db: Db) {
  const child = {
    create(input: Omit<NewChild, 'id' | 'createdAt'>): Child {
      validateChildDates(input.iepStartDate, input.iepEndDate);
      return db
        .insert(children)
        .values({ ...input, createdAt: nowIso() })
        .returning()
        .get();
    },
    get(id: number): Child | undefined {
      return db.select().from(children).where(eq(children.id, id)).get();
    },
    list(): Child[] {
      return db.select().from(children).orderBy(asc(children.id)).all();
    },
    update(id: number, patch: Partial<Omit<NewChild, 'id' | 'createdAt'>>): Child | undefined {
      if (patch.iepStartDate !== undefined || patch.iepEndDate !== undefined) {
        const cur = child.get(id);
        if (!cur) return undefined;
        validateChildDates(
          patch.iepStartDate ?? cur.iepStartDate,
          patch.iepEndDate ?? cur.iepEndDate,
        );
      }
      return db.update(children).set(patch).where(eq(children.id, id)).returning().get();
    },
    delete(id: number): void {
      db.delete(children).where(eq(children.id, id)).run();
    },
  };

  const service = {
    create(input: Omit<NewService, 'id'>): Service {
      validateServiceFields(input);
      validateServiceDates(input.startDate, input.endDate);
      return db.insert(services).values(input).returning().get();
    },
    get(id: number): Service | undefined {
      return db.select().from(services).where(eq(services.id, id)).get();
    },
    /** Services for a child ordered by sortOrder then id. Archived ones are excluded by default. */
    listByChild(childId: number, opts: { includeArchived?: boolean } = {}): Service[] {
      const where = opts.includeArchived
        ? eq(services.childId, childId)
        : and(eq(services.childId, childId), eq(services.archived, false));
      return db
        .select()
        .from(services)
        .where(where)
        .orderBy(asc(services.sortOrder), asc(services.id))
        .all();
    },
    update(id: number, patch: Partial<Omit<NewService, 'id'>>): Service | undefined {
      validateServiceFields(patch);
      if (patch.startDate !== undefined || patch.endDate !== undefined) {
        const cur = service.get(id);
        if (!cur) return undefined;
        validateServiceDates(
          patch.startDate ?? cur.startDate,
          patch.endDate === undefined ? cur.endDate : patch.endDate,
        );
      }
      return db.update(services).set(patch).where(eq(services.id, id)).returning().get();
    },
    setArchived(id: number, archived: boolean): Service | undefined {
      return service.update(id, { archived });
    },
    delete(id: number): void {
      db.delete(services).where(eq(services.id, id)).run();
    },
  };

  const session = {
    create(input: Omit<NewSession, 'id' | 'createdAt' | 'updatedAt'>): Session {
      validateSessionFields(input);
      const ts = nowIso();
      return db
        .insert(sessions)
        .values({ ...input, createdAt: ts, updatedAt: ts })
        .returning()
        .get();
    },
    get(id: number): Session | undefined {
      return db.select().from(sessions).where(eq(sessions.id, id)).get();
    },
    /** Sessions for a service, newest date first; optional inclusive date range. */
    listByService(serviceId: number, range?: { from?: string; to?: string }): Session[] {
      const conds = [eq(sessions.serviceId, serviceId)];
      if (range?.from) conds.push(gte(sessions.date, range.from));
      if (range?.to) conds.push(lte(sessions.date, range.to));
      return db
        .select()
        .from(sessions)
        .where(and(...conds))
        .orderBy(desc(sessions.date), desc(sessions.id))
        .all();
    },
    /** All sessions of a child's services (archived included), newest date first. */
    listByChild(childId: number): Session[] {
      return db
        .select({ session: sessions })
        .from(sessions)
        .innerJoin(services, eq(sessions.serviceId, services.id))
        .where(eq(services.childId, childId))
        .orderBy(desc(sessions.date), desc(sessions.id))
        .all()
        .map((r) => r.session);
    },
    list(): Session[] {
      return db.select().from(sessions).orderBy(desc(sessions.date), desc(sessions.id)).all();
    },
    update(
      id: number,
      patch: Partial<Omit<NewSession, 'id' | 'createdAt' | 'updatedAt'>>,
    ): Session | undefined {
      validateSessionFields(patch);
      return db
        .update(sessions)
        .set({ ...patch, updatedAt: nowIso() })
        .where(eq(sessions.id, id))
        .returning()
        .get();
    },
    delete(id: number): void {
      db.delete(sessions).where(eq(sessions.id, id)).run();
    },
  };

  const contact = {
    create(input: Omit<NewContact, 'id' | 'createdAt' | 'updatedAt'>): Contact {
      validateContactFields(input);
      const ts = nowIso();
      return db
        .insert(contacts)
        .values({ ...input, createdAt: ts, updatedAt: ts })
        .returning()
        .get();
    },
    get(id: number): Contact | undefined {
      return db.select().from(contacts).where(eq(contacts.id, id)).get();
    },
    listByChild(childId: number): Contact[] {
      return db
        .select()
        .from(contacts)
        .where(eq(contacts.childId, childId))
        .orderBy(desc(contacts.date), desc(contacts.id))
        .all();
    },
    update(
      id: number,
      patch: Partial<Omit<NewContact, 'id' | 'createdAt' | 'updatedAt'>>,
    ): Contact | undefined {
      validateContactFields(patch);
      return db
        .update(contacts)
        .set({ ...patch, updatedAt: nowIso() })
        .where(eq(contacts.id, id))
        .returning()
        .get();
    },
    delete(id: number): void {
      db.delete(contacts).where(eq(contacts.id, id)).run();
    },
  };

  const setting = {
    get(key: SettingKey): string | undefined {
      return db.select().from(settings).where(eq(settings.key, key)).get()?.value;
    },
    /** Insert or overwrite. */
    set(key: SettingKey, value: string): void {
      db.insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({ target: settings.key, set: { value } })
        .run();
    },
    getAll(): Partial<Record<SettingKey, string>> {
      const out: Partial<Record<SettingKey, string>> = {};
      for (const row of db.select().from(settings).all()) out[row.key as SettingKey] = row.value;
      return out;
    },
    delete(key: SettingKey): void {
      db.delete(settings).where(eq(settings.key, key)).run();
    },
  };

  /** Bulk restore used by backup import. Call inside `repos.transaction` so it is all-or-nothing. */
  const backup = {
    /** Deletes every child, service, session and contact, then inserts the given rows with their ids. */
    replaceAll(rows: {
      children: Child[];
      services: Service[];
      sessions: Session[];
      contacts: Contact[];
    }): void {
      db.delete(sessions).run();
      db.delete(contacts).run();
      db.delete(services).run();
      db.delete(children).run();
      // Small batches keep each statement under SQLite's bound-variable limit.
      const insertAll = <T extends object>(insert: (batch: T[]) => void, list: T[]) => {
        for (let i = 0; i < list.length; i += 50) insert(list.slice(i, i + 50));
      };
      insertAll((b) => db.insert(children).values(b).run(), rows.children);
      insertAll((b) => db.insert(services).values(b).run(), rows.services);
      insertAll((b) => db.insert(sessions).values(b).run(), rows.sessions);
      insertAll((b) => db.insert(contacts).values(b).run(), rows.contacts);
    },
  };

  const maintenance = {
    /**
     * Rewrites the database file so deleted rows do not linger in free pages or the WAL file.
     * Must not be called inside `repos.transaction` (SQLite cannot VACUUM in a transaction).
     */
    compact(): void {
      db.run(sql`VACUUM`);
      db.all(sql`PRAGMA wal_checkpoint(TRUNCATE)`);
    },
  };

  return { child, service, session, contact, setting, backup, maintenance };
}

export type Repositories = ReturnType<typeof buildRepositories> & {
  /** Runs `fn` atomically: all writes commit together, or none do if it throws. */
  transaction<T>(fn: (repos: Repositories) => T): T;
};

export function createRepositories(db: Db): Repositories {
  return {
    ...buildRepositories(db),
    transaction: (fn) => db.transaction((tx) => fn(createRepositories(tx as unknown as Db))),
  };
}
