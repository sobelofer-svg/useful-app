import { Directory, File, Paths } from 'expo-file-system';

import { BACKUP_SUFFIX, RESTORING_SUFFIX } from '@/db/safetyFiles';

/** Folders left by an interrupted backup import (see `createAttachmentStore`). */
const IMPORT_DIRS = ['attachments-import', 'attachments-old'] as const;
/**
 * Temporary folders Expo modules write into the cache: picked photos (expo-image-picker), picked
 * backup files (expo-document-picker), report thumbnails (expo-image-manipulator) and printed PDFs
 * (expo-print). They can hold copies of the child's photos and records.
 */
const MODULE_CACHE_DIRS = ['ImagePicker', 'DocumentPicker', 'ImageManipulator', 'Print'] as const;

/** Removes leftover copies of app content outside the database and attachments folder. Never throws. */
export function clearTempFiles(): void {
  const dirs = [
    ...IMPORT_DIRS.map((name) => new Directory(Paths.document, name)),
    ...MODULE_CACHE_DIRS.map((name) => new Directory(Paths.cache, name)),
  ];
  for (const dir of dirs) {
    try {
      if (dir.exists) dir.delete();
    } catch {
      // Best effort.
    }
  }
}

/**
 * Removes the migration safety copy and restore temp file next to the database; they hold full
 * copies of the data. Never throws.
 */
export function clearDbSafetyFiles(dbPath: string): void {
  const base = dbPath.startsWith('file://') ? dbPath : `file://${dbPath}`;
  for (const suffix of [BACKUP_SUFFIX, RESTORING_SUFFIX]) {
    try {
      const file = new File(`${base}${suffix}`);
      if (file.exists) file.delete();
    } catch {
      // Best effort.
    }
  }
}
