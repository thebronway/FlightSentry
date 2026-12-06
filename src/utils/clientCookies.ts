const ONE_YEAR_SECONDS = 31536000;

export function buildPreferenceCookieString(
  name: string,
  value: string,
  options?: { maxAgeSeconds?: number; isHttps?: boolean }
): string {
  const maxAge = options?.maxAgeSeconds ?? ONE_YEAR_SECONDS;
  const isHttps =
    options?.isHttps ??
    (typeof window !== 'undefined' && window.location?.protocol === 'https:');
  const secureFlag = isHttps ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureFlag}`;
}

export function setPreferenceCookie(
  name: string,
  value: string,
  maxAgeSeconds = ONE_YEAR_SECONDS
): void {
  if (typeof document === 'undefined') return;
  document.cookie = buildPreferenceCookieString(name, value, { maxAgeSeconds });
}