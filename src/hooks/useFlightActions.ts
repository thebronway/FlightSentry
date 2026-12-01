'use client';

import { useState, useCallback } from 'react';
import { Flight } from '@/types';
import {
  buildFlightContextLabel,
  notifySearchFinished,
  notifySearchStarted,
} from '@/utils/searchEvents';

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
  onError?: (message: string) => void
) {
  const [loadingFlightId, setLoadingFlightId] = useState<number | null>(null);

  const toggleStatus = useCallback(
    async (flight: Flight) => {
      if (flight.status === 'Past') return;
      const isBooked = (flight.purchasePrice !== null && flight.purchasePrice !== undefined && flight.purchasePrice > 0) || Boolean(flight.pnr);
      const newStatus = flight.status === 'Paused' ? (isBooked ? 'Booked' : 'Watching') : 'Paused';
      try {
        setLoadingFlightId(flight.id);
        const res = await fetch(`/api/flights/${flight.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus }),
        });
        if (res.ok) {
          onRefresh();
        } else {
          const data = await res.json().catch(() => ({}));
          onError?.(data.error || `Failed to update flight status: ${res.statusText}`);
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
        if (res.ok) {
          onRefresh();
        } else {
          const data = await res.json().catch(() => ({}));
          onError?.(data.error || `Failed to delete flight: ${res.statusText}`);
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

      const searchToken = notifySearchStarted({
        flightId,
        searchKind: 'fare_search',
        context: ctx.context,
        route: ctx.route,
        flightNumber: ctx.flightNumber,
      });

      let checkOk = false;
      let checkError: string | null = null;

      try {
        setLoadingFlightId(flightId);
        const res = await fetch(`/api/flights/${flightId}/check`, { method: 'POST' });
        if (res.ok) {
          checkOk = true;
          onRefresh();
        } else {
          const data = await res.json().catch(() => ({}));
          checkError =
            typeof data.error === 'string' && data.error.trim()
              ? data.error
              : 'Check failed. Ensure API quota is not exceeded.';
        }
      } catch (err) {
        console.error('Failed to trigger manual flight check:', err);
        checkError = 'Check request encountered an unexpected error.';
      } finally {
        notifySearchFinished(searchToken, { ok: checkOk, errorMessage: checkError });
        setLoadingFlightId(null);
      }
    },
    [onRefresh, onError]
  );

  return {
    toggleStatus,
    deleteFlight,
    checkNow,
    loadingFlightId,
  };
}