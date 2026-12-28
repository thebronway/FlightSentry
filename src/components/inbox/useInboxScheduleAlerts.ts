'use client';

import { useCallback, useState } from 'react';
import type { PendingScheduleAlert } from '@/types';
import { postScheduleAlertAction, ScheduleAlertAction } from '../scheduleChanges/scheduleAlertApi';

/** Schedule changes shown in the Inbox, and their accept and dismiss actions. The Inbox loads the list. */
export function useInboxScheduleAlerts() {
  const [alerts, setAlerts] = useState<PendingScheduleAlert[]>([]);
  const [busyAlertId, setBusyAlertId] = useState<number | null>(null);
  const [alertErrors, setAlertErrors] = useState<Record<number, string>>({});

  const runAction = useCallback(
    async (
      alertId: number,
      action: ScheduleAlertAction,
      body?: { airline: string; flightNumber: string } | { stopTracking: boolean }
    ): Promise<boolean> => {
      setBusyAlertId(alertId);
      setAlertErrors((prev) => {
        const next = { ...prev };
        delete next[alertId];
        return next;
      });
      try {
        const result = await postScheduleAlertAction(alertId, action, body);
        if (!result.ok) {
          setAlertErrors((prev) => ({ ...prev, [alertId]: result.errorMessage || 'Failed to update the schedule change.' }));
          return false;
        }
        setAlerts((prev) => prev.filter((a) => a.id !== alertId));
        return true;
      } finally {
        setBusyAlertId(null);
      }
    },
    []
  );

  return { alerts, setAlerts, setAlertErrors, busyAlertId, alertErrors, runAction };
}
