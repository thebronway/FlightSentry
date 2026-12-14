'use client';

import { Users, Briefcase, Luggage, Sparkles } from 'lucide-react';
import { Flight } from '@/types';
import Tooltip from '../common/Tooltip';

interface FlightTravelerBadgesProps {
  flight: Pick<
    Flight,
    'passengers' | 'carryOnBags' | 'checkedBags' | 'latestStandardFareEstimated'
  >;
  standardFareEstimated?: boolean;
  size?: 'xs' | 'sm';
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export default function FlightTravelerBadges({
  flight,
  standardFareEstimated,
  size = 'sm',
  align = 'left',
  className = '',
}: FlightTravelerBadgesProps) {
  const passengers = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const carryOnBags = typeof flight.carryOnBags === 'number' && flight.carryOnBags > 0 ? flight.carryOnBags : 0;
  const checkedBags = typeof flight.checkedBags === 'number' && flight.checkedBags > 0 ? flight.checkedBags : 0;
  const isEstimated =
    standardFareEstimated !== undefined
      ? standardFareEstimated
      : flight.latestStandardFareEstimated === 1;

  const hasNonDefaultTravelersOrBags = passengers > 1 || carryOnBags > 0 || checkedBags > 0;
  if (!hasNonDefaultTravelersOrBags && !isEstimated) {
    return null;
  }

  const isXs = size === 'xs';
  const chipClass = isXs
    ? 'px-1.5 py-0.5 text-[10px] font-medium'
    : 'px-2 py-0.5 text-xs font-medium';
  const iconClass = isXs ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`.trim()}>
      {passengers > 1 && (
        <span
          className={`inline-flex items-center gap-1 rounded border bg-gunmetal-canvas text-slate-200 border-gunmetal-border ${chipClass}`}
        >
          <Users className={`${iconClass} text-sky-400 flex-shrink-0`} />
          <span>{passengers} Adults</span>
        </span>
      )}

      {carryOnBags > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded border bg-gunmetal-canvas text-slate-300 border-gunmetal-border ${chipClass}`}
        >
          <Briefcase className={`${iconClass} text-slate-400 flex-shrink-0`} />
          <span>{carryOnBags} Carry-On</span>
        </span>
      )}

      {checkedBags > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded border bg-gunmetal-canvas text-slate-300 border-gunmetal-border ${chipClass}`}
        >
          <Luggage className={`${iconClass} text-slate-400 flex-shrink-0`} />
          <span>{checkedBags} Checked</span>
        </span>
      )}

      {isEstimated && (
        <Tooltip
          align={align}
          content={
            <div className="max-w-[280px] whitespace-normal text-left space-y-1 py-0.5 font-normal">
              <div className="font-bold text-amber-200 text-xs">
                Standard Fare Estimated (+1 Checked Bag)
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Native &ldquo;Exclude Basic Economy&rdquo; filtering was unavailable on this route or engine, so 1 checked bag per passenger was requested as a best-estimate proxy for Standard / Main Cabin pricing.
              </p>
            </div>
          }
        >
          <span
            tabIndex={0}
            className={`inline-flex items-center gap-1 rounded border font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60 cursor-help ${
              isXs ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'
            }`}
          >
            <Sparkles className={`${iconClass} text-amber-400 flex-shrink-0`} />
            <span>Est. Standard (+1 Bag)</span>
          </span>
        </Tooltip>
      )}
    </div>
  );
}