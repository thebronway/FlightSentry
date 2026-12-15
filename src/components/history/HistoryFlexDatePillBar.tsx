'use client';

import { CalendarRange, Loader2, Pin } from 'lucide-react';
import { FlexDateMatrixRow, formatShortFlexDate } from '@/utils/flexDates';
import { formatCurrency } from '@/utils/format';

interface Props {
  rows: FlexDateMatrixRow[];
  selectedDate: 'all' | string;
  currency?: string | null;
  pinningDate?: string | null;
  canPinDate?: boolean;
  onSelectDate: (next: 'all' | string) => void;
  onPinDate?: (date: string) => void;
}

export default function HistoryFlexDatePillBar({
  rows,
  selectedDate,
  currency,
  pinningDate = null,
  canPinDate = true,
  onSelectDate,
  onPinDate,
}: Props) {
  if (rows.length <= 1) return null;

  const isSingleDateSelected = selectedDate !== 'all';
  const isPinningSelected = pinningDate === selectedDate;

  return (
    <div className="bg-gunmetal-canvas/70 border border-gunmetal-border rounded-lg p-2.5 sm:p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5 select-none">
          <CalendarRange className="w-3.5 h-3.5 text-sky-400" />
          <span>Departure Date Window:</span>
        </span>

        {isSingleDateSelected && canPinDate && onPinDate && (
          <button
            type="button"
            disabled={Boolean(pinningDate)}
            onClick={() => onPinDate(selectedDate)}
            title={`Lock this watch strictly to ${selectedDate}`}
            className="min-h-[44px] sm:min-h-[30px] px-3 py-1 rounded-md text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 hover:text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {isPinningSelected ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Pin className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>
              {isPinningSelected
                ? 'Pinning...'
                : `Pin ${formatShortFlexDate(selectedDate, { includeWeekday: true })}`}
            </span>
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Filter price history by departure date"
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedDate === 'all'}
          onClick={() => onSelectDate('all')}
          className={`min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
            selectedDate === 'all'
              ? 'bg-gunmetal-border border-slate-500 text-slate-100 shadow-sm'
              : 'bg-gunmetal-card border-gunmetal-border text-gunmetal-muted hover:text-slate-100 hover:border-slate-600'
          }`}
        >
          <span>All Dates (Compare)</span>
        </button>

        {rows.map((row) => {
          const isSelected = selectedDate === row.date;
          const shortLabel = formatShortFlexDate(row.date, { includeWeekday: true });

          return (
            <button
              key={row.date}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectDate(row.date)}
              className={`min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-gunmetal-border border-sky-500/80 text-white shadow-sm'
                  : row.isCheapest
                  ? 'bg-emerald-950/40 border-emerald-700/70 text-emerald-200 hover:bg-emerald-950/65 hover:text-white'
                  : 'bg-gunmetal-card border-gunmetal-border text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: row.color }}
              />
              <span>{shortLabel}</span>
              <span
                className={`font-mono text-[11px] ${
                  row.isCheapest
                    ? 'text-emerald-300 font-bold'
                    : row.hasData
                    ? 'text-slate-200'
                    : 'text-gunmetal-muted'
                }`}
              >
                {row.currentLowestPrice !== null
                  ? formatCurrency(row.currentLowestPrice, currency)
                  : '—'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}