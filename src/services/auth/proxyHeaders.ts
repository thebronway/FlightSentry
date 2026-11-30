import { NextRequest } from 'next/server';

interface HeaderGetter {
  get(name: string): string | null;
}

export function isTrustProxyEnabled(): boolean {
  const raw = (process.env.TRUST_PROXY || '').trim().toLowerCase();
  return raw === 'true' || raw === '1';
}

export function getTrustedRequestHost(
  headers: HeaderGetter,
  fallbackHost = ''
): string {
  if (isTrustProxyEnabled()) {
    const forwardedHost = (headers.get('x-forwarded-host') || '').split(',')[0].trim();
    if (forwardedHost) return forwardedHost;
  }
  const hostHeader = (headers.get('host') || '').trim();
  return hostHeader || fallbackHost;
}

export function getTrustedRequestProto(
  headers: HeaderGetter,
  fallbackProto = ''
): 'http' | 'https' | '' {
  if (isTrustProxyEnabled()) {
    const forwardedProto = (headers.get('x-forwarded-proto') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (forwardedProto === 'https' || forwardedProto === 'http') {
      return forwardedProto;
    }
  }
  const normalizedFallback = fallbackProto.replace(/:$/, '').toLowerCase();
  if (normalizedFallback === 'https' || normalizedFallback === 'http') {
    return normalizedFallback;
  }
  return '';
}

export function getTrustedClientIp(req: NextRequest): string {
  if (isTrustProxyEnabled()) {
    const forwardedFor = req.headers.get('x-forwarded-for');
    if (forwardedFor) {
      const first = forwardedFor.split(',')[0].trim();
      if (first) return first.slice(0, 64);
    }
    const realIp = (req.headers.get('x-real-ip') || '').trim();
    if (realIp) return realIp.slice(0, 64);
  }

  const directIp = (req.ip || '').trim();
  if (directIp) return directIp.slice(0, 64);

  return 'direct';
}