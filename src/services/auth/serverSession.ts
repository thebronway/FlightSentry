import net from 'net';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authDb } from '@/db/auth';
import { SESSION_COOKIE_NAME, verifySignedSessionToken } from './session';
import { getTrustedRequestHost, getTrustedRequestProto } from './proxyHeaders';

export interface ServerAuthSnapshot {
  authEnabled: boolean;
  authenticated: boolean;
  hasPasskeys: boolean;
  isSecureContext: boolean;
  isIpAddressHost: boolean;
}

function parseHostname(hostHeader: string): string {
  const trimmed = hostHeader.trim();
  if (trimmed.startsWith('[')) {
    const endIdx = trimmed.indexOf(']');
    return endIdx > 0 ? trimmed.slice(1, endIdx) : trimmed;
  }
  const colonIdx = trimmed.indexOf(':');
  return colonIdx > 0 ? trimmed.slice(0, colonIdx) : trimmed;
}

function isLocalhostHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower.endsWith('.localhost');
}

export function getServerAuthSnapshot(): ServerAuthSnapshot {
  try {
    const config = authDb.getConfig();
    const authEnabled = config.enabled === 1;
    const hasPasskeys = authDb.countPasskeys() > 0;

    let authenticated = !authEnabled;
    if (authEnabled) {
      const cookieStore = cookies();
      const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      const verified = verifySignedSessionToken(token);
      if (verified) {
        const session = authDb.getValidSession(verified.sessionId);
        authenticated = Boolean(session);
      }
    }

    const headerStore = headers();
    const effectiveHost = getTrustedRequestHost(headerStore);
    const hostname = parseHostname(effectiveHost);
    const isIpAddressHost = hostname ? net.isIP(hostname) !== 0 : false;

    const trustedProto = getTrustedRequestProto(headerStore);
    const isHttps = trustedProto === 'https';
    const isSecureContext = !isIpAddressHost && (isHttps || isLocalhostHostname(hostname));

    return {
      authEnabled,
      authenticated,
      hasPasskeys,
      isSecureContext,
      isIpAddressHost,
    };
  } catch {
    return {
      authEnabled: true,
      authenticated: false,
      hasPasskeys: false,
      isSecureContext: false,
      isIpAddressHost: false,
    };
  }
}

export function requireServerAuth(nextPath?: string): ServerAuthSnapshot {
  const snapshot = getServerAuthSnapshot();
  if (snapshot.authEnabled && !snapshot.authenticated) {
    if (nextPath && nextPath !== '/' && nextPath !== '/dashboard') {
      redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    }
    redirect('/login');
  }
  return snapshot;
}