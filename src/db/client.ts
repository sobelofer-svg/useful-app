import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

const expoDb = openDatabaseSync('iep-tracker.db');
expoDb.execSync('PRAGMA foreign_keys = ON;');
// Overwrite deleted records with zeros so removed child data does not stay readable in the file.
expoDb.execSync('PRAGMA secure_delete = ON;');

export const db = drizzle(expoDb, { schema });
