import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// All dates are local `YYYY-MM-DD` strings. Timestamps (createdAt/updatedAt) are ISO strings.

export const FREQUENCIES = ['week', 'month', 'iep_period'] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const SESSION_STATUSES = ['delivered', 'partial', 'missed'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const CONTACT_TYPES = ['email', 'call', 'meeting', 'other'] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '));

export const children = sqliteTable('child', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  iepStartDate: text('iep_start_date').notNull(),
  iepEndDate: text('iep_end_date').notNull(),
  createdAt: text('created_at').notNull(),
});

export const services = sqliteTable(
  'service',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    childId: integer('child_id')
      .notNull()
      .references(() => children.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    minutesRequired: integer('minutes_required').notNull(),
    frequency: text('frequency', { enum: FREQUENCIES }).notNull(),
    provider: text('provider'),
    setting: text('setting'),
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    check('service_minutes_required_positive', sql`${t.minutesRequired} > 0`),
    check('service_frequency_valid', sql`${t.frequency} IN (${inList(FREQUENCIES)})`),
  ],
);

export const sessions = sqliteTable(
  'session',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    serviceId: integer('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    status: text('status', { enum: SESSION_STATUSES }).notNull(),
    minutes: integer('minutes').notNull(),
    note: text('note'),
    photoPath: text('photo_path'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('session_minutes_non_negative', sql`${t.minutes} >= 0`),
    check('session_status_valid', sql`${t.status} IN (${inList(SESSION_STATUSES)})`),
    index('session_service_date_idx').on(t.serviceId, t.date),
  ],
);

export const contacts = sqliteTable(
  'contact',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    childId: integer('child_id')
      .notNull()
      .references(() => children.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    type: text('type', { enum: CONTACT_TYPES }).notNull(),
    person: text('person'),
    note: text('note').notNull(),
    attachmentPath: text('attachment_path'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('contact_type_valid', sql`${t.type} IN (${inList(CONTACT_TYPES)})`),
    index('contact_child_date_idx').on(t.childId, t.date),
  ],
);

/** Key/value settings: consentAcceptedAt, reminderEnabled, reminderDay, reminderTime, appLockEnabled, schemaVersion. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export type Child = typeof children.$inferSelect;
export type NewChild = typeof children.$inferInsert;
export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
