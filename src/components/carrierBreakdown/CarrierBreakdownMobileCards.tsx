'use client';

import { IgnoredItineraryRule } from '@/types';
import { CarrierMatrixRow } from '@/utils/routeIntelligence';
import { formatCurrency } from '@/utils/format';
import { hasReturnSlice } from '@/utils/itinerarySlices';
import { Award, ChevronDown, ArrowUp, ArrowDown, Compass, EyeOff } from 'lucide-react';
import RoutePairPills from '../common/RoutePairPills';
import ScraperEngineTag from '../common/ScraperEngineTag';
import GroupTotal from '../common/GroupTotal';
import RoundTripSlices, { RoundTripContext } from '../common/RoundTripSlices';
import { buildPairedFlightFields } from '../convertModal/convertFlightDetails';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';

export type CarrierSortField = 'price' | 'airline';
export type CarrierSortOrder = 'asc' | 'desc';

interface Props {
  sortedRows: CarrierMatrixRow[];
  currency?: string | null;
  passengers?: number;
  roundTrip?: RoundTripContext;
  expandedAirlines: Record<string, boolean>;
  sortField: CarrierSortField;
  sortOrder: CarrierSortOrder;
  canWatchFlight?: boolean;
  onSort: (field: CarrierSortField) => void;
  onToggleExpand: (carrierCode: string) => void;
  onIgnoreFlight?: (rule: Partial<IgnoredItineraryRule>) => void;
  onWatchFlight?: (candidate: ConvertPreselectedCandidate) => void;
}

export default function CarrierBreakdownMobileCards({
  sortedRows,
  currency,
  passengers,
  roundTrip,
  expandedAirlines,
  sortField,
  sortOrder,
  canWatchFlight = false,
  onSort,
  onToggleExpand,
  onIgnoreFlight,
  onWatchFlight,
}: Props) {
  return (
    <>
      <div className="flex md:hidden items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted">Sort:</span>
        <button
          type="button"
          onClick={() => onSort('price')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            sortField === 'price'
              ? 'bg-gunmetal-border border-slate-500 text-slate-100'
              : 'bg-gunmetal-canvas border-gunmetal-border text-gunmetal-muted'
          }`}
        >
          <span>Lowest Price</span>
          {sortField === 'price' && (
            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-sky-400" /> : <ArrowDown className="w-3.5 h-3.5 text-sky-400" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onSort('airline')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            sortField === 'airline'
              ? 'bg-gunmetal-border border-slate-500 text-slate-100'
              : 'bg-gunmetal-canvas border-gunmetal-border text-gunmetal-muted'
          }`}
        >
          <span>Airline</span>
          {sortField === 'airline' && (
            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-sky-400" /> : <ArrowDown className="w-3.5 h-3.5 text-sky-400" />
          )}
        </button>
      </div>

      <div className="md:hidden space-y-3">
        {sortedRows.map((row: CarrierMatrixRow) => {
          const [origRaw, destRaw] = row.route ? row.route.split('→').map((s) => s.trim()) : ['', ''];
          const isExpanded = Boolean(expandedAirlines[row.airline]);

          return (
            <div
              key={row.airline}
              className={`border rounded-lg p-3.5 space-y-2.5 shadow-sm ${
                row.isRouteFloor
                  ? 'bg-emerald-950/15 border-emerald-700/60 border-l-4 border-l-emerald-500'
                  : 'bg-gunmetal-card/90 border-gunmetal-border'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full flex-shrink-0 ring-2 ring-black/40"
                    style={{ backgroundColor: row.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-100">{row.airline}</span>
                      {row.isRouteFloor && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800/60 uppercase tracking-wider">
                          <Award className="w-3 h-3" /> Route Floor
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-gunmetal-muted block truncate">{row.airlineName}</span>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  <span className="font-black text-base text-slate-100 font-mono block">
                    {formatCurrency(row.currentLowestPrice, currency)}
                  </span>
                  <GroupTotal price={row.currentLowestPrice} passengers={passengers} currency={currency} className="block" />
                  {row.deltaStatus === 'dropped' ? (
                    <span className="text-[11px] font-bold text-emerald-400 font-mono">
                      ▼ {formatCurrency(Math.abs(row.priceDelta), currency)}
                    </span>
                  ) : row.deltaStatus === 'risen' ? (
                    <span className="text-[11px] font-bold text-rose-400 font-mono">
                      ▲ {formatCurrency(row.priceDelta, currency)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-gunmetal-muted">Steady</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gunmetal-border/60 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-100 font-mono">
                    {row.flightIdentifier || row.airline}
                  </span>
                  {origRaw && destRaw && (
                    <RoutePairPills origin={origRaw} destination={destRaw} size="xs" showTooltip={false} />
                  )}
                </div>
                <span className="font-mono text-[11px]">
                  <span className="text-emerald-400 font-semibold">{formatCurrency(row.allTimeLow, currency)}</span>
                  <span className="text-gunmetal-muted mx-1">–</span>
                  <span className="text-slate-400">{formatCurrency(row.allTimeHigh, currency)}</span>
                </span>
              </div>

              <RoundTripSlices itinerary={row.itinerary} {...roundTrip} />
              {!hasReturnSlice(row.itinerary) && row.scheduleDetail && (
                <div className="text-[11px] text-gunmetal-muted">
                  {row.scheduleDetail}
                </div>
              )}

              {(row.provider || row.bookingProvider || (!hasReturnSlice(row.itinerary) && row.codeshares && row.codeshares.length > 0)) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <ScraperEngineTag engine={row.provider} size="xs" align="left" />
                  {row.bookingProvider && (
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                        row.bookingProviderTier === 'airlines'
                          ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50'
                          : 'bg-amber-950/50 text-amber-300 border-amber-800/50'
                      }`}
                    >
                      {row.bookingProviderTier === 'airlines' ? 'Airline' : 'OTA'}: {row.bookingProvider}
                    </span>
                  )}
                  {!hasReturnSlice(row.itinerary) && row.codeshares && row.codeshares.length > 0 && (
                    <span
                      title={`Also marketed as: ${row.codeshares.join(', ')}`}
                      className="px-1.5 py-0.5 rounded border text-[10px] font-mono bg-gunmetal-canvas text-slate-300 border-gunmetal-border"
                    >
                      Also {row.codeshares.slice(0, 2).join(', ')}
                      {row.codeshares.length > 2 ? ` +${row.codeshares.length - 2}` : ''}
                    </span>
                  )}
                </div>
              )}

              {row.flightNumber && (onWatchFlight || onIgnoreFlight) && (
                <div className="flex items-center gap-2 pt-1">
                  {canWatchFlight && onWatchFlight && (
                    <button
                      type="button"
                      onClick={() =>
                        onWatchFlight({
                          airline: row.airline,
                          flightNumber: row.flightNumber!,
                          price: row.currentLowestPrice,
                          ...buildPairedFlightFields(row.itinerary),
                          origin: row.origin || origRaw || undefined,
                          destination: row.destination || destRaw || undefined,
                        })
                      }
                      className="flex-1 min-h-[44px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5 text-sky-400" />
                      <span>Watch {row.airline} {row.flightNumber}</span>
                    </button>
                  )}
                  {onIgnoreFlight && (
                    <button
                      type="button"
                      onClick={() =>
                        onIgnoreFlight({
                          airline: row.airline,
                          flightNumber: row.flightNumber!,
                          origin: row.origin || origRaw || null,
                          destination: row.destination || destRaw || null,
                        })
                      }
                      className="min-h-[44px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-amber-950/40 border border-gunmetal-border hover:border-amber-800/60 text-xs font-semibold text-gunmetal-muted hover:text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                      <span>Ignore</span>
                    </button>
                  )}
                </div>
              )}

              {row.departures && row.departures.length > 1 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleExpand(row.airline)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-sky-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>
                      {isExpanded
                        ? `Hide ${row.departures.length - 1} Additional Departure${row.departures.length - 1 > 1 ? 's' : ''}`
                        : `View All ${row.departures.length} Departures`}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                  </button>

                  {isExpanded && (
                    <div className="mt-2 space-y-2 pl-2.5 border-l-2 border-gunmetal-border">
                      {row.departures.slice(1).map((dep, dIdx) => (
                        <div
                          key={`${row.airline}-mobile-dep-${dIdx}`}
                          className="p-2.5 rounded bg-gunmetal-canvas/70 border border-gunmetal-border/60 text-xs space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono font-semibold text-slate-200 block">{dep.flightIdentifier}</span>
                              {!hasReturnSlice(dep.itinerary) && dep.scheduleDetail && (
                                <span className="text-[10px] text-gunmetal-muted block mt-0.5">{dep.scheduleDetail}</span>
                              )}
                            </div>
                            <div className="text-right font-mono flex-shrink-0">
                              <span className="font-bold text-slate-200 block">{formatCurrency(dep.price, currency)}</span>
                              <GroupTotal price={dep.price} passengers={passengers} currency={currency} className="block" />
                              <span className="text-[10px] text-gunmetal-muted">
                                +{formatCurrency(dep.price - row.currentLowestPrice, currency)}
                              </span>
                            </div>
                          </div>

                          <RoundTripSlices itinerary={dep.itinerary} {...roundTrip} />

                          {dep.flightNumber && (onWatchFlight || onIgnoreFlight) && (
                            <div className="flex items-center gap-2 pt-1 border-t border-gunmetal-border/50">
                              {canWatchFlight && onWatchFlight && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onWatchFlight({
                                      airline: row.airline,
                                      flightNumber: dep.flightNumber!,
                                      price: dep.price,
                                      ...buildPairedFlightFields(dep.itinerary),
                                      origin: dep.origin,
                                      destination: dep.destination,
                                    })
                                  }
                                  className="flex-1 min-h-[44px] px-2.5 py-1 rounded bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Compass className="w-3.5 h-3.5 text-sky-400" />
                                  <span>Watch</span>
                                </button>
                              )}
                              {onIgnoreFlight && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onIgnoreFlight({
                                      airline: row.airline,
                                      flightNumber: dep.flightNumber!,
                                      origin: dep.origin || null,
                                      destination: dep.destination || null,
                                    })
                                  }
                                  className="min-h-[44px] px-2.5 py-1 rounded bg-gunmetal-card hover:bg-amber-950/40 border border-gunmetal-border hover:border-amber-800/60 text-xs font-semibold text-gunmetal-muted hover:text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Ignore</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}