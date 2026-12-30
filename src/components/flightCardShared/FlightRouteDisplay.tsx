'use client';

import { Flight, TimeFormat } from '@/types';
import { ArrowRight } from 'lucide-react';
import { getAirlineTheme, getOperatingAirlines } from '@/utils/airline';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { formatFlexDateSpan, formatShortFlexDate, normalizeDepartureFlexDays, resolveWinningFlexDate } from '@/utils/flexDates';
import { parseFlightLegs } from '@/utils/flightLegs';
import { hasDifferentReturnAirports, resolveReturnRoute } from '@/utils/returnAirports';
import AirlineBadge from '../common/AirlineBadge';
import RoutePairPills from '../common/RoutePairPills';

interface FlightRouteDisplayProps {
  flight: Flight;
  variant?: 'card' | 'condensed';
  showOperatingAirlines?: boolean;
  timeFormat?: TimeFormat;
  inlineTime?: boolean;
}

export default function FlightRouteDisplay({
  flight,
  variant = 'card',
  showOperatingAirlines = true,
  timeFormat = '12h',
  inlineTime = false,
}: FlightRouteDisplayProps) {
  const isFlightNumMode = flight.searchMode === 'FlightNumber' && Boolean(flight.flightNumber);
  const isCondensed = variant === 'condensed';
  const operatingAirlines = getOperatingAirlines(flight);

  const weekdayLabel = (() => {
    const parts = (flight.departureDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return '';
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
  })();

  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const returnWeekdayLabel = (() => {
    if (!flight.returnDate) return '';
    const parts = flight.returnDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return '';
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
  })();

  const formattedDepTime = formatScheduleTime(flight.departureTime, timeFormat);
  const formattedArrTime = formatScheduleTime(flight.arrivalTime, timeFormat);
  const dayOffset =
    typeof flight.arrivalDayOffset === 'number' && flight.arrivalDayOffset > 0
      ? flight.arrivalDayOffset
      : 0;

  const formattedRetDepTime = formatScheduleTime(flight.returnDepartureTime, timeFormat);
  const formattedRetArrTime = formatScheduleTime(flight.returnArrivalTime, timeFormat);
  const retDayOffset =
    typeof flight.returnArrivalDayOffset === 'number' && flight.returnArrivalDayOffset > 0
      ? flight.returnArrivalDayOffset
      : 0;

  const renderScheduleRow = (
    tag: 'DEP' | 'OUT' | 'RET',
    dateStr: string,
    weekday: string,
    depTime: string | null,
    arrTime: string | null,
    offset: number,
    flightTag?: string | null
  ) => (
    <div
      className={`flex font-mono ${
        inlineTime
          ? 'flex-col sm:flex-row sm:items-center gap-x-1.5 gap-y-0.5'
          : 'flex-col gap-0.5'
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-widest text-sky-400/90 w-7">
          {tag}
        </span>
        {weekday && (
          <>
            <span className="text-[11px] font-semibold text-gunmetal-muted">
              {weekday}
            </span>
            <span className="text-[11px] text-gunmetal-muted">·</span>
          </>
        )}
        <span className="text-xs font-bold text-slate-200">{dateStr}</span>
        {flightTag && (
          <span className="text-[11px] font-semibold text-slate-300">· {flightTag}</span>
        )}
      </div>

      {depTime && (
        <div className="flex items-center gap-1.5">
          {inlineTime && (
            <span className="hidden sm:inline text-[11px] text-gunmetal-muted">·</span>
          )}
          <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1">
            <span>{depTime}</span>
            {arrTime && (
              <>
                <ArrowRight className="w-2.5 h-2.5 text-gunmetal-muted flex-shrink-0" />
                <span className="text-slate-300">{arrTime}</span>
                {offset > 0 && (
                  <sup
                    title={`Arrives ${offset} day${offset > 1 ? 's' : ''} later`}
                    className="text-[10px] font-bold text-amber-400 ml-0.5 -top-[0.25em]"
                  >
                    +{offset}
                  </sup>
                )}
              </>
            )}
          </span>
        </div>
      )}
    </div>
  );

  const renderDepartureReadout = () => (
    <div className="mt-2 space-y-1">
      {renderScheduleRow(
        isRoundTrip ? 'OUT' : 'DEP',
        flight.departureDate,
        weekdayLabel,
        formattedDepTime,
        formattedArrTime,
        dayOffset
      )}
      {isRoundTrip &&
        flight.returnDate &&
        renderScheduleRow(
          'RET',
          flight.returnDate,
          returnWeekdayLabel,
          formattedRetDepTime,
          formattedRetArrTime,
          retDayOffset,
          flight.returnAirline && flight.returnFlightNumber
            ? `${flight.returnAirline} ${flight.returnFlightNumber}`
            : null
        )}
    </div>
  );

  if (isFlightNumMode) {
    const trackedLegs = parseFlightLegs(flight.legs);
    if (trackedLegs.length >= 2) {
      const returnRoute = resolveReturnRoute(flight);
      const airportChain = [trackedLegs[0].origin, ...trackedLegs.map(l => l.destination)];
      return (
        <div>
          {/* Line 1: Uniform Flight Pills with Leading Continuation Arrows */}
          <div className="flex flex-wrap items-center gap-1.5">
            {trackedLegs.map((leg, idx) => {
              const legTheme = getAirlineTheme(leg.airline);
              return (
                <span
                  key={`${leg.airline}-${leg.flightNumber}-${idx}`}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {idx > 0 && (
                    <ArrowRight className={`${isCondensed ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-gunmetal-muted flex-shrink-0`} />
                  )}
                  <span
                    title={`${legTheme.name} · ${leg.origin} → ${leg.destination}`}
                    className={`inline-flex items-center rounded-lg border shadow-sm font-sans font-bold ${
                      isCondensed
                        ? 'gap-1.5 px-2 py-0.5 text-xs'
                        : 'gap-2 px-3 py-1 text-base'
                    }`}
                    style={{
                      backgroundColor: `${legTheme.color}15`,
                      borderColor: `${legTheme.color}60`,
                    }}
                  >
                    <span
                      className={`rounded-full flex-shrink-0 ${isCondensed ? 'w-2 h-2' : 'w-2.5 h-2.5'}`}
                      style={{ backgroundColor: legTheme.color }}
                    />
                    <span className="text-slate-100">{legTheme.code}</span>
                    <span className="font-mono font-black" style={{ color: legTheme.color }}>
                      {leg.flightNumber}
                    </span>
                  </span>
                </span>
              );
            })}

            {flight.bookingAirline && flight.bookingAirline !== trackedLegs[0].airline && (
              <span
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border text-slate-300 whitespace-nowrap"
                title={`Booked via ${flight.bookingAirline}`}
              >
                Booked via {flight.bookingAirline}
              </span>
            )}
          </div>

          {/* Line 2: Airports Chain */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-gunmetal-muted">
            <div className="inline-flex flex-wrap items-center gap-1">
              {airportChain.map((code, idx) => {
                const isLayoverStop = idx > 0 && idx < airportChain.length - 1;
                const isLastStop = idx === airportChain.length - 1;
                return (
                  <span key={`${code}-${idx}`} className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span
                      title={isLayoverStop ? `Layover at ${code}` : undefined}
                      className={`rounded font-mono font-bold shadow-sm ${
                        isLayoverStop
                          ? isCondensed
                            ? 'px-1 py-0.5 text-[10px] bg-amber-950/50 border border-amber-700/60 text-amber-300'
                            : 'px-1.5 py-0.5 text-[11px] bg-amber-950/50 border border-amber-700/60 text-amber-300'
                          : isCondensed
                          ? 'px-1.5 py-0.5 text-xs bg-slate-800/90 border border-sky-700/60 text-slate-100'
                          : 'px-2 py-0.5 text-xs bg-slate-800/90 border border-sky-700/60 text-slate-100'
                      }`}
                    >
                      {code}
                    </span>
                    {!isLastStop && (
                      <ArrowRight className="w-3 h-3 text-gunmetal-muted flex-shrink-0" />
                    )}
                  </span>
                );
              })}
            </div>

            {isRoundTrip && hasDifferentReturnAirports(flight) && (
              <>
                {!isCondensed && <span aria-hidden="true">/</span>}
                <RoutePairPills origin={returnRoute.origin} destination={returnRoute.destination} size="sm" />
              </>
            )}

            {isCondensed && flight.pnr && <span>• PNR: {flight.pnr}</span>}
          </div>

          {/* Line 3: Stylized Cockpit Date Readout (Card View) */}
          {!isCondensed && renderDepartureReadout()}
        </div>
      );
    }

    const theme = getAirlineTheme(flight.airline);
    return (
      <div>
        {/* Line 1: Single Flight Number Pill (Uniform Style) */}
        <div className="flex items-center gap-2">
          <span
            title={theme.name}
            className={`inline-flex items-center rounded-lg border shadow-sm font-sans font-bold ${
              isCondensed
                ? 'gap-1.5 px-2 py-0.5 text-xs'
                : 'gap-2 px-3 py-1 text-base'
            }`}
            style={{
              backgroundColor: `${theme.color}15`,
              borderColor: `${theme.color}60`,
            }}
          >
            <span
              className={`rounded-full flex-shrink-0 ${isCondensed ? 'w-2 h-2' : 'w-2.5 h-2.5'}`}
              style={{ backgroundColor: theme.color }}
            />
            <span className="text-slate-100">{theme.code}</span>
            <span className="font-mono font-black" style={{ color: theme.color }}>
              {flight.flightNumber}
            </span>
          </span>
          {flight.bookingAirline && flight.bookingAirline !== flight.airline && (
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border text-slate-300 whitespace-nowrap"
              title={`Operated by ${flight.airline}, booked via ${flight.bookingAirline}`}
            >
              Booked via {flight.bookingAirline}
            </span>
          )}
        </div>

        {/* Line 2: Airports */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-gunmetal-muted">
          {flight.origin && flight.destination && (
            <RoutePairPills
              origin={flight.origin}
              destination={flight.destination}
              tripType={isRoundTrip ? 'round_trip' : 'one_way'}
              returnOrigin={flight.returnOrigin}
              returnDestination={flight.returnDestination}
              stackReturn={isCondensed}
              size="sm"
            />
          )}

          {isCondensed && flight.pnr && <span>• PNR: {flight.pnr}</span>}
        </div>

        {/* Line 3: Stylized Cockpit Date Readout (Card View) */}
        {!isCondensed && renderDepartureReadout()}
      </div>
    );
  }

  // Route Mode
  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    searchMode: flight.searchMode,
  });
  const winningFlex = flexDays > 0 ? resolveWinningFlexDate(flight) : null;

  return (
    <div>
      <RoutePairPills
        origin={flight.origin}
        destination={flight.destination}
        tripType={isRoundTrip ? 'round_trip' : 'one_way'}
        returnOrigin={flight.returnOrigin}
        returnDestination={flight.returnDestination}
        stackReturn
        size={isCondensed ? 'sm' : 'lg'}
      />

      {!isCondensed && (
        isRoundTrip && flight.returnDate ? (
          <div className="mt-1.5 space-y-0.5 font-mono text-xs text-gunmetal-muted">
            <div>
              <span className="text-[10px] font-bold text-sky-400/90 mr-1.5">OUT</span>
              <span className="text-slate-200 font-medium">{flight.departureDate}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-sky-400/90 mr-1.5">RET</span>
              <span className="text-slate-200 font-medium">{flight.returnDate}</span>
            </div>
          </div>
        ) : flexDays > 0 ? (
          <div className="mt-1.5 space-y-0.5 font-mono">
            <p className="text-xs text-slate-200 font-semibold">
              {formatFlexDateSpan(flight.departureDate, flexDays, {
                direction: flight.departureFlexDirection,
              })}
            </p>
            {winningFlex && (
              <p className="text-xs text-emerald-400 font-semibold">
                Best: {formatShortFlexDate(winningFlex.date, { includeWeekday: true })}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-gunmetal-muted font-medium mt-1.5">
            {flight.departureDate}
          </p>
        )
      )}

      {isCondensed && showOperatingAirlines && (
        <div className="text-xs text-gunmetal-muted flex flex-wrap items-center gap-1 mt-1">
          {operatingAirlines.length > 0 ? (
            operatingAirlines.map((code, idx) => (
              <AirlineBadge
                key={code}
                code={code}
                size="xs"
                showFlightNumber={false}
                align={idx === 0 ? 'left' : 'center'}
              />
            ))
          ) : flight.airline ? (
            <AirlineBadge code={flight.airline} size="xs" showFlightNumber={false} align="left" />
          ) : flight.includedAirlines ? (
            <span>{flight.includedAirlines}</span>
          ) : (
            <span>All Airlines</span>
          )}
          {flight.pnr && <span>• PNR: {flight.pnr}</span>}
        </div>
      )}
    </div>
  );
}