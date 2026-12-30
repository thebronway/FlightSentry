'use client';

import { ArrowLeftRight } from 'lucide-react';
import { formatShortFlexDate } from '@/utils/flexDates';
import AirlineTagInput from '../common/AirlineTagInput';
import ReturnAirportFields from '../common/ReturnAirportFields';
import ConnectingLegsSection from '../flightModal/ConnectingLegsSection';
import ItineraryStructureToggle from '../flightModal/ItineraryStructureToggle';
import type { ConvertReturnState } from './useConvertReturnState';

interface Props {
  state: ConvertReturnState;
  returnDate: string;
  origin: string;
  destination: string;
  singleAirportOnly: boolean;
}

const LABEL_CLASS = 'block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5';

export default function ConvertReturnSection({ state, returnDate, origin, destination, singleAirportOnly }: Props) {
  const { details } = state;

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
          <span>Return Flight Details</span>
        </span>
        <span className="text-[11px] font-mono text-gunmetal-muted">
          {formatShortFlexDate(returnDate, { includeWeekday: true })}
        </span>
      </div>

      <ItineraryStructureToggle
        value={details.itineraryType}
        onChange={state.setItineraryType}
        ariaLabel="Return itinerary structure"
      />

      {details.itineraryType === 'layover' ? (
        <ConnectingLegsSection
          legs={details.legs}
          departureDate={returnDate}
          onUpdateLeg={state.updateLeg}
          onAddLeg={state.addLeg}
          onRemoveLeg={state.removeLeg}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className={LABEL_CLASS}>Return Carrier *</label>
            <AirlineTagInput
              value={details.airline}
              onChange={state.setAirline}
              onDraftChange={state.setDraftAirline}
              maxTags={1}
              placeholder="e.g. DL or Delta"
            />
          </div>
          <div>
            <label htmlFor="convert-return-flight-number" className={LABEL_CLASS}>
              Return Flight Number *
            </label>
            <input
              id="convert-return-flight-number"
              required
              pattern="\d+"
              placeholder="e.g. 524"
              value={details.flightNumber}
              onChange={(e) => state.setFlightNumber(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
            />
          </div>
        </div>
      )}

      {details.itineraryType === 'nonstop' && (
        <ReturnAirportFields
          idPrefix="convert"
          origin={origin}
          destination={destination}
          returnOrigin={details.returnOrigin}
          returnDestination={details.returnDestination}
          singleAirportOnly={singleAirportOnly}
          onChange={state.setReturnAirports}
        />
      )}
    </div>
  );
}
