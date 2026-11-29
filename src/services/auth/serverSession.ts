import net from 'net';
import { cookies, headers } from 'next/headers';
import { authDb } from '@/db/auth';
import {
  SESSION_COOKIE_NAME,
  ensureAuthRuntimeEnv,
  verifySignedSessionToken,
} from './session';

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
    ensureAuthRuntimeEnv();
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
    const forwardedHost = (headerStore.get('x-forwarded-host') || '').split(',')[0].trim();
    const hostHeader = (headerStore.get('host') || '').trim();
    const hostname = parseHostname(forwardedHost || hostHeader);
    const isIpAddressHost = hostname ? net.isIP(hostname) !== 0 : false;

    const forwardedProto = (headerStore.get('x-forwarded-proto') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const isHttps = forwardedProto === 'https';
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
      authEnabled: false,
      authenticated: true,
      hasPasskeys: false,
      isSecureContext: false,
      isIpAddressHost: false,
    };
  }
}