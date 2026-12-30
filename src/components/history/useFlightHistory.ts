'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Flight, PriceHistory } from '@/types';
import { formatDateKeyInTimezone } from '@/utils/date';
import { DayGroup } from './types';

export function buildDayGroups(
  recordsList: PriceHistory[],
  timezone?: string | null,
  activeRecordsById?: Record<number, PriceHistory>
): DayGroup[] {
  const groups: Record<string, PriceHistory[]> = {};

  recordsList.forEach(item => {
    const dateKey = formatDateKeyInTimezone(item.checkedAt, timezone);
    if (!dateKey) return;
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(item);
  });

  return Object.keys(groups)
    .sort((a, b) => b.localeCompare(a))
    .map(dateKey => {
      const records = groups[dateKey].sort(
        (a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime()
      );
      const metricRecords = activeRecordsById
        ? records
            .map(r => activeRecordsById[r.id])
            .filter((r): r is PriceHistory => Boolean(r))
        : records;

      const prices = metricRecords.map(r => r.price).filter(p => typeof p === 'number' && p > 0);

      const dayHigh = prices.length > 0 ? Math.max(...prices) : 0;
      const dayLow = prices.length > 0 ? Math.min(...prices) : 0;

      const chrono = [...metricRecords].sort(
        (a, b) => new Date(a.checkedAt).getTime() - new Date(b.checkedAt).getTime()
      );
      const firstPrice = chrono[0]?.price || 0;
      const lastPrice = chrono[chrono.length - 1]?.price || 0;
      const intradayDelta = lastPrice - firstPrice;

      const displayDate = new Date(`${dateKey}T12:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      });

      return {
        dateKey,
        displayDate,
        records,
        dayHigh,
        dayLow,
        firstPrice,
        lastPrice,
        intradayDelta,
        hasMultipleChecks: metricRecords.length > 1,
      };
    });
}

function arePriceHistoriesEqual(a: PriceHistory[], b: PriceHistory[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.price !== y.price ||
      x.status !== y.status ||
      x.checkedAt !== y.checkedAt ||
      x.airline !== y.airline ||
      x.flightNumber !== y.flightNumber ||
      x.sourceUsed !== y.sourceUsed ||
      x.metadata !== y.metadata ||
      x.degradedFilters !== y.degradedFilters ||
      x.searchWarnings !== y.searchWarnings ||
      x.standardFareEstimated !== y.standardFareEstimated
    ) {
      return false;
    }
  }
  return true;
}

export function useFlightHistory(
  flight: Flight | null,
  timezone?: string | null,
  pausePolling = false,
  refreshTrigger = 0
) {
  const [history, setHistory] = useState<PriceHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const pausePollingRef = useRef(pausePolling);
  pausePollingRef.current = pausePolling;
  const prevRefreshTriggerRef = useRef(refreshTrigger);
  const lastLoadedVersionRef = useRef<{
    id: number;
    currentPrice: number;
    updatedAt: string;
  } | null>(null);

  const loadHistory = useCallback((flightId: number, silent = false) => {
    if (!silent) setLoading(true);
    fetch(`/api/history/${flightId}`)
      .then(res => res.json())
      .then(data => {
        const next: PriceHistory[] = Array.isArray(data) ? data : [];
        setHistory(prev => (arePriceHistoriesEqual(prev, next) ? prev : next));
      })
      .catch(err => {
        console.error('Failed to load history:', err);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!flight?.id) {
      lastLoadedVersionRef.current = null;
      setHistory([]);
      return;
    }

    const prev = lastLoadedVersionRef.current;
    const isNewFlight = !prev || prev.id !== flight.id;
    const isFlightMutated =
      Boolean(prev) &&
      prev!.id === flight.id &&
      (prev!.currentPrice !== flight.currentPrice || prev!.updatedAt !== flight.updatedAt);

    if (isNewFlight) {
      loadHistory(flight.id, false);
    } else if (isFlightMutated) {
      loadHistory(flight.id, true);
    }

    lastLoadedVersionRef.current = {
      id: flight.id,
      currentPrice: flight.currentPrice,
      updatedAt: flight.updatedAt,
    };

    const handleVisibilityOrFocus = () => {
      if (pausePollingRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadHistory(flight.id, true);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // Silent background polling every 30s while modal is open (paused under z-[60] sub-modals)
    const pollInterval = setInterval(() => {
      if (pausePollingRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadHistory(flight.id, true);
      }
    }, 30000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(pollInterval);
    };
  }, [flight?.id, flight?.currentPrice, flight?.updatedAt, loadHistory]);

  useEffect(() => {
    if (refreshTrigger !== prevRefreshTriggerRef.current) {
      prevRefreshTriggerRef.current = refreshTrigger;
      if (flight?.id) {
        loadHistory(flight.id, true);
      }
    }
  }, [refreshTrigger, flight?.id, loadHistory]);

  const dayGroups: DayGroup[] = useMemo(
    () => buildDayGroups(history, timezone),
    [history, timezone]
  );

  return {
    history,
    loading,
    dayGroups,
    loadHistory,
  };
}