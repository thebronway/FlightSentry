'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ScheduleAlert } from '@/types';
import { readJsonResponse } from '@/utils/httpResponse';
import {
  postScheduleAlertAction,
  ScheduleAlertAction,
  ScheduleAlertActionResult,
} from '../scheduleChanges/scheduleAlertApi';

/** Loads a flight's schedule change alerts and runs the accept, dismiss and undo actions. */
export function useScheduleAlerts(flightId: number | null, refreshKey: unknown) {
  const [alerts, setAlerts] = useState<ScheduleAlert[]>([]);
  const [relatedEmailItemId, setRelatedEmailItemId] = useState<number | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    if (!flightId) return;
    try {
      const res = await fetch(`/api/flights/${flightId}/schedule-alerts`, { cache: 'no-store' });
      const parsed = await readJsonResponse<{ alerts: ScheduleAlert[]; relatedEmailItemId: number | null }>(
        res,
        'Failed to load schedule changes.'
      );
      if (parsed.ok && parsed.data) {
        setAlerts(parsed.data.alerts);
        setRelatedEmailItemId(parsed.data.relatedEmailItemId);
      }
    } catch {
      // Schedule changes are supplementary; the rest of price history still loads.
    }
  }, [flightId]);

  useEffect(() => {
    setAlerts([]);
    setRelatedEmailItemId(null);
    void reload();
  }, [reload, refreshKey]);

  const runAction = useCallback(
    async (
      alertId: number,
      action: ScheduleAlertAction,
      body?: { airline: string; flightNumber: string }
    ): Promise<ScheduleAlertActionResult> => {
      setBusyAlertId(alertId);
      try {
        const result = await postScheduleAlertAction(alertId, action, body);
        if (result.ok) await reload();
        return result;
      } finally {
        setBusyAlertId(null);
      }
    },
    [reload]
  );

  return { alerts, relatedEmailItemId, busyAlertId, runAction };
}
