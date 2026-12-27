'use client';

import { Flight } from '@/types';
import { Clock, ShoppingBag, Tag, Pause, Wrench, CalendarClock } from 'lucide-react';
import { isPointsCurrency } from '@/utils/format';

const SCHEDULE_ALERT_LABELS: Record<NonNullable<Flight['pendingScheduleAlertKind']>, string> = {
  renumbered: 'Renumbered',
  not_listed: 'Not Listed',
  retimed: 'New Times',
};

interface FlightStatusBadgesProps {
  flight: Flight;
  size?: 'sm' | 'xs';
  align?: 'start' | 'end';
  layout?: 'column' | 'row';
}

export default function FlightStatusBadges({
  flight,
  size = 'sm',
  align = 'start',
  layout = 'column',
}: FlightStatusBadgesProps) {
  const isPast = flight.status === 'Past';
  const isBooked = flight.status === 'Booked';
  const isManualMode = flight.isManual === 1 || isPointsCurrency(flight.currency);
  const scheduleAlertKind = isPast ? null : flight.pendingScheduleAlertKind ?? null;

  const badgePadding = size === 'xs' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs';
  const subBadgePadding = 'px-1.5 py-0.5 text-[10px]';
  const iconSize = size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  const alignClass = align === 'end' ? 'items-end' : 'items-start';
  const containerClass = layout === 'row'
    ? 'flex flex-wrap items-center gap-1.5 flex-shrink-0'
    : `flex flex-col ${alignClass} gap-1 flex-shrink-0`;

  return (
    <div className={containerClass}>
      {isPast ? (
        <span className={`bg-slate-800/50 text-slate-400 border border-slate-700/50 rounded font-semibold inline-flex items-center gap-1 ${badgePadding}`}>
          <Clock className={iconSize} /> Past
        </span>
      ) : isBooked ? (
        <span className={`bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 rounded font-semibold inline-flex items-center gap-1 ${badgePadding}`}>
          <ShoppingBag className={iconSize} /> Booked
        </span>
      ) : (
        <span className={`bg-sky-950/60 text-sky-300 border border-sky-800/50 rounded font-semibold inline-flex items-center gap-1 ${badgePadding}`}>
          <Tag className={iconSize} /> Watching
        </span>
      )}

      {!isPast && (flight.isPaused === 1 || isManualMode || scheduleAlertKind) && (
        <div className="flex items-center gap-1">
          {scheduleAlertKind && (
            <span
              title="Schedule change: open price history to review"
              className={`bg-amber-950/60 text-amber-300 border border-amber-800/60 rounded font-semibold inline-flex items-center gap-1 ${subBadgePadding}`}
            >
              <CalendarClock className="w-2.5 h-2.5 text-amber-400" /> {SCHEDULE_ALERT_LABELS[scheduleAlertKind]}
            </span>
          )}
          {flight.isPaused === 1 && !isManualMode && (
            <span className={`bg-amber-950/60 text-amber-300 border border-amber-800/60 rounded font-semibold inline-flex items-center gap-1 ${subBadgePadding}`}>
              <Pause className="w-2.5 h-2.5 text-amber-400" /> Paused
            </span>
          )}
          {isManualMode && (
            <span className={`bg-slate-800/80 text-slate-300 border border-slate-700/80 rounded font-semibold inline-flex items-center gap-1 ${subBadgePadding}`}>
              <Wrench className="w-2.5 h-2.5 text-slate-400" /> Manual
            </span>
          )}
        </div>
      )}
    </div>
  );
}