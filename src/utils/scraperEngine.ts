import { Flight, PriceHistory, ScraperEngine } from '@/types';
import { parseItineraryMetadata } from './flightHelpers';

export const VALID_SCRAPER_ENGINES: readonly ScraperEngine[] = [
  'google',
  'kayak',
  'both',
] as const;

const VALID_ENGINE_SET = new Set<string>(VALID_SCRAPER_ENGINES);

export function normalizeScraperEngine(raw?: unknown): ScraperEngine | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!VALID_ENGINE_SET.has(normalized)) return null;
  return normalized as ScraperEngine;
}

/**
 * Infers the serving OpenFareScraper engine from persisted `RouteItinerary[].provider`
 * metadata so historical checks recorded prior to v1.1.6 still display attribution tags.
 */
export function inferScraperEngineFromMetadata(metadata?: string | null): ScraperEngine | null {
  const itineraries = parseItineraryMetadata(metadata);
  if (itineraries.length === 0) return null;

  let hasGoogle = false;
  let hasKayak = false;

  for (const it of itineraries) {
    if (it.provider === 'google') hasGoogle = true;
    else if (it.provider === 'kayak') hasKayak = true;
    if (hasGoogle && hasKayak) return 'both';
  }

  if (hasGoogle) return 'google';
  if (hasKayak) return 'kayak';
  return null;
}

export function resolveHistoryScraperEngine(
  record: Pick<PriceHistory, 'sourceUsed' | 'scraperEngine' | 'metadata'>
): ScraperEngine | null {
  if (record.sourceUsed && record.sourceUsed !== 'openfarescraper') {
    return null;
  }
  const explicit = normalizeScraperEngine(record.scraperEngine);
  if (explicit) return explicit;
  if (record.sourceUsed === 'openfarescraper') {
    return inferScraperEngineFromMetadata(record.metadata);
  }
  return null;
}

export function resolveFlightScraperEngine(
  flight: Pick<Flight, 'latestSourceUsed' | 'latestScraperEngine' | 'latestMetadata'>
): ScraperEngine | null {
  if (flight.latestSourceUsed && flight.latestSourceUsed !== 'openfarescraper') {
    return null;
  }
  const explicit = normalizeScraperEngine(flight.latestScraperEngine);
  if (explicit) return explicit;
  return inferScraperEngineFromMetadata(flight.latestMetadata);
}

export function formatScraperEngineLabel(engine?: ScraperEngine | null): string {
  switch (engine) {
    case 'google':
      return 'Google';
    case 'kayak':
      return 'KAYAK';
    case 'both':
      return 'Google + KAYAK';
    default:
      return '';
  }
}