/** Web: there are no cache or database safety files to remove; attachments are cleared separately. */

/** Removes leftover copies of app content outside the database and attachments folder. Never throws. */
export function clearTempFiles(): void {}

/** Nothing sits next to the database in the browser. */
export function clearDbSafetyFiles(_dbPath: string): void {}
