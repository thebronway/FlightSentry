import type { AnnouncementItem } from '@/types';

/**
 * A security notice cannot be dismissed, so it must say which versions it is for: `maxVersion` makes
 * it disappear after updating. Without one it is treated as a normal announcement.
 */
export function isSecurityAnnouncement(item: Pick<AnnouncementItem, 'security' | 'maxVersion'>): boolean {
  return item.security === true && Boolean(item.maxVersion);
}
