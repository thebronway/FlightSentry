'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PendingScheduleAlert } from '@/types';
import { readJsonResponse } from '@/utils/httpResponse';
import { postScheduleAlertAction, ScheduleAlertAction } from '../scheduleChanges/scheduleAlertApi';

/** Pending schedule changes for every flight, as shown in the Inbox. */
export function useInboxScheduleAlerts(isOpen: boolean, refreshTrigger: number) {
  const [alerts, setAlerts] = useState<PendingScheduleAlert[]>([]);
  const [busyAlertId, setBusyAlertId] = useState<number | null>(null);
  const [alertErrors, setAlertErrors] = useState<Record<number, string>>({});

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/schedule-alerts', { cache: 'no-store' });
      const parsed = await readJsonResponse<{ alerts: PendingScheduleAlert[] }>(res, 'Failed to load schedule changes.');
      if (parsed.ok && parsed.data) setAlerts(parsed.data.alerts);
    } catch {
      // The email items still load; schedule changes reappear on the next refresh.
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setAlertErrors({});
      void reload();
    }
  }, [isOpen, refreshTrigger, reload]);

  const runAction = useCallback(
    async (
      alertId: number,
      action: ScheduleAlertAction,
      body?: { airline: string; flightNumber: string }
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

  return { alerts, busyAlertId, alertErrors, reload, runAction };
}
