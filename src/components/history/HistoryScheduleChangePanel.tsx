'use client';

import { useCallback, useMemo } from 'react';
import type { Flight, ScheduleAlert, ScheduleEntry, Settings } from '@/types';
import { inboxUrl, navigateDashboardModalUrl } from '../dashboard/useDashboardRouteModal';
import ScheduleAlertCard from '../scheduleChanges/ScheduleAlertCard';
import HistoryScheduleChangeLog from './HistoryScheduleChangeLog';
import { flightLabel } from '../scheduleChanges/scheduleChangeLabels';
import { useScheduleAlerts } from './useScheduleAlerts';

interface Props {
  flight: Flight;
  settings?: Settings | null;
  refreshKey: unknown;
  onFlightChanged: (updatedFlight?: Flight) => void;
  onStopTracking: () => void;
  onDeleteFlight?: () => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'warning') => void;
}

/** Pending schedule change for the flight, with a short log of handled changes. */
export default function HistoryScheduleChangePanel({
  flight,
  settings,
  refreshKey,
  onFlightChanged,
  onStopTracking,
  onDeleteFlight,
  onNotify,
}: Props) {
  const { alerts, relatedEmailItemId, busyAlertId, runAction } = useScheduleAlerts(flight.id, refreshKey);
  const timeFormat = settings?.timeFormat || '12h';

  const pending = useMemo(() => alerts.find((a) => a.state === 'pending') ?? null, [alerts]);
  const handled = useMemo(() => alerts.filter((a) => a.state !== 'pending'), [alerts]);

  const run = useCallback(
    async (
      alert: ScheduleAlert,
      action: 'accept' | 'dismiss' | 'undo',
      successMessage: string,
      body?: { airline: string; flightNumber: string }
    ) => {
      const result = await runAction(alert.id, action, body);
      if (!result.ok) {
        onNotify?.(result.errorMessage || 'Failed to update the schedule change.', 'error');
        return;
      }
      onFlightChanged(result.flight);
      onNotify?.(successMessage, 'success');
    },
    [runAction, onFlightChanged, onNotify]
  );

  const handleSwitch = useCallback(
    (entry: ScheduleEntry) => {
      if (!pending) return;
      void run(pending, 'accept', `Now tracking ${flightLabel(entry)}`, {
        airline: entry.airline,
        flightNumber: entry.flightNumber,
      });
    },
    [pending, run]
  );

  const handleStopTracking = useCallback(async () => {
    if (!pending) return;
    const result = await runAction(pending.id, 'dismiss');
    if (!result.ok) {
      onNotify?.(result.errorMessage || 'Failed to update the schedule change.', 'error');
      return;
    }
    onStopTracking();
    onNotify?.(`Stopped tracking ${flightLabel(pending.previous)}`, 'success');
  }, [pending, runAction, onStopTracking, onNotify]);

  if (!pending && handled.length === 0) return null;

  return (
    <div className="space-y-3">
      {pending && (
        <ScheduleAlertCard
          alert={pending}
          isBooked={flight.status === 'Booked'}
          isPaused={flight.isPaused === 1}
          busy={busyAlertId === pending.id}
          currency={flight.currency || settings?.currency}
          timeFormat={timeFormat}
          relatedEmailItemId={relatedEmailItemId}
          onSwitch={handleSwitch}
          onAcknowledge={() => void run(pending, 'accept', 'New times noted')}
          onDismiss={() => void run(pending, 'dismiss', 'Schedule change dismissed')}
          onStopTracking={() => void handleStopTracking()}
          onDelete={onDeleteFlight}
          onOpenEmail={(itemId) => navigateDashboardModalUrl(inboxUrl(itemId))}
        />
      )}
      <HistoryScheduleChangeLog
        alerts={handled}
        timeFormat={timeFormat}
        timezone={settings?.timezone}
        busyAlertId={busyAlertId}
        onUndo={(alert) =>
          void run(alert, 'undo', `Stopped ignoring ${alert.suggestion ? flightLabel(alert.suggestion) : 'flight'}`)
        }
      />
    </div>
  );
}
