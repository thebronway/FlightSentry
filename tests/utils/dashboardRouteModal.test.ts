import { describe, it, expect } from 'vitest';
import { parseDashboardRouteModal } from '@/components/dashboard/useDashboardRouteModal';

describe('parseDashboardRouteModal', () => {
  it('returns none for /dashboard root', () => {
    expect(parseDashboardRouteModal('/dashboard')).toEqual({ type: 'none' });
    expect(parseDashboardRouteModal('/dashboard', '?wizard=welcome')).toEqual({ type: 'none' });
  });

  it('parses /dashboard/flights/new, history, and edit routes', () => {
    expect(parseDashboardRouteModal('/dashboard/flights/new')).toEqual({ type: 'new' });
    expect(parseDashboardRouteModal('/dashboard/flights/42')).toEqual({
      type: 'history',
      flightId: 42,
    });
    expect(parseDashboardRouteModal('/dashboard/flights/42/edit')).toEqual({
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