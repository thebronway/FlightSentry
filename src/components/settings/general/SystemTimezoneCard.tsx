'use client';

import { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';
import { TimeFormat } from '@/types';
import { isAnyModalOpen, subscribeModalState } from '@/components/common/modalState';
import SettingsCard from '../shared/SettingsCard';

interface Props {
  timezone: string;
  timeFormat: TimeFormat;
  pauseWhenModalOpen?: boolean;
  onChangeTimeFormat: (format: TimeFormat) => void;
}

function formatConfiguredClock(timezone: string, timeFormat: TimeFormat): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: timeFormat !== '24h',
    }).format(new Date());
  } catch {
    return new Date().toUTCString();
  }
}

export default function SystemTimezoneCard({
  timezone,
  timeFormat,
  pauseWhenModalOpen = true,
  onChangeTimeFormat,
}: Props) {
  const [currentTime, setCurrentTime] = useState<string>(() =>
    formatConfiguredClock(timezone, timeFormat)
  );

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    const updateClock = () => {
      setCurrentTime(formatConfiguredClock(timezone, timeFormat));
    };

    const startTicking = () => {
      if (interval) return;
      updateClock();
      interval = setInterval(updateClock, 1000);
    };

    const stopTicking = () => {
      if (!interval) return;
      clearInterval(interval);
      interval = null;
    };

    if (!pauseWhenModalOpen || !isAnyModalOpen()) {
      startTicking();
    }

    const unsubscribe = pauseWhenModalOpen
      ? subscribeModalState((modalOpen) => {
          if (modalOpen) {
            stopTicking();
          } else {
            startTicking();
          }
        })
      : undefined;

    return () => {
      stopTicking();
      unsubscribe?.();
    };
  }, [timezone, timeFormat, pauseWhenModalOpen]);

  return (
    <SettingsCard className="space-y-3">
      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
        <Clock className="w-4 h-4 text-slate-400" />
        Application Timezone & Environment Time
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
        <div className="p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border">
          <span className="text-[11px] font-semibold text-gunmetal-muted block uppercase tracking-wider">
            Configured Timezone
          </span>
          <span className="text-sm font-bold text-slate-100 font-mono mt-0.5 block">
            {timezone}
          </span>
          <span className="text-[10px] text-gunmetal-muted block mt-1">
            Set via Docker container TZ environment variable.
          </span>
        </div>

        <div className="p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border">
          <span className="text-[11px] font-semibold text-gunmetal-muted block uppercase tracking-wider">
            Current Configured Time
          </span>
          <span
            suppressHydrationWarning
            className="text-sm font-bold text-sky-400 font-mono mt-0.5 block"
          >
            {currentTime}
          </span>
          <span className="text-[10px] text-gunmetal-muted block mt-1">
            Synchronized reference time used for scheduling cadences.
          </span>
        </div>
      </div>

      <div className="pt-3 border-t border-gunmetal-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <span className="text-xs font-semibold text-slate-200 block">
            Time Display Format
          </span>
          <span className="text-[11px] text-gunmetal-muted block">
            Choose 12-hour (AM/PM) or 24-hour clock format for flight departure and arrival times.
          </span>
        </div>
        <div
          role="group"
          aria-label="Time display format"
          className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border self-start sm:self-center flex-shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeTimeFormat('12h')}
            className={`min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              timeFormat !== '24h'
                ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-200'
            }`}
          >
            12-Hour (AM/PM)
          </button>
          <button
            type="button"
            onClick={() => onChangeTimeFormat('24h')}
            className={`min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              timeFormat === '24h'
                ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-200'
            }`}
          >
            24-Hour
          </button>
        </div>
      </div>
    </SettingsCard>
  );
}