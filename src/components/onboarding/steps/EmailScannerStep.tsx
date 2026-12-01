'use client';

import { useEffect, useState, useCallback } from 'react';
import { Plus, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { ImapAccountPublic } from '@/types';
import SettingsCard from '@/components/settings/shared/SettingsCard';
import EmailScannerPollingCard from '@/components/settings/emailScanner/EmailScannerPollingCard';
import ImapAccountModal from '@/components/settings/emailScanner/ImapAccountModal';
import { OnboardingStepProps } from '../types';

interface EmailScannerStepProps extends OnboardingStepProps {
  initialAccounts?: ImapAccountPublic[];
  onAccountsChange?: (accounts: ImapAccountPublic[]) => void;
}

export default function EmailScannerStep({
  settings,
  onChange,
  initialAccounts,
  onAccountsChange,
}: EmailScannerStepProps) {
  const [accounts, setAccounts] = useState<ImapAccountPublic[]>(initialAccounts ?? []);
  const [loadingAccounts, setLoadingAccounts] = useState(initialAccounts === undefined);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/email-scanner/accounts', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const nextAccounts = Array.isArray(data.accounts) ? data.accounts : [];
        setAccounts(nextAccounts);
        onAccountsChange?.(nextAccounts);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingAccounts(false);
    }
  }, [onAccountsChange]);

  useEffect(() => {
    if (initialAccounts !== undefined) return;
    void loadAccounts();
  }, [initialAccounts, loadAccounts]);

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-sky-950/25 border border-sky-800/50 text-xs text-sky-200/90 leading-relaxed space-y-1">
        <p className="font-bold text-sky-100">
          How the IMAP Email Scanner &amp; Review Queue Work
        </p>
        <p>
          FlightSentry connects read-only to configured IMAP inboxes (Gmail, Outlook, iCloud, Fastmail, or self-hosted) to detect newly arriving airline confirmations, schedule changes, and cancellations, including Points &amp; Miles bookings with cash taxes/fees. Raw emails are parsed strictly in memory, historical inbox messages are never backfilled, and every detected event waits in your Dashboard <strong>Email Queue</strong> for your approval before touching any flight.
        </p>
      </div>

      <EmailScannerPollingCard
        settings={settings}
        onToggleScannerEnabled={(checked) =>
          onChange({ ...settings, emailScannerEnabled: checked ? 1 : 0 })
        }
        onPollIntervalChange={(minutes) =>
          onChange({ ...settings, emailScannerPollIntervalMinutes: minutes })
        }
        onToggleNotifyEnabled={(checked) =>
          onChange({ ...settings, emailScannerNotifyEnabled: checked ? 1 : 0 })
        }
        onAppBaseUrlChange={(url) => onChange({ ...settings, appBaseUrl: url })}
      />

      <SettingsCard className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Monitored IMAP Accounts (Optional)</span>
            </h4>
            <p className="text-xs text-gunmetal-muted mt-0.5">
              IMAP passwords are encrypted at rest with AES-256-GCM. Add an account now or defer until later.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAccountModalOpen(true)}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-xs font-semibold text-slate-100 hover:text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer flex-shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Email Account</span>
          </button>
        </div>

        {loadingAccounts ? (
          <p className="text-xs text-gunmetal-muted">Checking connected IMAP accounts...</p>
        ) : accounts.length === 0 ? (
          <div className="p-3.5 rounded-lg bg-gunmetal-canvas/70 border border-dashed border-gunmetal-border text-xs text-gunmetal-muted">
            No IMAP accounts added yet. You can add Gmail, Outlook, iCloud, Fastmail, or custom IMAP inboxes now or anytime in <strong>Settings -&gt; Email Scanner</strong>.
          </div>
        ) : (
          <div className="space-y-2">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="p-2.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span className="font-semibold text-slate-100 truncate">{acc.label}</span>
                  <span className="text-gunmetal-muted font-mono truncate">
                    ({acc.username} · {acc.folder})
                  </span>
                </div>
                <span className="text-[11px] font-mono text-sky-400 flex-shrink-0">
                  UID &gt; {acc.lastUid}
                </span>
              </div>
            ))}
          </div>
        )}
      </SettingsCard>

      <ImapAccountModal
        isOpen={isAccountModalOpen}
        editingAccount={null}
        onClose={() => setIsAccountModalOpen(false)}
        onSaved={(savedAcc) => {
          setAccounts((prev) => {
            const next = [...prev, savedAcc];
            onAccountsChange?.(next);
            return next;
          });
          if (settings.emailScannerEnabled !== 1) {
            onChange({ ...settings, emailScannerEnabled: 1 });
          }
        }}
      />
    </div>
  );
}