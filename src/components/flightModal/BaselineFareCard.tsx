'use client';

import { Coins } from 'lucide-react';
import { getCurrencySymbol } from '@/utils/format';

interface BaselineFareCardProps {
  isPoints: boolean;
  isManual: boolean;
  baselinePrice: string;
  currency: string;
  onBaselinePriceChange: (val: string) => void;
}

export default function BaselineFareCard({
  isPoints,
  isManual,
  baselinePrice,
  currency,
  onBaselinePriceChange,
}: BaselineFareCardProps) {
  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-3">
      <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
        {isPoints
          ? 'Baseline / Starting Points Rate *'
          : isManual
          ? 'Initial Baseline Fare *'
          : 'Initial Baseline Fare'}
      </label>

      {isPoints ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 max-w-sm">
            <span className="text-amber-400 font-mono text-xs flex items-center gap-1 font-semibold">
              <Coins className="w-3.5 h-3.5" /> pts
            </span>
            <input
              required
              type="number"
              step="1"
              min="1"
              placeholder="e.g. 25000"
              value={baselinePrice}
              onChange={e => onBaselinePriceChange(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
            />
          </div>
          <p className="text-[11px] text-gunmetal-muted">
            Starting award mileage price benchmark for this route or flight.
          </p>
        </div>
      ) : isManual ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 max-w-sm">
            <span className="text-gunmetal-muted text-xs font-mono">{getCurrencySymbol(currency)}</span>
            <input
              required
              type="number"
              step="0.01"
              min="1"
              placeholder="e.g. 289.00"
              value={baselinePrice}
              onChange={e => onBaselinePriceChange(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
            />
          </div>
          <p className="text-[11px] text-gunmetal-muted">
            Initial starting price entered manually for benchmark calculations.
          </p>
        </div>
      ) : (
        <div className="text-xs text-slate-300 bg-gunmetal-canvas/80 border border-gunmetal-border/80 rounded-lg p-3.5 space-y-1">
          <span className="font-semibold text-slate-100 block">Automated Live Fare Detection</span>
          <p className="text-gunmetal-muted leading-relaxed">
            FlightSentry automatically queries your active flight search APIs to determine and save the current live fare as your initial baseline upon save.
          </p>
        </div>
      )}
    </div>
  );
}