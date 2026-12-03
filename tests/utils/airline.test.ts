import { describe, it, expect } from 'vitest';
import { normalizeAirlineCode, cleanFlightNumber, isValidAirlineCode } from '@/utils/airline';

describe('normalizeAirlineCode & digit-leading IATA carriers', () => {
  it('extracts digit-leading carrier codes such as 9W and 6E from flight strings', () => {
    expect(normalizeAirlineCode('', '9W 301')).toBe('9W');
    expect(normalizeAirlineCode('', '6E 204')).toBe('6E');
    expect(normalizeAirlineCode('6E', '204')).toBe('6E');
    expect(isValidAirlineCode('9W')).toBe(true);
    expect(isValidAirlineCode('6E')).toBe(true);
    expect(cleanFlightNumber('6E 204', '6E')).toBe('204');
  });
});