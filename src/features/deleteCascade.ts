import type { Repositories } from '@/db/repositories';

/** Removes one stored file; must not throw (see `deleteAttachment`). */
export type FileDeleter = (path: string) => void;

function removeFiles(paths: (string | null)[], deleteFile: FileDeleter): void {
  for (const p of paths) if (p) deleteFile(p);
}

/**
 * Deletes a service and its sessions, then removes the sessions' photo files.
 * Files are removed only after the DB delete succeeds.
 */
export function deleteServiceWithFiles(
  repos: Repositories,
  serviceId: number,
  deleteFile: FileDeleter,
): void {
  const paths = repos.session.listByService(serviceId).map((s) => s.photoPath);
  repos.service.delete(serviceId);
  removeFiles(paths, deleteFile);
}

/**
 * Deletes a child with all services, sessions and contacts, then removes their files.
 * Files are removed only after the DB delete succeeds.
 */
export function deleteChildWithFiles(
  repos: Repositories,
  childId: number,
  deleteFile: FileDeleter,
): void {
  const paths = [
    ...repos.session.listByChild(childId).map((s) => s.photoPath),
    ...repos.contact.listByChild(childId).map((c) => c.attachmentPath),
  ];
  repos.child.delete(childId);
  removeFiles(paths, deleteFile);
}
