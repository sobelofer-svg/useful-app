import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import { createRepositories } from '@/db/repositories';
import * as schema from '@/db/schema';
import type { Db } from '@/db/types';

/** Fresh in-memory database with the shipped migrations applied. Tests only. */
export function makeRepos() {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../drizzle') });
  return createRepositories(db as unknown as Db);
}
