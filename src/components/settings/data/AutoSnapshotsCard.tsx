'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArchiveRestore, Download, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import type { AutoSnapshotMetadata } from '@/services/backup/types';
import { parseContentDispositionFilename } from '@/utils/httpHeaders';
import SettingsCard from '../shared/SettingsCard';

interface Props {
  initialSnapshots?: AutoSnapshotMetadata[];
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function formatSnapshotBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSnapshotTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AutoSnapshotsCard({ initialSnapshots, onNotify }: Props) {
  const [snapshots, setSnapshots] = useState<AutoSnapshotMetadata[]>(initialSnapshots ?? []);
  const [retentionLimit, setRetentionLimit] = useState<number>(5);
  const [loading, setLoading] = useState(initialSnapshots === undefined);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState<string | null>(null);
  const [deletingName, setDeletingName] = useState<string | null>(null);

  const fetchSnapshots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/settings/backup/snapshots', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.snapshots)) {
          setSnapshots(data.snapshots);
        }
        if (typeof data.retentionLimit === 'number' && data.retentionLimit > 0) {
          setRetentionLimit(data.retentionLimit);
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialSnapshots !== undefined) return;
    void fetchSnapshots();
  }, [initialSnapshots, fetchSnapshots]);

  const handleDownload = async (fileName: string) => {
    if (downloadingName) return;
    setDownloadingName(fileName);
    try {
      const res = await fetch(
        `/api/settings/backup/snapshots/${encodeURIComponent(fileName)}`,
        { method: 'GET', cache: 'no-store' }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onNotify(data.error || `Snapshot download failed (HTTP ${res.status})`, 'error');
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition');
      const resolvedName = parseContentDispositionFilename(disposition) || fileName;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = resolvedName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onNotify(`Downloaded pre-migration snapshot (${resolvedName})`, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Network error downloading snapshot', 'error');
    } finally {
      setDownloadingName(null);
    }
  };

  const handleDelete = async (fileName: string) => {
    if (deletingName) return;
    setDeletingName(fileName);
    try {
      const res = await fetch(
        `/api/settings/backup/snapshots/${encodeURIComponent(fileName)}`,
        { method: 'DELETE' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        onNotify(data.error || `Failed to delete snapshot (HTTP ${res.status})`, 'error');
        return;
      }

      setConfirmDeleteName(null);
      if (Array.isArray(data.snapshots)) {
        setSnapshots(data.snapshots);
      } else {
        setSnapshots((prev) => prev.filter((s) => s.fileName !== fileName));
      }
      onNotify(`Deleted snapshot ${fileName}`, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Network error deleting snapshot', 'error');
    } finally {
      setDeletingName(null);
    }
  };

  return (
    <SettingsCard className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <ArchiveRestore className="w-4 h-4 text-sky-400 flex-shrink-0" />
              <span>Automatic Pre-Migration Snapshots</span>
            </h3>
            <span className="px-2 py-0.5 rounded border text-[11px] font-mono font-semibold bg-sky-950/60 text-sky-300 border-sky-800/60">
              Last {retentionLimit} Retained
            </span>
          </div>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Whenever a FlightSentry release updates the SQLite schema, an automatic binary backup is saved to <span className="font-mono text-slate-300">/app/data/backups/</span> (<span className="font-mono text-slate-300">0600</span> permissions) via <span className="font-mono text-slate-300">VACUUM INTO</span> before migrating.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void fetchSnapshots()}
          className="self-start sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {loading && snapshots.length === 0 ? (
        <div className="p-4 text-center text-xs text-gunmetal-muted">
          Checking saved pre-migration snapshots...
        </div>
      ) : snapshots.length === 0 ? (
        <div className="p-5 text-center border border-dashed border-gunmetal-border rounded-lg bg-gunmetal-canvas/30 text-xs text-gunmetal-muted">
          No automatic pre-migration snapshots saved yet. Snapshots appear here automatically the next time an upgrade modifies the database schema.
        </div>
      ) : (
        <div className="divide-y divide-gunmetal-border border border-gunmetal-border rounded-lg bg-gunmetal-card/90 overflow-hidden">
          {snapshots.map((snap) => {
            const isDownloading = downloadingName === snap.fileName;
            const isDeleting = deletingName === snap.fileName;
            const isConfirming = confirmDeleteName === snap.fileName;

            return (
              <div
                key={snap.fileName}
                className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className="text-xs font-mono font-semibold text-slate-100 truncate"
                      title={snap.fileName}
                    >
                      {snap.fileName}
                    </span>
                    {snap.appVersion && (
                      <span className="px-2 py-0.5 rounded border text-[10px] font-mono font-semibold bg-emerald-950/60 text-emerald-300 border-emerald-800/60 flex-shrink-0">
                        pre-v{snap.appVersion}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gunmetal-muted font-mono">
                    <span>Created {formatSnapshotTimestamp(snap.createdAt)}</span>
                    <span>•</span>
                    <span>{formatSnapshotBytes(snap.sizeBytes)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(snap.fileName)}
                        className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-rose-950/60 hover:bg-rose-900/80 border border-rose-700/80 text-xs font-semibold text-rose-200 hover:text-white inline-flex items-center gap-1 shadow-sm transition-colors disabled:opacity-45 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isDeleting ? 'Deleting...' : 'Confirm'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteName(null)}
                        className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white transition-colors disabled:opacity-45 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(downloadingName) || isDeleting}
                        onClick={() => void handleDownload(snap.fileName)}
                        className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer"
                      >
                        {isDownloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-sky-400" />
                        )}
                        <span>{isDownloading ? 'Downloading...' : 'Download .db'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(downloadingName) || Boolean(deletingName)}
                        onClick={() => setConfirmDeleteName(snap.fileName)}
                        title={`Delete ${snap.fileName}`}
                        aria-label={`Delete ${snap.fileName}`}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-md bg-gunmetal-canvas hover:bg-rose-950/50 border border-gunmetal-border hover:border-rose-800/70 text-gunmetal-muted hover:text-rose-200 transition-colors disabled:opacity-45 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SettingsCard>
  );
}