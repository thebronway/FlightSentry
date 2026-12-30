'use client';

import { ArrowLeftRight } from 'lucide-react';
import type { TrackedFlightLeg } from '@/types';
import type { ItineraryType } from './useFlightModalState';
import ItineraryStructureToggle from './ItineraryStructureToggle';
import ConnectingLegsSection from './ConnectingLegsSection';
import ScheduledTimesCollapse from './ScheduledTimesCollapse';
import AirlineTagInput from '../common/AirlineTagInput';
import ReturnAirportFields from '../common/ReturnAirportFields';

interface Props {
  itineraryType: ItineraryType;
  origin: string;
  destination: string;
  returnOrigin: string;
  returnDestination: string;
  singleAirportOnly: boolean;
  returnDate: string;
  minReturnDate: string;
  returnAirline: string;
  returnFlightNumber: string;
  returnLegs: TrackedFlightLeg[];
  returnDepartureTime: string;
  returnArrivalTime: string;
  returnArrivalDayOffset: number;
  showLegPnr?: boolean;
  onItineraryTypeChange: (type: ItineraryType) => void;
  onReturnDateChange: (val: string) => void;
  onReturnAirportsChange: (updates: { returnOrigin?: string; returnDestination?: string }) => void;
  onReturnAirlineChange: (val: string) => void;
  onReturnAirlineDraftChange?: (draft: string) => void;
  onReturnFlightNumberChange: (val: string) => void;
  onReturnDepartureTimeChange: (val: string) => void;
  onReturnArrivalTimeChange: (val: string) => void;
  onReturnArrivalDayOffsetChange: (val: number) => void;
  onAddReturnLeg: () => void;
  onUpdateReturnLeg: (index: number, patch: Partial<TrackedFlightLeg>) => void;
  onRemoveReturnLeg: (index: number) => void;
}

export default function ReturnFlightSection({
  itineraryType,
  origin,
  destination,
  returnOrigin,
  returnDestination,
  singleAirportOnly,
  returnDate,
  minReturnDate,
  returnAirline,
  returnFlightNumber,
  returnLegs,
  returnDepartureTime,
  returnArrivalTime,
  returnArrivalDayOffset,
  showLegPnr = false,
  onItineraryTypeChange,
  onReturnDateChange,
  onReturnAirportsChange,
  onReturnAirlineChange,
  onReturnAirlineDraftChange,
  onReturnFlightNumberChange,
  onReturnDepartureTimeChange,
  onReturnArrivalTimeChange,
  onReturnArrivalDayOffsetChange,
  onAddReturnLeg,
  onUpdateReturnLeg,
  onRemoveReturnLeg,
}: Props) {
  const isMultiLeg = itineraryType === 'layover' || returnLegs.length >= 2;

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
          <span>Return Flight Details</span>
        </label>
        <span className="text-[11px] text-gunmetal-muted">
          Paired return leg for combined round-trip pricing
        </span>
      </div>

      <ItineraryStructureToggle
        value={isMultiLeg ? 'layover' : 'nonstop'}
        onChange={onItineraryTypeChange}
        ariaLabel="Return itinerary structure"
      />

      {isMultiLeg ? (
        <div className="space-y-4">
          <div className="max-w-sm">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Return Date *
            </label>
            <input
              required
              type="date"
              min={minReturnDate}
              value={returnDate}
              onChange={(e) => onReturnDateChange(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
            />
          </div>

          <ConnectingLegsSection
            legs={returnLegs}
            departureDate={returnDate}
            showLegPnr={showLegPnr}
            onUpdateLeg={onUpdateReturnLeg}
            onAddLeg={onAddReturnLeg}
            onRemoveLeg={onRemoveReturnLeg}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Return Carrier *
            </label>
            <AirlineTagInput
              value={returnAirline}
              onChange={onReturnAirlineChange}
              onDraftChange={onReturnAirlineDraftChange}
              maxTags={1}
              placeholder="e.g. BA, DL"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Return Flight # *
            </label>
            <input
              required
              pattern="\d+"
              placeholder="e.g. 177"
              value={returnFlightNumber}
              onChange={(e) => onReturnFlightNumberChange(e.target.value.replace(/\D/g, ''))}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Return Date *
            </label>
            <input
              required
              type="date"
              min={minReturnDate}
              value={returnDate}
              onChange={(e) => onReturnDateChange(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
            />
          </div>
        </div>
      )}

      {!isMultiLeg && (
        <ReturnAirportFields
          idPrefix="return-flight"
          origin={origin}
          destination={destination}
          returnOrigin={returnOrigin}
          returnDestination={returnDestination}
          singleAirportOnly={singleAirportOnly}
          onChange={onReturnAirportsChange}
        />
      )}

      <ScheduledTimesCollapse
        isMultiLeg={isMultiLeg}
        departureTime={returnDepartureTime}
        arrivalTime={returnArrivalTime}
        arrivalDayOffset={returnArrivalDayOffset}
        onDepartureTimeChange={onReturnDepartureTimeChange}
        onArrivalTimeChange={onReturnArrivalTimeChange}
        onArrivalDayOffsetChange={onReturnArrivalDayOffsetChange}
      />
    </div>
  );
}