'use client';

import { Settings } from '@/types';
import type { BackupImportSummary } from '@/services/backup/types';
import SettingsIntroBanner from './shared/SettingsIntroBanner';
import JsonExportCard from './data/JsonExportCard';
import JsonImportCard from './data/JsonImportCard';
import SqliteSnapshotCard from './data/SqliteSnapshotCard';

interface Props {
  onSettingsImported: (updatedSettings: Settings, summary: BackupImportSummary) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export default function DataTab({ onSettingsImported, onNotify }: Props) {
  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Backup, Migration & Database Snapshots"
        description="Export a portable JSON backup to migrate settings, credentials, and tracked flights to a fresh container, restore from a previous export, or download a raw binary SQLite snapshot."
      />

      <JsonExportCard onNotify={onNotify} />

      <JsonImportCard onImported={onSettingsImported} onNotify={onNotify} />

      <SqliteSnapshotCard onNotify={onNotify} />
    </div>
  );
}