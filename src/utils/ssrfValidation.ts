const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  '0.0.0.0',
  '::',
  '::1',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '100.100.100.200',
  'fd00:ec2::254',
]);

function normalizeHostname(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase().replace(/\.+$/, '');
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function isValidIpv4Literal(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  for (let i = 1; i <= 4; i++) {
    const octet = Number(match[i]);
    if (octet < 0 || octet > 255) return false;
  }
  return true;
}

function isValidIpv6Literal(host: string): boolean {
  if (!host.includes(':')) return false;
  try {
    const parsed = new URL(`http://[${host}]`);
    return parsed.hostname === `[${host.toLowerCase()}]` || parsed.hostname.startsWith('[');
  } catch {
    return false;
  }
}

/**
 * Validates that a host string is a syntactically valid RFC 1123 hostname
 * (including single-label Docker service names), IPv4 address, or IPv6 literal
 * (bare or bracketed). Rejects malformed inputs like `...` or leading/trailing hyphens.
 */
export function isValidNetworkHost(rawHost: string): boolean {
  if (!rawHost || typeof rawHost !== 'string') return false;
  const trimmed = rawHost.trim();
  if (!trimmed || trimmed.length > 255 || /\s/.test(trimmed)) return false;

  const isBracketed = trimmed.startsWith('[') && trimmed.endsWith(']');
  const unwrapped = isBracketed ? trimmed.slice(1, -1) : trimmed;
  if (!unwrapped) return false;

  if (isBracketed || unwrapped.includes(':')) {
    return isValidIpv6Literal(unwrapped);
  }

  // Strip a single optional trailing FQDN dot before validating labels
  const withoutTrailingDot = unwrapped.endsWith('.') ? unwrapped.slice(0, -1) : unwrapped;
  if (!withoutTrailingDot || withoutTrailingDot.includes('..')) return false;

  // All-numeric dotted form must be a valid IPv4 address
  if (/^\d+(?:\.\d+)+$/.test(withoutTrailingDot)) {
    return isValidIpv4Literal(withoutTrailingDot);
  }

  const labels = withoutTrailingDot.split('.');
  return labels.every(
    (label) => label.length >= 1 && label.length <= 63 && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)
  );
}

/**
 * Returns true if the hostname or IP targets loopback, unspecified (0.0.0.0/::),
 * IPv4 link-local / cloud metadata (169.254.0.0/16), Alibaba metadata (100.100.100.200),
 * or AWS IPv6 metadata (fd00:ec2::254).
 * Private LAN hosts and Docker service names remain permitted for self-hosted deployments.
 */
export function isBlockedSsrfHost(rawHost: string): boolean {
  const host = normalizeHostname(rawHost);
  if (!host) return true;

  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.localhost')) return true;

  // IPv4 loopback (127.0.0.0/8), unspecified (0.0.0.0/8), and link-local/metadata (169.254.0.0/16)
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const o1 = Number(ipv4Match[1]);
    const o2 = Number(ipv4Match[2]);
    if (o1 === 127 || o1 === 0) return true;
    if (o1 === 169 && o2 === 254) return true;
    if (o1 === 100 && o2 === 100 && Number(ipv4Match[3]) === 100 && Number(ipv4Match[4]) === 200) {
      return true;
    }
  }

  // IPv4-mapped IPv6 addresses (dotted-quad ::ffff:127.0.0.1 or WHATWG hex ::ffff:7f00:1)
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice(7);
    const hexPairMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexPairMatch) {
      const hi = parseInt(hexPairMatch[1], 16);
      const lo = parseInt(hexPairMatch[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isBlockedSsrfHost(ipv4);
    }
    return isBlockedSsrfHost(mapped);
  }

  // IPv6 link-local (fe80::/10)
  if (/^fe[89ab][0-9a-f]:/i.test(host)) {
    return true;
  }

  return false;
}

export function isSafeOutboundHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    if (isBlockedSsrfHost(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

export function isOfficialDiscordWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = normalizeHostname(parsed.hostname);
    if (!DISCORD_WEBHOOK_HOSTS.has(host)) return false;
    return parsed.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

export function isOfficialSlackWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = normalizeHostname(parsed.hostname);
    if (host !== 'hooks.slack.com') return false;
    return parsed.pathname.startsWith('/services/');
  } catch {
    return false;
  }
}