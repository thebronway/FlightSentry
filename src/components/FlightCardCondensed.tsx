'use client';

import { useState } from 'react';
import { Flight, Settings } from '@/types';
import FlightCard from './FlightCard';
import CondensedTableHeader from './flightCardCondensed/CondensedTableHeader';
import CondensedFlightRow from './flightCardCondensed/CondensedFlightRow';

interface Props {
  flights: Flight[];
  settings?: Settings | null;
  onRefresh: () => void;
  onActionError?: (message: string) => void;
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
      {/* Responsive Card Grid Fallback (< 1287px) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 min-[1287px]:hidden">
        {flights.map(flight => (
          <FlightCard
            key={flight.id}
            flight={flight}
            settings={settings}
            onRefresh={onRefresh}
            onActionError={onActionError}
            onShowHistory={() => onShowHistory(flight)}
            onEdit={onEdit}
            onConvertToBooked={onConvertToBooked}
            onOpenManualCheck={onOpenManualCheck}
            onRebook={onRebook}
            onDelete={onDelete}
          />
        ))}
      </div>

      {/* Desktop Condensed Table (>= 1287px / hidden min-[1287px]:block) */}
      <div className="hidden min-[1287px]:block bg-gunmetal-card rounded-lg border border-gunmetal-border shadow-sm overflow-hidden">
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