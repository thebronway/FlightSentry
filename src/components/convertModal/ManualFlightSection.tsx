'use client';

import { Flight } from '@/types';
import { formatShortFlexDate } from '@/utils/flexDates';
import AirlineTagInput from '../common/AirlineTagInput';
import ConnectingLegsSection from '../flightModal/ConnectingLegsSection';
import ItineraryStructureToggle from '../flightModal/ItineraryStructureToggle';
import SettingsSelect from '../settings/shared/SettingsSelect';
import ConvertReturnSection from './ConvertReturnSection';
import type { ConvertFlightState } from './useConvertFlightState';

interface Props {
  flight: Flight;
  state: ConvertFlightState;
}

const LABEL_CLASS = 'block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5';

/** Typed flight details, for a flight the latest check does not list. */
export default function ManualFlightSection({ flight, state }: Props) {
  const { returnState, flexDates, departureDate } = state;

  return (
    <>
      <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Flight Details</span>
          {state.candidateFlights.length > 0 && (
            <button
              type="button"
              onClick={state.handleChangeFlight}
              className="min-h-[44px] sm:min-h-0 text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
            >
              Choose from the latest check
            </button>
          )}
        </div>

        {flexDates.length > 1 && (
          <div>
            <label htmlFor="convert-departure-date" className={LABEL_CLASS}>Departure Date *</label>
            <SettingsSelect
              id="convert-departure-date"
              compactDesktop
              value={departureDate}
              onChange={(e) => state.setDepartureDate(e.target.value)}
            >
              {flexDates.map((date) => (
                <option key={date} value={date}>{formatShortFlexDate(date, { includeWeekday: true })}</option>
              ))}
            </SettingsSelect>
          </div>
        )}

        <ItineraryStructureToggle
          value={state.itineraryType}
          onChange={state.handleItineraryTypeChange}
          ariaLabel="Flight itinerary structure"
        />

        {state.itineraryType === 'layover' ? (
          <ConnectingLegsSection
            legs={state.legs}
            departureDate={departureDate || flight.departureDate}
            onUpdateLeg={state.handleUpdateLeg}
            onAddLeg={state.handleAddLeg}
            onRemoveLeg={state.handleRemoveLeg}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={LABEL_CLASS}>Carrier *</label>
              <AirlineTagInput
                value={state.airline}
                onChange={state.setAirline}
                onDraftChange={state.setDraftAirline}
                maxTags={1}
                placeholder="e.g. DL or Delta"
              />
            </div>
            <div>
              <label htmlFor="convert-flight-number" className={LABEL_CLASS}>Flight Number *</label>
              <input
                id="convert-flight-number"
                required
                pattern="\d+"
                placeholder="e.g. 523"
                value={state.flightNumber}
                onChange={(e) => state.setFlightNumber(e.target.value.replace(/\D/g, ''))}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
          </div>
        )}
      </div>

      {returnState.isRoundTrip && flight.returnDate && (
        <ConvertReturnSection
          state={returnState}
          returnDate={flight.returnDate}
          origin={state.origin || flight.origin || ''}
          destination={state.destination || flight.destination || ''}
          singleAirportOnly={!state.monitorRouteAlternatives || state.isPoints}
        />
      )}
    </>
  );
}
