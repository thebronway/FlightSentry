'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { SearchTelemetryItem } from '@/types';
import { SEARCH_STARTED_EVENT, SEARCH_FINISHED_EVENT, ClientSearchStartPayload, ClientSearchFinishPayload } from '@/utils/searchEvents';
import { isAnyModalOpen } from '@/components/common/modalState';

const AUTO_DISMISS_DELAY_MS = 1000;
const FAILED_AUTO_DISMISS_DELAY_MS = 8000;
const FAST_POLL_INTERVAL_MS = 350;
const BACKGROUND_POLL_INTERVAL_MS = 4000;

interface OptimisticSearchEntry extends ClientSearchStartPayload {
  completedAtMs: number | null;
  failedMessage: string | null;
}

type OptimisticEntryMap = Map<string, OptimisticSearchEntry>;
type CompletionTimestampMap = Map<string, number>;
type DismissedIdSet = Set<string>;

export interface LiveSearchDisplayItem {
  id: string;
  searchKind: SearchTelemetryItem['searchKind'];
  context: string;
  route: string | null;
  flightNumber: string | null;
 providerLabel: string;
  status: SearchTelemetryItem['status'];
  subStatus: string | null;
  failoverReason: string | null;
  previousProviderLabel: string | null;
  attemptNumber: number;
  totalProviders: number;
}

export function useSearchProgress(disabled: boolean = false) {
  const [visibleSearches, setVisibleSearches] = useState<LiveSearchDisplayItem[]>([]);

  const backendSearchesRef = useRef<SearchTelemetryItem[]>([]);
  const optimisticEntriesRef = useRef<OptimisticEntryMap>(new Map());
  const dismissedIdsRef = useRef<DismissedIdSet>(new Set());
  const completionSeenAtRef = useRef<CompletionTimestampMap>(new Map());
  const isFetchingRef = useRef<boolean>(false);
  const fastPollUntilRef = useRef<number>(0);

  const recomputeVisible = useCallback(() => {
    const nowMs = Date.now();
    const backendItems = backendSearchesRef.current;
    const optimisticMap = optimisticEntriesRef.current;
    const dismissed = dismissedIdsRef.current;
    const completionSeen = completionSeenAtRef.current;

    const matchedOptimisticTokens = new Set<string>();
    const nextList: LiveSearchDisplayItem[] = [];

    for (const item of backendItems) {
      // 1. Deterministic pairing via X-Search-Token correlation ID
      if (optimisticMap.has(item.id)) {
        matchedOptimisticTokens.add(item.id);
        if (dismissed.has(item.id)) {
          dismissed.add(item.id);
        }
      } else {
        // 2. Fallback pairing for uncorrelated searches (e.g. background worker)
        const itemStartMs = Date.parse(item.startedAt);
        optimisticMap.forEach((opt, token) => {
          if (matchedOptimisticTokens.has(token)) return;
          const timeDelta = Number.isNaN(itemStartMs) ? 0 : itemStartMs - opt.startedAtMs;
          const kindMatches = item.searchKind === opt.searchKind;
          const flightMatches =
            opt.flightId && item.flightId ? opt.flightId === item.flightId : true;
          if (kindMatches && flightMatches && timeDelta >= -3000 && timeDelta <= 20000) {
            matchedOptimisticTokens.add(token);
            if (dismissed.has(token)) {
              dismissed.add(item.id);
            }
          }
        });
      }

      if (dismissed.has(item.id)) {
        continue;
      }

      const isTerminal = item.status === 'completed' || item.status === 'failed';
      if (isTerminal) {
        let seenAt = completionSeen.get(item.id);
        if (!seenAt) {
          seenAt = nowMs;
          completionSeen.set(item.id, seenAt);
        }
        const dismissDelay =
          item.status === 'failed' ? FAILED_AUTO_DISMISS_DELAY_MS : AUTO_DISMISS_DELAY_MS;
        if (nowMs - seenAt >= dismissDelay) {
          dismissed.add(item.id);
          continue;
        }
      }

      nextList.push({
        id: item.id,
        searchKind: item.searchKind,
        context: item.context,
        route: item.route ?? null,
        flightNumber: item.flightNumber ?? null,
        providerLabel: item.providerLabel,
        status: item.status,
        subStatus: item.subStatus ?? null,
        failoverReason: item.failoverReason ?? null,
        previousProviderLabel: item.previousProviderLabel ?? null,
        attemptNumber: item.attemptNumber,
        totalProviders: item.totalProviders,
      });
    }

    // Render any optimistic client entries that haven't yet been superseded by a backend record
    const tokensToDelete: string[] = [];
    optimisticMap.forEach((opt, token) => {
      if (matchedOptimisticTokens.has(token)) {
        tokensToDelete.push(token);
        return;
      }
      if (dismissed.has(token)) {
        tokensToDelete.push(token);
        return;
      }
      if (opt.completedAtMs !== null) {
        const dismissDelay = opt.failedMessage
          ? FAILED_AUTO_DISMISS_DELAY_MS
          : AUTO_DISMISS_DELAY_MS;
        if (nowMs - opt.completedAtMs >= dismissDelay) {
          dismissed.add(token);
          tokensToDelete.push(token);
          return;
        }
      } else if (nowMs - opt.startedAtMs > 240_000) {
        tokensToDelete.push(token);
        return;
      }

      nextList.push({
        id: token,
        searchKind: opt.searchKind,
        context: opt.context,
        route: opt.route ?? null,
        flightNumber: opt.flightNumber ?? null,
        providerLabel:
          opt.providerLabel ||
          (opt.searchKind === 'route_lookup' ? 'Aviation Route DBs' : 'Data Source Router'),
        status:
          opt.completedAtMs === null
            ? 'searching'
            : opt.failedMessage
            ? 'failed'
            : 'completed',
        subStatus: opt.subStatus ?? null,
        failoverReason: opt.failedMessage,
        previousProviderLabel: null,
        attemptNumber: 1,
        totalProviders: 1,
      });
    });

    for (const token of tokensToDelete) {
      optimisticMap.delete(token);
    }

    // Evict stale IDs no longer present in backend or optimistic entries to bound memory
    const activeIds = new Set<string>();
    for (const item of backendItems) activeIds.add(item.id);
    optimisticMap.forEach((_opt, token) => activeIds.add(token));

    dismissed.forEach(id => {
      if (!activeIds.has(id)) dismissed.delete(id);
    });
    completionSeen.forEach((_ts, id) => {
      if (!activeIds.has(id)) completionSeen.delete(id);
    });

    setVisibleSearches(prev => {
      if (prev.length !== nextList.length) return nextList;
      for (let i = 0; i < prev.length; i++) {
        const a = prev[i];
        const b = nextList[i];
        if (
          a.id !== b.id ||
          a.status !== b.status ||
          a.providerLabel !== b.providerLabel ||
          a.subStatus !== b.subStatus ||
          a.failoverReason !== b.failoverReason ||
          a.previousProviderLabel !== b.previousProviderLabel ||
          a.attemptNumber !== b.attemptNumber ||
          a.totalProviders !== b.totalProviders ||
          a.context !== b.context
        ) {
          return nextList;
        }
      }
      return prev;
    });
  }, []);

  const pollTelemetry = useCallback(async () => {
    if (disabled || isFetchingRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const hasActiveBackendSearch = backendSearchesRef.current.some(
      (s) => s.status === 'searching' || s.status === 'failover'
    );
    const hasActiveClientSearch =
      optimisticEntriesRef.current.size > 0 ||
      hasActiveBackendSearch ||
      Date.now() < fastPollUntilRef.current;
    if (isAnyModalOpen() && !hasActiveClientSearch) return;

    isFetchingRef.current = true;
    try {
      const res = await fetch('/api/flights/search-telemetry', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const searches: SearchTelemetryItem[] = Array.isArray(data?.searches)
          ? data.searches
          : [];
        backendSearchesRef.current = searches;
        if (searches.some(s => s.status === 'searching' || s.status === 'failover')) {
          fastPollUntilRef.current = Math.max(fastPollUntilRef.current, Date.now() + 2500);
        }
        recomputeVisible();
      }
    } catch {
      // Ignore transient network errors during container reload
    } finally {
      isFetchingRef.current = false;
    }
  }, [disabled, recomputeVisible]);

  useEffect(() => {
    if (disabled) {
      setVisibleSearches([]);
      return;
    }

    const handleSearchStarted = (event: Event) => {
      const detail = (event as CustomEvent<ClientSearchStartPayload>).detail;
      if (!detail?.token) return;
      optimisticEntriesRef.current.set(detail.token, {
        ...detail,
        completedAtMs: null,
        failedMessage: null,
      });
      fastPollUntilRef.current = Date.now() + 15_000;
      recomputeVisible();
      void pollTelemetry();
    };

    const handleSearchFinished = (event: Event) => {
      const detail = (event as CustomEvent<ClientSearchFinishPayload>).detail;
      if (!detail?.token) return;
      const existing = optimisticEntriesRef.current.get(detail.token);
      if (existing) {
        existing.completedAtMs = Date.now();
        existing.failedMessage = detail.ok ? null : detail.errorMessage || null;
      }
      const backendMatch = backendSearchesRef.current.find((item) => item.id === detail.token);
      if (
        backendMatch &&
        (backendMatch.status === 'searching' || backendMatch.status === 'failover')
      ) {
        backendMatch.status = detail.ok ? 'completed' : 'failed';
        backendMatch.completedAt = new Date().toISOString();
        if (!detail.ok && detail.errorMessage) {
          backendMatch.failoverReason = detail.errorMessage;
        }
      }
      const hasOtherInFlight = Array.from(optimisticEntriesRef.current.values()).some(
        (entry) => entry.completedAtMs === null
      );
      fastPollUntilRef.current = hasOtherInFlight
        ? Math.max(fastPollUntilRef.current, Date.now() + 1500)
        : Date.now() + 1500;
      void pollTelemetry();
      recomputeVisible();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pollTelemetry();
      }
    };

    window.addEventListener(SEARCH_STARTED_EVENT, handleSearchStarted);
    window.addEventListener(SEARCH_FINISHED_EVENT, handleSearchFinished);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let dismissTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleTimers = () => {
      if (cancelled) return;
      if (pollTimer) clearTimeout(pollTimer);
      if (dismissTimer) clearTimeout(dismissTimer);

      const nowMs = Date.now();
      const hasInFlight =
        optimisticEntriesRef.current.size > 0 ||
        backendSearchesRef.current.some(s => s.status === 'searching' || s.status === 'failover') ||
        nowMs < fastPollUntilRef.current;

      const hasPendingDismiss =
        completionSeenAtRef.current.size > 0 ||
        Array.from(optimisticEntriesRef.current.values()).some(opt => opt.completedAtMs !== null);

      if (hasPendingDismiss) {
        dismissTimer = setTimeout(() => {
          recomputeVisible();
          scheduleTimers();
        }, 250);
      }

      const nextPollDelay = hasInFlight ? FAST_POLL_INTERVAL_MS : BACKGROUND_POLL_INTERVAL_MS;
      pollTimer = setTimeout(() => {
        void pollTelemetry().finally(() => {
          scheduleTimers();
        });
      }, nextPollDelay);
    };

    const onStartAndSchedule = (event: Event) => {
      handleSearchStarted(event);
      scheduleTimers();
    };

    const onFinishAndSchedule = (event: Event) => {
      handleSearchFinished(event);
      scheduleTimers();
    };

    window.removeEventListener(SEARCH_STARTED_EVENT, handleSearchStarted);
    window.removeEventListener(SEARCH_FINISHED_EVENT, handleSearchFinished);
    window.addEventListener(SEARCH_STARTED_EVENT, onStartAndSchedule);
    window.addEventListener(SEARCH_FINISHED_EVENT, onFinishAndSchedule);

    void pollTelemetry().finally(() => {
      scheduleTimers();
    });

    return () => {
      cancelled = true;
      window.removeEventListener(SEARCH_STARTED_EVENT, onStartAndSchedule);
      window.removeEventListener(SEARCH_FINISHED_EVENT, onFinishAndSchedule);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (pollTimer) clearTimeout(pollTimer);
      if (dismissTimer) clearTimeout(dismissTimer);
    };
  }, [disabled, pollTelemetry, recomputeVisible]);

  const dismissSearch = useCallback(
    (id: string) => {
      dismissedIdsRef.current.add(id);
      optimisticEntriesRef.current.delete(id);
      recomputeVisible();
    },
    [recomputeVisible]
  );

  return {
    searches: visibleSearches,
    dismissSearch,
  };
}