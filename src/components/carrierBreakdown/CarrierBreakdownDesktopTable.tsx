'use client';

import { Fragment } from 'react';
import { IgnoredItineraryRule } from '@/types';
import { CarrierMatrixRow } from '@/utils/routeIntelligence';
import { formatCurrency } from '@/utils/format';
import { hasReturnSlice } from '@/utils/itinerarySlices';
import { Minus, Award, ChevronDown, ChevronsUpDown, ArrowUp, ArrowDown, Compass, EyeOff } from 'lucide-react';
import RoutePairPills from '../common/RoutePairPills';
import ScraperEngineTag from '../common/ScraperEngineTag';
import GroupTotal from '../common/GroupTotal';
import RoundTripSlices, { RoundTripContext } from '../common/RoundTripSlices';
import { buildPairedFlightFields } from '../convertModal/convertFlightDetails';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';
import type { CarrierSortField, CarrierSortOrder } from './CarrierBreakdownMobileCards';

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

export default function CarrierBreakdownDesktopTable({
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
  const showActionsCol = Boolean(onWatchFlight || onIgnoreFlight);
  return (
    <div className="hidden md:block border border-gunmetal-border rounded-lg bg-gunmetal-card/80 overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-gunmetal-border bg-gunmetal-canvas/60 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
              <th
                onClick={() => onSort('airline')}
                className="py-2.5 px-3.5 cursor-pointer hover:text-slate-200 transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <span>Airline</span>
                  {sortField === 'airline' ? (
                    sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-sky-400" /> : <ArrowDown className="w-3 h-3 text-sky-400" />
                  ) : (
                    <ChevronsUpDown className="w-3 h-3 text-gunmetal-muted" />
                  )}
                </div>
              </th>
              <th className="py-2.5 px-3.5">Best Flight & Schedule</th>
              <th
                onClick={() => onSort('price')}
                className="py-2.5 px-3.5 cursor-pointer hover:text-slate-200 transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <span>Current Lowest</span>
                  {sortField === 'price' ? (
                    sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-sky-400" /> : <ArrowDown className="w-3 h-3 text-sky-400" />
                  ) : (
                    <ChevronsUpDown className="w-3 h-3 text-gunmetal-muted" />
                  )}
                </div>
              </th>
              <th className="py-2.5 px-3.5">Historical Range</th>
              <th className="py-2.5 px-3.5 text-right">Recent Trend</th>
              {showActionsCol && (
                <th className="py-2.5 px-3.5 text-right">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gunmetal-border/70">
            {sortedRows.map((row: CarrierMatrixRow) => (
              <Fragment key={row.airline}>
                <tr
                  className={`hover:bg-gunmetal-canvas/60 transition-colors ${
                    row.isRouteFloor ? 'bg-emerald-950/15' : ''
                  }`}
                >
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full flex-shrink-0 ring-2 ring-black/40"
                        style={{ backgroundColor: row.color }}
                      />
                      <div>
                        <span className="font-bold text-slate-100 block">{row.airline}</span>
                        <span className="text-[11px] text-gunmetal-muted block">{row.airlineName}</span>
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-3.5">
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <span className="font-bold text-slate-100 font-mono">
                        {row.flightIdentifier || row.airline}
                      </span>
                      {row.route && (() => {
                        const [origRaw, destRaw] = row.route.split('→').map((s) => s.trim());
                        return origRaw && destRaw ? (
                          <RoutePairPills origin={origRaw} destination={destRaw} size="xs" showTooltip={false} />
                        ) : null;
                      })()}
                      {row.departures && row.departures.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onToggleExpand(row.airline)}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gunmetal-canvas text-sky-400 hover:text-sky-300 border border-gunmetal-border hover:border-slate-500 transition-colors cursor-pointer"
                        >
                          <span>{row.departures.length} departures</span>
                          <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${expandedAirlines[row.airline] ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                    </div>
                    <RoundTripSlices itinerary={row.itinerary} {...roundTrip} className="mt-1" />
                    {!hasReturnSlice(row.itinerary) && row.scheduleDetail && (
                      <div className="text-[11px] text-gunmetal-muted mt-0.5 whitespace-nowrap">
                        {row.scheduleDetail}
                      </div>
                    )}
                    {(row.provider || row.bookingProvider || (!hasReturnSlice(row.itinerary) && row.codeshares && row.codeshares.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <ScraperEngineTag engine={row.provider} size="xs" align="left" />
                        {row.bookingProvider && (
                          <span
                            title={
                              row.bookingProviderTier === 'airlines'
                                ? `Priced directly by airline (${row.bookingProvider})`
                                : `Priced via online travel agency (${row.bookingProvider})`
                            }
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
                  </td>

                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm text-slate-100 font-mono">
                        {formatCurrency(row.currentLowestPrice, currency)}
                        <GroupTotal price={row.currentLowestPrice} passengers={passengers} currency={currency} className="block" />
                      </span>
                      {row.isRouteFloor && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800/60 uppercase tracking-wider">
                          <Award className="w-3 h-3" /> Route Floor
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-3.5 whitespace-nowrap font-mono text-xs">
                    <span className="text-emerald-400 font-semibold">
                      {formatCurrency(row.allTimeLow, currency)}
                    </span>
                    <span className="text-gunmetal-muted mx-1.5">–</span>
                    <span className="text-slate-400 font-medium">
                      {formatCurrency(row.allTimeHigh, currency)}
                    </span>
                  </td>

                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    {row.deltaStatus === 'dropped' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded">
                        ▼ {formatCurrency(Math.abs(row.priceDelta), currency)}
                      </span>
                    ) : row.deltaStatus === 'risen' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-400 bg-rose-950/40 border border-rose-800/40 px-2 py-0.5 rounded">
                        ▲ {formatCurrency(row.priceDelta, currency)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-gunmetal-canvas px-2 py-0.5 rounded border border-gunmetal-border">
                        <Minus className="w-3 h-3 text-gunmetal-muted" />
                        Steady
                      </span>
                    )}
                  </td>

                  {showActionsCol && (
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {row.flightNumber ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canWatchFlight && onWatchFlight && (
                            <button
                              type="button"
                              onClick={() =>
                                onWatchFlight({
                                  airline: row.airline,
                                  flightNumber: row.flightNumber!,
                                  price: row.currentLowestPrice,
                                  ...buildPairedFlightFields(row.itinerary),
                                  origin: row.origin,
                                  destination: row.destination,
                                })
                              }
                              title={`Pin ${row.airline} ${row.flightNumber} upfront while keeping route monitoring`}
                              className="min-h-[32px] px-2.5 py-1 rounded bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-[11px] font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Compass className="w-3 h-3 text-sky-400" />
                              <span>Watch</span>
                            </button>
                          )}
                          {onIgnoreFlight && (
                            <button
                              type="button"
                              onClick={() =>
                                onIgnoreFlight({
                                  airline: row.airline,
                                  flightNumber: row.flightNumber!,
                                  origin: row.origin || null,
                                  destination: row.destination || null,
                                })
                              }
                              title={`Ignore ${row.airline} ${row.flightNumber}${row.origin ? ` from ${row.origin}` : ''} across alerts, cards & charts`}
                              className="min-h-[32px] px-2.5 py-1 rounded bg-gunmetal-canvas hover:bg-amber-950/40 border border-gunmetal-border hover:border-amber-800/60 text-[11px] font-semibold text-gunmetal-muted hover:text-amber-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <EyeOff className="w-3 h-3 text-amber-400" />
                              <span>Ignore</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-gunmetal-muted text-[11px]">—</span>
                      )}
                    </td>
                  )}
                </tr>

                {expandedAirlines[row.airline] && row.departures && row.departures.length > 1 && (
                  row.departures.slice(1).map((dep, dIdx) => (
                    <tr
                      key={`${row.airline}-dep-${dIdx}`}
                      className="bg-gunmetal-canvas/40 border-b border-gunmetal-border/50 text-[11px]"
                    >
                      <td className="py-2 pl-9 pr-3.5 text-gunmetal-muted font-mono">
                        <span className="text-slate-500 mr-1.5">└</span>
                        Departure #{dIdx + 2}
                      </td>
                      <td className="py-2 px-3.5">
                        <div className="flex items-center gap-1.5 font-mono">
                          <span className="font-semibold text-slate-200">{dep.flightIdentifier}</span>
                          {dep.route && (() => {
                            const [origRaw, destRaw] = dep.route.split('→').map((s) => s.trim());
                            return origRaw && destRaw ? (
                              <RoutePairPills origin={origRaw} destination={destRaw} size="xs" showTooltip={false} />
                            ) : null;
                          })()}
                        </div>
                        <RoundTripSlices itinerary={dep.itinerary} {...roundTrip} className="mt-1" />
                        {!hasReturnSlice(dep.itinerary) && dep.scheduleDetail && (
                          <div className="text-[10px] text-gunmetal-muted mt-0.5">{dep.scheduleDetail}</div>
                        )}
                        {(dep.provider || dep.bookingProvider || (!hasReturnSlice(dep.itinerary) && dep.codeshares && dep.codeshares.length > 0)) && (
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <ScraperEngineTag engine={dep.provider} size="xs" align="left" />
                            {dep.bookingProvider && (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                  dep.bookingProviderTier === 'airlines'
                                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50'
                                    : 'bg-amber-950/50 text-amber-300 border-amber-800/50'
                                }`}
                              >
                                {dep.bookingProviderTier === 'airlines' ? 'Airline' : 'OTA'}: {dep.bookingProvider}
                              </span>
                            )}
                            {!hasReturnSlice(dep.itinerary) && dep.codeshares && dep.codeshares.length > 0 && (
                              <span
                                title={`Also marketed as: ${dep.codeshares.join(', ')}`}
                                className="px-1.5 py-0.5 rounded border text-[10px] font-mono bg-gunmetal-card text-slate-300 border-gunmetal-border"
                              >
                                Also {dep.codeshares.slice(0, 2).join(', ')}
                                {dep.codeshares.length > 2 ? ` +${dep.codeshares.length - 2}` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3.5 font-mono">
                        <span className="font-semibold text-slate-200">{formatCurrency(dep.price, currency)}</span>
                        <span className="text-gunmetal-muted text-[10px] ml-1.5">
                          (+{formatCurrency(dep.price - row.currentLowestPrice, currency)})
                        </span>
                        <GroupTotal price={dep.price} passengers={passengers} currency={currency} className="block" />
                      </td>
                      <td className="py-2 px-3.5 text-gunmetal-muted font-mono text-[10px]">—</td>
                      <td className="py-2 px-3.5 text-right text-gunmetal-muted font-mono text-[10px]">—</td>
                      {showActionsCol && (
                        <td className="py-2 px-3.5 text-right whitespace-nowrap">
                          {dep.flightNumber ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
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
                                  title={`Pin ${row.airline} ${dep.flightNumber} upfront`}
                                  className="min-h-[28px] px-2 py-0.5 rounded bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-[10px] font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Compass className="w-3 h-3 text-sky-400" />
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
                                  title={`Ignore ${row.airline} ${dep.flightNumber}${dep.origin ? ` from ${dep.origin}` : ''}`}
                                  className="min-h-[28px] px-2 py-0.5 rounded bg-gunmetal-card hover:bg-amber-950/40 border border-gunmetal-border hover:border-amber-800/60 text-[10px] font-semibold text-gunmetal-muted hover:text-amber-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <EyeOff className="w-3 h-3 text-amber-400" />
                                  <span>Ignore</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-gunmetal-muted text-[10px]">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}