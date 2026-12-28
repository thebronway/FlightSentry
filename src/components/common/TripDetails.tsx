'use client';

import { Fragment, ReactNode } from 'react';
import { RouteItinerary, TimeFormat } from '@/types';
import { formatShortFlexDate } from '@/utils/flexDates';
import { hasReturnSlice } from '@/utils/itinerarySlices';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { buildTripDirections, formatHoursMinutes, TripDirection, TripLayover, TripLeg } from '@/utils/tripDirections';
import RoundTripSlices, { RoundTripContext } from './RoundTripSlices';

interface Props extends RoundTripContext {
  itinerary?: RouteItinerary | null;
  /** Shown instead for a one-way nonstop, or when the connecting flights were not stored */
  fallback?: ReactNode;
  /** Uses the full layout for nonstops too */
  includeNonstop?: boolean;
  /** Shows the date on a one-way trip; round trips always show both dates */
  showDate?: boolean;
  className?: string;
}

function DayOffset({ days }: { days: number }) {
  if (days <= 0) return null;
  return (
    <span title={`${days} day${days > 1 ? 's' : ''} later`} className="ml-1 text-[10px] font-bold text-amber-400">
      +{days}
    </span>
  );
}

function LegLine({ leg, timeFormat }: { leg: TripLeg; timeFormat: TimeFormat }) {
  const dep = formatScheduleTime(leg.departureTime, timeFormat);
  const arr = formatScheduleTime(leg.arrivalTime, timeFormat);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-4">
      <span className="font-semibold text-slate-200 whitespace-nowrap">
        {leg.airline} {leg.flightNumber}
      </span>
      <span className="text-slate-300 whitespace-nowrap">
        {leg.origin || '?'}{dep ? ` ${dep}` : ''}
        <DayOffset days={leg.departureDayOffset} />
      </span>
      <span className="text-slate-300 whitespace-nowrap">
        → {leg.destination || '?'}{arr ? ` ${arr}` : ''}
        <DayOffset days={leg.arrivalDayOffset} />
      </span>
    </div>
  );
}

function LayoverLine({ layover }: { layover: TripLayover }) {
  const length = layover.minutes !== null ? ` · ${formatHoursMinutes(layover.minutes)}` : '';
  return (
    <div className="pl-2 border-l-2 border-gunmetal-border leading-4">
      {layover.nextAirport ? (
        <span className="text-amber-300">
          Change airports: {layover.airport} → {layover.nextAirport}{length}
        </span>
      ) : (
        <span>Layover {layover.airport}{length}</span>
      )}
    </div>
  );
}

function DirectionSummary({ direction, showDate }: { direction: TripDirection; showDate: boolean }) {
  const { tag, date, stopsLabel, durationMinutes, codeshares } = direction;
  const parts = [
    (tag || showDate) && date ? formatShortFlexDate(date, { includeWeekday: true }) : null,
    stopsLabel,
    durationMinutes ? `${formatHoursMinutes(durationMinutes)} total` : null,
    codeshares.length > 0 && tag
      ? `Also ${codeshares.slice(0, 2).join(', ')}${codeshares.length > 2 ? ` +${codeshares.length - 2}` : ''}`
      : null,
  ].filter(Boolean);
  return (
    <div className="leading-4">
      {tag && <span className="mr-1.5 text-[10px] font-bold text-sky-400/90">{tag}</span>}
      {parts.join(' · ')}
    </div>
  );
}

/** Every flight, time and layover of a trip, so it can be recognised before watching or booking it. */
export default function TripDetails({ itinerary, fallback = null, includeNonstop = false, showDate = false, className = '', ...context }: Props) {
  const directions = buildTripDirections(itinerary, { ...context, includeNonstop });
  if (directions.length === 0) {
    if (!hasReturnSlice(itinerary)) return <>{fallback}</>;
    return <RoundTripSlices itinerary={itinerary} className={className} {...context} />;
  }

  return (
    <div className={`space-y-2 font-mono text-[11px] text-gunmetal-muted whitespace-normal min-w-0 ${className}`.trim()}>
      {directions.map((direction) => (
        <div key={direction.tag ?? 'trip'} className="space-y-1">
          <DirectionSummary direction={direction} showDate={showDate} />
          {direction.legs.map((leg, idx) => (
            <Fragment key={`${leg.airline}-${leg.flightNumber}-${idx}`}>
              {idx > 0 && <LayoverLine layover={direction.layovers[idx - 1]} />}
              <LegLine leg={leg} timeFormat={context.timeFormat ?? '12h'} />
            </Fragment>
          ))}
        </div>
      ))}
    </div>
  );
}
