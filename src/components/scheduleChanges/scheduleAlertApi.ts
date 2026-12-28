import type { Flight } from '@/types';
import { readJsonResponse } from '@/utils/httpResponse';
import { notifyInboxUpdated } from '../inbox/inboxEvents';

export type ScheduleAlertAction = 'accept' | 'dismiss' | 'undo';

export interface ScheduleAlertActionResult {
  ok: boolean;
  flight?: Flight;
  errorMessage?: string;
}

/**
 * Accepts, dismisses or undoes a schedule change alert, then tells the navbar to refresh its Inbox count.
 * Accepting or dismissing also closes the airline email for the same change.
 */
export async function postScheduleAlertAction(
  alertId: number,
  action: ScheduleAlertAction,
  body?: { airline: string; flightNumber: string } | { stopTracking: boolean }
): Promise<ScheduleAlertActionResult> {
  try {
    const res = await fetch(`/api/inbox/schedule-changes/${alertId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? null),
    });
    const parsed = await readJsonResponse<{ flight?: Flight }>(res, 'Failed to update the schedule change.');
    if (!parsed.ok) {
      return { ok: false, errorMessage: parsed.errorMessage || 'Failed to update the schedule change.' };
    }
    notifyInboxUpdated();
    return { ok: true, flight: parsed.data?.flight };
  } catch {
    return { ok: false, errorMessage: 'Network error updating the schedule change.' };
  }
}
