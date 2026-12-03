import dns from 'dns';
import http from 'http';
import https from 'https';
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
 * Resolves DNS A/AAAA records for a hostname (or checks a literal IP directly),
 * throws an error if the literal host or any resolved IP address targets
 * loopback, unspecified, link-local, or cloud metadata ranges, and returns
 * the validated lookup records for connection pinning.
 * Private LAN IPs and internal Docker service names remain permitted.
 */
export async function assertSafeResolvedHost(rawHostOrUrl: string): Promise<dns.LookupAddress[]> {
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
  const ipFamily = net.isIP(host);
  if (ipFamily !== 0) {
    return [{ address: host, family: ipFamily as 4 | 6 }];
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

  return records;
}

export function createPinnedLookup(records: dns.LookupAddress[]): net.LookupFunction {
  return (
    _hostname: string,
    options: dns.LookupOptions,
    callback: (
      err: NodeJS.ErrnoException | null,
      address: string | dns.LookupAddress[],
      family?: number
    ) => void
  ) => {
    if (options && options.all) {
      callback(null, records);
      return;
    }
    const preferred =
      options?.family === 4 || options?.family === 6
        ? records.find((r) => r.family === options.family) ?? records[0]
        : records[0];
    callback(null, preferred.address, preferred.family);
  };
}

export interface PinnedFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

/**
 * Executes an HTTP/HTTPS request pinned to the pre-validated DNS lookup records
 * and rejects HTTP 3xx redirects to prevent redirect-based SSRF bypasses.
 */
export async function pinnedFetch(
  rawUrl: string,
  options: PinnedFetchOptions = {}
): Promise<Response> {
  const parsed = new URL(rawUrl);
  const records = await assertSafeResolvedHost(rawUrl);
  const transport = parsed.protocol === 'https:' ? https : http;
  const timeoutMs = options.timeoutMs ?? 10_000;

  return new Promise<Response>((resolve, reject) => {
    const req = transport.request(
      parsed,
      {
        method: options.method || 'GET',
        headers: options.headers,
        lookup: createPinnedLookup(records),
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode ?? 500;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          reject(new Error(`Outbound HTTP redirect (${status}) blocked for security`));
          return;
        }

        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on('end', () => {
          const responseHeaders = new Headers();
          for (const [key, val] of Object.entries(res.headers)) {
            if (Array.isArray(val)) {
              for (const v of val) responseHeaders.append(key, v);
            } else if (typeof val === 'string') {
              responseHeaders.set(key, val);
            }
          }
          const bodyBuffer = Buffer.concat(chunks);
          const isNullBodyStatus = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(isNullBodyStatus ? null : bodyBuffer, {
              status,
              statusText: res.statusMessage || '',
              headers: responseHeaders,
            })
          );
        });
        res.on('error', reject);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);

    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}