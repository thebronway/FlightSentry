'use client';

import { ArrowRight, Sparkles } from 'lucide-react';
import { Settings } from '@/types';
import type { BackupImportSummary } from '@/services/backup/types';
import JsonImportCard from '@/components/settings/data/JsonImportCard';

interface RestoreStepProps {
  onImported: (updatedSettings: Settings, summary: BackupImportSummary) => void;
  onJumpToSummary: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export default function RestoreStep({
  onImported,
  onJumpToSummary,
  onNotify,
}: RestoreStepProps) {
  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-sky-950/25 border border-sky-800/50 text-xs text-sky-200/90 leading-relaxed flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-sky-400 flex-shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-sky-100">
            Setting up a brand-new instance? You can skip this step.
          </p>
          <p>
            Click <strong>Continue</strong> below to configure FlightSentry from scratch. If you exported a portable <span className="font-mono text-sky-100">.json</span> backup from a previous FlightSentry container, upload it below to restore your configuration, credentials, IMAP accounts, and tracked flights in one step.
          </p>
        </div>
      </div>

      <JsonImportCard
        onImported={onImported}
        onNotify={onNotify}
        completedActionSlot={
          <button
            type="button"
            onClick={onJumpToSummary}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white shadow-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>Jump to Summary</span>
            <ArrowRight className="w-4 h-4 text-sky-400" />
          </button>
        }
      />
    </div>
  );
}