'use client';

import { Settings } from '@/types';
import type { AutoSnapshotMetadata, BackupImportSummary } from '@/services/backup/types';
import SettingsIntroBanner from './shared/SettingsIntroBanner';
import JsonExportCard from './data/JsonExportCard';
import JsonImportCard from './data/JsonImportCard';
import SqliteSnapshotCard from './data/SqliteSnapshotCard';
import AutoSnapshotsCard from './data/AutoSnapshotsCard';

interface Props {
  initialAutoSnapshots?: AutoSnapshotMetadata[];
  onSettingsImported: (updatedSettings: Settings, summary: BackupImportSummary) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export default function DataTab({
  initialAutoSnapshots,
  onSettingsImported,
  onNotify,
}: Props) {
  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Backup, Migration & Database Snapshots"
        description="Export a portable JSON backup to migrate settings, credentials, and tracked flights to a fresh container, restore from a previous export, or download on-demand and automatic pre-migration SQLite snapshots."
      />

      <JsonExportCard onNotify={onNotify} />

      <JsonImportCard onImported={onSettingsImported} onNotify={onNotify} />

      <SqliteSnapshotCard onNotify={onNotify} />

      <AutoSnapshotsCard initialSnapshots={initialAutoSnapshots} onNotify={onNotify} />
    </div>
  );
}