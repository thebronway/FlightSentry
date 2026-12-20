'use client';

import { useState, useCallback } from 'react';
import { Flight } from '@/types';
import { buildFlightContextLabel, notifySearchFinished, notifySearchStarted } from '@/utils/searchEvents';
import { formatDegradedFiltersSummary, parseDegradedFilters } from '@/utils/degradedFilters';
import { expandFlexDateWindow, formatFlexDateSpan, normalizeDepartureFlexDays } from '@/utils/flexDates';
import { readJsonResponse } from '@/utils/httpResponse';

export const CABIN_LABEL_MAP: Record<string, string> = {
  economy: 'Economy',
  premium_economy: 'Prem Econ',
  business: 'Business',
  first: 'First Class',
};

export const CONDENSED_CABIN_LABEL_MAP: Record<string, string> = {
  economy: 'E',
  premium_economy: 'E+',
  business: 'B',
  first: 'F',
};

export function useFlightActions(
  onRefresh: () => void,
  onError?: (message: string) => void,
  onWarning?: (message: string) => void
) {
  const [loadingFlightId, setLoadingFlightId] = useState<number | null>(null);

  const toggleStatus = useCallback(
    async (flight: Flight) => {
      if (flight.status === 'Past') return;
      const nextPaused = flight.isPaused === 1 ? 0 : 1;
      try {
        setLoadingFlightId(flight.id);
        const res = await fetch(`/api/flights/${flight.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPaused: nextPaused }),
        });
        const parsed = await readJsonResponse(res, 'Failed to update flight status');
        if (parsed.ok) {
          onRefresh();
        } else {
          onError?.(parsed.errorMessage || 'Failed to update flight status.');
        }
      } catch (err) {
        console.error('Failed to toggle flight status:', err);
        onError?.('Failed to update flight status.');
      } finally {
        setLoadingFlightId(null);
      }
    },
    [onRefresh, onError]
  );

  const deleteFlight = useCallback(
    async (flightId: number) => {
      try {
        setLoadingFlightId(flightId);
        const res = await fetch(`/api/flights/${flightId}`, { method: 'DELETE' });
        const parsed = await readJsonResponse(res, 'Failed to delete flight');
        if (parsed.ok) {
          onRefresh();
        } else {
          onError?.(parsed.errorMessage || 'Failed to delete flight.');
        }
      } catch (err) {
        console.error('Failed to delete flight:', err);
        onError?.('Failed to delete flight.');
      } finally {
        setLoadingFlightId(null);
      }
    },
    [onRefresh, onError]
  );

  const checkNow = useCallback(
    async (flightOrId: number | Flight) => {
      const flightObj = typeof flightOrId === 'number' ? null : flightOrId;
      const flightId = typeof flightOrId === 'number' ? flightOrId : flightOrId.id;
      const ctx = flightObj
        ? buildFlightContextLabel(flightObj)
        : { context: `Flight #${flightId}`, route: null, flightNumber: null };

      const flexDays = flightObj
        ? normalizeDepartureFlexDays(flightObj.departureFlexDays, {
            tripType: flightObj.tripType,
            searchMode: flightObj.searchMode,
          })
        : 0;
      const flexDateCount =
        flightObj && flexDays > 0
          ? expandFlexDateWindow(flightObj.departureDate, flexDays, {
              direction: flightObj.departureFlexDirection,
            }).length
          : 0;
      const flexSubStatus =
        flightObj && flexDateCount > 1
          ? `Checking ${flexDateCount} dates (${formatFlexDateSpan(
              flightObj.departureDate,
              flexDays,
              { direction: flightObj.departureFlexDirection }
            )}) — anti-bot pacing adds ~3–6s between dates`
          : null;

      const searchToken = notifySearchStarted({
        flightId,
        searchKind: 'fare_search',
        context: ctx.context,
        route: ctx.route,
        flightNumber: ctx.flightNumber,
        subStatus: flexSubStatus,
      });

      let checkOk = false;
      let checkError: string | null = null;

      try {
        setLoadingFlightId(flightId);
        const res = await fetch(`/api/flights/${flightId}/check`, {
          method: 'POST',
          headers: { 'X-Search-Token': searchToken },
        });
        const parsed = await readJsonResponse(res, 'Check failed. Ensure API quota is not exceeded.');
        if (parsed.ok) {
          checkOk = true;
          const degraded = parseDegradedFilters(parsed.data?.degradedFilters);
          if (degraded.length > 0) {
            onWarning?.(
              `Filter warning: ${formatDegradedFiltersSummary(degraded)}. Drop alerts are held back unless the starting price had the same limitation.`
            );
          }
          onRefresh();
        } else {
          checkError = parsed.errorMessage || 'Check failed. Ensure API quota is not exceeded.';
        }
      } catch (err) {
        console.error('Failed to trigger manual flight check:', err);
        checkError = 'Check request encountered an unexpected error.';
      } finally {
        if (!checkOk && checkError) {
          onError?.(checkError);
        }
        notifySearchFinished(searchToken, { ok: checkOk, errorMessage: checkError });
        setLoadingFlightId(null);
      }
    },
    [onRefresh, onError, onWarning]
  );

  return {
    toggleStatus,
    deleteFlight,
    checkNow,
    loadingFlightId,
  };
}