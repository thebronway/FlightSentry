'use client';

import { Compass, ShoppingBag } from 'lucide-react';
import { RouteItinerary } from '@/types';
import { buildPairedFlightFields, getUntrackableTripReason } from '../convertModal/convertFlightDetails';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';

export type PickFlightHandler = (candidate: ConvertPreselectedCandidate, mode: 'booked' | 'flight_watch') => void;

interface Props {
  airline: string;
  flightNumber: string;
  price: number;
  origin?: string;
  destination?: string;
  itinerary?: RouteItinerary | null;
  disabled?: boolean;
  buttonClassName: string;
  onPick: PickFlightHandler;
}

/** Watch and Booked actions for one listed flight. */
export default function PickFlightButtons({ itinerary, disabled = false, buttonClassName, onPick, ...flight }: Props) {
  const blockedReason = getUntrackableTripReason(itinerary);
  if (blockedReason) {
    return <span className="text-[11px] text-amber-300 whitespace-normal text-left max-w-[12rem]">{blockedReason}</span>;
  }
  const candidate: ConvertPreselectedCandidate = { ...flight, ...buildPairedFlightFields(itinerary), itinerary };
  const label = `${flight.airline} ${flight.flightNumber}`;

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPick(candidate, 'flight_watch')}
        title={`Watch ${label} and keep monitoring the route`}
        className={buttonClassName}
      >
        <Compass className="w-3 h-3 text-sky-400" />
        <span>Watch</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPick(candidate, 'booked')}
        title={`I bought ${label}`}
        className={buttonClassName}
      >
        <ShoppingBag className="w-3 h-3 text-emerald-400" />
        <span>Booked</span>
      </button>
    </>
  );
}
