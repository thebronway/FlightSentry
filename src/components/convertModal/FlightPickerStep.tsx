'use client';

import { ArrowRight, Pencil, Search } from 'lucide-react';
import { Flight, TimeFormat } from '@/types';
import { formatShortFlexDate } from '@/utils/flexDates';
import { formatCurrency } from '@/utils/format';
import GroupTotal from '../common/GroupTotal';
import TripDetails from '../common/TripDetails';
import SettingsSelect from '../settings/shared/SettingsSelect';
import { filterCandidates, PickerFilters, PickerSort, StopsFilter } from './flightPicker';
import type { ConvertCandidateFlight } from './monitoredCandidates';

interface Props {
  heading: string;
  flight: Flight;
  candidates: ConvertCandidateFlight[];
  selectedKey: string | null;
  currency: string;
  timeFormat: TimeFormat;
  /** Dates of a flexible watch; empty for a fixed date */
  flexDates: string[];
  filters: PickerFilters;
  onFiltersChange: (filters: PickerFilters) => void;
  onSelect: (candidate: ConvertCandidateFlight) => void;
  onEnterManually: () => void;
}

const STOP_FILTERS: Array<{ value: StopsFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'nonstop', label: 'Nonstop' },
  { value: 'one', label: '1 Stop' },
  { value: 'multiple', label: '2+' },
];

export default function FlightPickerStep({
  heading,
  flight,
  candidates,
  selectedKey,
  currency,
  timeFormat,
  flexDates,
  filters,
  onFiltersChange,
  onSelect,
  onEnterManually,
}: Props) {
  const visible = filterCandidates(candidates, filters);
  const update = (patch: Partial<PickerFilters>) => onFiltersChange({ ...filters, ...patch });

  return (
    <div className="space-y-3.5">
      <h3 className="text-sm font-semibold text-slate-200">{heading}</h3>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gunmetal-muted pointer-events-none" />
        <input
          type="search"
          value={filters.query}
          onChange={(e) => update({ query: e.target.value })}
          placeholder="Airline, flight number or airport"
          aria-label="Search flights"
          className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Stops"
          className="flex w-full sm:w-auto items-center gap-0.5 p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border"
        >
          {STOP_FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filters.stops === value}
              onClick={() => update({ stops: value })}
              className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                filters.stops === value
                  ? 'bg-gunmetal-border border-slate-500 text-slate-100 shadow-sm'
                  : 'border-transparent text-gunmetal-muted hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {flexDates.length > 1 && (
          <SettingsSelect
            compactDesktop
            wrapperClassName="flex-1 sm:flex-none"
            aria-label="Departure date"
            value={filters.date}
            onChange={(e) => update({ date: e.target.value })}
          >
            <option value="all">All dates</option>
            {flexDates.map((date) => (
              <option key={date} value={date}>{formatShortFlexDate(date, { includeWeekday: true })}</option>
            ))}
          </SettingsSelect>
        )}
        <SettingsSelect
          compactDesktop
          wrapperClassName="flex-1 sm:flex-none"
          aria-label="Sort flights"
          value={filters.sort}
          onChange={(e) => update({ sort: e.target.value as PickerSort })}
        >
          <option value="price">Lowest price</option>
          <option value="departure">Departure time</option>
          <option value="duration">Shortest trip</option>
        </SettingsSelect>
        <span aria-live="polite" className="w-full sm:w-auto sm:ml-auto text-[11px] text-gunmetal-muted">
          {visible.length} of {candidates.length} flights from the latest check
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="p-5 rounded-lg border border-gunmetal-border bg-gunmetal-canvas/50 text-sm text-gunmetal-muted text-center">
          No flights match. Try fewer words or another filter.
        </p>
      ) : (
        <ul className="divide-y divide-gunmetal-border/60 border border-gunmetal-border rounded-lg bg-gunmetal-canvas/50 overflow-hidden">
          {visible.map((candidate) => {
            const { itinerary, blockedReason, key } = candidate;
            return (
              <li key={key}>
                <button
                  type="button"
                  disabled={Boolean(blockedReason)}
                  aria-current={selectedKey === key || undefined}
                  onClick={() => onSelect(candidate)}
                  className={`w-full p-3 sm:px-4 text-left flex items-start justify-between gap-3 transition-colors cursor-pointer disabled:cursor-not-allowed enabled:hover:bg-gunmetal-border/50 ${
                    selectedKey === key ? 'bg-gunmetal-border/60 border-l-2 border-l-slate-400' : ''
                  }`}
                >
                  <span className={`block min-w-0 ${blockedReason ? 'opacity-70' : ''}`}>
                    <TripDetails
                      itinerary={itinerary}
                      departureDate={flight.departureDate}
                      returnDate={flight.returnDate}
                      timeFormat={timeFormat}
                      includeNonstop
                      showDate={flexDates.length > 1}
                    />
                    {itinerary.bookingProvider && itinerary.bookingProviderTier !== 'airlines' && (
                      <span className="mt-1 inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-amber-950/50 text-amber-300 border-amber-800/50">
                        OTA: {itinerary.bookingProvider}
                      </span>
                    )}
                    {blockedReason && <span className="block mt-1 text-[11px] text-amber-300">{blockedReason}</span>}
                  </span>
                  <span className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-right">
                      <span className="block font-black text-sm text-slate-100 font-mono">
                        {formatCurrency(candidate.price, currency)}
                      </span>
                      <GroupTotal price={candidate.price} passengers={flight.passengers} currency={currency} />
                    </span>
                    {!blockedReason && <ArrowRight className="w-4 h-4 text-gunmetal-muted" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={onEnterManually}
        className="w-full min-h-[44px] px-4 py-2 rounded-lg border border-dashed border-gunmetal-border hover:border-slate-500 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <Pencil className="w-3.5 h-3.5" />
        <span>Not listed? Enter it myself</span>
      </button>
    </div>
  );
}
