'use client';

import SettingsCard from '../shared/SettingsCard';
import SettingsSelect from '../shared/SettingsSelect';

interface Props {
  fallbackStrategyMode: string;
  meteredFlexMultiCreditEnabled?: boolean;
  status?: { type: 'success' | 'error'; message: string } | null;
  onSelectStrategy: (newMode: string) => Promise<void>;
  onToggleMeteredFlexMultiCredit?: (enabled: boolean) => Promise<void>;
}

export default function QueryRoutingStrategyCard({
  fallbackStrategyMode,
  meteredFlexMultiCreditEnabled = false,
  status,
  onSelectStrategy,
  onToggleMeteredFlexMultiCredit,
}: Props) {
  return (
    <SettingsCard className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-semibold text-slate-200">Query Routing Strategy</label>
        {status && (
          <span
            className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${
              status.type === 'success'
                ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60'
                : 'bg-rose-950/60 text-rose-400 border-rose-800/60'
            }`}
          >
            {status.message}
          </span>
        )}
      </div>
      <SettingsSelect
        value={fallbackStrategyMode}
        onChange={e => onSelectStrategy(e.target.value)}
      >
        <option value="sequential-query">Round-Robin (Atomic Rotation)</option>
        <option value="balanced-usage">Balanced Usage (% Quota Consumed)</option>
        <option value="exhaust-quota">Exhaust Quota (Priority Failover)</option>
      </SettingsSelect>
      <div className="space-y-1 text-xs text-gunmetal-muted pt-1">
        <p>
          <strong className="text-slate-300">Round-Robin:</strong> Evenly alternates checks across active data sources to balance quota consumption using an atomic database pointer.
        </p>
        <p>
          <strong className="text-slate-300">Balanced Usage:</strong> Dynamically directs queries to the active provider with the lowest percentage of monthly quota consumed.
        </p>
        <p>
          <strong className="text-slate-300">Exhaust Quota:</strong> Exclusively queries the top-priority active provider until its monthly allowance is exhausted, then falls back to the next provider.
        </p>
      </div>
      <p className="text-[11px] text-amber-400 font-medium pt-1">
        Priority Rule: When &ldquo;Always run scraper first&rdquo; is enabled on OpenFareScraper, it is queried before metered APIs; otherwise all active providers follow their rank order and Query Routing Strategy.
      </p>

      {onToggleMeteredFlexMultiCredit && (
        <div className="pt-3 mt-2 border-t border-gunmetal-border/70">
          <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={meteredFlexMultiCreditEnabled}
              onChange={(e) => void onToggleMeteredFlexMultiCredit(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer flex-shrink-0"
            />
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-slate-200 flex flex-wrap items-center gap-1.5">
                <span>Allow Multi-Credit Flexible Date Failover on Metered APIs</span>
                <span className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60">
                  Up to 7 Credits
                </span>
              </span>
              <span className="text-[11px] text-gunmetal-muted block leading-relaxed">
                By default (unchecked), SerpAPI and SearchApi.io failovers check only the primary anchor date (<span className="font-mono text-slate-300">1</span> credit) to protect your quota, while OpenFareScraper sweeps the full window in 1 request. Enable this opt-in to query every date in a flexible window on metered APIs (<span className="font-mono text-slate-300">1</span> credit per date).
              </span>
            </div>
          </label>
        </div>
      )}
    </SettingsCard>
  );
}