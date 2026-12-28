import { describe, expect, it } from 'vitest';
import { handledItemDetail, handledItemLabel } from '@/components/inbox/handledItemLabels';
import type { HandledEmailSummary, HandledInboxItem, ScheduleAlert } from '@/types';

const email: HandledEmailSummary = {
  id: 1,
  eventType: 'schedule_change',
  emailSubject: 'Your trip',
  accountLabel: 'Personal',
  airline: 'UA',
  flightNumber: '2862',
  origin: 'IAD',
  destination: 'SFO',
  departureDate: '2027-04-01',
};

const entry = (flightNumber: string) => ({
  airline: 'UA',
  flightNumber,
  origin: 'IAD',
  destination: 'SFO',
  departureTime: '2027-04-01 14:36',
  arrivalTime: null,
  stops: 0,
  price: 314,
});

const item = (overrides: Partial<HandledInboxItem>): HandledInboxItem => ({
  key: 'action-1',
  action: 'denied',
  email: null,
  scheduleChange: null,
  flightId: null,
  handledAt: '2026-12-28T12:00:00.000Z',
  undoBlockedReason: null,
  undoDeletesFlight: false,
  ...overrides,
});

const change = (state: ScheduleAlert['state']): ScheduleAlert => ({
  id: 3,
  flightId: 7,
  kind: 'renumbered',
  previous: entry('2862'),
  suggestion: entry('1215'),
  options: [],
  missCount: 2,
  state,
  createdAt: '',
  updatedAt: '',
  resolvedAt: '',
});

describe('Inbox History labels', () => {
  it('says what was done with an email', () => {
    const label = (overrides: Partial<HandledInboxItem>) => handledItemLabel(item({ email, ...overrides }), '12h');
    expect(label({})).toBe('Denied the schedule change email for UA 2862');
    expect(label({ action: 'flight_updated' })).toBe('Applied the schedule change email for UA 2862');
    expect(label({ action: 'flight_added' })).toBe('Added UA 2862 from a booking email');
    expect(label({ action: 'flight_deleted' })).toBe('Deleted UA 2862');
    expect(label({ action: 'flight_updated', email: { ...email, eventType: 'new_booking' } })).toBe('Marked UA 2862 as booked');
    expect(label({ email: { ...email, flightNumber: null } })).toBe('Denied the schedule change email for IAD → SFO');
  });

  it('uses the schedule change for actions on one, even with a paired email', () => {
    expect(handledItemLabel(item({ action: 'switched', email, scheduleChange: change('accepted') }), '12h')).toBe(
      'Switched from UA 2862 to UA 1215'
    );
    expect(handledItemLabel(item({ action: 'stopped_tracking', scheduleChange: change('dismissed') }), '12h')).toBe(
      'Stopped tracking UA 2862'
    );
    expect(handledItemLabel(item({ email, scheduleChange: change('dismissed') }), '12h')).toBe(
      'Denied the schedule change email for UA 2862'
    );
  });

  it('describes the trip and where the item came from', () => {
    expect(handledItemDetail(item({ email }))).toBe('IAD → SFO · 2027-04-01 · Personal');
    expect(handledItemDetail(item({ scheduleChange: change('dismissed') }))).toBe('IAD → SFO · 2027-04-01 · From price check');
  });
});
