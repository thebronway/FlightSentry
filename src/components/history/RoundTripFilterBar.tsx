'use client';

import { X } from 'lucide-react';
import { TimeFormat } from '@/types';
import { formatCurrency } from '@/utils/format';
import { EMPTY_ROUND_TRIP_SELECTION, formatRoundTripOption, RoundTripSelection } from '@/utils/roundTripPairs';
import SettingsSelect from '../settings/shared/SettingsSelect';
import type { RoundTripFilter } from './useRoundTripFilter';

interface Props {
  filter: RoundTripFilter;
  currency?: string | null;
  timeFormat?: TimeFormat;
}

export default function RoundTripFilterBar({ filter, currency, timeFormat = '12h' }: Props) {
  const { selection, activeSelection, matchingCount, totalCount, setSelection } = filter;
  const pickers: Array<{ direction: keyof RoundTripSelection; tag: string; label: string; options: RoundTripFilter['outboundOptions'] }> = [
    { direction: 'outbound', tag: 'OUT', label: 'Outbound flight', options: filter.outboundOptions },
    { direction: 'inbound', tag: 'RET', label: 'Return flight', options: filter.inboundOptions },
  ];

  return (
    <div className="bg-gunmetal-canvas/70 border border-gunmetal-border rounded-lg p-2.5 sm:px-3.5 flex flex-col lg:flex-row lg:items-center gap-2.5">
      {pickers.map(({ direction, tag, label, options }) => (
        <label key={direction} className="flex items-center gap-2 flex-1 min-w-0">
          <span className="w-7 flex-shrink-0 text-[10px] font-bold font-mono text-sky-400">{tag}</span>
          <SettingsSelect
            compactDesktop
            wrapperClassName="flex-1 min-w-0"
            className="text-ellipsis"
            aria-label={label}
            value={selection[direction] || ''}
            onChange={(e) => setSelection({ ...selection, [direction]: e.target.value || null })}
          >
            <option value="">Any {label.toLowerCase()}</option>
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {formatRoundTripOption(option, formatCurrency(option.lowestPrice, currency), timeFormat)}
              </option>
            ))}
          </SettingsSelect>
        </label>
      ))}
      <div className="flex items-center justify-between lg:justify-end gap-2 flex-shrink-0">
        <span aria-live="polite" className="text-[11px] font-mono text-gunmetal-muted">
          {activeSelection ? `${matchingCount} of ${totalCount} pairs` : `${totalCount} pairs`}
        </span>
        {activeSelection && (
          <button
            type="button"
            onClick={() => setSelection(EMPTY_ROUND_TRIP_SELECTION)}
            className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>
    </div>
  );
}
