import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Flight, Settings } from '@/types';
import { calculateNextCheck } from '@/utils/queue';
import { calculateNextResetDate } from '@/utils/date';
import { evaluateQuotaReadOnly } from '@/services/quota';

const baseSettings = {
  id: 1,
  timezone: 'America/New_York',
  scheduleFarOut: 48,
  scheduleStandard: 24,
  scheduleFinalStretch: 12,
  checkStartTime: '06:00',
  serpApiQuotaMode: 'monthly',
  serpApiResetDay: 31,
  serpApiResetDate: '2026-02-28',
  serpApiUsed: 42,
  searchApiQuotaMode: 'one-time',
  searchApiResetDay: 1,
  searchApiResetDate: '2026-02-01',
  searchApiUsed: 18,
} as unknown as Settings;

const makeFlight = (departureDate: string, scheduleOverride: string | null = null): Flight =>
  ({
    id: 1,
    searchMode: 'Route',
    origin: 'DCA',
    destination: 'LAX',
    departureDate,
    airline: 'ALL',
    fareTier: 'Standard',
    cabinClass: 'economy',
    baselinePrice: 300,
    currentPrice: 300,
    scheduleOverride,
    disableNotifications: 0,
    nextCheckAt: null,
    status: 'Watching',
    isPaused: 0,
    noRedeye: 0,
    priceTrackingDirection: 'drop',
    monitorRouteAlternatives: 0,
    isManual: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  } as Flight);

describe('calculateNextCheck, calculateNextResetDate & evaluateQuotaReadOnly', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('anchors sub-24h final stretch checks to checkStartTime in configured timezone (EST)', () => {
    // 2026-01-10 08:00 America/New_York (EST = UTC-5) -> 13:00Z
    vi.setSystemTime(new Date('2026-01-10T13:00:00.000Z'));
    // Departure 10 days out -> Final Stretch (12h), anchored at 06:00 EST -> next slot is 18:00 EST (23:00Z)
    const next = calculateNextCheck(makeFlight('2026-01-20'), baseSettings);
    expect(next).toBe('2026-01-10T23:00:00.000Z');
  });

  it('adjusts anchor offset cleanly during Daylight Saving Time (EDT)', () => {
    // 2026-07-10 08:00 America/New_York (EDT = UTC-4) -> 12:00Z
    vi.setSystemTime(new Date('2026-07-10T12:00:00.000Z'));
    // Departure 10 days out -> Final Stretch (12h), anchored at 06:00 EDT -> next slot is 18:00 EDT (22:00Z)
    const next = calculateNextCheck(makeFlight('2026-07-20'), baseSettings);
    expect(next).toBe('2026-07-10T22:00:00.000Z');
  });

  it('advances dormant 0-hour Far Out window to the 90-day transition anchor', () => {
    vi.setSystemTime(new Date('2026-01-10T13:00:00.000Z'));
    const override = JSON.stringify({ farOut: 0, standard: 24, finalStretch: 12 });
    const next = calculateNextCheck(makeFlight('2026-06-15', override), baseSettings);
    // 90 days before 2026-06-15 is 2026-03-17, anchored at 06:00 EST (11:00Z)
    expect(next).toBe('2026-03-17T11:00:00.000Z');
  });

  it('clamps calculateNextResetDate to shorter month ends (Feb, Apr, leap year)', () => {
    vi.setSystemTime(new Date('2026-02-01T15:00:00.000Z'));
    expect(calculateNextResetDate(31, 'UTC')).toBe('2026-02-28');

    vi.setSystemTime(new Date('2026-02-28T15:00:00.000Z'));
    expect(calculateNextResetDate(31, 'UTC')).toBe('2026-03-31');

    vi.setSystemTime(new Date('2026-04-01T15:00:00.000Z'));
    expect(calculateNextResetDate(31, 'UTC')).toBe('2026-04-30');

    vi.setSystemTime(new Date('2028-02-01T15:00:00.000Z'));
    expect(calculateNextResetDate(31, 'UTC')).toBe('2028-02-29');
  });

  it('resets monthly providers read-only while leaving one-time pools untouched', () => {
    vi.setSystemTime(new Date('2026-02-28T15:00:00.000Z'));
    const evaluated = evaluateQuotaReadOnly(baseSettings);

    expect(evaluated.serpApiUsed).toBe(0);
    expect(evaluated.serpApiResetDate).toBe('2026-03-31');
    expect(evaluated.searchApiUsed).toBe(18);
    expect(evaluated.searchApiResetDate).toBe('2026-02-01');
  });
});