'use client';

import React, { useRef, useState } from 'react';
import { Upload, FileJson, CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';
import { Settings } from '@/types';
import type { BackupImportSummary, BackupInstanceState, BackupOverwriteImpact } from '@/services/backup/types';
import { evaluateBackupOverwriteImpact } from '@/utils/backupImpact';
import SettingsCard from '../shared/SettingsCard';
import RestoreOverwriteWarningModal from './RestoreOverwriteWarningModal';

interface Props {
  onImported: (updatedSettings: Settings, summary: BackupImportSummary) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  completedActionSlot?: React.ReactNode;
}

interface ParsedFilePreview {
  fileName: string;
  rawObject: Record<string, unknown>;
  appVersion: string | null;
  exportedAt: string | null;
  hasSettings: boolean;
  imapCount: number;
  flightsCount: number;
  historyCount: number;
}

export default function JsonImportCard({ onImported, onNotify, completedActionSlot }: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ParsedFilePreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [checkingImpact, setCheckingImpact] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingImpact, setPendingImpact] = useState<BackupOverwriteImpact | null>(null);
  const [lastSummary, setLastSummary] = useState<BackupImportSummary | null>(null);

  const clearSelection = () => {
    setPreview(null);
    setParseError(null);
    setPendingImpact(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setLastSummary(null);

    if (file.size > 10 * 1024 * 1024) {
      setParseError('Backup file exceeds the 10 MB maximum size limit.');
      setPreview(null);
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setParseError('Selected file is not a valid FlightSentry JSON backup object.');
        setPreview(null);
        return;
      }

      const obj = parsed as Record<string, unknown>;
      const hasSettings = Boolean(obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings));
      const imapCount = Array.isArray(obj.imapAccounts) ? obj.imapAccounts.length : 0;
      const flightsCount = Array.isArray(obj.flights) ? obj.flights.length : 0;
      const historyCount = Array.isArray(obj.priceHistory) ? obj.priceHistory.length : 0;

      if (!hasSettings && imapCount === 0 && flightsCount === 0) {
        setParseError('Backup file does not contain settings, IMAP accounts, or flights.');
        setPreview(null);
        return;
      }

      setPreview({
        fileName: file.name,
        rawObject: obj,
        appVersion: typeof obj.appVersion === 'string' ? obj.appVersion : null,
        exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
        hasSettings,
        imapCount,
        flightsCount,
        historyCount,
      });
    } catch {
      setParseError('Unable to parse JSON. Please select a valid .json backup file.');
      setPreview(null);
    }
  };

  const executeImport = async () => {
    if (!preview || importing) return;
    setImporting(true);
    setParseError(null);

    try {
      const res = await fetch('/api/settings/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preview.rawObject),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || `Import failed (HTTP ${res.status})`;
        setParseError(msg);
        setPendingImpact(null);
        onNotify(msg, 'error');
        return;
      }

      const summary = data.summary as BackupImportSummary;
      setPendingImpact(null);
      setLastSummary(summary);
      clearSelection();
      if (data.settings) {
        onImported(data.settings as Settings, summary);
      }
      onNotify('Backup imported and applied successfully', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Network error importing backup';
      setParseError(msg);
      setPendingImpact(null);
      onNotify(msg, 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleRestoreClick = async () => {
    if (!preview || importing || checkingImpact) return;
    setCheckingImpact(true);
    setParseError(null);

    try {
      const res = await fetch('/api/settings/backup/impact', { cache: 'no-store' });
      if (res.ok) {
        const state = (await res.json()) as BackupInstanceState;
        const impact = evaluateBackupOverwriteImpact(state, preview.rawObject);
        if (impact.requiresConfirmation) {
          setPendingImpact(impact);
          return;
        }
      }
    } catch {
      // Fall through to execute import if impact endpoint experiences a transient hiccup
    } finally {
      setCheckingImpact(false);
    }

    await executeImport();
  };

  return (
    <SettingsCard className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Upload className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>Schema-Tolerant JSON Import</span>
        </h3>
        <p className="text-xs text-gunmetal-muted mt-0.5 leading-relaxed">
          Restore settings, credentials, IMAP accounts, and tracked flights from a FlightSentry <span className="font-mono text-slate-300">.json</span> backup. Unknown legacy fields are stripped automatically, new columns use schema defaults, and all credentials are re-encrypted with this container&apos;s active key.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
        >
          <FileJson className="w-4 h-4 text-sky-400" />
          <span>{preview ? 'Choose Different File' : 'Select Backup .json File'}</span>
        </button>

        {preview && (
          <button
            type="button"
            disabled={importing}
            onClick={clearSelection}
            className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-gunmetal-muted hover:text-slate-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {parseError && (
        <div className="p-3 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-start gap-2 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <span>{parseError}</span>
        </div>
      )}

      {preview && (
        <div className="p-3.5 rounded-lg bg-gunmetal-card/90 border border-gunmetal-border space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-bold text-slate-100 truncate">
              {preview.fileName}
            </span>
            {preview.appVersion && (
              <span className="px-2 py-0.5 rounded border bg-gunmetal-canvas border-gunmetal-border font-mono text-[11px] text-slate-300">
                Exported from v{preview.appVersion}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            {preview.hasSettings && (
              <span className="px-2 py-0.5 rounded border bg-sky-950/60 text-sky-300 border-sky-800/60">
                Settings Included
              </span>
            )}
            {preview.imapCount > 0 && (
              <span className="px-2 py-0.5 rounded border bg-sky-950/60 text-sky-300 border-sky-800/60">
                {preview.imapCount} IMAP Account{preview.imapCount === 1 ? '' : 's'}
              </span>
            )}
            {preview.flightsCount > 0 && (
              <span className="px-2 py-0.5 rounded border bg-amber-950/60 text-amber-300 border-amber-800/60">
                {preview.flightsCount} Flight{preview.flightsCount === 1 ? '' : 's'} ({preview.historyCount} History Rows — replaces current flights)
              </span>
            )}
          </div>

          <div className="pt-2 border-t border-gunmetal-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-[11px] text-gunmetal-muted">
              Authentication &amp; passkeys are untouched during JSON import.
            </span>
            <button
              type="button"
              disabled={importing || checkingImpact}
              onClick={() => void handleRestoreClick()}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 hover:text-white shadow-sm inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            >
              {importing || checkingImpact ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {importing
                  ? 'Importing...'
                  : checkingImpact
                  ? 'Checking...'
                  : 'Restore Backup Now'}
              </span>
            </button>
          </div>
        </div>
      )}

      {lastSummary && (
        <div className="p-3.5 rounded-lg bg-emerald-950/35 border border-emerald-800/60 text-xs text-emerald-200 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-1 min-w-0">
              <div className="font-semibold text-emerald-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>Import Complete</span>
              </div>
              <p className="text-[11px] font-mono">
                Settings: {lastSummary.settingsUpdated ? 'Updated' : 'Unchanged'} · Secrets re-encrypted: {lastSummary.secretsImported} · IMAP accounts: {lastSummary.imapAccountsImported} · Flights: {lastSummary.flightsImported} ({lastSummary.priceHistoryImported} history)
                {lastSummary.strippedUnknownFields > 0
                  ? ` · Legacy fields stripped: ${lastSummary.strippedUnknownFields}`
                  : ''}
              </p>
            </div>
            {completedActionSlot && <div className="flex-shrink-0">{completedActionSlot}</div>}
          </div>
          {lastSummary.warnings.length > 0 && (
            <ul className="list-disc pl-4 text-[11px] text-amber-300 pt-1">
              {lastSummary.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <RestoreOverwriteWarningModal
        isOpen={Boolean(pendingImpact)}
        importing={importing}
        fileName={preview?.fileName ?? null}
        impact={pendingImpact}
        onConfirm={() => void executeImport()}
        onCancel={() => setPendingImpact(null)}
      />
    </SettingsCard>
  );
}