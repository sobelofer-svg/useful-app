/** @jest-environment node */
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import fs from 'fs';
import os from 'os';
import path from 'path';

import appMigrations from '../../../drizzle/migrations';

const folder = path.join(__dirname, '../../../drizzle');
const journal = JSON.parse(fs.readFileSync(path.join(folder, 'meta/_journal.json'), 'utf8')) as {
  entries: { idx: number; tag: string; when: number }[];
};

describe('drizzle/migrations.js', () => {
  it('lists exactly the journal entries, in order, with matching SQL', () => {
    expect(appMigrations.journal.entries.map((e) => e.tag)).toEqual(
      journal.entries.map((e) => e.tag),
    );
    const keys = journal.entries.map((e) => `m${String(e.idx).padStart(4, '0')}`);
    expect(Object.keys(appMigrations.migrations)).toEqual(keys);
    journal.entries.forEach((e, i) => {
      const file = path.join(folder, `${e.tag}.sql`);
      expect(fs.existsSync(file)).toBe(true);
      const bundled = (appMigrations.migrations as Record<string, string>)[keys[i]];
      expect(bundled).toBe(fs.readFileSync(file, 'utf8'));
    });
  });

  it('has strictly increasing idx and timestamps', () => {
    journal.entries.forEach((e, i) => {
      expect(e.idx).toBe(i);
      if (i > 0) expect(e.when).toBeGreaterThan(journal.entries[i - 1].when);
    });
  });
});

describe('upgrade from migration 0000', () => {
  /** Sample rows for the tables that exist at 0000. Add a table here only if 0000 itself changes. */
  const SAMPLE: Record<string, string[]> = {
    child: [
      `INSERT INTO child (id, name, iep_start_date, iep_end_date, created_at) VALUES (1, 'Sam', '2026-09-01', '2027-08-31', '2026-09-01T00:00:00Z')`,
    ],
    service: [
      `INSERT INTO service (id, child_id, name, minutes_required, frequency, provider, setting, start_date, end_date, archived, sort_order) VALUES (1, 1, 'Speech', 30, 'week', 'Ms. Lee', 'Pull-out', '2026-09-01', NULL, 0, 2)`,
    ],
    session: [
      `INSERT INTO session (id, service_id, date, status, minutes, note, photo_path, created_at, updated_at) VALUES (1, 1, '2026-09-08', 'delivered', 30, 'ok', 'p.jpg', '2026-09-08T00:00:00Z', '2026-09-08T00:00:00Z')`,
      `INSERT INTO session (id, service_id, date, status, minutes, created_at, updated_at) VALUES (2, 1, '2026-09-15', 'missed', 0, '2026-09-15T00:00:00Z', '2026-09-15T00:00:00Z')`,
    ],
    contact: [
      `INSERT INTO contact (id, child_id, date, type, person, note, attachment_path, created_at, updated_at) VALUES (1, 1, '2026-09-10', 'email', 'Principal', 'Asked', 'a.pdf', '2026-09-10T00:00:00Z', '2026-09-10T00:00:00Z')`,
    ],
    settings: [`INSERT INTO settings (key, value) VALUES ('consentAcceptedAt', '2026-09-01')`],
  };

  const userTables = (sqlite: Database.Database) =>
    (
      sqlite
        .prepare(
          `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_\\_drizzle%' ESCAPE '\\' ORDER BY name`,
        )
        .all() as { name: string }[]
    ).map((r) => r.name);

  it('keeps every row of every table when all later migrations are applied', () => {
    // A copy of the migrations folder whose journal stops at 0000.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
    fs.cpSync(folder, tmp, { recursive: true });
    const first = { ...journal, entries: journal.entries.slice(0, 1) };
    fs.writeFileSync(path.join(tmp, 'meta/_journal.json'), JSON.stringify(first));

    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    const db = drizzle(sqlite);
    migrate(db, { migrationsFolder: tmp });

    const tables = userTables(sqlite);
    // Guard: a table without sample rows would make this test silently weaker.
    expect(Object.keys(SAMPLE).sort()).toEqual(tables);
    for (const stmts of Object.values(SAMPLE)) stmts.forEach((s) => sqlite.exec(s));

    type Row = Record<string, unknown>;
    const before: Record<string, Row[]> = {};
    for (const t of tables)
      before[t] = sqlite.prepare(`SELECT * FROM "${t}" ORDER BY 1`).all() as Row[];
    for (const t of tables) expect(before[t].length).toBeGreaterThan(0);

    migrate(db, { migrationsFolder: folder }); // applies everything after 0000

    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM __drizzle_migrations').get()).toEqual({
      n: journal.entries.length,
    });
    for (const t of tables) {
      const after = sqlite.prepare(`SELECT * FROM "${t}" ORDER BY 1`).all() as Row[];
      expect(after).toHaveLength(before[t].length);
      // Columns present at 0000 keep their values (new columns may be added by later migrations).
      after.forEach((row, i) => {
        for (const [col, val] of Object.entries(before[t][i])) {
          if (col in row) expect(row[col]).toEqual(val);
        }
      });
    }
    expect(sqlite.pragma('foreign_key_check')).toEqual([]);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});
