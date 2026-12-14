'use client';

import { useState } from 'react';
import { Flight, Settings } from '@/types';
import FlightCard from '../flightCardShared/FlightCard';
import CondensedTableHeader from './CondensedTableHeader';
import CondensedFlightRow from './CondensedFlightRow';

interface Props {
  flights: Flight[];
  settings?: Settings | null;
  onRefresh: () => void;
  onActionError?: (message: string) => void;
  onActionWarning?: (message: string) => void;
  onShowHistory: (flight: Flight) => void;
  onEdit: (flight: Flight) => void;
  onConvertToBooked?: (flight: Flight) => void;
  onOpenManualCheck?: (flight: Flight) => void;
  onRebook?: (flight: Flight) => void;
  onDelete: (flight: Flight) => void;
}

export default function FlightCardCondensed({
  flights,
  settings,
  onRefresh,
  onActionError,
  onActionWarning,
  onShowHistory,
  onEdit,
  onConvertToBooked,
  onOpenManualCheck,
  onRebook,
  onDelete,
}: Props) {
  const [hoveredHistoryFlightId, setHoveredHistoryFlightId] = useState<number | null>(null);

  return (
    <>
      {/* Responsive Card Grid Fallback (< 1280px) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 xl:hidden">
        {flights.map(flight => (
          <FlightCard
            key={flight.id}
            flight={flight}
            settings={settings}
            onRefresh={onRefresh}
            onActionError={onActionError}
            onActionWarning={onActionWarning}
            onShowHistory={onShowHistory}
            onEdit={onEdit}
            onConvertToBooked={onConvertToBooked}
            onOpenManualCheck={onOpenManualCheck}
            onRebook={onRebook}
            onDelete={onDelete}
          />
        ))}
      </div>

      {/* Desktop Condensed Table (>= 1280px / hidden xl:block) */}
      <div className="hidden xl:block bg-gunmetal-card rounded-lg border border-gunmetal-border shadow-sm">
        <table className="w-full text-left border-collapse">
          <CondensedTableHeader />
          <tbody className="divide-y divide-gunmetal-border text-sm">
            {flights.map(flight => (
              <CondensedFlightRow
                key={flight.id}
                flight={flight}
                settings={settings}
                isHistoryHovered={hoveredHistoryFlightId === flight.id}
                onRefresh={onRefresh}
                onActionError={onActionError}
                onActionWarning={onActionWarning}
                onShowHistory={onShowHistory}
                onEdit={onEdit}
                onConvertToBooked={onConvertToBooked}
                onOpenManualCheck={onOpenManualCheck}
                onRebook={onRebook}
                onDelete={onDelete}
                onHoverHistory={setHoveredHistoryFlightId}
              />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}