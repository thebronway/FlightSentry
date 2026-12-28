'use client';

import { Flight } from '@/types';
import { formatCurrency, getCurrencySymbol } from '@/utils/format';

interface Props {
  flight: Flight;
  currency: string;
  price: string;
  keepOriginalBaseline: boolean;
  onPriceChange: (value: string) => void;
  onKeepOriginalBaselineChange: (keep: boolean) => void;
}

export default function WatchFareCard({
  flight,
  currency,
  price,
  keepOriginalBaseline,
  onPriceChange,
  onKeepOriginalBaselineChange,
}: Props) {
  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
        Fare &amp; Alerts
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Observed Flight Fare (Optional)
          </label>
          <div className="flex items-center gap-2">
            <span className="text-gunmetal-muted font-mono text-sm">
              {getCurrencySymbol(currency)}
            </span>
            <input
              type="number"
              step="0.01"
              min="1"
              placeholder={flight.currentPrice ? String(flight.currentPrice) : '295'}
              value={price}
              onChange={(e) => onPriceChange(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
            />
          </div>
          <p className="text-[11px] text-gunmetal-muted mt-1">
            Auto-detected from latest check if left blank.
          </p>
        </div>

        <label className="min-h-[44px] p-3 rounded-lg bg-gunmetal-canvas border border-gunmetal-border flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={!keepOriginalBaseline}
            onChange={(e) => onKeepOriginalBaselineChange(!e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
          />
          <div>
            <span className="text-xs font-semibold text-slate-200 block">
              Benchmark alerts to this flight&apos;s fare
            </span>
            <span className="text-[11px] text-gunmetal-muted block mt-0.5">
              Uncheck to keep the original route baseline ({formatCurrency(flight.baselinePrice, currency)}).
            </span>
          </div>
        </label>
      </div>
    </div>
  );
}
