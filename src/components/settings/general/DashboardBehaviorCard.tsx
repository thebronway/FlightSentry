'use client';

import { History } from 'lucide-react';
import SettingsCard from '../shared/SettingsCard';

interface Props {
  autoOpenHistoryOnAddAutomated: boolean;
  autoOpenHistoryOnAddManual: boolean;
  onToggleAutomated: (enabled: boolean) => Promise<void>;
  onToggleManual: (enabled: boolean) => Promise<void>;
}

export default function DashboardBehaviorCard({
  autoOpenHistoryOnAddAutomated,
  autoOpenHistoryOnAddManual,
  onToggleAutomated,
  onToggleManual,
}: Props) {
  return (
    <SettingsCard className="space-y-4">
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-1">
          <History className="w-4 h-4 text-sky-400" />
          <span>Dashboard &amp; Workflow Behavior</span>
        </h4>
        <p className="text-[11px] text-gunmetal-muted">
          Control whether the Price History modal opens automatically right after adding a new flight.
        </p>
      </div>

      <div className="space-y-3 pt-1">
        <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoOpenHistoryOnAddAutomated}
            onChange={e => void onToggleAutomated(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer flex-shrink-0"
          />
          <div>
            <span className="text-xs font-semibold text-slate-200 block">
              Open Price History after adding an automated flight
            </span>
            <span className="text-[11px] text-gunmetal-muted block mt-0.5">
              Immediately inspect carrier breakdowns, flight times, and route alternatives after a new live fare search completes.
            </span>
          </div>
        </label>

        <label className="min-h-[44px] sm:min-h-0 pt-3 border-t border-gunmetal-border/70 flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoOpenHistoryOnAddManual}
            onChange={e => void onToggleManual(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer flex-shrink-0"
          />
          <div>
            <span className="text-xs font-semibold text-slate-200 block">
              Open Price History after adding a manual or points flight
            </span>
            <span className="text-[11px] text-gunmetal-muted block mt-0.5">
              Automatically open the Price History view after saving a Manual Mode or Points/Miles flight.
            </span>
          </div>
        </label>
      </div>
    </SettingsCard>
  );
}