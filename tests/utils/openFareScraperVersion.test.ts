import { describe, it, expect } from 'vitest';
import {
  evaluateOpenFareScraperVersion,
  OPENFARESCRAPER_MIN_VERSION,
  OPENFARESCRAPER_RECOMMENDED_VERSION,
} from '@/utils/openFareScraperVersion';

describe('evaluateOpenFareScraperVersion', () => {
  it('enforces v0.5.5 minimum and v0.6.6 recommended thresholds', () => {
    expect(OPENFARESCRAPER_MIN_VERSION).toBe('0.5.5');
    expect(OPENFARESCRAPER_RECOMMENDED_VERSION).toBe('0.6.6');

    const blocked = evaluateOpenFareScraperVersion('0.5.4');
    expect(blocked.status).toBe('unsupported');
    expect(blocked.isBlocked).toBe(true);

    const outdated = evaluateOpenFareScraperVersion('0.6.5');
    expect(outdated.status).toBe('outdated');
    expect(outdated.isBlocked).toBe(false);

    const supported = evaluateOpenFareScraperVersion('0.6.6');
    expect(supported.status).toBe('supported');
    expect(supported.isBlocked).toBe(false);
    expect(supported.message).toBeNull();
  });
});