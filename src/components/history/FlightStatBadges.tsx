'use client';

import { useMemo } from 'react';
import { Flight } from '@/types';
import { StopComparisonMetrics } from '@/utils/routeIntelligence';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { isBookedFlight } from '@/utils/flightHelpers';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { getCurrentPriceAirline } from '@/utils/airline';
import AirlineBadge from '../common/AirlineBadge';
import StopPriceComparisonNote from './StopPriceComparisonNote';
import { Coins } from 'lucide-react';

interface Props {
  flight: Flight;
  allTimeLow: number;
  totalChecks: number;
  stopComparison?: StopComparisonMetrics | null;
  showStopComparison?: boolean;
}

export default function FlightStatBadges({
  flight,
  allTimeLow,
  totalChecks,
  stopComparison,
  showStopComparison = false,
}: Props) {
  const isBooked = isBookedFlight(flight);
  const purchaseBreakdown = resolveFlightPurchaseBreakdown(flight);
  const hasPurchasePrice = purchaseBreakdown.hasPurchasePrice;
  const showExtrasBreakdown =
    isBooked && purchaseBreakdown.hasExtras && !isPointsCurrency(flight.currency);
  const benchmarkPrice = isBooked && hasPurchasePrice ? flight.purchasePrice! : flight.baselinePrice;
  const originalPaid =
    flight.originalPurchasePrice !== null &&
    flight.originalPurchasePrice !== undefined &&
    flight.originalPurchasePrice > 0
      ? flight.originalPurchasePrice
      : benchmarkPrice;
  const isRebooked = isBooked && hasPurchasePrice && originalPaid > flight.purchasePrice!;
  const lifetimeCredits = isRebooked ? originalPaid - flight.purchasePrice! : 0;
  const delta = benchmarkPrice - flight.currentPrice;
  const isDrop = flight.currentPrice < benchmarkPrice;
  const paxCount = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const currentPriceAirline = useMemo(() => getCurrentPriceAirline(flight), [flight]);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div className="bg-gunmetal-canvas/60 border border-gunmetal-border p-3 rounded-lg">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted block">
          Current Fare
        </span>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          <span className="text-xl font-black text-slate-100">
            {formatCurrency(flight.currentPrice, flight.currency)}
          </span>
          {flight.currency && isPointsCurrency(flight.currency) && (
            <span className="bg-amber-950/60 text-amber-300 border border-amber-800/60 px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1">
              <Coins className="w-3 h-3 text-amber-400" /> {flight.currency}
            </span>
          )}
          {flight.currency && isPointsCurrency(flight.currency) && flight.taxesAmount !== null && flight.taxesAmount !== undefined && flight.taxesAmount > 0 && (
            <span className="text-xs font-mono font-semibold text-slate-300">
              +{formatCurrency(flight.taxesAmount, flight.taxesCurrency || 'USD')} taxes/fees
            </span>
          )}
          {!isBooked && currentPriceAirline && (
            <AirlineBadge
              code={currentPriceAirline.code}
              flightNumber={currentPriceAirline.flightNumber}
              showFlightNumber={false}
              size="xs"
            />
          )}
        </div>
        {paxCount > 1 && flight.currentPrice > 0 && (
          <span className="text-[10px] font-mono text-gunmetal-muted block mt-0.5">
            /person · {formatCurrency(flight.currentPrice * paxCount, flight.currency)} total ({paxCount} adults)
          </span>
        )}
        {delta !== 0 && (
          <span className={`text-xs font-bold block mt-0.5 ${isDrop ? 'text-emerald-400' : 'text-rose-400'}`}>
            {isDrop ? '▼' : '▲'} {formatCurrency(Math.abs(delta), flight.currency)}
          </span>
        )}
        {showStopComparison && stopComparison && (
          <StopPriceComparisonNote breakdown={stopComparison.current} currency={flight.currency} />
        )}
      </div>
      <div className="bg-gunmetal-canvas/60 border border-gunmetal-border p-3 rounded-lg">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted block">
          {isRebooked
            ? showExtrasBreakdown
              ? 'Active Base Benchmark'
              : 'Active Benchmark'
            : isBooked
            ? showExtrasBreakdown
              ? 'Base Fare Paid'
              : 'Price Paid'
            : 'Initial Baseline'}
        </span>
        <span className="text-xl font-bold text-slate-200 block mt-0.5">
          {formatCurrency(benchmarkPrice, flight.currency)}
        </span>
        {showExtrasBreakdown && (
          <span className="text-[10px] font-mono text-gunmetal-muted block mt-0.5">
            Paid:{' '}
            {formatCurrency(
              paxCount > 1
                ? purchaseBreakdown.groupTotalPaid
                : purchaseBreakdown.perPersonTotalPaid,
              flight.currency
            )}
            {paxCount > 1 ? ' total' : ''} (
            {formatCurrency(
              paxCount > 1
                ? purchaseBreakdown.groupExtras
                : purchaseBreakdown.perPersonExtras,
              flight.currency
            )}{' '}
            extras)
          </span>
        )}
        {isRebooked && (
          <span className="text-[10px] text-gunmetal-muted block mt-0.5">
            Original Base: {formatCurrency(originalPaid, flight.currency)}
          </span>
        )}
        {showStopComparison && stopComparison && !isBooked && (
          <StopPriceComparisonNote breakdown={stopComparison.baseline} currency={flight.currency} />
        )}
      </div>
      <div className="bg-gunmetal-canvas/60 border border-gunmetal-border p-3 rounded-lg">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted block">
          {isRebooked ? 'Rebook Savings' : 'All-Time Low'}
        </span>
        <span className="text-xl font-bold block mt-0.5 text-emerald-400">
          {isRebooked ? `+${formatCurrency(lifetimeCredits, flight.currency)}` : formatCurrency(allTimeLow, flight.currency)}
        </span>
        {isRebooked && (
          <span className="text-[10px] text-gunmetal-muted block mt-0.5">
            Low: {formatCurrency(allTimeLow, flight.currency)}
          </span>
        )}
        {showStopComparison && stopComparison && (
          <StopPriceComparisonNote breakdown={stopComparison.allTimeLow} currency={flight.currency} />
        )}
      </div>
      <div className="bg-gunmetal-canvas/60 border border-gunmetal-border p-3 rounded-lg">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted block">
          Total Checks
        </span>
        <span className="text-xl font-bold text-sky-400 block mt-0.5">
          {totalChecks}
        </span>
      </div>
    </div>
  );
}