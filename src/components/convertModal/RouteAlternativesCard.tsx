'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Flight } from '@/types';
import AirlineTagInput from '../common/AirlineTagInput';
import RouteCorridorCoLocationSection from '../flightModal/RouteCorridorCoLocationSection';
import SearchPreferencesSection from '../flightModal/SearchPreferencesSection';
import type { ConvertFlightState } from './useConvertFlightState';

interface Props {
  flight: Flight;
  state: ConvertFlightState;
}

export default function RouteAlternativesCard({ flight, state }: Props) {
  const [showFilters, setShowFilters] = useState(false);
  const { monitorRouteAlternatives } = state;

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <label className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2.5 cursor-pointer select-none min-w-0">
          <input
            type="checkbox"
            checked={monitorRouteAlternatives}
            onChange={(e) => state.setMonitorRouteAlternatives(e.target.checked)}
            className="w-4 h-4 accent-slate-500 rounded flex-shrink-0 cursor-pointer"
          />
          <span>
            <span className="text-sm font-semibold text-slate-200 block">Also Monitor Route Alternatives</span>
            <span className="text-xs text-gunmetal-muted block">
              Keep watching other flights on {state.origin || flight.origin} → {state.destination || flight.destination}.
            </span>
          </span>
        </label>
        {monitorRouteAlternatives && (
          <button
            type="button"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((prev) => !prev)}
            className="min-h-[44px] sm:min-h-[36px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
          >
            <span>{showFilters ? 'Hide Filters' : 'Change Filters'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {monitorRouteAlternatives && showFilters && (
        <div className="pt-3 border-t border-gunmetal-border/70 space-y-4">
          <RouteCorridorCoLocationSection
            origin={state.origin}
            destination={state.destination}
            physicalOrigin={flight.origin}
            physicalDestination={flight.destination}
            onScopeChange={updates => {
              if (updates.origin !== undefined) state.setOrigin(updates.origin);
              if (updates.destination !== undefined) state.setDestination(updates.destination);
            }}
          />

          <p className="text-[11px] text-emerald-300/90 font-medium">
            These filters are copied from your watch and apply to the other flights only.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Route Airline Inclusions (Optional)
              </label>
              <AirlineTagInput
                value={state.includedAirlines}
                onChange={state.setIncludedAirlines}
                placeholder="e.g. DL, AA (type & press space or comma)"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Route Airline Exclusions (Optional)
              </label>
              <AirlineTagInput
                value={state.excludedAirlines}
                onChange={state.setExcludedAirlines}
                placeholder="e.g. NK, F9 (type & press space or comma)"
              />
            </div>
          </div>

          <SearchPreferencesSection
            earliestDeparture={state.earliestDeparture}
            latestDeparture={state.latestDeparture}
            noRedeye={state.noRedeye}
            maxStops={state.maxStops}
            maxLayoverMinutes={state.maxLayoverMinutes}
            excludedConnectingAirports={state.excludedConnectingAirports}
            maxTotalDurationMinutes={state.maxTotalDurationMinutes}
            onEarliestChange={state.setEarliestDeparture}
            onLatestChange={state.setLatestDeparture}
            onNoRedeyeChange={state.setNoRedeye}
            onMaxStopsChange={state.setMaxStops}
            onMaxLayoverChange={state.setMaxLayoverMinutes}
            onExcludedConnectingAirportsChange={state.setExcludedConnectingAirports}
            onMaxTotalDurationChange={state.setMaxTotalDurationMinutes}
          />
        </div>
      )}
    </div>
  );
}
