export type AnnouncementSeverity = 'info' | 'warning';

export interface AnnouncementItem {
  id: string;
  active: boolean;
  severity: AnnouncementSeverity;
  security?: boolean; // Shown in red until updated. A separate field, so older versions still accept the file.
  title: string;
  message: string;
  linkUrl?: string | null;
  linkText?: string | null;
  expiresAt?: string | null;
  maxVersion?: string | null;
}

export interface ReleaseSyncState {
  id: number;
  latestVersion?: string | null;
  announcementsJson: string;
  lastCheckedAt?: string | null;
  lastSyncStatus: 'never' | 'ok' | 'offline' | 'error';
  dismissedUpdateVersion?: string | null;
  dismissedUpdateUntil?: string | null;
  dismissedAnnouncementIds: string;
}

export interface MigrationFailureBannerInfo {
  targetVersion: string;
  failedAt: string;
  reason: string;
  snapshotFileName: string | null;
}

export interface UpdateBannerStatus {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  showUpdateBanner: boolean;
  githubSyncEnabled: boolean;
  lastCheckedAt: string | null;
  lastSyncStatus: 'never' | 'ok' | 'offline' | 'error';
  announcements: AnnouncementItem[];
  encryptionKeyMismatch?: boolean;
  migrationFailure?: MigrationFailureBannerInfo | null;
}