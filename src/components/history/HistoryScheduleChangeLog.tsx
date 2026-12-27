'use client';

import { RotateCcw } from 'lucide-react';
import type { ScheduleAlert } from '@/types';
import { resolvedAlertLabel, TimeFormat } from '../scheduleChanges/scheduleChangeLabels';

const MAX_ENTRIES = 5;

interface Props {
  alerts: ScheduleAlert[]; // Handled alerts, newest first
  timeFormat: TimeFormat;
  timezone?: string | null;
  busyAlertId: number | null;
  onUndo: (alert: ScheduleAlert) => void;
}

function formatDay(iso: string, timezone?: string | null): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      timeZone: timezone || undefined,
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export default function HistoryScheduleChangeLog({ alerts, timeFormat, timezone, busyAlertId, onUndo }: Props) {
  if (alerts.length === 0) return null;
  const shown = alerts.slice(0, MAX_ENTRIES);

  return (
    <div className="border border-gunmetal-border rounded-lg bg-gunmetal-canvas/40 px-3.5 sm:px-4 py-3 space-y-2">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Schedule Changes</h3>
      <ul className="space-y-1.5">
        {shown.map((alert) => (
          <li key={alert.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="min-w-0 text-slate-300">
              <span className="font-mono text-gunmetal-muted mr-2">
                {formatDay(alert.resolvedAt || alert.createdAt, timezone)}
              </span>
              {resolvedAlertLabel(alert, timeFormat)}
            </span>
            {alert.kind === 'ignore_moved' && alert.state === 'applied' && (
              <button
                type="button"
                disabled={busyAlertId === alert.id}
                onClick={() => onUndo(alert)}
                className="min-h-[44px] sm:min-h-[30px] px-3 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer flex-shrink-0"
              >
                <RotateCcw className="w-3 h-3 text-emerald-400" /> Undo
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
