import { describe, it, expect } from 'vitest';
import {
  evaluateOpenFareScraperVersion,
  OPENFARESCRAPER_MIN_VERSION,
  OPENFARESCRAPER_RECOMMENDED_VERSION,
} from '@/utils/openFareScraperVersion';

describe('evaluateOpenFareScraperVersion', () => {
  it('enforces v0.7.17 as the minimum and recommended version', () => {
    expect(OPENFARESCRAPER_MIN_VERSION).toBe('0.7.17');
    expect(OPENFARESCRAPER_RECOMMENDED_VERSION).toBe('0.7.17');

    const blocked = evaluateOpenFareScraperVersion('0.7.16');
    expect(blocked.status).toBe('unsupported');
    expect(blocked.isBlocked).toBe(true);

    const supported = evaluateOpenFareScraperVersion('0.7.17');
    expect(supported.status).toBe('supported');
    expect(supported.isBlocked).toBe(false);
    expect(supported.message).toBeNull();
  });
});