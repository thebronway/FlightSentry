'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Mail, Pause, Pencil, Trash2, X, ArrowRightLeft, Check } from 'lucide-react';
import type { ScheduleAlert, ScheduleEntry } from '@/types';
import { formatCurrency } from '@/utils/format';
import AirlineBadge from '../common/AirlineBadge';
import RoutePairPills from '../common/RoutePairPills';
import { flightLabel, pendingAlertTitle, sameEntry, timesLabel, TimeFormat } from './scheduleChangeLabels';

interface Props {
  alert: ScheduleAlert;
  isBooked: boolean;
  isPaused: boolean;
  busy: boolean;
  currency?: string | null;
  timeFormat: TimeFormat;
  relatedEmailId: number | null;
  onSwitch: (entry: ScheduleEntry) => void;
  onAcknowledge: () => void;
  onDismiss: () => void;
  onStopTracking?: () => void;
  onDelete?: () => void;
  onOpenEmail?: (itemId: number) => void;
  /** In the Inbox, the airline email for the same change shares this card's actions. */
  linkedEmail?: LinkedEmailActions | null;
}

export interface LinkedEmailActions {
  isCancellation: boolean;
  canApply: boolean; // False when the email needs edits first, such as choosing the flight
  onApply: () => void;
  onReview: () => void;
}

const SECONDARY_BUTTON =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';
const PRIMARY_BUTTON =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white font-semibold shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';
const DESTRUCTIVE_BUTTON =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-700/80 text-rose-200 hover:text-white font-semibold shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

function EntryLine({
  entry,
  currency,
  timeFormat,
  showPrice = true,
}: {
  entry: ScheduleEntry;
  currency?: string | null;
  timeFormat: TimeFormat;
  showPrice?: boolean;
}) {
  return (
    <span className="flex flex-wrap items-center gap-2 min-w-0">
      <AirlineBadge code={entry.airline} flightNumber={entry.flightNumber} size="xs" />
      <RoutePairPills origin={entry.origin} destination={entry.destination} size="xs" showTooltip={false} />
      <span className="font-mono text-xs text-slate-200">{timesLabel(entry, timeFormat)}</span>
      {entry.stops > 0 && (
        <span className="text-[11px] font-mono text-gunmetal-muted">
          {entry.stops} stop{entry.stops === 1 ? '' : 's'}
        </span>
      )}
      {showPrice && entry.price !== null && (
        <span className="text-[11px] font-mono text-gunmetal-muted">{formatCurrency(entry.price, currency)}</span>
      )}
    </span>
  );
}

export default function ScheduleAlertCard({
  alert,
  isBooked,
  isPaused,
  busy,
  currency,
  timeFormat,
  relatedEmailId,
  onSwitch,
  onAcknowledge,
  onDismiss,
  onStopTracking,
  onDelete,
  onOpenEmail,
  linkedEmail = null,
}: Props) {
  const choices = useMemo(() => {
    const list = alert.suggestion ? [alert.suggestion] : [];
    for (const option of alert.options) {
      if (!list.some((e) => sameEntry(e, option))) list.push(option);
    }
    return list;
  }, [alert.suggestion, alert.options]);

  const [selected, setSelected] = useState<ScheduleEntry | null>(alert.suggestion);
  useEffect(() => {
    setSelected(alert.suggestion);
  }, [alert.id, alert.suggestion]);

  const isRetimed = alert.kind === 'retimed';
  const subtitle = isRetimed
    ? 'Price checks show new times for this flight.'
    : alert.kind === 'renumbered'
    ? 'The flight left Google Flights and a flight at nearly the same time appeared. Switch to keep tracking it.'
    : `Google Flights has not listed this flight for ${alert.missCount} checks in a row. It may be cancelled.`;

  return (
    <section
      aria-label="Schedule change"
      className="border border-amber-800/60 rounded-lg bg-amber-950/30 p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <CalendarClock className="w-4 h-4 mt-0.5 text-amber-400 flex-shrink-0" />
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-bold text-amber-100">{pendingAlertTitle(alert, timeFormat)}</h3>
          <p className="text-xs text-amber-200/80 leading-relaxed">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-12 text-gunmetal-muted font-semibold">Was</span>
          <EntryLine entry={alert.previous} currency={currency} timeFormat={timeFormat} showPrice={false} />
        </div>
        {isRetimed && alert.suggestion && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-12 text-gunmetal-muted font-semibold">Now</span>
            <EntryLine entry={alert.suggestion} currency={currency} timeFormat={timeFormat} />
          </div>
        )}
      </div>

      {!isRetimed && choices.length > 0 && (
        <fieldset className="space-y-1.5" disabled={busy}>
          <legend className="block text-xs font-semibold text-slate-300 mb-1.5">Switch to</legend>
          <div className="divide-y divide-gunmetal-border/60 border border-gunmetal-border rounded-lg bg-gunmetal-card/80 overflow-hidden">
            {choices.map((entry) => {
              const key = `${entry.airline}${entry.flightNumber}`;
              const isSuggestion = sameEntry(entry, alert.suggestion);
              return (
                <label
                  key={key}
                  className="min-h-[44px] px-3 py-2 flex items-center gap-2.5 cursor-pointer hover:bg-gunmetal-canvas/60 transition-colors"
                >
                  <input
                    type="radio"
                    name={`schedule-alert-${alert.id}`}
                    checked={sameEntry(selected, entry)}
                    onChange={() => setSelected(entry)}
                    className="w-4 h-4 accent-slate-500 cursor-pointer flex-shrink-0"
                  />
                  <EntryLine entry={entry} currency={currency} timeFormat={timeFormat} />
                  {isSuggestion && (
                    <span className="ml-auto px-2 py-0.5 rounded border text-[10px] sm:text-[11px] font-semibold bg-emerald-950/60 text-emerald-300 border-emerald-800/60 flex-shrink-0">
                      Likely replacement
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {isBooked && (
        <p className="text-xs text-amber-200/90 leading-relaxed">
          This is a booked flight. A schedule change may let you change or cancel for free: check with the airline.
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap sm:items-center sm:justify-end gap-2">
        {linkedEmail && (
          <button type="button" className={`${SECONDARY_BUTTON} sm:mr-auto`} disabled={busy} onClick={linkedEmail.onReview}>
            <Pencil className="w-3.5 h-3.5" /> Review Email
          </button>
        )}
        {!linkedEmail && relatedEmailId !== null && onOpenEmail && (
          <button type="button" className={`${SECONDARY_BUTTON} sm:mr-auto`} onClick={() => onOpenEmail(relatedEmailId)}>
            <Mail className="w-3.5 h-3.5" /> Open Airline Email
          </button>
        )}
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onDismiss}>
          <X className="w-3.5 h-3.5" /> Dismiss
        </button>
        {!isRetimed && !isPaused && onStopTracking && (
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onStopTracking}>
            <Pause className="w-3.5 h-3.5" /> Stop Tracking
          </button>
        )}
        {linkedEmail?.canApply && (
          <button
            type="button"
            className={linkedEmail.isCancellation ? DESTRUCTIVE_BUTTON : PRIMARY_BUTTON}
            disabled={busy}
            onClick={linkedEmail.onApply}
          >
            {linkedEmail.isCancellation ? (
              <>
                <Trash2 className="w-3.5 h-3.5" /> Delete Flight
              </>
            ) : (
              <>
                <Mail className="w-3.5 h-3.5" /> Apply Email Update
              </>
            )}
          </button>
        )}
        {!isRetimed && onDelete && (
          <button type="button" className={DESTRUCTIVE_BUTTON} disabled={busy} onClick={onDelete}>
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        )}
        {isRetimed ? (
          <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={onAcknowledge}>
            <Check className="w-3.5 h-3.5" /> Got It
          </button>
        ) : (
          <button
            type="button"
            className={PRIMARY_BUTTON}
            disabled={busy || !selected}
            onClick={() => selected && onSwitch(selected)}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            {selected ? `Switch to ${flightLabel(selected)}` : 'Choose a Flight'}
          </button>
        )}
      </div>
    </section>
  );
}
