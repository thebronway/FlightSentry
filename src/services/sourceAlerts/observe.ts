import type { Settings } from '@/types';
import { checkScraperHealth, redactScraperSecrets, ScraperHttpError } from '@/services/providers/openFareScraper';
import { evaluateScraperReadiness, getEligibleEngines, isEngineReady, ScraperHealthResponse } from '@/utils/openFareScraperHealth';

export type SourceProblemKind = 'unreachable' | 'rejected' | 'blocked';

export type SourceObservation =
  | { status: 'ok' }
  | { status: 'unproven' } // Available again, but its latest searches failed
  | { status: 'problem'; kind: SourceProblemKind; reason: string; retryAfter: string | null };

/** Being paused or at its own search limits is not a problem: both are expected and clear by themselves. */
export function classifyScraperHealth(health: ScraperHealthResponse): SourceObservation {
  if (health.paused === true) return { status: 'ok' };

  const readiness = evaluateScraperReadiness(health);
  const blocked: SourceObservation = {
    status: 'problem',
    kind: 'blocked',
    reason: redactScraperSecrets(readiness.reason || 'Every search engine is in cooldown.'),
    retryAfter: readiness.retryAfter,
  };
  if (!health.engines) return readiness.status === 'cooldown' ? blocked : { status: 'ok' };

  const engines = getEligibleEngines(health).map((key) => health.engines![key]);
  // An engine reports `paused` on its own when it has no working proxy
  const isBlocked = engines.every((e) => e && (e.circuitBreakerActive || e.state === 'cooldown' || e.state === 'paused'));
  if (isBlocked) return blocked;

  const ready = engines.filter((e) => isEngineReady(e));
  return ready.length > 0 && ready.every((e) => e.consecutiveErrors > 0) ? { status: 'unproven' } : { status: 'ok' };
}

/** Reads OpenFareScraper's health. This never runs a search. */
export async function observeMainSource(settings: Settings): Promise<SourceObservation> {
  try {
    return classifyScraperHealth(
      await checkScraperHealth(settings.openfareScraperUrl || '', settings.openfareScraperApiKey || '')
    );
  } catch (err) {
    const rejected = err instanceof ScraperHttpError && (err.statusCode === 401 || err.statusCode === 403);
    return {
      status: 'problem',
      kind: rejected ? 'rejected' : 'unreachable',
      reason: redactScraperSecrets(err instanceof Error ? err.message : String(err)),
      retryAfter: null,
    };
  }
}
