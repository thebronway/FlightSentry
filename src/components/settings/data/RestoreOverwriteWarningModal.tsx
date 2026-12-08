'use client';

import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import ModalShell from '@/components/common/ModalShell';
import type { BackupOverwriteImpact } from '@/services/backup/types';

interface Props {
  isOpen: boolean;
  importing: boolean;
  fileName: string | null;
  impact: BackupOverwriteImpact | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function RestoreOverwriteWarningModal({
  isOpen,
  importing,
  fileName,
  impact,
  onConfirm,
  onCancel,
}: Props) {
  if (!isOpen || !impact) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onCancel}
      tier="tier1"
      zIndexClass="z-[60]"
      disableEscape={importing}
    >
      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-gunmetal-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-amber-400 min-w-0">
          <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-800/60 flex-shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-base text-slate-100 truncate">
              Confirm Backup Overwrite
            </h3>
            <p className="text-xs text-gunmetal-muted truncate">
              {fileName || 'Existing instance data detected'}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={importing}
          onClick={onCancel}
          aria-label="Close modal"
          className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas rounded-lg transition-colors flex-shrink-0 cursor-pointer disabled:opacity-45"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
        <div className="bg-amber-950/30 border border-amber-800/60 rounded-lg p-3.5 space-y-1.5 text-xs text-amber-200 leading-relaxed">
          <p className="font-semibold text-amber-100">
            This instance already contains customized configuration or flight data.
          </p>
          <p>
            Restoring this backup will overwrite the following existing data on this FlightSentry instance:
          </p>
        </div>

        <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
          {impact.willReplaceFlights && (
            <li>
              <strong className="text-rose-300">Tracked Flights &amp; History Replaced:</strong>{' '}
              Deletes your{' '}
              <span className="font-mono font-semibold text-slate-100">
                {impact.existingFlightsCount}
              </span>{' '}
              current flight{impact.existingFlightsCount === 1 ? '' : 's'} (
              <span className="font-mono">{impact.existingPriceHistoryCount}</span> history row
              {impact.existingPriceHistoryCount === 1 ? '' : 's'}) and replaces them with{' '}
              <span className="font-mono font-semibold text-slate-100">
                {impact.incomingFlightsCount}
              </span>{' '}
              flight{impact.incomingFlightsCount === 1 ? '' : 's'} from the backup.
            </li>
          )}
          {impact.willOverwriteSettings && (
            <li>
              <strong className="text-amber-200">Settings &amp; Preferences:</strong> Overwrites{' '}
              <span className="font-mono font-semibold text-slate-100">
                {impact.customSettingsCount}
              </span>{' '}
              non-default preference{impact.customSettingsCount === 1 ? '' : 's'} with values from the backup.
            </li>
          )}
          {impact.willOverwriteSecrets && (
            <li>
              <strong className="text-amber-200">API Keys, Webhooks &amp; Passwords:</strong>{' '}
              Overwrites saved credentials (
              <span className="font-mono font-semibold text-slate-100">
                {impact.configuredSecretsCount}
              </span>{' '}
              currently configured) and re-encrypts imported secrets with this container&apos;s key.
            </li>
          )}
          {impact.willOverwriteImapAccounts && (
            <li>
              <strong className="text-amber-200">IMAP Email Accounts:</strong> Merges{' '}
              <span className="font-mono font-semibold text-slate-100">
                {impact.incomingImapAccountsCount}
              </span>{' '}
              backup account{impact.incomingImapAccountsCount === 1 ? '' : 's'} into your{' '}
              <span className="font-mono font-semibold text-slate-100">
                {impact.existingImapAccountsCount}
              </span>{' '}
              existing account{impact.existingImapAccountsCount === 1 ? '' : 's'} (matching host/user/folder entries are overwritten).
            </li>
          )}
        </ul>

        <p className="text-[11px] text-gunmetal-muted">
          Authentication credentials, WebAuthn passkeys, active sessions, and Public API keys are never modified by JSON restores.
        </p>
      </div>

      <div className="px-4 sm:px-5 py-3.5 border-t border-gunmetal-border bg-gunmetal-card flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 flex-shrink-0">
        <button
          type="button"
          disabled={importing}
          onClick={onCancel}
          className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border rounded-lg transition-colors cursor-pointer disabled:opacity-45"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={importing}
          onClick={onConfirm}
          className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-amber-950/60 hover:bg-amber-900/75 text-amber-200 hover:text-white border border-amber-700/80 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
        >
          {importing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          <span>{importing ? 'Restoring...' : 'Overwrite & Restore'}</span>
        </button>
      </div>
    </ModalShell>
  );
}