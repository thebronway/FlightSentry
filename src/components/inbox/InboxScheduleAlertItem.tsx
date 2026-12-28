'use client';

import type { ReactNode } from 'react';
import { AlertCircle, ExternalLink, Mail, Radar } from 'lucide-react';
import type { PendingScheduleAlert, ScheduleEntry } from '@/types';
import type { TimeFormat } from '../scheduleChanges/scheduleChangeLabels';
import ScheduleAlertCard, { LinkedEmailActions } from '../scheduleChanges/ScheduleAlertCard';
import RoutePairPills from '../common/RoutePairPills';

interface Props {
  alert: PendingScheduleAlert;
  busy: boolean;
  errorMessage?: string | null;
  currency?: string | null;
  timeFormat: TimeFormat;
  onSwitch: (alert: PendingScheduleAlert, entry: ScheduleEntry) => void;
  onAcknowledge: (alert: PendingScheduleAlert) => void;
  onDismiss: (alert: PendingScheduleAlert) => void;
  onStopTracking: (alert: PendingScheduleAlert) => void;
  onOpenFlight: (flightId: number) => void;
  /** The airline email for the same change, shown inside this item. */
  linkedEmail?: { actions: LinkedEmailActions; content: ReactNode; errorMessage?: string | null } | null;
}

function formatDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/**
 * A schedule change found by price checks, shown in the Inbox beside email items. When an airline email
 * reports the same change, it is shown inside this item and one action closes both.
 */
export default function InboxScheduleAlertItem({
  alert,
  busy,
  errorMessage,
  currency,
  timeFormat,
  onSwitch,
  onAcknowledge,
  onDismiss,
  onStopTracking,
  onOpenFlight,
  linkedEmail = null,
}: Props) {
  const { flight } = alert;
  const watchLabel =
    flight.searchMode === 'FlightNumber' && flight.airline && flight.flightNumber
      ? `${flight.airline} ${flight.flightNumber}`
      : 'Route watch';

  return (
    <div className="rounded-xl border border-gunmetal-border bg-gunmetal-canvas/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gunmetal-card border border-gunmetal-border text-[11px] font-semibold text-sky-300">
            <Radar className="w-3 h-3 text-sky-400" />
            <span>From price check</span>
          </span>
          {linkedEmail && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gunmetal-card border border-gunmetal-border text-[11px] font-semibold text-sky-300">
              <Mail className="w-3 h-3 text-sky-400" />
              <span>And airline email</span>
            </span>
          )}
          <span className="text-xs font-semibold text-slate-200">{watchLabel}</span>
          {flight.origin && flight.destination && (
            <RoutePairPills origin={flight.origin} destination={flight.destination} size="xs" showTooltip={false} />
          )}
          <span className="text-[11px] font-mono text-gunmetal-muted">{formatDate(flight.departureDate)}</span>
        </div>
        <button
          type="button"
          onClick={() => onOpenFlight(flight.id)}
          className="min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Open Flight
        </button>
      </div>

      <ScheduleAlertCard
        alert={alert}
        isBooked={flight.status === 'Booked'}
        isPaused={false}
        busy={busy}
        currency={currency}
        timeFormat={timeFormat}
        relatedEmailId={null}
        onSwitch={(entry) => onSwitch(alert, entry)}
        onAcknowledge={() => onAcknowledge(alert)}
        onDismiss={() => onDismiss(alert)}
        onStopTracking={alert.kind === 'not_listed' ? () => onStopTracking(alert) : undefined}
        linkedEmail={linkedEmail?.actions ?? null}
      />

      {[errorMessage, linkedEmail?.errorMessage].filter(Boolean).map((message) => (
        <p key={message} className="flex items-center gap-1.5 text-xs text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {message}
        </p>
      ))}

      {linkedEmail?.content}
    </div>
  );
}
