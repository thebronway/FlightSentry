'use client';

import { ArrowLeftRight, ArrowRight } from 'lucide-react';
import { resolveLocationDisplay } from '@/utils/coLocations';
import { hasDifferentReturnAirports, resolveReturnRoute } from '@/utils/returnAirports';
import Tooltip from './Tooltip';

interface RoutePairPillsProps {
  origin?: string | null;
  destination?: string | null;
  tripType?: 'one_way' | 'round_trip';
  /** Only when the return does not simply reverse the outbound flight */
  returnOrigin?: string | null;
  returnDestination?: string | null;
  /** Puts a different return on its own line, where both do not fit on one */
  stackReturn?: boolean;
  size?: 'xs' | 'sm' | 'lg';
  showTooltip?: boolean;
  className?: string;
}

export default function RoutePairPills({
  origin,
  destination,
  tripType = 'one_way',
  returnOrigin,
  returnDestination,
  stackReturn = false,
  size = 'sm',
  showTooltip = true,
  className = '',
}: RoutePairPillsProps) {
  const trip = { tripType, origin, destination, returnOrigin, returnDestination };
  const hasOtherReturn = hasDifferentReturnAirports(trip);

  const pillSizeClass =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px] font-bold rounded'
      : size === 'lg'
      ? 'px-3 py-1 text-lg font-black rounded-lg'
      : 'px-2 py-0.5 text-xs font-bold rounded';

  const arrowClass =
    size === 'xs' ? 'w-2.5 h-2.5' : size === 'lg' ? 'w-4 h-4' : 'w-3 h-3';

  const gapClass = size === 'xs' ? 'gap-1' : size === 'lg' ? 'gap-2' : 'gap-1.5';

  const renderPill = (
    display: ReturnType<typeof resolveLocationDisplay>,
    align: 'left' | 'center'
  ) => {
    const colorClass = display.isCluster
      ? 'bg-sky-950/60 border border-sky-500/70 text-sky-200'
      : size === 'xs'
      ? 'bg-slate-900/80 border border-sky-900/50 text-slate-300'
      : 'bg-slate-800/90 border border-sky-700/60 text-slate-100';

    const pill = (
      <span
        className={`font-mono shadow-sm ${pillSizeClass} ${colorClass} ${
          showTooltip && display.isCluster && display.tooltipText ? 'cursor-help' : ''
        }`}
      >
        {display.code}
      </span>
    );

    if (showTooltip && display.isCluster && display.tooltipText) {
      return (
        <Tooltip content={display.tooltipText} align={align}>
          {pill}
        </Tooltip>
      );
    }
    return pill;
  };

  const renderPair = (from?: string | null, to?: string | null, pairClass = '') => (
    <span className={`inline-flex items-center whitespace-nowrap ${gapClass} ${pairClass}`.trim()}>
      {renderPill(resolveLocationDisplay(from), 'left')}
      {tripType === 'round_trip' && !hasOtherReturn ? (
        <ArrowLeftRight className={`${arrowClass} text-sky-400 flex-shrink-0`} />
      ) : (
        <ArrowRight className={`${arrowClass} text-gunmetal-muted flex-shrink-0`} />
      )}
      {renderPill(resolveLocationDisplay(to), 'center')}
    </span>
  );

  if (!hasOtherReturn) return renderPair(origin, destination, className);

  const returnRoute = resolveReturnRoute(trip);
  return (
    <span
      className={`inline-flex ${stackReturn ? 'flex-col items-start' : 'flex-wrap items-center'} ${gapClass} ${className}`.trim()}
    >
      {renderPair(origin, destination)}
      {!stackReturn && <span className="text-gunmetal-muted" aria-hidden="true">/</span>}
      {renderPair(returnRoute.origin, returnRoute.destination)}
    </span>
  );
}