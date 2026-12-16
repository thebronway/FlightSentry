import { describe, it, expect } from 'vitest';
import { parseDashboardRouteModal, shouldAutoOpenHistoryForNewFlight } from '@/components/dashboard/useDashboardRouteModal';

describe('parseDashboardRouteModal', () => {
  it('returns none for /dashboard root', () => {
    expect(parseDashboardRouteModal('/dashboard')).toEqual({ type: 'none' });
    expect(parseDashboardRouteModal('/dashboard', '?wizard=welcome')).toEqual({ type: 'none' });
  });

  it('parses /dashboard/flights/new, history, and edit routes (including ?from=history)', () => {
    expect(parseDashboardRouteModal('/dashboard/flights/new')).toEqual({ type: 'new' });
    expect(parseDashboardRouteModal('/dashboard/flights/42')).toEqual({
      type: 'history',
      flightId: 42,
    });
    expect(parseDashboardRouteModal('/dashboard/flights/42/edit')).toEqual({
      type: 'edit',
      flightId: 42,
    });
    expect(parseDashboardRouteModal('/dashboard/flights/42/edit', '?from=history')).toEqual({
      type: 'edit',
      flightId: 42,
      returnToHistory: true,
    });
    expect(parseDashboardRouteModal('/dashboard/flights/42/edit', '?foo=bar')).toEqual({
      type: 'edit',
      flightId: 42,
    });
  });

  it('parses /dashboard/email-queue with optional itemId or queueItemId', () => {
    expect(parseDashboardRouteModal('/dashboard/email-queue')).toEqual({
      type: 'email-queue',
      highlightedItemId: null,
    });
    expect(parseDashboardRouteModal('/dashboard/email-queue', '?itemId=7')).toEqual({
      type: 'email-queue',
      highlightedItemId: 7,
    });
    expect(parseDashboardRouteModal('/dashboard/email-queue', '?queueItemId=19')).toEqual({
      type: 'email-queue',
      highlightedItemId: 19,
    });
    expect(parseDashboardRouteModal('/dashboard/email-queue', '?itemId=abc')).toEqual({
      type: 'email-queue',
      highlightedItemId: null,
    });
  });

  it('flags malformed /dashboard/flights/* paths as invalid', () => {
    expect(parseDashboardRouteModal('/dashboard/flights/0')).toEqual({ type: 'invalid' });
    expect(parseDashboardRouteModal('/dashboard/flights/abc')).toEqual({ type: 'invalid' });
    expect(parseDashboardRouteModal('/dashboard/flights/42/unknown')).toEqual({ type: 'invalid' });
  });
});

describe('shouldAutoOpenHistoryForNewFlight', () => {
  it('defaults to true for both automated and manual/points flights when settings are absent', () => {
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 0, currency: 'USD' }, null)).toBe(true);
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 1, currency: 'USD' }, null)).toBe(true);
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 0, currency: 'PTS' }, null)).toBe(true);
  });

  it('independently respects autoOpenHistoryOnAddAutomated and autoOpenHistoryOnAddManual', () => {
    const onlyAutomated = { autoOpenHistoryOnAddAutomated: 1 as const, autoOpenHistoryOnAddManual: 0 as const };
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 0, currency: 'USD' }, onlyAutomated)).toBe(true);
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 1, currency: 'USD' }, onlyAutomated)).toBe(false);
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 0, currency: 'AAdvantage miles' }, onlyAutomated)).toBe(false);

    const onlyManual = { autoOpenHistoryOnAddAutomated: 0 as const, autoOpenHistoryOnAddManual: 1 as const };
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 0, currency: 'USD' }, onlyManual)).toBe(false);
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 1, currency: 'USD' }, onlyManual)).toBe(true);
    expect(shouldAutoOpenHistoryForNewFlight({ isManual: 0, currency: 'PTS' }, onlyManual)).toBe(true);
  });
});