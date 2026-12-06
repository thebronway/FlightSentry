import { describe, it, expect } from 'vitest';
import { buildPreferenceCookieString } from '@/utils/clientCookies';

describe('buildPreferenceCookieString', () => {
  it('sets Path, Max-Age, and SameSite=Lax without Secure on HTTP', () => {
    const cookie = buildPreferenceCookieString('flightsentry_dashboard_view', 'condensed', {
      isHttps: false,
    });
    expect(cookie).toBe(
      'flightsentry_dashboard_view=condensed; Path=/; Max-Age=31536000; SameSite=Lax'
    );
  });

  it('appends Secure flag when served over HTTPS', () => {
    const cookie = buildPreferenceCookieString('flightsentry_quota_collapsed', 'true', {
      maxAgeSeconds: 86400,
      isHttps: true,
    });
    expect(cookie).toBe(
      'flightsentry_quota_collapsed=true; Path=/; Max-Age=86400; SameSite=Lax; Secure'
    );
  });
});