'use client';

import { useState } from 'react';
import { Compass, Eye, EyeOff } from 'lucide-react';
import { Flight, IgnoredItineraryRule, RouteItinerary, TimeFormat } from '@/types';
import { formatCurrency } from '@/utils/format';
import { isItineraryIgnored } from '@/utils/ignoredItineraries';
import { hasReturnSlice } from '@/utils/itinerarySlices';
import { formatScheduleTime } from '@/utils/scheduleTime';
import AirlineBadge from '../common/AirlineBadge';
import GroupTotal from '../common/GroupTotal';
import RoundTripSlices from '../common/RoundTripSlices';
import RoutePairPills from '../common/RoutePairPills';
import ScraperEngineTag from '../common/ScraperEngineTag';
import { buildPairedFlightFields } from '../convertModal/convertFlightDetails';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';

interface Props {
  itineraries: RouteItinerary[];
  flight: Flight;
  ignoredRules: IgnoredItineraryRule[];
  timeFormat?: TimeFormat;
  canWatchFlight?: boolean;
  busy?: boolean;
  isPairFiltered?: boolean;
  onIgnoreFlight?: (rule: Partial<IgnoredItineraryRule>) => void;
  onUnignoreFlight?: (rule: Partial<IgnoredItineraryRule>) => void;
  onWatchFlight?: (candidate: ConvertPreselectedCandidate) => void;
}

export default function HistoryCheckItinerariesList({
  itineraries,
  flight,
  ignoredRules,
  timeFormat = '12h',
  canWatchFlight = false,
  busy = false,
  isPairFiltered = false,
  onIgnoreFlight,
  onUnignoreFlight,
  onWatchFlight,
}: Props) {
  const [showIgnored, setShowIgnored] = useState(false);

  if (itineraries.length === 0) {
    if (!isPairFiltered) return null;
    return (
      <p className="px-3.5 sm:px-4 py-3 bg-gunmetal-card/50 border-t border-gunmetal-border/60 text-xs text-gunmetal-muted">
        The selected flights were not in this check.
      </p>
    );
  }

  const sorted = [...itineraries]
    .filter((it) => typeof it.price === 'number' && it.price > 0)
    .sort((a, b) => a.price - b.price);
  const active = sorted.filter((it) => !isItineraryIgnored(it, ignoredRules));
  const ignoredCount = sorted.length - active.length;
  const visible = showIgnored ? sorted : active;

  return (
    <div className="px-3.5 sm:px-4 pb-3 pt-1.5 bg-gunmetal-card/50 border-t border-gunmetal-border/60 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted">
          {isPairFiltered ? 'Selected' : 'Captured'} Flights in This Check ({active.length})
        </span>
        {ignoredCount > 0 && (
          <button
            type="button"
            aria-expanded={showIgnored}
            onClick={() => setShowIgnored((prev) => !prev)}
            className="min-h-[44px] sm:min-h-[28px] px-2.5 py-1 rounded bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-xs sm:text-[11px] font-semibold text-amber-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            {showIgnored ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            <span>{showIgnored ? 'Hide' : 'Show'} ignored ({ignoredCount})</span>
          </button>
        )}
      </div>

      {visible.length > 0 && (
      <div className="divide-y divide-gunmetal-border/50 border border-gunmetal-border/80 rounded-lg bg-gunmetal-canvas/50 overflow-hidden">
        {visible.map((it, idx) => {
          const ignored = isItineraryIgnored(it, ignoredRules);
          const isRoundTrip = hasReturnSlice(it);
          const depTime = formatScheduleTime(it.departureTime, timeFormat);
          const arrTime = formatScheduleTime(it.arrivalTime, timeFormat);
          const stopsText =
            it.isNonstop || it.stops === 0
              ? 'Nonstop'
              : `${it.stops || 1} Stop${(it.stops || 1) > 1 ? 's' : ''}${
                  it.layoverAirports && it.layoverAirports.length > 0
                    ? ` (${it.layoverAirports.join(', ')})`
                    : ''
                }`;

          const primaryLeg = it.legs && it.legs.length > 0 ? it.legs[0] : null;
          const ruleCarrier = primaryLeg?.airline || it.airline;
          const ruleFlightNum = primaryLeg?.flightNumber || it.flightNumber || '';
          const ruleOrigin = it.origin || primaryLeg?.origin || null;
          const ruleDest = it.destination || null;

          return (
            <div
              key={`${it.airline}-${it.flightNumber || 'na'}-${it.departureTime || idx}-${idx}`}
              className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                ignored ? 'bg-gunmetal-card/60 opacity-70' : ''
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <AirlineBadge
                  code={it.airline}
                  flightNumber={it.flightNumber}
                  size="xs"
                />

                {it.origin && it.destination && (
                  <RoutePairPills
                    origin={it.origin}
                    destination={it.destination}
                    size="xs"
                    showTooltip={false}
                  />
                )}

                <span
                  className={`font-mono font-bold ${
                    ignored ? 'line-through text-gunmetal-muted' : 'text-slate-100'
                  }`}
                >
                  {formatCurrency(it.price, flight.currency)}
                </span>

                <GroupTotal price={it.price} passengers={flight.passengers} currency={flight.currency} />

                {isRoundTrip ? (
                  <RoundTripSlices
                    itinerary={it}
                    departureDate={flight.departureDate}
                    returnDate={flight.returnDate}
                    timeFormat={timeFormat}
                    className="w-full"
                  />
                ) : (
                  <span className="text-[11px] text-gunmetal-muted font-mono">
                    {stopsText}
                    {depTime ? ` · ${depTime}${arrTime ? ` → ${arrTime}` : ''}` : ''}
                  </span>
                )}

                <ScraperEngineTag engine={it.provider} size="xs" align="left" />

                {it.bookingProvider && (
                  <span
                    title={
                      it.bookingProviderTier === 'airlines'
                        ? `Priced directly by airline (${it.bookingProvider})`
                        : `Priced via online travel agency (${it.bookingProvider})`
                    }
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                      it.bookingProviderTier === 'airlines'
                        ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50'
                        : 'bg-amber-950/50 text-amber-300 border-amber-800/50'
                    }`}
                  >
                    {it.bookingProviderTier === 'airlines' ? 'Airline' : 'OTA'}: {it.bookingProvider}
                  </span>
                )}

                {!isRoundTrip && it.codeshares && it.codeshares.length > 0 && (
                  <span
                    title={`Also marketed as: ${it.codeshares.join(', ')}`}
                    className="px-1.5 py-0.5 rounded border text-[10px] font-mono bg-gunmetal-card text-slate-300 border-gunmetal-border"
                  >
                    Also {it.codeshares.slice(0, 2).join(', ')}
                    {it.codeshares.length > 2 ? ` +${it.codeshares.length - 2}` : ''}
                  </span>
                )}

                {ignored && (
                  <span className="px-2 py-0.5 rounded border text-[10px] font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60">
                    Ignored
                  </span>
                )}
              </div>

              {ruleCarrier && ruleFlightNum && (
                <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                  {!ignored && canWatchFlight && onWatchFlight && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onWatchFlight({
                          airline: ruleCarrier,
                          flightNumber: ruleFlightNum,
                          price: it.price,
                          ...buildPairedFlightFields(it),
                          origin: ruleOrigin || undefined,
                          destination: ruleDest || undefined,
                        })
                      }
                      className="min-h-[44px] sm:min-h-[28px] px-2.5 py-1 rounded bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-xs sm:text-[11px] font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      <Compass className="w-3 h-3 text-sky-400" />
                      <span>Watch</span>
                    </button>
                  )}

                  {ignored && onUnignoreFlight ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onUnignoreFlight({
                          airline: ruleCarrier,
                          flightNumber: ruleFlightNum,
                          origin: ruleOrigin,
                          destination: ruleDest,
                        })
                      }
                      className="min-h-[44px] sm:min-h-[28px] px-2.5 py-1 rounded bg-amber-950/50 hover:bg-amber-900/70 border border-amber-700/70 text-xs sm:text-[11px] font-semibold text-amber-200 hover:text-white inline-flex items-center gap-1 transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Unignore</span>
                    </button>
                  ) : !ignored && onIgnoreFlight ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onIgnoreFlight({
                          airline: ruleCarrier,
                          flightNumber: ruleFlightNum,
                          origin: ruleOrigin,
                          destination: ruleDest,
                        })
                      }
                      className="min-h-[44px] sm:min-h-[28px] px-2.5 py-1 rounded bg-gunmetal-card hover:bg-amber-950/40 border border-gunmetal-border hover:border-amber-800/60 text-xs sm:text-[11px] font-semibold text-gunmetal-muted hover:text-amber-200 inline-flex items-center gap-1 transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      <EyeOff className="w-3 h-3 text-amber-400" />
                      <span>Ignore</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}