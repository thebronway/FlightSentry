'use client';

import { useState, useEffect } from 'react';
import { Clock, ChevronDown } from 'lucide-react';

interface Props {
  isMultiLeg: boolean;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  onDepartureTimeChange: (val: string) => void;
  onArrivalTimeChange: (val: string) => void;
  onArrivalDayOffsetChange: (val: number) => void;
}

export default function ScheduledTimesCollapse({
  isMultiLeg,
  departureTime,
  arrivalTime,
  arrivalDayOffset,
  onDepartureTimeChange,
  onArrivalTimeChange,
  onArrivalDayOffsetChange,
}: Props) {
  const hasSavedTimes = Boolean(departureTime || arrivalTime);
  const [isTimesExpanded, setIsTimesExpanded] = useState(hasSavedTimes);

  useEffect(() => {
    if (hasSavedTimes) {
      setIsTimesExpanded(true);
    }
  }, [hasSavedTimes]);

  return (
    <div className="pt-3 border-t border-gunmetal-border/70">
      <button
        type="button"
        onClick={() => setIsTimesExpanded((prev) => !prev)}
        aria-expanded={isTimesExpanded}
        className="w-full min-h-[44px] sm:min-h-0 flex items-center justify-between gap-3 text-left cursor-pointer select-none group"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300 group-hover:text-white transition-colors">
            Scheduled Flight Times (Optional)
          </span>
          <span
            className={`text-[11px] px-2 py-0.5 rounded border font-mono font-medium ${
              hasSavedTimes
                ? 'bg-sky-950/60 text-sky-300 border-sky-800/60'
                : 'bg-gunmetal-card text-gunmetal-muted border-gunmetal-border font-sans'
            }`}
          >
            {hasSavedTimes
              ? `${departureTime || '—'}${arrivalTime ? ` → ${arrivalTime}` : ''}${
                  arrivalTime && arrivalDayOffset > 0 ? ` (+${arrivalDayOffset})` : ''
                }`
              : 'Auto-synced on live checks'}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 group-hover:text-sky-300 flex-shrink-0">
          <span>{isTimesExpanded ? 'Hide' : 'Set Times'}</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 ${isTimesExpanded ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {isTimesExpanded && (
        <div className="pt-3 mt-3 border-t border-gunmetal-border/60 grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              {isMultiLeg ? 'First Leg Departure' : 'Departure Time'}
            </label>
            <input
              type="time"
              value={departureTime}
              onChange={(e) => onDepartureTimeChange(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark] font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              {isMultiLeg ? 'Final Arrival' : 'Arrival Time'}
            </label>
            <input
              type="time"
              value={arrivalTime}
              onChange={(e) => {
                const nextArr = e.target.value;
                onArrivalTimeChange(nextArr);
                if (!nextArr) {
                  onArrivalDayOffsetChange(0);
                }
              }}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark] font-mono"
            />
          </div>

          <div className="min-h-[44px] sm:min-h-[38px] flex items-center">
            <label
              className={`flex items-center gap-2.5 text-xs font-medium select-none ${
                arrivalTime ? 'text-slate-300 cursor-pointer' : 'text-gunmetal-muted opacity-55 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!arrivalTime}
                checked={Boolean(arrivalTime && arrivalDayOffset > 0)}
                onChange={(e) => onArrivalDayOffsetChange(e.target.checked ? 1 : 0)}
                className="w-4 h-4 accent-slate-500 rounded cursor-pointer disabled:cursor-not-allowed"
              />
              <span>Arrives next day (+1)</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}