'use client';

import { useState } from 'react';
import { Download, FileJson, KeyRound, Loader2 } from 'lucide-react';
import { buildBackupDownloadFilename } from '@/utils/backupFilename';
import { parseContentDispositionFilename } from '@/utils/httpHeaders';
import SettingsCard from '../shared/SettingsCard';
import PlaintextSecretWarningModal from './PlaintextSecretWarningModal';

interface Props {
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export default function JsonExportCard({ onNotify }: Props) {
  const [includeSettings, setIncludeSettings] = useState(true);
  const [includeSecrets, setIncludeSecrets] = useState(true);
  const [includeFlights, setIncludeFlights] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [showSecretWarning, setShowSecretWarning] = useState(false);

  const nothingSelected = !includeSettings && !includeSecrets && !includeFlights;

  const executeDownload = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams({
        settings: includeSettings ? '1' : '0',
        secrets: includeSecrets ? '1' : '0',
        flights: includeFlights ? '1' : '0',
      });

      const res = await fetch(`/api/settings/backup?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onNotify(data.error || `Export failed (HTTP ${res.status})`, 'error');
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition');
      const fileName =
        parseContentDispositionFilename(disposition) ||
        buildBackupDownloadFilename('backup');

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onNotify(`Downloaded portable JSON backup (${fileName})`, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Network error exporting JSON backup', 'error');
    } finally {
      setExporting(false);
      setShowSecretWarning(false);
    }
  };

  const handleExportClick = () => {
    if (nothingSelected || exporting) return;
    if (includeSecrets) {
      setShowSecretWarning(true);
    } else {
      void executeDownload();
    }
  };

  return (
    <>
      <SettingsCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <FileJson className="w-4 h-4 text-sky-400 flex-shrink-0" />
              <span>Portable JSON Export</span>
            </h3>
            <p className="text-xs text-gunmetal-muted leading-relaxed">
              Export your configuration and tracked flights into a forward-compatible <span className="font-mono text-slate-300">.json</span> file for migrating to a fresh container or upgrading schemas.
            </p>
          </div>

          <button
            type="button"
            disabled={nothingSelected || exporting}
            onClick={handleExportClick}
            className="self-start sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white shadow-sm inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            ) : (
              <Download className="w-4 h-4 text-sky-400" />
            )}
            <span>{exporting ? 'Exporting...' : 'Download JSON Backup'}</span>
          </button>
        </div>

        <div className="pt-3 border-t border-gunmetal-border/70 space-y-2.5">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Export Scopes
          </span>

          <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSettings}
              onChange={(e) => setIncludeSettings(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
            />
            <div>
              <span className="text-xs font-semibold text-slate-200 block">
                Settings &amp; Preferences
              </span>
              <span className="text-[11px] text-gunmetal-muted block">
                Currency, points currencies, provider strategy &amp; quotas, scheduling cadences, search defaults, notification settings, and IMAP account configs.
              </span>
            </div>
          </label>

          <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSecrets}
              onChange={(e) => setIncludeSecrets(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
            />
            <div>
              <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                <span>API Keys, Webhooks &amp; Passwords</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60">
                  <KeyRound className="w-2.5 h-2.5" />
                  <span>Plaintext</span>
                </span>
              </span>
              <span className="text-[11px] text-gunmetal-muted block">
                Includes SerpAPI, SearchApi.io, OpenFareScraper keys, Discord/Slack/Generic webhook URLs, SMTP password, and IMAP passwords for 1-click container migration.
              </span>
            </div>
          </label>

          <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeFlights}
              onChange={(e) => setIncludeFlights(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
            />
            <div>
              <span className="text-xs font-semibold text-slate-200 block">
                Tracked Flights &amp; Price History
              </span>
              <span className="text-[11px] text-gunmetal-muted block">
                All Watching, Booked, and Past flights along with their full recorded price history and itinerary snapshots.
              </span>
            </div>
          </label>
        </div>
      </SettingsCard>

      <PlaintextSecretWarningModal
        isOpen={showSecretWarning}
        exporting={exporting}
        onConfirm={() => void executeDownload()}
        onCancel={() => setShowSecretWarning(false)}
      />
    </>
  );
}