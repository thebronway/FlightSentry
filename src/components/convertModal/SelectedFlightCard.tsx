'use client';

import { Flight, RouteItinerary, TimeFormat } from '@/types';
import TripDetails from '../common/TripDetails';

interface Props {
  flight: Flight;
  itinerary: RouteItinerary;
  departureDate: string;
  timeFormat: TimeFormat;
  onChange: () => void;
}

export default function SelectedFlightCard({ flight, itinerary, departureDate, timeFormat, onChange }: Props) {
  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <span className="block text-xs font-semibold uppercase tracking-wider text-slate-300">Your Flight</span>
        <TripDetails
          itinerary={itinerary}
          departureDate={departureDate}
          returnDate={flight.returnDate}
          timeFormat={timeFormat}
          includeNonstop
          showDate
        />
      </div>
      <button
        type="button"
        onClick={onChange}
        className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white transition-colors flex-shrink-0 cursor-pointer"
      >
        Change
      </button>
    </div>
  );
}
