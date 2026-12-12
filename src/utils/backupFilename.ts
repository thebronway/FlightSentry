import packageInfo from '../../package.json';

export type BackupDownloadKind = 'backup' | 'snapshot';

export function buildBackupDownloadFilename(
  kind: BackupDownloadKind,
  options?: { date?: Date; version?: string }
): string {
  const rawVersion = (options?.version || packageInfo.version || '').trim().replace(/^v/i, '');
  const versionSegment = rawVersion ? `-v${rawVersion}` : '';
  const dateStamp = (options?.date ?? new Date()).toISOString().slice(0, 10);
  const ext = kind === 'snapshot' ? 'db' : 'json';
  return `flightsentry-${kind}${versionSegment}-${dateStamp}.${ext}`;
}