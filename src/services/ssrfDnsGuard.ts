import dns from 'dns';
import net from 'net';
import { isBlockedSsrfHost } from '@/utils/ssrfValidation';

function normalizeLookupHostname(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase().replace(/\.+$/, '');
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Resolves DNS A/AAAA records for a hostname (or checks a literal IP directly)
 * and throws an error if the literal host or any resolved IP address targets
 * loopback, unspecified, link-local, or cloud metadata ranges.
 * Private LAN IPs and internal Docker service names remain permitted.
 */
export async function assertSafeResolvedHost(rawHostOrUrl: string): Promise<void> {
  let candidateHost = rawHostOrUrl.trim();
  if (/^https?:\/\//i.test(candidateHost)) {
    let parsed: URL;
    try {
      parsed = new URL(candidateHost);
    } catch {
      throw new Error('Invalid outbound URL');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Outbound URL must use http or https');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Outbound URL must not contain embedded credentials');
    }
    candidateHost = parsed.hostname;
  }

  const host = normalizeLookupHostname(candidateHost);
  if (!host || isBlockedSsrfHost(host)) {
    throw new Error('Outbound connection blocked: restricted loopback or metadata host');
  }

  // Literal IPv4 / IPv6 addresses were already validated by isBlockedSsrfHost above
  if (net.isIP(host) !== 0) {
    return;
  }

  let records: dns.LookupAddress[];
  try {
    records = await dns.promises.lookup(host, { all: true, verbatim: true });
  } catch (err: any) {
    throw new Error(
      `Unable to resolve hostname "${host}": ${err?.code || err?.message || 'DNS lookup failed'}`
    );
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`Unable to resolve hostname "${host}": no DNS records returned`);
  }

  for (const record of records) {
    if (!record?.address || isBlockedSsrfHost(record.address)) {
      throw new Error(
        `Outbound connection blocked: hostname "${host}" resolved to a restricted internal address`
      );
    }
  }
}