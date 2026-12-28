import { describe, expect, it } from 'vitest';
import type { ScheduleAlert, ScheduleEntry } from '@/types';
import { pendingAlertTitle, resolvedAlertLabel, timesLabel } from '@/components/scheduleChanges/scheduleChangeLabels';

const entry = (flightNumber: string, dep: string, arr: string | null): ScheduleEntry => ({
  airline: 'UA',
  flightNumber,
  origin: 'IAD',
  destination: 'SFO',
  departureTime: `2027-04-01 ${dep}`,
  arrivalTime: arr ? `2027-04-01 ${arr}` : null,
  stops: 0,
  price: 199,
});

const alert = (over: Partial<ScheduleAlert>): ScheduleAlert => ({
  id: 1,
  flightId: 14,
  kind: 'renumbered',
  previous: entry('1858', '15:50', '19:04'),
  suggestion: entry('1215', '15:53', '19:07'),
  options: [],
  missCount: 2,
  state: 'pending',
  createdAt: '2026-12-27T10:00:00Z',
  updatedAt: '2026-12-27T10:00:00Z',
  resolvedAt: null,
  ...over,
});

describe('schedule change labels', () => {
  it('formats times in the chosen clock', () => {
    expect(timesLabel(entry('1215', '15:53', '19:07'), '24h')).toBe('15:53 → 19:07');
    expect(timesLabel(entry('1215', '15:53', null), '24h')).toBe('15:53');
  });

  it('titles each pending kind', () => {
    expect(pendingAlertTitle(alert({}), '24h')).toBe('UA 1858 appears to be renumbered UA 1215');
    expect(pendingAlertTitle(alert({ kind: 'retimed' }), '24h')).toBe('UA 1858 now leaves at 15:53');
    expect(pendingAlertTitle(alert({ kind: 'not_listed', suggestion: null }), '24h')).toBe('UA 1858 is no longer listed');
  });

  it('describes handled changes', () => {
    expect(resolvedAlertLabel(alert({ state: 'accepted' }), '24h')).toBe('Switched from UA 1858 to UA 1215');
    expect(resolvedAlertLabel(alert({ state: 'email_applied' }), '24h')).toBe("UA 1858: updated from the airline's email");
    expect(resolvedAlertLabel(alert({ kind: 'ignore_moved', state: 'applied' }), '24h')).toBe(
      'UA 1858 renumbered UA 1215: now also ignored'
    );
    expect(resolvedAlertLabel(alert({ kind: 'ignore_moved', state: 'dismissed' }), '24h')).toBe(
      'Stopped ignoring UA 1215 (was UA 1858)'
    );
    expect(resolvedAlertLabel(alert({ kind: 'not_listed', state: 'cleared' }), '24h')).toBe('UA 1858 is listed again');
  });
});
