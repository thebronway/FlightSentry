import { describe, it, expect } from 'vitest';
import { formatScraperEngineLabel, inferScraperEngineFromMetadata, normalizeScraperEngine, resolveFlightScraperEngine, resolveHistoryScraperEngine } from '@/utils/scraperEngine';

describe('scraperEngine utilities', () => {
  it('normalizes valid engine identifiers and rejects unknown values', () => {
    expect(normalizeScraperEngine('google')).toBe('google');
    expect(normalizeScraperEngine(' KAYAK ')).toBe('kayak');
    expect(normalizeScraperEngine('Both')).toBe('both');
    expect(normalizeScraperEngine('serpapi')).toBeNull();
    expect(normalizeScraperEngine('')).toBeNull();
    expect(normalizeScraperEngine(null)).toBeNull();
  });

  it('infers google, kayak, or both from itinerary metadata for pre-v1.1.6 checks', () => {
    expect(
      inferScraperEngineFromMetadata(JSON.stringify([{ airline: 'DL', price: 250, provider: 'google' }]))
    ).toBe('google');
    expect(
      inferScraperEngineFromMetadata(JSON.stringify([{ airline: 'BA', price: 540, provider: 'kayak' }]))
    ).toBe('kayak');
    expect(
      inferScraperEngineFromMetadata(
        JSON.stringify([
          { airline: 'DL', price: 250, provider: 'google' },
          { airline: 'BA', price: 540, provider: 'kayak' },
        ])
      )
    ).toBe('both');
    expect(
      inferScraperEngineFromMetadata(JSON.stringify([{ airline: 'DL', price: 250 }]))
    ).toBeNull();
    expect(inferScraperEngineFromMetadata('invalid-json')).toBeNull();
  });

  it('resolves history and flight scraper engines with explicit column precedence and metered suppression', () => {
    // Explicit column wins even when metadata is null (e.g. FlightNumber checks)
    expect(
      resolveHistoryScraperEngine({
        sourceUsed: 'openfarescraper',
        scraperEngine: 'kayak',
        metadata: null,
      })
    ).toBe('kayak');

    // Pre-v1.1.6 historical OpenFareScraper row falls back to metadata[].provider
    expect(
      resolveHistoryScraperEngine({
        sourceUsed: 'openfarescraper',
        scraperEngine: null,
        metadata: JSON.stringify([{ airline: 'DL', price: 280, provider: 'google' }]),
      })
    ).toBe('google');

    // Non-OpenFareScraper sources always return null
    expect(
      resolveHistoryScraperEngine({
        sourceUsed: 'serpapi',
        scraperEngine: 'google',
        metadata: JSON.stringify([{ airline: 'DL', price: 280, provider: 'google' }]),
      })
    ).toBeNull();

    expect(
      resolveFlightScraperEngine({
        latestSourceUsed: 'openfarescraper',
        latestScraperEngine: 'both',
        latestMetadata: null,
      })
    ).toBe('both');

    expect(
      resolveFlightScraperEngine({
        latestSourceUsed: 'openfarescraper',
        latestScraperEngine: null,
        latestMetadata: JSON.stringify([{ airline: 'BA', price: 610, provider: 'kayak' }]),
      })
    ).toBe('kayak');

    expect(
      resolveFlightScraperEngine({
        latestSourceUsed: 'searchapi',
        latestScraperEngine: 'google',
        latestMetadata: JSON.stringify([{ airline: 'BA', price: 610, provider: 'kayak' }]),
      })
    ).toBeNull();
  });

  it('formats human-readable labels for each engine state', () => {
    expect(formatScraperEngineLabel('google')).toBe('Google');
    expect(formatScraperEngineLabel('kayak')).toBe('KAYAK');
    expect(formatScraperEngineLabel('both')).toBe('Google + KAYAK');
    expect(formatScraperEngineLabel(null)).toBe('');
  });
});