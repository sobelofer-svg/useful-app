import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from './schema';

/** Driver-agnostic synchronous Drizzle database (expo-sqlite in the app, better-sqlite3 in tests). */
export type Db = BaseSQLiteDatabase<'sync', unknown, typeof schema>;
