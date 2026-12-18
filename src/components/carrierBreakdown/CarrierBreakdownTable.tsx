'use client';

import { useEffect, useMemo, useState } from 'react';
import { PriceHistory, Flight, IgnoredItineraryRule, TimeFormat } from '@/types';
import { computeCarrierMatrix } from '@/utils/routeIntelligence';
import { filterHistoryForRoundTrip, RoundTripSelection } from '@/utils/roundTripPairs';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';
import CarrierBreakdownMobileCards, { CarrierSortField, CarrierSortOrder } from './CarrierBreakdownMobileCards';
import CarrierBreakdownDesktopTable from './CarrierBreakdownDesktopTable';

interface Props {
  history: PriceHistory[];
  flight?: Flight | null;
  timeFormat?: TimeFormat;
  canWatchFlight?: boolean;
  roundTripSelection?: RoundTripSelection | null;
  onIgnoreFlight?: (rule: Partial<IgnoredItineraryRule>) => void;
  onWatchFlight?: (candidate: ConvertPreselectedCandidate) => void;
}

export default function CarrierBreakdownTable({
  history,
  flight,
  timeFormat = '12h',
  canWatchFlight = false,
  roundTripSelection = null,
  onIgnoreFlight,
  onWatchFlight,
}: Props) {
  const defaultRoute = flight?.origin && flight?.destination ? `${flight.origin} → ${flight.destination}` : undefined;
  const routeRows = useMemo(
    () =>
      computeCarrierMatrix(
        history,
        defaultRoute,
        flight?.ignoredItineraries,
        timeFormat,
        flight?.departureDate
      ),
    [history, defaultRoute, flight?.ignoredItineraries, timeFormat, flight?.departureDate]
  );
  const rows = useMemo(() => {
    if (!roundTripSelection) return routeRows;
    const routeFloor = Math.min(...routeRows.map((r) => r.currentLowestPrice));
    return computeCarrierMatrix(
      filterHistoryForRoundTrip(history, roundTripSelection),
      defaultRoute,
      flight?.ignoredItineraries,
      timeFormat,
      flight?.departureDate
    )
      // Only carriers selling the chosen pair right now; the floor badge still refers to the whole route
      .filter((r) => r.departures)
      .map((r) => ({ ...r, isRouteFloor: r.currentLowestPrice <= routeFloor }));
  }, [routeRows, roundTripSelection, history, defaultRoute, flight?.ignoredItineraries, timeFormat, flight?.departureDate]);
  const roundTrip = { departureDate: flight?.departureDate, returnDate: flight?.returnDate, timeFormat };
  const [expandOverrides, setExpandOverrides] = useState<Record<string, boolean>>({});
  const [sortField, setSortField] = useState<CarrierSortField>('price');
  const [sortOrder, setSortOrder] = useState<CarrierSortOrder>('asc');

  useEffect(() => {
    setExpandOverrides({});
  }, [roundTripSelection]);

  // A picked flight is already a short list, so its pairs start expanded
  const expandedAirlines: Record<string, boolean> = {};
  rows.forEach((r) => {
    expandedAirlines[r.airline] = expandOverrides[r.airline] ?? Boolean(roundTripSelection);
  });
  const allExpanded = rows.every((r) => expandedAirlines[r.airline] || (r.departures?.length ?? 0) <= 1);

  const toggleExpand = (carrierCode: string) => {
    setExpandOverrides((prev) => ({
      ...prev,
      [carrierCode]: !expandedAirlines[carrierCode],
    }));
  };

  const toggleExpandAll = () => {
    const nextState = !allExpanded;
    const updated: Record<string, boolean> = {};
    rows.forEach((r) => {
      updated[r.airline] = nextState;
    });
    setExpandOverrides(updated);
  };

  const handleSort = (field: CarrierSortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const sortedRows = useMemo(() => {
    const list = [...rows];
    if (sortField === 'airline') {
      return list.sort((a, b) =>
        sortOrder === 'asc'
          ? a.airline.localeCompare(b.airline)
          : b.airline.localeCompare(a.airline)
      );
    }
    return list.sort((a, b) => {
      if (sortOrder === 'asc') {
        if (a.isRouteFloor && !b.isRouteFloor) return -1;
        if (!a.isRouteFloor && b.isRouteFloor) return 1;
        return a.currentLowestPrice - b.currentLowestPrice;
      }
      return b.currentLowestPrice - a.currentLowestPrice;
    });
  }, [rows, sortField, sortOrder]);

  const hasAnyMultiDepartures = useMemo(
    () => rows.some((r) => r.departures && r.departures.length > 1),
    [rows]
  );

  if (rows.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Carrier Breakdown
          </h3>
          {hasAnyMultiDepartures && (
            <button
              type="button"
              onClick={toggleExpandAll}
              className="min-h-[44px] sm:min-h-0 px-2.5 sm:px-0 inline-flex items-center text-[11px] font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
            >
              {allExpanded ? 'Collapse All Departures' : 'Expand All Departures'}
            </button>
          )}
        </div>
        <span className="text-[11px] text-gunmetal-muted">
          Competitive route comparison across operating airlines
        </span>
      </div>

      <CarrierBreakdownMobileCards
        sortedRows={sortedRows}
        currency={flight?.currency}
        passengers={flight?.passengers}
        roundTrip={roundTrip}
        expandedAirlines={expandedAirlines}
        sortField={sortField}
        sortOrder={sortOrder}
        canWatchFlight={canWatchFlight}
        onSort={handleSort}
        onToggleExpand={toggleExpand}
        onIgnoreFlight={onIgnoreFlight}
        onWatchFlight={onWatchFlight}
      />

      <CarrierBreakdownDesktopTable
        sortedRows={sortedRows}
        currency={flight?.currency}
        passengers={flight?.passengers}
        roundTrip={roundTrip}
        expandedAirlines={expandedAirlines}
        sortField={sortField}
        sortOrder={sortOrder}
        canWatchFlight={canWatchFlight}
        onSort={handleSort}
        onToggleExpand={toggleExpand}
        onIgnoreFlight={onIgnoreFlight}
        onWatchFlight={onWatchFlight}
      />
    </div>
  );
}