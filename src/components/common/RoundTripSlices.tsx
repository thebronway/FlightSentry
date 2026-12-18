'use client';

import { RouteItinerary, TimeFormat } from '@/types';
import { formatShortFlexDate } from '@/utils/flexDates';
import { buildRoundTripSlices } from '@/utils/itinerarySlices';
import { formatScheduleTime } from '@/utils/scheduleTime';

export interface RoundTripContext {
  departureDate?: string | null;
  returnDate?: string | null;
  timeFormat?: TimeFormat;
}

interface Props extends RoundTripContext {
  itinerary?: RouteItinerary | null;
  className?: string;
}

/** Stacked OUT / RET schedule lines for a paired round-trip itinerary; renders nothing for one-way. */
export default function RoundTripSlices({
  itinerary,
  departureDate,
  returnDate,
  timeFormat = '12h',
  className = '',
}: Props) {
  const slices = buildRoundTripSlices(itinerary, { departureDate, returnDate });
  if (slices.length === 0) return null;

  return (
    <div className={`space-y-1 font-mono text-[11px] text-gunmetal-muted min-w-0 ${className}`.trim()}>
      {slices.map((s) => {
        const dep = formatScheduleTime(s.departureTime, timeFormat);
        const arr = formatScheduleTime(s.arrivalTime, timeFormat);
        return (
          <div key={s.tag} className="flex items-start gap-1.5">
            <span className="w-7 flex-shrink-0 text-[10px] leading-4 font-bold text-sky-400/90">{s.tag}</span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 leading-4">
              <span className="font-semibold text-slate-200 whitespace-nowrap">
                {s.airline} {s.flightNumber || ''}
              </span>
              {s.origin && s.destination && (
                <span className="text-slate-300 whitespace-nowrap">
                  {s.origin} → {s.destination}
                </span>
              )}
              {s.date && <span className="whitespace-nowrap">{formatShortFlexDate(s.date, { includeWeekday: true })}</span>}
              {dep && (
                <span className="text-slate-300 whitespace-nowrap">
                  {dep}
                  {arr ? ` → ${arr}` : ''}
                  {arr && s.dayOffset > 0 && (
                    <span
                      title={`Arrives ${s.dayOffset} day${s.dayOffset > 1 ? 's' : ''} later`}
                      className="ml-1 text-[10px] font-bold text-amber-400"
                    >
                      +{s.dayOffset}
                    </span>
                  )}
                </span>
              )}
              {s.stopsLabel && <span>{s.stopsLabel}</span>}
              {s.codeshares.length > 0 && (
                <span title={`Also marketed as: ${s.codeshares.join(', ')}`}>
                  Also {s.codeshares.slice(0, 2).join(', ')}
                  {s.codeshares.length > 2 ? ` +${s.codeshares.length - 2}` : ''}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
