import { describe, it, expect } from 'vitest';
import { isSafeHttpUrl } from '@/utils/url';

describe('isSafeHttpUrl', () => {
  it('accepts http and https URLs', () => {
    expect(isSafeHttpUrl('https://github.com/thebronway/FlightSentry')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:4000/dashboard')).toBe(true);
  });

  it('rejects non-http protocols, empty values, and malformed URLs', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('ftp://example.com/file')).toBe(false);
    expect(isSafeHttpUrl('')).toBe(false);
    expect(isSafeHttpUrl(null)).toBe(false);
    expect(isSafeHttpUrl(undefined)).toBe(false);
    expect(isSafeHttpUrl('not-a-url')).toBe(false);
  });
});