'use client';

import SettingsCard from '../shared/SettingsCard';

interface Props {
  meteredFlexMultiCreditEnabled: boolean;
  status?: { type: 'success' | 'error'; message: string } | null;
  onToggleMeteredFlexMultiCredit: (enabled: boolean) => Promise<void> | void;
}

export default function BackupOptionsCard({
  meteredFlexMultiCreditEnabled,
  status,
  onToggleMeteredFlexMultiCredit,
}: Props) {
  return (
    <SettingsCard className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={meteredFlexMultiCreditEnabled}
            onChange={(e) => void onToggleMeteredFlexMultiCredit(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer flex-shrink-0"
          />
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-slate-200 flex flex-wrap items-center gap-1.5">
              <span>Check Every Flexible Date on Backups</span>
              <span className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60">
                Up to 7 Credits
              </span>
            </span>
            <span className="text-[11px] text-gunmetal-muted block leading-relaxed">
              When off, a backup checks only your main date and uses <span className="font-mono text-slate-300">1</span> credit. When on, it uses <span className="font-mono text-slate-300">1</span> credit for each date. OpenFareScraper always checks every date.
            </span>
          </div>
        </label>
        {status && (
          <span
            className={`text-xs font-semibold px-2.5 py-0.5 rounded border flex-shrink-0 ${
              status.type === 'success'
                ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60'
                : 'bg-rose-950/60 text-rose-400 border-rose-800/60'
            }`}
          >
            {status.message}
          </span>
        )}
      </div>
    </SettingsCard>
  );
}
