'use client';

import { RouteCorridorMetrics, StopComparisonMetrics } from '@/utils/routeIntelligence';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { ArrowDown, ArrowUp, Gauge, Bookmark } from 'lucide-react';
import StopPriceComparisonNote from './StopPriceComparisonNote';

interface Props {
  metrics: RouteCorridorMetrics;
  currency?: string | null;
  passengers?: number | null;
  baselinePrice?: number;
  purchasePrice?: number | null;
  nonFareExtrasAmount?: number | null;
  stopComparison?: StopComparisonMetrics | null;
  showStopComparison?: boolean;
}

export default function RouteCorridorSummary({
  metrics,
  currency,
  passengers,
  baselinePrice,
  purchasePrice,
  nonFareExtrasAmount,
  stopComparison,
  showStopComparison = false,
}: Props) {
  const paxCount = typeof passengers === 'number' && passengers > 1 ? passengers : 1;
  const { currentFloor, allTimeLow, allTimeHigh, spreadPercent, hasSpread } = metrics;

  // Resolve human-readable deal label
  const dealBadge = !hasSpread
    ? 'Single Check Recorded'
    : spreadPercent === 0
    ? 'Route Floor (All-Time Low)'
    : spreadPercent === 100
    ? 'Route Ceiling (All-Time High)'
    : spreadPercent < 35
    ? `Great Deal (${spreadPercent}% of range)`
    : spreadPercent <= 65
    ? `Typical Range (${spreadPercent}% of range)`
    : `Above Average (${spreadPercent}% of range)`;

  // Normalized clamped position for indicator pin so it never clips edges
  const pinPositionPercent = hasSpread ? Math.min(97, Math.max(3, spreadPercent)) : 50;

  const isBooked = Boolean(purchasePrice && purchasePrice > 0);
  const purchaseBreakdown = resolveFlightPurchaseBreakdown({
    purchasePrice: purchasePrice ?? null,
    nonFareExtrasAmount: nonFareExtrasAmount ?? null,
    passengers: paxCount,
  });
  const showExtrasBreakdown =
    isBooked && purchaseBreakdown.hasExtras && !isPointsCurrency(currency);
  const benchmarkPrice = isBooked ? purchasePrice! : (baselinePrice ?? 0);
  const hasBenchmark = benchmarkPrice > 0 || Boolean(showStopComparison && stopComparison);

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-lg p-3.5 sm:p-4 space-y-4">
      {/* Corridor Stat Cards */}
      <div className={`grid ${hasBenchmark ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-2 sm:gap-3 text-center`}>
        <div className="p-2 sm:p-2.5 rounded-md bg-gunmetal-card/80 border border-slate-600/70 shadow-sm min-w-0">
          <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-sky-400 flex items-center justify-center gap-0.5 sm:gap-1">
            <Gauge className="w-3 h-3 flex-shrink-0" /> <span className="truncate">Current Fare</span>
          </span>
          <span className="text-base sm:text-lg font-black text-white block mt-0.5 truncate">
            {formatCurrency(currentFloor, currency)}
          </span>
          {paxCount > 1 && currentFloor > 0 && (
            <span className="text-[10px] font-mono text-gunmetal-muted block mt-0.5 truncate">
              /person · {formatCurrency(currentFloor * paxCount, currency)} total
            </span>
          )}
          {showStopComparison && stopComparison && (
            <StopPriceComparisonNote breakdown={stopComparison.current} currency={currency} align="center" />
          )}
        </div>

        {hasBenchmark && (
          <div className="p-2 sm:p-2.5 rounded-md bg-gunmetal-card/80 border border-gunmetal-border min-w-0">
            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-300 flex items-center justify-center gap-0.5 sm:gap-1">
              <Bookmark className="w-3 h-3 flex-shrink-0" />{' '}
              <span className="truncate">
                {isBooked ? (showExtrasBreakdown ? 'Base Fare Paid' : 'Price Paid') : 'Initial Baseline'}
              </span>
            </span>
            <span className="text-base sm:text-lg font-black text-slate-100 block mt-0.5 truncate">
              {benchmarkPrice > 0 ? formatCurrency(benchmarkPrice, currency) : '—'}
            </span>
            {showExtrasBreakdown && (
              <span className="text-[10px] font-mono text-gunmetal-muted block mt-0.5 truncate">
                Paid:{' '}
                {formatCurrency(
                  paxCount > 1
                    ? purchaseBreakdown.groupTotalPaid
                    : purchaseBreakdown.perPersonTotalPaid,
                  currency
                )}
                {paxCount > 1 ? ' total' : ''} (
                {formatCurrency(
                  paxCount > 1
                    ? purchaseBreakdown.groupExtras
                    : purchaseBreakdown.perPersonExtras,
                  currency
                )}{' '}
                extras)
              </span>
            )}
            {showStopComparison && stopComparison && !isBooked && (
              <StopPriceComparisonNote breakdown={stopComparison.baseline} currency={currency} align="center" />
            )}
          </div>
        )}

        <div className="p-2 sm:p-2.5 rounded-md bg-gunmetal-card/80 border border-gunmetal-border min-w-0">
          <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center justify-center gap-0.5 sm:gap-1">
            <ArrowDown className="w-3 h-3 flex-shrink-0" /> <span className="truncate">All-Time Low</span>
          </span>
          <span className="text-base sm:text-lg font-black text-slate-100 block mt-0.5 truncate">
            {formatCurrency(allTimeLow, currency)}
          </span>
          {showStopComparison && stopComparison && (
            <StopPriceComparisonNote breakdown={stopComparison.allTimeLow} currency={currency} align="center" />
          )}
        </div>

        <div className="p-2 sm:p-2.5 rounded-md bg-gunmetal-card/80 border border-gunmetal-border min-w-0">
          <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-rose-400 flex items-center justify-center gap-0.5 sm:gap-1">
            <ArrowUp className="w-3 h-3 flex-shrink-0" /> <span className="truncate">All-Time High</span>
          </span>
          <span className="text-base sm:text-lg font-black text-slate-100 block mt-0.5 truncate">
            {formatCurrency(allTimeHigh, currency)}
          </span>
          {showStopComparison && stopComparison && (
            <StopPriceComparisonNote breakdown={stopComparison.allTimeHigh} currency={currency} align="center" />
          )}
        </div>
      </div>

      {/* Visual Market Spread Bar */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-300">Market Spread Corridor</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${
                !hasSpread
                  ? 'bg-gunmetal-card text-gunmetal-muted border-gunmetal-border'
                  : spreadPercent === 0
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60'
                  : spreadPercent < 35
                  ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50'
                  : spreadPercent <= 65
                  ? 'bg-amber-950/50 text-amber-300 border-amber-800/50'
                  : 'bg-rose-950/50 text-rose-300 border-rose-800/50'
              }`}
            >
              {dealBadge}
            </span>
          </div>
          <span className="text-[11px] text-gunmetal-muted font-medium">
            {!hasSpread
              ? 'Monitoring route to plot market spread'
              : currentFloor === allTimeLow
              ? 'Lowest recorded fare available today!'
              : `${formatCurrency(currentFloor - allTimeLow, currency)} above route low`}
          </span>
        </div>

        {/* The Track with Gradient */}
        <div className="relative w-full h-3 rounded-full border border-slate-700/60 shadow-inner">
          <div
            className={`w-full h-full rounded-full ${
              hasSpread
                ? 'bg-gradient-to-r from-emerald-500/80 via-amber-400/70 to-rose-500/80'
                : 'bg-slate-800/80'
            }`}
          />
          {/* Circular White Indicator Pip */}
          <div
            className="absolute top-1/2 w-4 h-4 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.8)] ring-2 ring-gunmetal-card border border-slate-300 flex items-center justify-center transition-all pointer-events-none"
            style={{
              left: `${pinPositionPercent}%`,
              transform: 'translate(-50%, -50%)',
            }}
            title={hasSpread ? `Current: ${formatCurrency(currentFloor, currency)} (${spreadPercent}%)` : `Recorded: ${formatCurrency(currentFloor, currency)}`}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-slate-900" />
          </div>
        </div>

        <div className="flex justify-between text-[10px] text-gunmetal-muted font-mono px-0.5">
          <span className="text-emerald-400 font-semibold">{formatCurrency(allTimeLow, currency)} (Low)</span>
          {hasSpread && (
            <span className="text-slate-300 font-semibold">Current: {formatCurrency(currentFloor, currency)}</span>
          )}
          <span>{formatCurrency(allTimeHigh, currency)} (High)</span>
        </div>
      </div>
    </div>
  );
}